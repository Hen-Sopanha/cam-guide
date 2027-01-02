// Talks to Supabase: signing in, the list of photos, and the photo files.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const base = SUPABASE_URL.trim().replace(/\/(rest\/v1\/?)?$/, ''), key = SUPABASE_KEY.trim(), SAVED = 'cam-guide-session';
export const enabled = !!(base && key);
let session = null, refreshing = null, onSignedOut = () => {};
try { session = enabled ? JSON.parse(localStorage.getItem(SAVED)) : null; } catch { /* private mode */ }

const keep = s => { session = s; try { s ? localStorage.setItem(SAVED, JSON.stringify(s)) : localStorage.removeItem(SAVED); } catch { /* signed in until the page closes */ } };
export const user = () => session && { id: session.id, email: session.email };
export const whenSignedOut = fn => { onSignedOut = fn; };
const fail = (kind, status) => Object.assign(new Error(kind), { kind, status });

async function send(path, options) {
  try { return await fetch(base + path, { cache: 'no-store', ...options, headers: { apikey: key, ...options.headers } }); }
  catch { throw fail('offline'); }
}
async function token(grant, body) {
  const r = await send(`/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw fail(r.status === 429 ? 'busy' : r.status < 500 ? 'refused' : 'server', r.status);
  const d = await r.json();
  keep({ access: d.access_token, refresh: d.refresh_token, until: Date.now() + d.expires_in * 1000, id: d.user.id, email: d.user.email });
}
export const signIn = (email, password) => token('password', { email, password });
export async function signOut() {
  const s = session; keep(null);
  if (s) await send('/auth/v1/logout?scope=local', { method: 'POST', headers: { Authorization: `Bearer ${s.access}` } }).catch(() => {});
}
// One refresh at a time: each refresh key only works once.
const refresh = () => refreshing ||= token('refresh_token', { refresh_token: session.refresh })
  .catch(e => { if (e.kind === 'refused') { keep(null); onSignedOut(); } throw e; }).finally(() => { refreshing = null; });

async function call(path, options = {}, again = true) {
  if (!session) throw fail('refused');
  if (session.until < Date.now() + 60000) await refresh();
  const used = session.access, r = await send(path, { ...options, headers: { ...options.headers, Authorization: `Bearer ${used}` } });
  if (r.ok) return r;
  if (r.status === 401 && again) { if (session?.access === used) await refresh(); return call(path, options, false); }
  const text = await r.text().catch(() => '');
  throw fail(/quota|exceeded.*(limit|size)|too large/i.test(text) ? 'full' : 'server', r.status);
}

const file = (id, kind) => `${session.id}/${id}${kind === 'thumb' ? '-thumb' : ''}.jpg`;
export const upload = (id, kind, blob) => call(`/storage/v1/object/photos/${file(id, kind)}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' }, body: blob });
export const download = async (id, kind, version = 0) => (await call(`/storage/v1/object/authenticated/photos/${file(id, kind)}?v=${version}`)).blob();
export const saveRow = ({ id, edit, mode, updated }) => call('/rest/v1/shots?on_conflict=owner,id', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ owner: session.id, id, edit, mode, updated }) });
export async function rows() {
  const out = [];
  for (let n = 0; ; n += 500) {
    const page = await (await call(`/rest/v1/shots?select=id,edit,mode,updated&order=id.desc&limit=500&offset=${n}`)).json();
    out.push(...page); if (page.length < 500) return out;
  }
}
// A tiny "has anything changed?" check: how many photos there are, and when the newest change was made.
// Returns null when the count cannot be read, so the caller fetches the full list instead.
export const mark = (count, newest) => `${count}/${newest || 0}`;
export async function peek() {
  const r = await call('/rest/v1/shots?select=updated&order=updated.desc&limit=1', { headers: { Prefer: 'count=exact' } });
  const count = r.headers.get('content-range')?.split('/')[1], [top] = await r.json();
  return /^\d+$/.test(count || '') ? mark(count, top?.updated) : null;
}
export async function remove(...ids) {
  await call('/storage/v1/object/photos', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: ids.flatMap(id => [file(id), file(id, 'thumb')]) }) });
  await call(`/rest/v1/shots?id=in.(${ids.join()})`, { method: 'DELETE' });
}
