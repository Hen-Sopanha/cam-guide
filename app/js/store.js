// This phone's own storage (IndexedDB). Without an account it holds the photos.
// With one, it holds photos until they are uploaded, and after that only small previews.
// If storage is blocked (some private modes), everything stays in memory until the page closes.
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
    tx.oncomplete = () => ok(req?.result); tx.onerror = tx.onabort = () => no(tx.error);
  });
}
// Reads a photo and writes back what fn returns, in one step, so an edit and an upload can never undo each other.
// fn gets undefined for a new photo and may return undefined to leave things alone.
// Returns { shot, kept }. kept is false when the photo could only be held in memory.
export async function update(id, fn) {
  let shot;
  if (!memory.has(id)) {
    try { await run('readwrite', s => { const r = s.get(id); r.onsuccess = () => { shot = fn(r.result); if (shot) s.put(shot); }; }); return { shot, kept: true }; }
    catch { /* fall back to memory */ }
  }
  shot = fn(memory.get(id)); if (shot) memory.set(id, shot);
  return { shot, kept: false };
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
