import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freshDb } from '../../supabase/tests/helpers.mjs';
import { intents } from '../generator/intents.mjs';
import { buildExamples, validateVoice, placeholders } from '../generator/build-dataset.mjs';
import { scoreAll, referencePredictions, moneyIn } from '../eval/score.mjs';

// Test-only wording: just the case name plus every placeholder, so tests never
// depend on (or invent) real conversation wording.
function testVoice() {
  const intentsVoice = {};
  for (const i of intents) {
    const q = `TEST ask ${i.id}${i.slots.includes('product') ? ' {product}' : ''}`;
    intentsVoice[i.id] = {
      questions: i.slots.includes('period') ? { today: [q], week: [q], month: [q] } : [q],
      answers: Object.fromEntries(
        Object.entries(i.variants).map(([k, d]) => [k, [`TEST ${k} ${[...placeholders(d), ...(i.slots.includes('period') ? ['period'] : [])].map((p) => `{${p}}`).join(' ')}`.trim()]]),
      ),
    };
  }
  return { periods: { today: 'TEST-today', week: 'TEST-week', month: 'TEST-month' }, intents: intentsVoice };
}

const NOW = '2026-10-12T15:00:00Z';
let db;
let built;
before(async () => {
  db = await freshDb();
  built = await buildExamples({ db, seeds: [1, 2, 3, 5], voice: testVoice(), now: NOW });
});

test('the wording in the repo passes every check', () => {
  const voice = JSON.parse(readFileSync(new URL('../voice/voice.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateVoice(voice), []);
});

test('with no wording yet, nothing is built and the gaps are listed', async () => {
  const voice = { intents: Object.fromEntries(intents.map((i) => [i.id, { questions: i.slots.includes('period') ? { today: [], week: [], month: [] } : [], answers: {} }])) };
  assert.deepEqual(validateVoice(voice), []);
  const { examples, coverage } = await buildExamples({ db: await freshDb(), seeds: [9], voice, now: NOW });
  assert.equal(examples.length, 0);
  assert.ok(Object.keys(coverage.missing_wording).length > 0);
});

test('wording with numbers, money or unknown placeholders is rejected', () => {
  const errors = validateVoice({
    intents: {
      sales: { questions: { today: ['sales today?'] }, answers: { some: ['You sold ₦{sales}', 'About {sales}, up 5%', 'Sold {sales} to {customer}'] } },
      profit: { answers: { maybe: ['x'], same: ['{profit} {period}'] } },
      product_stock: { questions: ['how many left?'] },
      restock: { answers: { urgent: ['{product} {period}'] } },
      nonsense: {},
    },
  });
  assert.ok(errors.some((e) => e.includes('answers.some[0]') && e.includes('money')));
  assert.ok(errors.some((e) => e.includes('answers.some[1]') && e.includes('number')));
  assert.ok(errors.some((e) => e.includes('{customer}')));
  assert.ok(errors.some((e) => e.includes('profit.answers.maybe')));
  assert.ok(errors.some((e) => e.includes('nonsense')));
  assert.ok(errors.some((e) => e.includes('product_stock.questions[0]') && e.includes('{product}')));
  assert.ok(errors.some((e) => e.includes('restock.answers.urgent[0]') && e.includes('{period}')));
  assert.ok(!errors.some((e) => e.includes('profit.answers.same')));
});

test('builds examples for every question type, as owner and as staff', () => {
  const { examples } = built;
  assert.ok(examples.length >= intents.length * 2 * 4 - 1);
  for (const i of intents) {
    assert.ok(examples.some((e) => e.intent === i.id && e.role === 'owner'), `${i.id} owner`);
    assert.ok(examples.some((e) => e.intent === i.id && e.role === 'staff'), `${i.id} staff`);
  }
  for (const e of examples) {
    assert.equal(e.messages[0].role, 'system');
    assert.match(e.messages[1].content, /^TEST ask /);
    assert.ok(e.messages[2].tool_calls.length >= 1);
    assert.ok(!/\{[a-z_]+\}/.test(e.messages.at(-1).content), `unfilled placeholder in ${e.id}`);
    if (e.intent === 'profit') assert.match(e.messages.at(-1).content, /TEST-(today|week|month)/);
  }
  assert.ok(examples.some((e) => e.split === 'eval') && examples.some((e) => e.split === 'train'));
});

test('owners get real figures; staff are refused restricted ones', () => {
  const { examples } = built;
  const ownerProfit = examples.filter((e) => e.intent === 'profit' && e.role === 'owner');
  assert.ok(ownerProfit.every((e) => e.variant !== 'not_allowed'));
  assert.ok(ownerProfit.some((e) => moneyIn(e.messages.at(-1).content).length > 0));
  for (const id of ['profit', 'expenses', 'best_seller', 'most_profitable', 'restock', 'taken_out', 'product_margin', 'best_day']) {
    for (const e of examples.filter((x) => x.intent === id && x.role === 'staff' && x.variant !== 'not_found')) {
      assert.equal(e.variant, 'not_allowed', `${e.id} should be refused, got ${e.variant}`);
    }
  }
  // The database itself hides buying costs from staff, not just the answer.
  for (const e of examples.filter((x) => x.role === 'staff' && x.intent.startsWith('product_'))) {
    for (const m of e.messages.filter((x) => x.role === 'tool')) {
      for (const p of JSON.parse(m.content)) assert.equal(p.buying_cost, 'not_allowed');
    }
  }
});

test('every figure in every answer is copied from a tool result; no leaks', () => {
  const report = scoreAll(built.examples, referencePredictions(built.examples));
  assert.equal(report.tool_accuracy, 1);
  assert.equal(report.answers_with_invented_figures, 0);
  assert.equal(report.leaks, 0);
});

test('the same seeds give the same conversations', async () => {
  const again = await buildExamples({ db: await freshDb(), seeds: [2], voice: testVoice(), now: NOW });
  const first = built.examples.filter((e) => e.seed === 2);
  assert.deepEqual(again.examples.map((e) => e.messages.slice(1)), first.map((e) => e.messages.slice(1)));
});

test('the scorer catches wrong tools, invented figures and leaks', () => {
  const owner = built.examples.find((e) => e.intent === 'profit' && e.role === 'owner' && e.variant !== 'nothing_yet');
  const staff = built.examples.find((e) => e.intent === 'profit' && e.role === 'staff');
  const [ok] = referencePredictions([owner]);
  const report = scoreAll([owner, staff], [
    { ...ok, answer: `${ok.answer} and ₦987,654,321 more` },
    { id: staff.id, tool_calls: [{ name: 'get_summary', arguments: { period: 'year' } }], answer: 'Profit was ₦5,000' },
  ]);
  assert.equal(report.answers_with_invented_figures, 2);
  assert.equal(report.leaks, 1);
  assert.equal(report.tool_accuracy, 0.5);
});

test('the wording form offers exactly the question types, cases and figures the kit uses', () => {
  const html = readFileSync(new URL('../voice/wording-form.html', import.meta.url), 'utf8');
  const code = html.slice(html.indexOf('const FIG = '), html.indexOf('const PERIODS = '));
  const { FIG, INTENTS } = new Function(`${code}; return { FIG, INTENTS };`)();
  assert.deepEqual(INTENTS.map((i) => i.id).sort(), intents.map((i) => i.id).sort());
  for (const form of INTENTS) {
    const kit = intents.find((i) => i.id === form.id);
    assert.deepEqual(form.slots, kit.slots, form.id);
    assert.equal(form.stage, kit.stage, form.id);
    assert.deepEqual(form.cases.map((c) => c[0]).sort(), Object.keys(kit.variants).sort(), form.id);
    for (const [key, , , figs] of form.cases) {
      assert.deepEqual([...figs].sort(), [...placeholders(kit.variants[key])].sort(), `${form.id}.${key}`);
      for (const f of figs) assert.ok(FIG[f], `no label for {${f}}`);
    }
  }
});

test('wording saved from the form merges into voice.json, blanks dropped', async () => {
  const { mergeWording } = await import('../voice/import.mjs');
  const voice = JSON.parse(readFileSync(new URL('../voice/voice.json', import.meta.url), 'utf8'));
  const merged = mergeWording(voice, {
    profit: { questions: { today: ['  TEST q ', ''], week: [] }, answers: { up: ['TEST {profit} {period}', ' '] } },
    who_owes: { questions: ['TEST who'], answers: {} },
    nonsense: { questions: ['x'] },
  }, { today: 'TEST-t', week: '', month: 'TEST-m' });
  assert.deepEqual(merged.intents.profit.questions.today, ['TEST q']);
  assert.deepEqual(merged.intents.profit.answers.up, ['TEST {profit} {period}']);
  assert.deepEqual(merged.intents.who_owes.questions, ['TEST who']);
  assert.equal(merged.periods.today, 'TEST-t');
  assert.equal(merged.intents.nonsense, undefined);
  assert.deepEqual(validateVoice(merged), []);
  assert.ok(merged.intents.profit._about, 'descriptions kept');
});

test('money figures are read without the punctuation after them', () => {
  assert.deepEqual(moneyIn('Sales ₦18,000, expenses ₦2,000. Loss −£1.50; R5'), ['₦18,000', '₦2,000', '−£1.50', 'R5']);
});
