/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanAnswer, parseToolCalls, systemMessage, DEFAULT_SYSTEM_PROMPT } from './prompt.ts';

test('reads tool calls in Qwen’s XML style, with numbers kept as numbers', () => {
  const text = '<tool_call>\n<function=get_top_products>\n<parameter=period>\nweek\n</parameter>\n<parameter=by>\nprofit\n</parameter>\n<parameter=limit>\n3\n</parameter>\n</function>\n</tool_call>';
  assert.deepEqual(parseToolCalls(text), [{ name: 'get_top_products', arguments: { period: 'week', by: 'profit', limit: 3 } }]);
});

test('reads tool calls in JSON style, and several in one reply', () => {
  const text = '<tool_call>{"name":"get_summary","arguments":{"period":"today"}}</tool_call>\n<tool_call>{"name":"find_product","arguments":"{\\"name\\":\\"rice\\"}"}</tool_call>';
  assert.deepEqual(parseToolCalls(text), [
    { name: 'get_summary', arguments: { period: 'today' } },
    { name: 'find_product', arguments: { name: 'rice' } },
  ]);
});

test('a garbled call is kept as unusable rather than guessed', () => {
  assert.deepEqual(parseToolCalls('<tool_call>{oops</tool_call>'), [{ name: null, arguments: {} }]);
  assert.deepEqual(parseToolCalls('Just an answer.'), []);
});

test('answers are shown without thinking blocks or end markers', () => {
  assert.equal(cleanAnswer('<think>\n\n</think>\n\nYou made ₦4,000 today.<|im_end|>'), 'You made ₦4,000 today.');
});

test('the instructions name the day, currency and role exactly as in training', () => {
  assert.equal(
    systemMessage(DEFAULT_SYSTEM_PROMPT, '2026-10-15', 'NGN', 'staff'),
    `${DEFAULT_SYSTEM_PROMPT}\nToday is 2026-10-15. Currency: NGN. The person asking is the staff.`,
  );
});
