// Builds Clario's training conversations.
//
// Each example: a person (owner or staff) asks a question in words written by
// people (ai/voice/voice.json); the model calls Clario's tools; the tools run
// against a simulated business in Clario's real database *as that person*; the
// answer is the person-written answer for that case, filled with figures
// copied from the tool results. No figure is ever made up or computed here.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freshDb, as } from '../../supabase/tests/helpers.mjs';
import { executeTool, ToolError } from '../tools/execute.mjs';
import { intents } from './intents.mjs';
import { rng, simulateBusiness } from './simulate.mjs';
// The app's own copy of the instructions and tool list, so training matches the phone exactly.
import { DEFAULT_SYSTEM_PROMPT, systemMessage } from '../../apps/mobile/src/features/assistant/prompt.ts';

export { DEFAULT_SYSTEM_PROMPT };

const here = dirname(fileURLToPath(import.meta.url));
export const tools = JSON.parse(readFileSync(join(here, '..', '..', 'apps', 'mobile', 'src', 'features', 'assistant', 'tools.json'), 'utf8'));

const PERIODS = ['today', 'week', 'month'];
// Products no simulated business sells, to teach "no product with that name".
const ABSENT_PRODUCTS = ['Generator', 'Cement (bag)', 'Printer paper', 'Bicycle'];


// ---------------------------------------------------------------------------
// Voice (the person-written wording) and its checks

const PLACEHOLDER = /\{([a-z_]+)\}/g;
export const placeholders = (text) => new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]));

// Figures must come from tools, so wording may not contain digits or money signs.
const FORBIDDEN = /[0-9₦$£€₵]|GH₵|KSh/;

export function validateVoice(voice) {
  const errors = [];
  for (const [p, text] of Object.entries(voice.periods ?? {})) {
    if (!PERIODS.includes(p)) errors.push(`periods.${p}: must be today, week or month`);
    else if (text && FORBIDDEN.test(text)) errors.push(`periods.${p}: contains a number or money sign`);
  }
  const check = (where, text, allowed) => {
    if (typeof text !== 'string' || !text.trim()) return errors.push(`${where}: empty`);
    if (FORBIDDEN.test(text.replace(PLACEHOLDER, ''))) errors.push(`${where}: contains a number or money sign; figures must come from {placeholders}`);
    for (const p of placeholders(text)) if (!allowed.has(p)) errors.push(`${where}: unknown placeholder {${p}}`);
  };
  for (const [id, v] of Object.entries(voice.intents ?? {})) {
    const intent = intents.find((i) => i.id === id);
    if (!intent) {
      errors.push(`${id}: no such question type`);
      continue;
    }
    const qAllowed = new Set(intent.slots.filter((s) => s !== 'period'));
    if (intent.slots.includes('period')) {
      for (const [period, list] of Object.entries(v.questions ?? {})) {
        if (!PERIODS.includes(period)) errors.push(`${id}.questions.${period}: period must be today, week or month`);
        (list ?? []).forEach((q, n) => check(`${id}.questions.${period}[${n}]`, q, qAllowed));
      }
    } else {
      if (v.questions && !Array.isArray(v.questions)) errors.push(`${id}.questions: must be a list`);
      (Array.isArray(v.questions) ? v.questions : []).forEach((q, n) => {
        check(`${id}.questions[${n}]`, q, qAllowed);
        // The question must name the product, or the model learns to invent one.
        if (intent.slots.includes('product') && typeof q === 'string' && !placeholders(q).has('product')) errors.push(`${id}.questions[${n}]: must include {product}`);
      });
    }
    for (const [variant, list] of Object.entries(v.answers ?? {})) {
      if (!intent.variants[variant]) {
        errors.push(`${id}.answers.${variant}: no such case`);
        continue;
      }
      const allowed = placeholders(intent.variants[variant]);
      if (intent.slots.includes('period')) allowed.add('period');
      (list ?? []).forEach((a, n) => check(`${id}.answers.${variant}[${n}]`, a, allowed));
    }
  }
  return errors;
}

export function fill(template, values) {
  const text = template.replace(PLACEHOLDER, (_, k) => {
    if (values[k] == null) throw new Error(`no value for {${k}}`);
    return String(values[k]);
  });
  // A sentence that starts with {period} ("this month you…") still starts with a capital.
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---------------------------------------------------------------------------
// Running the tools as a person

async function runTool(db, user, biz, call, now, role) {
  try {
    return await as(db, user, (tx) =>
      executeTool(call.name, call.args, {
        query: (sql, params) => tx.query(sql, params),
        businessId: biz.businessId,
        timezone: biz.timezone,
        now,
        currency: biz.currency,
        canSeeCosts: role === 'owner', // staff lack products.view_cost
      }),
    );
  } catch (err) {
    if (err instanceof ToolError) throw err; // a bug in a plan, not a permission
    if (/permission_denied/.test(String(err.message))) return { error: 'not_allowed' };
    throw err;
  }
}

function questionsFor(intent, voice, slots) {
  const v = voice.intents?.[intent.id];
  if (!v?.questions) return [];
  return intent.slots.includes('period') ? v.questions[slots.period] ?? [] : v.questions;
}

function chooseSlots(intent, biz, r) {
  const slots = {};
  if (intent.slots.includes('period')) slots.period = r.pick(PERIODS);
  if (intent.slots.includes('product')) {
    if (r.chance(0.2)) slots.product = r.pick(ABSENT_PRODUCTS);
    else {
      const name = r.pick(biz.products);
      // People rarely type the full name: often just its first word, lower case.
      slots.product = r.chance(0.5) ? name.split(/[\s(]/)[0].toLowerCase() : name;
    }
  }
  return slots;
}

// ---------------------------------------------------------------------------

export async function buildExamples({ db, seeds, voice, now, maxStage = Infinity, perBusiness = 1 }) {
  const errors = validateVoice(voice);
  if (errors.length) throw new Error(`voice.json has problems:\n  ${errors.join('\n  ')}`);
  const system = voice.system_prompt?.trim() || DEFAULT_SYSTEM_PROMPT;
  const active = intents.filter((i) => i.stage <= maxStage);
  const examples = [];
  const coverage = { examples: 0, by_intent: {}, missing_wording: {} };
  const miss = (key) => (coverage.missing_wording[key] = (coverage.missing_wording[key] ?? 0) + 1);

  for (const seed of seeds) {
    const biz = await simulateBusiness(db, seed, new Date(now));
    for (const [n, intent] of active.entries()) {
      for (const role of ['owner', 'staff']) {
        for (let k = 0; k < perBusiness; k++) {
          const r = rng(seed * 7919 + n * 131 + (role === 'staff' ? 17 : 0) + k * 1009);
          const slots = chooseSlots(intent, biz, r);
          const questions = questionsFor(intent, voice, slots);
          if (!questions.length) {
            miss(`${intent.id}.questions${slots.period ? '.' + slots.period : ''}`);
            continue;
          }
          const calls = intent.plan(slots);
          const results = [];
          for (const call of calls) results.push(await runTool(db, biz[role], biz, call, now, role));
          const { variant, values = {} } = intent.answer(results, { role });
          const answers = voice.intents[intent.id].answers?.[variant] ?? [];
          if (!answers.length) {
            miss(`${intent.id}.answers.${variant}`);
            continue;
          }
          const question = fill(r.pick(questions), slots);
          const template = r.pick(answers);
          const periodWords = voice.periods?.[slots.period]?.trim();
          if (placeholders(template).has('period') && !periodWords) {
            miss(`periods.${slots.period}`);
            continue;
          }
          const answer = fill(template, { ...values, period: periodWords });
          const callIds = calls.map((_, i) => `call_${i + 1}`);
          examples.push({
            id: `${seed}-${intent.id}-${role}-${k}`,
            seed,
            split: seed % 5 === 0 ? 'eval' : 'train',
            intent: intent.id,
            stage: intent.stage,
            role,
            variant,
            tools,
            messages: [
              { role: 'system', content: systemMessage(system, now.slice(0, 10), biz.currency, role) },
              { role: 'user', content: question },
              {
                role: 'assistant',
                content: null,
                tool_calls: calls.map((c, i) => ({ id: callIds[i], type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })),
              },
              ...results.map((res, i) => ({ role: 'tool', tool_call_id: callIds[i], content: JSON.stringify(res) })),
              { role: 'assistant', content: answer },
            ],
          });
          const key = `${intent.id}.${variant}.${role}`;
          coverage.by_intent[key] = (coverage.by_intent[key] ?? 0) + 1;
          coverage.examples++;
        }
      }
    }
  }
  return { examples, coverage };
}

// ---------------------------------------------------------------------------
// Command line: node ai/generator/build-dataset.mjs [--businesses 40] [--stage 9]

async function main() {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : fallback;
  };
  const root = join(here, '..');
  const voice = JSON.parse(readFileSync(arg('voice', join(root, 'voice', 'voice.json')), 'utf8'));
  const count = Number(arg('businesses', 40));
  const now = arg('now', '2026-10-12T15:00:00Z');
  const out = arg('out', join(root, 'data'));
  const db = await freshDb();
  const seeds = Array.from({ length: count }, (_, i) => i + 1);
  const { examples, coverage } = await buildExamples({ db, seeds, voice, now, maxStage: Number(arg('stage', Infinity)) });
  mkdirSync(out, { recursive: true });
  for (const split of ['train', 'eval']) {
    writeFileSync(join(out, `${split}.jsonl`), examples.filter((e) => e.split === split).map((e) => JSON.stringify(e)).join('\n') + '\n');
  }
  writeFileSync(join(out, 'coverage.json'), JSON.stringify(coverage, null, 2));
  console.log(`${coverage.examples} examples from ${count} businesses → ${out}`);
  const missing = Object.entries(coverage.missing_wording);
  if (missing.length) console.log(`Wording still needed for ${missing.length} cases (see coverage.json → missing_wording).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
