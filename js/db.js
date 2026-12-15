// Speicher auf dem Handy (IndexedDB). Alles bleibt lokal.
const DB_NAME = 'arbeitsbericht';
const STORES = ['settings', 'materials', 'templates', 'reports'];
let dbPromise = null;

export function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        for (const s of STORES) {
          if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function tx(store, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => resolve(r?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const get = (store, id) => tx(store, 'readonly', (s) => s.get(id));
export const put = (store, obj) => tx(store, 'readwrite', (s) => s.put(obj));
export const del = (store, id) => tx(store, 'readwrite', (s) => s.delete(id));
export const all = (store) => tx(store, 'readonly', (s) => s.getAll());

export async function clearAll() {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const t = db.transaction(STORES, 'readwrite');
    for (const s of STORES) t.objectStore(s).clear();
    t.oncomplete = resolve;
    t.onerror = () => reject(t.error);
  });
}

/** Ersetzt alle Daten auf einmal (für Sicherung einspielen). */
export async function replaceAll(data) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const t = db.transaction(STORES, 'readwrite');
    for (const s of STORES) {
      const os = t.objectStore(s);
      os.clear();
      for (const obj of data[s] || []) os.put(obj);
    }
    t.oncomplete = resolve;
    t.onerror = () => reject(t.error);
  });
}

export async function dumpAll() {
  const out = {};
  for (const s of STORES) out[s] = await all(s);
  return out;
}

// ---- Bequeme Helfer für die Bildschirme ----
import { seed } from './seed.js';

export async function ensureSeed() {
  if (await get('settings', 'settings')) return;
  const s = seed();
  for (const m of s.materials) await put('materials', m);
  for (const t of s.templates) await put('templates', t);
  await put('settings', s.settings);
}

export async function getSettings() {
  return (await get('settings', 'settings')) || seed().settings;
}

export const saveSettings = (s) => put('settings', { ...s, id: 'settings' });

export async function materialsById() {
  return Object.fromEntries((await all('materials')).map((m) => [m.id, m]));
}
