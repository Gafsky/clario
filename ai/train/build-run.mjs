// Bundles the dataset into the Kaggle training script.
//   node ai/train/build-run.mjs [--base Qwen/Qwen3.5-2B] [--name clario_train_2b]
//   → ai/train/out/<name>.py
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (n, d) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const BASE = arg('base', 'Qwen/Qwen3.5-4B');
if (!/^Qwen\/Qwen3\.5-[\w.-]+$/.test(BASE)) throw new Error('base must be a Qwen3.5 model (Apache-2.0)');
const dataDir = join(here, '..', 'data');
const lines = (f) => readFileSync(join(dataDir, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
// Tool definitions are identical in every example, so they are sent once.
const strip = ({ tools, ...e }) => e;
const train = lines('train.jsonl');
const data = { tools: train[0].tools, train: train.map(strip), eval: lines('eval.jsonl').map(strip) };

export const CONFIG = {
  max_len: 3072,
  epochs: Number(arg('epochs', 1)),
  grad_accum: 8,
  lr: 2e-4,
  lora_r: 16,
  eval_n: 48, // held-back conversations answered by the trained model
  base_n: 0, // untrained model's answers (16 were collected in run 1)
  max_new_tokens: 160,
  train_budget_s: 5 * 3600, // hard stop well inside the free weekly GPU time (30 h)
};

const b64 = gzipSync(JSON.stringify(data), { level: 9 }).toString('base64');
const script = readFileSync(join(here, 'train_template.py'), 'utf8')
  .replace('__BASE__', JSON.stringify(BASE))
  .replace('__CONFIG__', JSON.stringify(CONFIG))
  .replace('__DATA__', b64);
mkdirSync(join(here, 'out'), { recursive: true });
const out = join(here, 'out', `${arg('name', 'clario_train')}.py`);
writeFileSync(out, script);
console.log(`${out} (${BASE}): ${data.train.length} train, ${data.eval.length} eval, ${Math.round(script.length / 1024)} KB`);
