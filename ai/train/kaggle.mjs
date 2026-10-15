// Minimal Kaggle client (the official tool needs Python, which this PC lacks).
// The key is read from ~/.kaggle/access_token, put there by the founder; it is
// never printed, logged or committed. Same endpoints as Kaggle's own kagglesdk.
//
//   node ai/train/kaggle.mjs whoami
//   node ai/train/kaggle.mjs quota
//   node ai/train/kaggle.mjs push <script.py> <slug> "<title>" [--cpu] [--source <slug>]   (starts a run)
//   node ai/train/kaggle.mjs status <slug>
//   node ai/train/kaggle.mjs output <slug> <folder>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://api.kaggle.com/v1';

function token() {
  const t = readFileSync(join(homedir(), '.kaggle', 'access_token'), 'utf8').replace(/^﻿/, '').trim();
  if (!t) throw new Error('No Kaggle key in ~/.kaggle/access_token');
  return t;
}

export async function call(service, method, body = {}) {
  const key = token();
  const res = await fetch(`${API}/${service}/${method}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = (await res.text()).split(key).join('[key]');
  if (!res.ok) throw new Error(`Kaggle ${method} failed (${res.status}): ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : {};
}

export async function whoami() {
  const r = await call('security.OAuthService', 'IntrospectToken', { token: token() });
  if (!r.active || !r.username) throw new Error('Kaggle key is not active');
  return r.username;
}

const K = 'kernels.KernelsApiService';

export async function push(scriptPath, slug, title, { gpu = true, kernelSources = [] } = {}) {
  const user = await whoami();
  return call(K, 'SaveKernel', {
    slug: `${user}/${slug}`,
    newTitle: title,
    text: readFileSync(scriptPath, 'utf8'),
    language: 'python',
    kernelType: 'script',
    isPrivate: true,
    enableGpu: gpu,
    enableInternet: true, // to download the open base model
    ...(gpu ? { machineShape: 'NvidiaTeslaT4' } : {}),
    kernelDataSources: kernelSources.map((k) => (k.includes('/') ? k : `${user}/${k}`)),
  });
}

export async function status(slug) {
  const user = await whoami();
  return call(K, 'GetKernelSessionStatus', { userName: user, kernelSlug: slug });
}

export async function output(slug, folder, { weights = false } = {}) {
  const user = await whoami();
  const r = await call(K, 'ListKernelSessionOutput', { userName: user, kernelSlug: slug, pageSize: 50 });
  mkdirSync(folder, { recursive: true });
  const saved = [];
  for (const f of r.files ?? []) {
    // Results by default; the trained weights only when asked (--weights).
    const isWeights = f.fileName.startsWith('adapter/') || f.fileName.endsWith('-q8_0.gguf');
    if (!/\.(jsonl|json|txt|log|md)$/.test(f.fileName) && !(weights && isWeights)) continue;
    const res = await fetch(f.url);
    if (!res.ok) continue;
    const path = join(folder, ...f.fileName.split('/').filter((p) => p && p !== '..'));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
    saved.push(path);
  }
  if (r.log) writeFileSync(join(folder, 'run.log'), r.log);
  return { saved, files: (r.files ?? []).map((f) => `${f.fileName} (${f.size} bytes)`) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, ...args] = process.argv.slice(2);
  const run = {
    whoami: async () => console.log(await whoami()),
    quota: async () => console.log(JSON.stringify(await call(K, 'GetAcceleratorQuotaStatistics', {}), null, 2)),
    // push <script> <slug> "<title>" [--cpu] [--source <their-slug>]...
    push: async () => console.log(JSON.stringify(await push(args[0], args[1], args[2], {
      gpu: !args.includes('--cpu'),
      kernelSources: args.flatMap((a, i) => (a === '--source' ? [args[i + 1]] : [])),
    }), null, 2)),
    status: async () => console.log(JSON.stringify(await status(args[0]), null, 2)),
    output: async () => console.log(JSON.stringify(await output(args[0], args[1] ?? join(dirname(fileURLToPath(import.meta.url)), 'out'), { weights: args.includes('--weights') }), null, 2)),
  }[cmd];
  if (!run) {
    console.error('usage: node ai/train/kaggle.mjs whoami|quota|push|status|output ...');
    process.exit(1);
  }
  run().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
