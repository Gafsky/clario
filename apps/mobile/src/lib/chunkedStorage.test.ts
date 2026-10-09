/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createChunkedStorage, CHUNK_CODE_POINTS, type KeyValueBackend } from './chunkedStorage.ts';

function memoryBackend(limitBytes = 2048) {
  const data = new Map<string, string>();
  const backend: KeyValueBackend = {
    async getItem(k) {
      return data.get(k) ?? null;
    },
    async setItem(k, v) {
      if (Buffer.byteLength(v, 'utf8') > limitBytes) throw new Error(`value too large for ${k}`);
      if (/[\uD800-\uDFFF]/.test(v) && !/[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(v)) throw new Error('split surrogate');
      data.set(k, v);
    },
    async removeItem(k) {
      data.delete(k);
    },
  };
  return { data, backend };
}

test('small values are stored as-is', async () => {
  const { data, backend } = memoryBackend();
  const store = createChunkedStorage(backend);
  await store.setItem('session', '{"a":1}');
  assert.equal(await store.getItem('session'), '{"a":1}');
  assert.equal(data.size, 1);
});

test('large values round-trip without exceeding the per-item limit', async () => {
  const { backend } = memoryBackend();
  const store = createChunkedStorage(backend);
  const big = JSON.stringify({ token: 'x'.repeat(5000), name: 'Adéọlá 🙂 Ọ̀ṣun' + '🙂'.repeat(900) });
  await store.setItem('session', big);
  assert.equal(await store.getItem('session'), big);
});

test('replacing a long value with a short one removes old pieces', async () => {
  const { data, backend } = memoryBackend();
  const store = createChunkedStorage(backend);
  await store.setItem('session', 'y'.repeat(CHUNK_CODE_POINTS * 3 + 1));
  assert.equal(data.size, 5);
  await store.setItem('session', 'short');
  assert.deepEqual([...data.keys()], ['session']);
});

test('removing deletes every piece', async () => {
  const { data, backend } = memoryBackend();
  const store = createChunkedStorage(backend);
  await store.setItem('session', 'z'.repeat(CHUNK_CODE_POINTS * 2 + 5));
  await store.removeItem('session');
  assert.equal(data.size, 0);
  assert.equal(await store.getItem('session'), null);
});

test('a damaged value reads as absent rather than as garbage', async () => {
  const { data, backend } = memoryBackend();
  const store = createChunkedStorage(backend);
  await store.setItem('session', 'q'.repeat(CHUNK_CODE_POINTS * 2 + 5));
  data.delete('session.1');
  assert.equal(await store.getItem('session'), null);
});
