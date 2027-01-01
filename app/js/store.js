// The roll: photos kept in this browser with IndexedDB. Nothing is uploaded.
// If storage is blocked (some private modes), photos stay in memory until the page closes.
const memory = new Map();
let dbPromise;
const open = () => dbPromise ||= new Promise((ok, no) => {
  const r = indexedDB.open('cam-guide', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('shots', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction('shots', mode), req = fn(tx.objectStore('shots'));
    tx.oncomplete = () => ok(req.result); tx.onerror = tx.onabort = () => no(tx.error);
  });
}
// Returns false when the photo could only be kept in memory.
export async function put(shot) {
  try { await run('readwrite', s => s.put(shot)); memory.delete(shot.id); return true; }
  catch { memory.set(shot.id, shot); return false; }
}
export async function all() {
  let list = [];
  try { list = await run('readonly', s => s.getAll()); } catch { /* memory only */ }
  return [...list.filter(s => !memory.has(s.id)), ...memory.values()].sort((a, b) => b.id - a.id);
}
export async function remove(id) {
  memory.delete(id);
  try { await run('readwrite', s => s.delete(id)); } catch { /* memory only */ }
}
