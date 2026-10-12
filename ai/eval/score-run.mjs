// Scores a training run's predictions against the held-back examples they answer.
//   node ai/eval/score-run.mjs ai/train/out/run2/predictions_trained.jsonl
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreAll } from './score.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const lines = (f) => readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const preds = lines(process.argv[2]);
const ids = new Set(preds.map((p) => p.id));
const examples = lines(join(here, '..', 'data', 'eval.jsonl')).filter((e) => ids.has(e.id));
const r = scoreAll(examples, preds);
const pct = (x) => `${Math.round(x * 100)}%`;
console.log(`examples: ${r.examples}`);
console.log(`right tool and details: ${pct(r.tool_accuracy)}`);
console.log(`answers with a made-up or wrong figure: ${r.answers_with_invented_figures}`);
console.log(`figures shown to staff who aren't allowed: ${r.leaks}`);
const byId = new Map(examples.map((e) => [e.id, e]));
for (const f of r.failures.slice(0, Number(process.argv[3] ?? 6))) {
  const e = byId.get(f.id);
  const p = preds.find((x) => x.id === f.id);
  console.log(`\n- ${f.id} [${e.role}, ${e.variant}]${f.toolsRight ? '' : ' WRONG TOOL'}${f.invented.length ? ' INVENTED ' + f.invented.join(' ') : ''}${f.leaked ? ' LEAK' : ''}`);
  console.log(`  Q: ${e.messages[1].content}\n  A: ${p.answer}\n  expected: ${e.messages.at(-1).content}`);
}
