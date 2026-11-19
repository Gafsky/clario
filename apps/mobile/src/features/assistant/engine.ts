// Runs Clario's own AI model on the phone (llama.rn), and answers one question:
//   1. the model reads the question and picks lookups (tool calls);
//   2. each lookup runs against Supabase as the signed-in person, so the
//      database's role rules decide what the model may see;
//   3. the model writes the answer from those results.
// Nothing about the business leaves the phone except the lookups themselves,
// which go to Clario's own database exactly as the app's screens do.
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import type { LlamaContext } from 'llama.rn';
import { can, type Business } from '@/business/BusinessProvider';
import { UserFacingError } from '@/lib/errors';
import { phoneTimezone } from '@/lib/phoneTimezone';
import { supabase } from '@/lib/supabase';
import { cleanAnswer, DEFAULT_SYSTEM_PROMPT, parseToolCalls, systemMessage, type AskerRole, type ParsedCall } from './prompt';
import { executeTool, localDay, ToolError, type Rpc } from './tools';
import TOOLS from './tools.json';

// ---------------------------------------------------------------- model file

// The AI file this version of the app uses. Each file is named by its version,
// so an app update that changes the AI fetches the new one and removes the old.
export const AI_MODEL = {
  version: 'v4-trim-0.8b-q4_k_m',
  bytes: 353_888_928,
  // Fingerprint of the published file: a damaged or swapped download is refused.
  md5: 'e860e053520ef1ade793b9b700cdcb22',
  // Where the app downloads it from (Clario's model page on Hugging Face).
  url: 'https://huggingface.co/Gafsky/clario-ai/resolve/main/clario-0.8b-v4-trim-q4_k_m.gguf' as string | null,
};

// Created on first use, so merely opening a screen never touches phone storage.
let files: { dir: Directory; model: File; partial: File } | null = null;
function aiFiles() {
  if (!files) {
    const dir = new Directory(Paths.document, 'clario-ai');
    files = { dir, model: new File(dir, `clario-${AI_MODEL.version}.gguf`), partial: new File(Paths.cache, `clario-${AI_MODEL.version}.part`) };
  }
  return files;
}
const MIN_MODEL_BYTES = 100_000_000; // anything smaller isn't a Clario model

export function modelInstalled(): boolean {
  return aiFiles().model.exists && aiFiles().model.size > MIN_MODEL_BYTES;
}

export function modelSizeMb(): number {
  return Math.round(aiFiles().model.size / 1e6);
}

// Removes AI files from earlier versions (they can't be used and take space).
export function removeOldModels(): void {
  try {
    if (!aiFiles().dir.exists) return;
    for (const item of aiFiles().dir.list()) {
      if (item instanceof File && item.uri !== aiFiles().model.uri) item.delete();
    }
  } catch (e) {
    console.warn('[assistant] cleaning old AI files failed', e);
  }
}

export type DownloadProgress = { receivedMb: number; totalMb: number; fraction: number };
export type ModelDownload = { done: Promise<void>; pause: () => Promise<void>; cancel: () => void };

// Downloads the AI file inside the app, with progress. It's written to a
// temporary file first and only becomes the AI file once complete, the right
// size and the right fingerprint, so a broken or altered download is never used.
export function downloadModel(onProgress: (p: DownloadProgress) => void): ModelDownload {
  if (!AI_MODEL.url) throw new UserFacingError('The AI download isn’t available in this version yet.');
  if (aiFiles().partial.exists) aiFiles().partial.delete();
  const task = File.createDownloadTask(AI_MODEL.url, aiFiles().partial, {
    onProgress: ({ bytesWritten, totalBytes }) => {
      const total = totalBytes > 0 ? totalBytes : AI_MODEL.bytes;
      onProgress({ receivedMb: Math.round(bytesWritten / 1e6), totalMb: Math.round(total / 1e6), fraction: Math.min(1, bytesWritten / total) });
    },
  });
  const done = (async () => {
    try {
      await task.downloadAsync();
    } catch (e) {
      throw new UserFacingError('The download stopped. Check your connection and tap Download again.');
    }
    if (!aiFiles().partial.exists || aiFiles().partial.size !== AI_MODEL.bytes) {
      if (aiFiles().partial.exists) aiFiles().partial.delete();
      throw new UserFacingError('The download didn’t finish properly. Tap Download to try again.');
    }
    if (aiFiles().partial.info({ md5: true }).md5 !== AI_MODEL.md5) {
      aiFiles().partial.delete();
      throw new UserFacingError('The downloaded AI file was damaged. Tap Download to try again.');
    }
    await unloadModel();
    if (!aiFiles().dir.exists) aiFiles().dir.create({ intermediates: true });
    if (aiFiles().model.exists) aiFiles().model.delete();
    aiFiles().partial.move(aiFiles().model);
    removeOldModels();
  })();
  return {
    done,
    pause: () => task.pauseAsync().then(() => undefined),
    cancel: () => {
      task.cancel();
      if (aiFiles().partial.exists) aiFiles().partial.delete();
    },
  };
}

// For testing: the person picks the Clario AI file they copied onto the phone.
// (Customers will get it by an automatic download instead.)
export async function importModelFromPhone(): Promise<'imported' | 'canceled'> {
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (picked.canceled) return 'canceled';
  const asset = picked.assets[0];
  const source = new File(asset.uri);
  if (!asset.name.toLowerCase().endsWith('.gguf') || source.size < MIN_MODEL_BYTES) {
    if (source.exists) source.delete();
    throw new UserFacingError('That isn’t the Clario AI file. Pick the file ending in .gguf.');
  }
  await unloadModel();
  if (!aiFiles().dir.exists) aiFiles().dir.create({ intermediates: true });
  if (aiFiles().model.exists) aiFiles().model.delete();
  source.move(aiFiles().model);
  return 'imported';
}

export async function removeModel(): Promise<void> {
  await unloadModel();
  if (aiFiles().model.exists) aiFiles().model.delete();
}

// ------------------------------------------------------------------- engine

// Which step of answering failed, with the engine's own message. The test
// version shows these so a tester can report exactly what went wrong.
export type Stage = 'starting the AI' | 'reading your question' | 'checking your records' | 'writing the answer';
export class StageError extends Error {
  constructor(
    readonly stage: Stage,
    readonly detail: string,
  ) {
    super(`Failed while ${stage}: ${detail}`);
  }
}
const detailOf = (e: unknown) => String((e as { message?: string })?.message ?? e).slice(0, 300);

let loading: Promise<LlamaContext> | null = null;
let useGpu = true;

// Uses the phone's graphics chip where llama.rn supports it; if starting that
// way fails (unsupported or buggy GPU drivers), starts on the main processor.
async function start(): Promise<LlamaContext> {
  // Loaded only when Clario is first asked something, so screens that never run
  // the AI (and the web preview, where the native engine doesn't exist) don't load it.
  const { initLlama } = await import('llama.rn');
  const path = aiFiles().model.uri.replace(/^file:\/\//, '');
  if (useGpu) {
    try {
      return await initLlama({ model: path, n_ctx: 4096, n_gpu_layers: 99, use_mlock: false });
    } catch (e) {
      console.warn('[assistant] GPU start failed, using CPU', e);
      useGpu = false;
    }
  }
  return initLlama({ model: path, n_ctx: 4096, n_gpu_layers: 0, use_mlock: false });
}

export function loadModel(): Promise<LlamaContext> {
  if (!modelInstalled()) return Promise.reject(new UserFacingError('Add the Clario AI file first.'));
  loading ??= start().catch((e) => {
    loading = null;
    throw new StageError('starting the AI', detailOf(e));
  });
  return loading;
}

// A completion; if it fails while using the graphics chip, restarts on the
// main processor and tries once more.
async function complete(params: Record<string, unknown>, stage: Stage) {
  try {
    return await (await loadModel()).completion(params);
  } catch (e) {
    if (e instanceof StageError) throw e;
    if (!useGpu) throw new StageError(stage, detailOf(e));
    console.warn('[assistant] completion failed on GPU, retrying on CPU', e);
    await unloadModel();
    useGpu = false;
    try {
      return await (await loadModel()).completion(params);
    } catch (e2) {
      throw e2 instanceof StageError ? e2 : new StageError(stage, detailOf(e2));
    }
  }
}

export async function unloadModel(): Promise<void> {
  const current = loading;
  loading = null;
  if (current) await (await current.catch(() => null))?.release();
}

// The role the model was trained for. Managers who can see profit are answered
// like owners; anyone else like staff. The database still decides every figure.
function askerRole(business: Business): AskerRole {
  if (business.role === 'owner') return 'owner';
  if (business.role === 'manager' && can(business, 'finance.view_profit')) return 'owner';
  return 'staff';
}

const supabaseRpc: Rpc = async (fn, args) => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data;
};

const MAX_LOOKUPS = 3;
const SETTINGS = { jinja: true, tools: TOOLS, chat_template_kwargs: { enable_thinking: false }, n_predict: 200, temperature: 0 };

export type Lookup = { name: string; ok: boolean };
export type Answer = { text: string; lookups: Lookup[]; seconds: number };

type Message = { role: string; content: string; tool_calls?: unknown[]; tool_call_id?: string };

function callsFrom(result: { text: string; tool_calls?: { function: { name: string; arguments: string } }[] }): ParsedCall[] {
  if (result.tool_calls?.length) {
    return result.tool_calls.map((c) => {
      try {
        return { name: c.function.name, arguments: JSON.parse(c.function.arguments || '{}') as Record<string, unknown> };
      } catch {
        return { name: c.function.name, arguments: {} };
      }
    });
  }
  return parseToolCalls(result.text);
}

export async function ask(question: string, business: Business): Promise<Answer> {
  const started = Date.now();
  await loadModel();
  const now = new Date().toISOString();
  const timezone = phoneTimezone() ?? business.timezone;
  const toolCtx = { rpc: supabaseRpc, businessId: business.id, timezone, now, currency: business.currencyCode, canSeeCosts: can(business, 'products.view_cost') };

  const messages: Message[] = [
    { role: 'system', content: systemMessage(DEFAULT_SYSTEM_PROMPT, localDay(now, timezone), business.currencyCode, askerRole(business)) },
    { role: 'user', content: question.trim() },
  ];

  const first = await complete({ ...SETTINGS, messages }, 'reading your question');
  const calls = callsFrom(first).slice(0, MAX_LOOKUPS);
  if (!calls.length) {
    // The model answered without looking anything up; show it only if it quotes no figures.
    const text = cleanAnswer(first.content ?? first.text);
    return { text: /\d/.test(text) ? 'I couldn’t look that up. Try asking about sales, profit, stock, expenses or debts.' : text, lookups: [], seconds: (Date.now() - started) / 1000 };
  }

  const lookups: Lookup[] = [];
  const results: unknown[] = [];
  for (const call of calls) {
    try {
      if (!call.name) throw new ToolError('unreadable tool call');
      results.push(await executeTool(call.name, call.arguments, toolCtx));
      lookups.push({ name: call.name, ok: true });
    } catch (e) {
      const message = String((e as { message?: string })?.message ?? '');
      if (/plus_required/.test(message)) throw new UserFacingError('Ask Clario is part of Clario Plus. Your free period has ended.');
      if (/permission_denied/.test(message)) results.push({ error: 'not_allowed' });
      else if (e instanceof ToolError) results.push({ error: 'invalid_request' });
      else throw new StageError('checking your records', `${call.name}: ${detailOf(e)}`);
      lookups.push({ name: call.name ?? 'unknown', ok: false });
    }
  }

  const ids = calls.map((_, i) => `call_${i + 1}`);
  messages.push(
    {
      role: 'assistant',
      content: '',
      tool_calls: calls.map((c, i) => ({ id: ids[i], type: 'function', function: { name: c.name ?? 'unknown', arguments: JSON.stringify(c.arguments) } })),
    },
    ...results.map((r, i) => ({ role: 'tool', tool_call_id: ids[i], content: JSON.stringify(r) })),
  );
  const second = await complete({ ...SETTINGS, messages }, 'writing the answer');
  return { text: cleanAnswer(second.content ?? second.text), lookups, seconds: (Date.now() - started) / 1000 };
}
