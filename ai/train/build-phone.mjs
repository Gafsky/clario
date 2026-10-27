// Bundles the phone-format check (ai/train/phone_template.py) for Kaggle.
//   node ai/train/build-phone.mjs   → ai/train/out/clario_phone.py
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const lines = (f) => readFileSync(join(here, '..', 'data', f), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const ev = lines('eval.jsonl');
const data = { tools: ev[0].tools, eval: ev.map(({ tools, ...e }) => e) };
export const MODELS = [
  { name: 'clario-0.8b-trim', base: 'Qwen/Qwen3.5-0.8B', kernel_slug: 'clario-train-0-8b-v4', quants: ['Q4_K_M'], trim: true },
];
const CONFIG = { eval_n: Number(process.argv[2] ?? 48), max_new_tokens: 160 };
// The llama.cpp release bundled with the app's llama.rn: convert and test with exactly that.
const versions = readFileSync(join(here, '..', '..', 'apps', 'mobile', 'node_modules', 'llama.rn', 'vendor', 'VERSIONS'), 'utf8');
const LLAMA_REF = /^LLAMA_CPP_REF=(\S+)/m.exec(versions)?.[1];
if (!LLAMA_REF) throw new Error('llama.cpp version not found in llama.rn');
const script = readFileSync(join(here, 'phone_template.py'), 'utf8')
  .replace('__LLAMA_REF__', JSON.stringify(LLAMA_REF))
  .replace('__MODELS__', JSON.stringify(JSON.stringify(MODELS)))
  .replace('__CONFIG__', JSON.stringify(JSON.stringify(CONFIG)))
  .replace('__DATA__', gzipSync(JSON.stringify(data), { level: 9 }).toString('base64'));
mkdirSync(join(here, 'out'), { recursive: true });
writeFileSync(join(here, 'out', 'clario_phone.py'), script);
console.log(`clario_phone.py (llama.cpp ${LLAMA_REF}): ${MODELS.map((m) => m.name).join(', ')}, ${data.eval.length} eval, ${Math.round(script.length / 1024)} KB`);
