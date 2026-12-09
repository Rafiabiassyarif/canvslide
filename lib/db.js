// Penyimpanan JSON sederhana: cache di memori, tulis berurutan + atomic (tmp lalu rename).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
await fs.mkdir(DATA_DIR, { recursive: true });

export function jsonFile(name, init) {
  const file = path.join(DATA_DIR, name);
  let data;
  let chain = Promise.resolve();

  async function load() {
    if (data === undefined) {
      try {
        data = JSON.parse(await fs.readFile(file, 'utf8'));
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
        data = structuredClone(init);
      }
    }
    return data;
  }

  return {
    read: load,
    // fn boleh mengubah data; hasilnya dikembalikan setelah file tersimpan.
    update(fn) {
      const run = chain.then(async () => {
        const d = await load();
        const result = await fn(d);
        const tmp = file + '.tmp';
        await fs.writeFile(tmp, JSON.stringify(d, null, 2));
        await fs.rename(tmp, file);
        return result;
      });
      chain = run.catch(() => {});
      return run;
    },
  };
}
