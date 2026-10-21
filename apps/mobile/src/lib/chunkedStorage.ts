// Stores values of any length in a key-value store that only accepts small
// values (the phone's secure storage holds about 2 KB per item). Long values
// are split into numbered pieces; the head entry is written last, so a write
// interrupted halfway is never read back as a complete value.

export type KeyValueBackend = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

// 500 code points is at most 2,000 bytes of UTF-8, under the 2,048-byte limit.
export const CHUNK_CODE_POINTS = 500;
// Plain printable text: Android's secure storage cuts a value off at a NUL
// character, which broke sign-in there. Stored values are JSON (they start with
// "{"), so this marker can't be mistaken for one.
const HEAD_PREFIX = 'clario-chunks:v1:';
// Written by earlier versions (still on some iPhones); read, never written.
const LEGACY_HEAD_PREFIX = '\u0000clario-chunks:';

function chunkCountOf(head: string | null): number | null {
  if (head == null) return null;
  for (const prefix of [HEAD_PREFIX, LEGACY_HEAD_PREFIX]) {
    if (head.startsWith(prefix)) return Number(head.slice(prefix.length));
  }
  return null;
}

export function createChunkedStorage(backend: KeyValueBackend): KeyValueBackend {
  async function chunkCount(key: string): Promise<number | null> {
    return chunkCountOf(await backend.getItem(key));
  }

  async function removeItem(key: string) {
    const count = await chunkCount(key);
    await backend.removeItem(key);
    if (count) await Promise.all(Array.from({ length: count }, (_, i) => backend.removeItem(`${key}.${i}`)));
  }

  return {
    async getItem(key) {
      const head = await backend.getItem(key);
      const count = chunkCountOf(head);
      if (count == null) return head;
      const parts = await Promise.all(Array.from({ length: count }, (_, i) => backend.getItem(`${key}.${i}`)));
      // A missing piece means the stored value is damaged: treat it as absent.
      return parts.some((p) => p == null) ? null : parts.join('');
    },

    async setItem(key, value) {
      await removeItem(key);
      // Split on code points so emoji and non-Latin names are never cut in half.
      const codePoints = Array.from(value);
      if (codePoints.length <= CHUNK_CODE_POINTS) {
        await backend.setItem(key, value);
        return;
      }
      const chunks: string[] = [];
      for (let i = 0; i < codePoints.length; i += CHUNK_CODE_POINTS) {
        chunks.push(codePoints.slice(i, i + CHUNK_CODE_POINTS).join(''));
      }
      await Promise.all(chunks.map((chunk, i) => backend.setItem(`${key}.${i}`, chunk)));
      await backend.setItem(key, HEAD_PREFIX + chunks.length);
    },

    removeItem,
  };
}
