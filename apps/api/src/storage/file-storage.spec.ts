import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalFileStorage } from './file-storage.js';

const SCHOOL = '11111111-1111-4111-8111-111111111111';
const FILE = '22222222-2222-4222-8222-222222222222';

describe('LocalFileStorage', () => {
  it('stores, reads and deletes a file', async () => {
    const storage = new LocalFileStorage(
      await mkdtemp(join(tmpdir(), 'storage-')),
    );
    const key = `schools/${SCHOOL}/${FILE}`;
    await storage.put(key, Buffer.from('hello'));
    expect((await storage.get(key)).toString()).toBe('hello');
    await storage.delete(key);
    await expect(storage.get(key)).rejects.toThrow();
  });

  it('refuses keys that could leave the storage folder', async () => {
    const storage = new LocalFileStorage(tmpdir());
    for (const key of ['../etc/passwd', `schools/${SCHOOL}/../../x`, 'a/b']) {
      await expect(storage.put(key, Buffer.from('x'))).rejects.toThrow(
        /Invalid storage key/,
      );
    }
  });
});
