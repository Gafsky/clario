// Bundles the phone chat-path check (chat_template.py) for Kaggle, pinned to the
// llama.cpp release that the app's llama.rn version bundles.
//   node ai/train/build-chat.mjs   → ai/train/out/clario_chat.py
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const lines = (f) => readFileSync(join(here, '..', 'data', f), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const ev = lines('eval.jsonl');
const data = { tools: ev[0].tools, eval: ev.map(({ tools, ...e }) => e) };
const versions = readFileSync(join(here, '..', '..', 'apps', 'mobile', 'node_modules', 'llama.rn', 'vendor', 'VERSIONS'), 'utf8');
const ref = /^LLAMA_CPP_REF=(\S+)/m.exec(versions)?.[1];
if (!ref) throw new Error('llama.cpp version not found in llama.rn');
const script = readFileSync(join(here, 'chat_template.py'), 'utf8')
  .replace('__LLAMA_REF__', JSON.stringify(ref))
  // node build-chat.mjs [questions] [file suffix], e.g. 480 -q4_k_m.gguf
  .replace('__CONFIG__', JSON.stringify({ eval_n: Number(process.argv[2] ?? 24), model_suffix: process.argv[3] ?? '-q8_0.gguf' }))
  .replace('__DATA__', gzipSync(JSON.stringify(data), { level: 9 }).toString('base64'));
mkdirSync(join(here, 'out'), { recursive: true });
writeFileSync(join(here, 'out', 'clario_chat.py'), script);
console.log(`clario_chat.py: llama.cpp ${ref}, ${Math.round(script.length / 1024)} KB`);
