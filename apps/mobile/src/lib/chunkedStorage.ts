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
const HEAD_PREFIX = '\u0000clario-chunks:';

export function createChunkedStorage(backend: KeyValueBackend): KeyValueBackend {
  async function chunkCount(key: string): Promise<number | null> {
    const head = await backend.getItem(key);
    if (head == null || !head.startsWith(HEAD_PREFIX)) return null;
    return Number(head.slice(HEAD_PREFIX.length));
  }

  async function removeItem(key: string) {
    const count = await chunkCount(key);
    await backend.removeItem(key);
    if (count) await Promise.all(Array.from({ length: count }, (_, i) => backend.removeItem(`${key}.${i}`)));
  }

  return {
    async getItem(key) {
      const head = await backend.getItem(key);
      if (head == null || !head.startsWith(HEAD_PREFIX)) return head;
      const count = Number(head.slice(HEAD_PREFIX.length));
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
