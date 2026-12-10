import { createChunkedStorage, type KeyValueBackend } from './chunked-storage';

function memoryBackend() {
  const map = new Map<string, string>();
  const backend: KeyValueBackend = {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      if (v.length > 10) throw new Error('value too large for backend');
      map.set(k, v);
    },
    deleteItem: async (k) => {
      map.delete(k);
    },
  };
  return { map, backend };
}

describe('createChunkedStorage', () => {
  it('round-trips a value larger than one chunk', async () => {
    const { backend } = memoryBackend();
    const storage = createChunkedStorage(backend, 10);
    const value = 'x'.repeat(25) + 'Đ';
    await storage.setItem('sb-auth', value);
    expect(await storage.getItem('sb-auth')).toBe(value);
  });

  it('removes stale chunks when a shorter value replaces a longer one', async () => {
    const { map, backend } = memoryBackend();
    const storage = createChunkedStorage(backend, 10);
    await storage.setItem('k', 'a'.repeat(30));
    await storage.setItem('k', 'short');
    expect(await storage.getItem('k')).toBe('short');
    expect([...map.keys()].sort()).toEqual(['k.0', 'k.n']);
  });

  it('returns null for a missing key or a partially written value', async () => {
    const { map, backend } = memoryBackend();
    const storage = createChunkedStorage(backend, 10);
    expect(await storage.getItem('none')).toBeNull();
    await storage.setItem('k', 'b'.repeat(15));
    map.delete('k.1');
    expect(await storage.getItem('k')).toBeNull();
  });

  it('removeItem deletes every chunk', async () => {
    const { map, backend } = memoryBackend();
    const storage = createChunkedStorage(backend, 10);
    await storage.setItem('k', 'c'.repeat(21));
    await storage.removeItem('k');
    expect(map.size).toBe(0);
  });
});
