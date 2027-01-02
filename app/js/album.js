// The photo library the app uses. Saves on the phone first, then moves photos into the account when signed in.
// Record fields: owner = account id (none for photos that live only on this phone), dirty = has changes to upload,
// uploaded = the original is in the account, so this phone keeps just the preview.
import * as local from './store.js';
import * as cloud from './cloud.js';

let seen = null, checks = 0, changed = () => {}, running = null, again = false, timer, problem = null;
export const onChange = fn => { changed = fn; };
export const { enabled, user } = cloud;
const mine = s => s.owner === cloud.user()?.id;
cloud.whenSignedOut(() => changed());

export async function all() { return (await local.all()).filter(s => !s.owner || mine(s)); }

export async function put(shot) {
  const r = await local.update(shot.id, old => {
    const s = { ...shot, owner: old ? old.owner : cloud.user()?.id, uploaded: old ? old.uploaded : false, updated: Date.now() };
    s.dirty = !!s.owner; if (s.uploaded) delete s.blob;
    return s;
  });
  soon(); return r.kept;
}

// The original photo: from this phone if it is still here, otherwise from the account.
export async function original(shot) { return shot.blob || cloud.download(shot.id, 'full'); }

export async function remove(shots) {
  const ids = new Set(shots.map(s => s.id)), now = (await local.all()).filter(s => ids.has(s.id));
  for (const s of now.filter(x => !x.uploaded)) await local.remove(s.id);
  const up = now.filter(x => x.uploaded).map(s => s.id);
  for (let i = 0; i < up.length; i += 50) { // in groups, so a lost connection never leaves a half-deleted photo behind here
    const part = up.slice(i, i + 50); await cloud.remove(...part);
    for (const id of part) await local.remove(id);
  }
}

/* ---------- account ---------- */
export async function signIn(email, password) { await cloud.signIn(email, password); problem = null; }
export const unowned = async () => (await local.all()).filter(s => !s.owner);
export async function moveIn() {
  const owner = cloud.user().id;
  for (const s of await unowned()) await local.update(s.id, o => o && { ...o, owner, dirty: true, updated: o.updated || Date.now() });
}
export async function waiting() { return (await local.all()).filter(s => s.owner && s.dirty && (!cloud.user() || mine(s))).length; }
export async function signOut() {
  const gone = (await local.all()).filter(mine);
  await cloud.signOut();
  for (const s of gone) await local.remove(s.id); // nothing from the account stays behind on this phone
  problem = null;
}
export async function status() {
  const n = await waiting();
  if (problem && n) return { offline: 'No internet. ', full: 'Your account storage is full. ', server: 'The account did not respond. ' }[problem] + `${n} ${n === 1 ? 'photo is' : 'photos are'} waiting on this phone.`;
  if (problem) return 'Could not reach your account. Showing what this phone has.';
  return running ? 'Syncing' : 'All photos are in your account.';
}

/* ---------- syncing ---------- */
const soon = () => { clearTimeout(timer); timer = setTimeout(sync, 1500); };
export function sync() {
  if (!cloud.user()) return Promise.resolve();
  if (running) { again = true; return running; }
  running = work().then(() => { problem = null; }, e => { problem = ['offline', 'full'].includes(e.kind) ? e.kind : 'server'; console.warn(e); })
    .finally(() => { running = null; changed(); if (again) { again = false; soon(); } });
  changed(); return running;
}
async function work() {
  const me = cloud.user().id, still = () => cloud.user()?.id === me;
  // 1. Upload what is new or edited here.
  for (const s of (await local.all()).filter(x => x.owner === me && x.dirty).reverse()) {
    if (!still()) return;
    if (!s.uploaded) await cloud.upload(s.id, 'full', s.blob);
    await cloud.upload(s.id, 'thumb', s.thumb);
    await cloud.saveRow(s);
    if (!still()) return;
    const { shot } = await local.update(s.id, now => {
      if (!now) return;
      const { blob, ...rest } = now; return { ...rest, uploaded: true, dirty: now.updated !== s.updated };
    });
    if (!shot) await cloud.remove(s.id); else if (shot.dirty) again = true; // deleted, or edited again, while uploading
    changed();
  }
  // 2. Fetch what the other phone added, edited or deleted.
  const before = (await local.all()).filter(x => x.owner === me), list = await cloud.rows(), known = new Map(before.map(s => [s.id, s]));
  for (const r of list) {
    const have = known.get(r.id);
    if (have && (have.dirty || have.updated === r.updated)) continue;
    const thumb = await cloud.download(r.id, 'thumb', r.updated).catch(e => { if (e.kind === 'offline') throw e; return null; });
    if (!still()) return; if (!thumb) continue;
    await local.update(r.id, now => now?.dirty ? undefined : { ...r, owner: me, thumb, uploaded: true, dirty: false });
    changed();
  }
  seen = cloud.mark(list.length, Math.max(0, ...list.map(r => r.updated)));
  const there = new Set(list.map(r => r.id));
  for (const s of before) if (s.uploaded && !there.has(s.id) && still()) await local.remove(s.id);
}
// Called every 10 seconds while the library is open. Fetches the full list only when something changed,
// and once a minute anyway, in case a phone with a wrong clock made the change.
export async function check() {
  if (!cloud.user() || running) return;
  try { if (++checks % 6 === 0 || await waiting() || await cloud.peek() !== seen || !seen) await sync(); } catch { /* no internet: try again next time */ }
}
addEventListener('online', sync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
