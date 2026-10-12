// Turns wording saved in the Clario Wording Studio page into voice.json.
//
// The page's documents are first saved to a folder (one JSON file each:
// wording/<question type>.json and settings/periods.json), then:
//   node ai/voice/import.mjs <folder>
// Blank lines are dropped; anything the training kit would reject is listed.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateVoice } from '../generator/build-dataset.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const voicePath = join(here, 'voice.json');

const body = (file) => {
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  return doc && typeof doc.data === 'object' && !Array.isArray(doc.data) ? doc.data : doc;
};
const clean = (list) => (Array.isArray(list) ? list.map((t) => String(t).trim()).filter(Boolean) : []);

export function mergeWording(voice, wordingDocs, periodsDoc) {
  const out = structuredClone(voice);
  if (periodsDoc) for (const p of ['today', 'week', 'month']) out.periods[p] = String(periodsDoc[p] ?? '').trim();
  for (const [id, doc] of Object.entries(wordingDocs)) {
    const target = out.intents[id];
    if (!target) continue;
    if (Array.isArray(target.questions)) target.questions = clean(doc.questions);
    else for (const p of Object.keys(target.questions)) target.questions[p] = clean(doc.questions?.[p]);
    for (const k of Object.keys(target.answers)) target.answers[k] = clean(doc.answers?.[k]);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('usage: node ai/voice/import.mjs <folder with wording/ and settings/>');
    process.exit(1);
  }
  const wordingDir = join(dir, 'wording');
  const docs = {};
  if (existsSync(wordingDir)) for (const f of readdirSync(wordingDir).filter((x) => x.endsWith('.json'))) docs[f.slice(0, -5)] = body(join(wordingDir, f));
  const periodsFile = join(dir, 'settings', 'periods.json');
  const voice = mergeWording(JSON.parse(readFileSync(voicePath, 'utf8')), docs, existsSync(periodsFile) ? body(periodsFile) : null);
  const errors = validateVoice(voice);
  writeFileSync(voicePath, JSON.stringify(voice, null, 2) + '\n');
  console.log(`Imported ${Object.keys(docs).length} question types into voice.json.`);
  if (errors.length) {
    console.log(`${errors.length} lines need fixing before training:\n  ${errors.join('\n  ')}`);
    process.exit(2);
  }
}
