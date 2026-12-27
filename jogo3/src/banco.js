// Guarda os mods baixados e as dublagens prontas no próprio navegador (IndexedDB).
let dbp;
const open = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('dublai', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('packs', { keyPath: 'key' });
    r.result.createObjectStore('arquivos');
    r.result.createObjectStore('dublagens', { keyPath: 'id' });
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(stores, mode), req = fn(t);
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error || new Error('Sem espaço no navegador'));
  });
}
export const packs = {
  list: () => tx(['packs'], 'readonly', (t) => t.objectStore('packs').getAll()).then((l) => l.sort((a, b) => b.addedAt - a.addedAt)),
  get: (key) => tx(['packs'], 'readonly', (t) => t.objectStore('packs').get(key)),
  file: (key) => tx(['arquivos'], 'readonly', (t) => t.objectStore('arquivos').get(key)),
  save: (meta, blob) => tx(['packs', 'arquivos'], 'readwrite', (t) => { t.objectStore('packs').put(meta); t.objectStore('arquivos').put(blob, meta.key); }),
  remove: (key) => tx(['packs', 'arquivos'], 'readwrite', (t) => { t.objectStore('packs').delete(key); t.objectStore('arquivos').delete(key); }),
};
export const dubs = {
  list: () => tx(['dublagens'], 'readonly', (t) => t.objectStore('dublagens').getAll()).then((l) => l.sort((a, b) => b.date - a.date)),
  get: (id) => tx(['dublagens'], 'readonly', (t) => t.objectStore('dublagens').get(id)),
  save: (d) => tx(['dublagens'], 'readwrite', (t) => t.objectStore('dublagens').put(d)),
  remove: (id) => tx(['dublagens'], 'readwrite', (t) => t.objectStore('dublagens').delete(id)),
};
