import { guidesFor, guideSVG, SIZES } from './guides.js';
import { attitude, advise, aimPoint, brighten, meterLight } from './level.js';
import { FILMS, film, mix, Renderer } from './looks.js';
import { coverCrop } from './geometry.js';
import { Camera, cameraHelp, EV } from './camera.js';
import { Editor, freshEdit, decode, ADJUST } from './editor.js';
import { gestures } from './gestures.js';
import * as album from './album.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const remember = (k, v) => { try { localStorage.setItem('cam-guide-' + k, v); } catch { /* private mode */ } };
const recall = k => { try { return localStorage.getItem('cam-guide-' + k); } catch { return null; } };

const cam = new Camera($('#video')); cam.front = recall('front') === '1';
const recallJSON = k => { try { return JSON.parse(recall(k)) || {}; } catch { return {}; } };
// Settings kept on this phone between visits: every adjustment, film, subject, last guide per subject, timer, zoom, front or back camera.
const saved = Object.fromEntries(ADJUST.map(([k]) => [k, +recallJSON('adjust')[k]]).filter(([, v]) => v >= -1 && v <= 1 && v));
const savedGuides = recallJSON('guides');

const state = { mode: 'food', guide: null, film: film(recall('film')).id, dock: null, param: 'light', pre: { ...saved }, zoom: [1, 1.5, 2].find(z => z === +recall('zoom')) || 1, timer: [0, 3, 10].find(t => t === +recall('timer')) || 0, att: null, light: null, view: 'camera', on: false, art: { x: 0, y: 0, s: 1, flip: false }, busy: false };
let live, current = null, saveTimer, toastTimer;

const toast = t => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3200); };

/* ---------- guides and film ---------- */
function setMode(mode) {
  state.mode = mode; document.body.dataset.mode = mode; remember('mode', mode);
  $$('[data-set-mode]').forEach(b => { const on = b.dataset.setMode === mode; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
  setGuide(guidesFor(mode).find(g => g.id === savedGuides[mode] && g.id !== 'ghost') || guidesFor(mode)[1]); $('#drawer-body .strip')?.scrollTo(0, 0);
}
function setGuide(g) {
  state.guide = g; state.art = { x: 0, y: 0, s: 1, flip: false };
  $('#guide').innerHTML = ['ghost', 'none'].includes(g.id) ? '' : guideSVG(g);
  $('#start-art').innerHTML = guideSVG(g);
  $('#ghost').hidden = g.id !== 'ghost' || !$('#ghost').src;
  placeGuide(); layout(); drawDock(); updateAdvice();
}
function pickGuide(g) { savedGuides[state.mode] = g.id; remember('guides', JSON.stringify(savedGuides)); setGuide(g); }
function placeGuide() {
  const { x, y, s, flip } = state.art, t = `translate(${x}px,${y}px) scale(${flip ? -s : s},${s})`;
  $('#guide').style.transform = t; $('#ghost').style.transform = t; $('#guide').classList.toggle('mirrored', flip);
}
function setFilm(id) { state.film = id; remember('film', id); drawDock(); }
const can = f => `<span class="can" style="--c:${f.label}"></span>`;

/* ---------- the dock: tools, or one open drawer ---------- */
function openDock(name) { state.dock = state.dock === name ? null : name; $('#drawer-body').replaceChildren(); drawDock(); }
function drawDock() {
  const d = state.dock, body = $('#drawer-body');
  $('#tools').hidden = !!d; $('#drawer').hidden = !d;
  $('#film-now').innerHTML = can(film(state.film));
  $('#film-now').setAttribute('aria-expanded', d === 'film'); $('#p-guide').setAttribute('aria-expanded', d === 'guides');
  drawPills();
  if (!d) return;
  if (d === 'adjust') return drawAdjust(body);
  const keep = body.querySelector('.strip')?.scrollLeft;
  const items = d === 'guides'
    ? guidesFor(state.mode).map(g => ({ name: g.name, on: g === state.guide, pic: guideSVG(g, { thumb: true }), pick: () => g.id === 'ghost' ? $('#ghost-file').click() : pickGuide(g) }))
    : FILMS.map(f => ({ name: f.name, on: f.id === state.film, pic: can(f), pick: () => setFilm(f.id) }));
  const strip = document.createElement('div'); strip.className = 'strip';
  strip.append(...items.map(i => {
    const b = document.createElement('button'); b.className = 'pick'; b.setAttribute('aria-pressed', i.on);
    b.innerHTML = `<span class="pic">${i.pic}</span>${i.name}`; b.onclick = i.pick; return b;
  }));
  body.replaceChildren(strip);
  if (keep == null) strip.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); else strip.scrollLeft = keep;
}

/* ---------- adjusting before the shot ---------- */
const pct = v => { const n = Math.round(v * 100); return n ? (n > 0 ? '+' : '') + n : ''; };
// The look used for the live view and the saved photo. When the phone sets the exposure itself, the picture must not be brightened twice.
const preLook = () => cam.hasExposure ? { ...state.pre, light: 0 } : { ...state.pre };
// keep = false for a tap on the picture: that suits one scene, so it does not replace the brightness you chose yourself.
function setPre(key, v, keep = true) {
  state.pre[key] = Math.abs(v) < .035 ? 0 : v;
  if (keep) { saved[key] = state.pre[key]; remember('adjust', JSON.stringify(saved)); }
  if (key === 'light' && cam.hasExposure) cam.exposure(state.pre.light);
  drawPills();
}
function drawPills() {
  for (const k of ['warmth', 'light']) {
    const b = $('#p-' + k), v = state.pre[k] || 0;
    b.querySelector('span').textContent = pct(v); b.classList.toggle('on', !!v);
    b.setAttribute('aria-expanded', state.dock === 'adjust' && state.param === k);
  }
  $('#adjust').classList.toggle('changed', Object.values(state.pre).some(Boolean));
  $$('#drawer-body [data-param]').forEach(b => { const v = state.pre[b.dataset.param] || 0; b.querySelector('span').textContent = pct(v); b.setAttribute('aria-pressed', b.dataset.param === state.param); });
  const i = $('#pre-range'); if (i && +i.value !== (state.pre[state.param] || 0) && document.activeElement !== i) i.value = state.pre[state.param] || 0;
}
function drawAdjust(body) {
  if (!body.querySelector('.params')) {
    body.innerHTML = '<div class="params"></div><div class="ruler"><input type="range" id="pre-range" min="-1" max="1" step="0.01"></div>';
    body.firstChild.append(...ADJUST.map(([k, name]) => {
      const b = document.createElement('button'); b.dataset.param = k; b.innerHTML = `${name} <span></span>`;
      b.onclick = () => { state.param === k && state.pre[k] ? setPre(k, 0) : state.param = k; $('#pre-range').blur(); drawDock(); }; return b;
    }), Object.assign(document.createElement('button'), { textContent: 'Reset all', onclick: () => { state.pre = {}; for (const k in saved) delete saved[k]; setPre('light', 0); $('#pre-range').blur(); drawDock(); } }));
    $('#pre-range').oninput = e => setPre(state.param, +e.target.value);
  }
  const [, name] = ADJUST.find(a => a[0] === state.param), i = $('#pre-range');
  // Fade, grain, dark edges and light leak start at nothing, unless the film already adds some.
  i.min = ['light', 'contrast', 'warmth', 'color'].includes(state.param) || film(state.film)[state.param] ? -1 : 0;
  i.value = state.pre[state.param] || 0; i.setAttribute('aria-label', name); drawPills();
  body.querySelector(`[data-param=${state.param}]`).scrollIntoView({ inline: 'center', block: 'nearest' });
}
function openParam(k) { if (state.dock === 'adjust' && state.param === k) return openDock('adjust'); state.param = k; if (state.dock === 'adjust') drawDock(); else openDock('adjust'); }

// Tap a spot: set the brightness so that spot is neither dark nor washed out.
function meterAt(px, py) {
  const r = $('#finder').getBoundingClientRect(), v = cam.video, fx = (px - r.left) / r.width, fy = (py - r.top) / r.height;
  if (!cam.ready || fx < 0 || fx > 1 || fy < 0 || fy > 1) return;
  const [x, y, w, h] = coverCrop(v.videoWidth, v.videoHeight, ratio(), cam.zoom), u = cam.front ? 1 - fx : fx, s = .12;
  const edge = p => Math.max(0, Math.min(1 - s, p - s / 2));
  probe.drawImage(v, (x + edge(u) * w) * v.videoWidth, (y + edge(fy) * h) * v.videoHeight, s * w * v.videoWidth, s * h * v.videoHeight, 0, 0, 12, 12);
  const d = probe.getImageData(0, 0, 12, 12).data; let l = 0;
  for (let i = 0; i < 144; i++) l += d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114;
  setPre('light', meterLight(l / 144, cam.hasExposure ? { now: state.pre.light || 0, ev: EV } : null), false);
  const m = $('#meter'); m.style.left = px - r.left + 'px'; m.style.top = py - r.top + 'px'; m.classList.remove('on'); void m.offsetWidth; m.classList.add('on');
}

function layout() {
  const r = ratio(), box = $('#finder-wrap').getBoundingClientRect(), f = $('#finder');
  const w = Math.min(box.width, box.height * r);
  f.style.width = w + 'px'; f.style.height = w / r + 'px';
}
const ratio = () => { const [w, h] = SIZES[state.guide.ratio]; return w / h; };

/* ---------- live view ---------- */
let lastTime = -1, lastLight = 0;
const probe = Object.assign(document.createElement('canvas'), { width: 24, height: 32 }).getContext('2d', { willReadFrequently: true });
function loop(now) {
  if (!state.on || state.view !== 'camera') { state.looping = false; return; }
  requestAnimationFrame(loop);
  const v = cam.video;
  if (!cam.ready || v.currentTime === lastTime) return;
  lastTime = v.currentTime;
  const box = $('#finder'), dpr = Math.min(devicePixelRatio, 2), w = Math.min(1080, Math.round(box.clientWidth * dpr)), h = Math.round(w / ratio());
  const crop = coverCrop(v.videoWidth, v.videoHeight, ratio(), cam.zoom);
  live.draw(v, w, h, mix(state.film, 1, preLook()), { crop, mirror: cam.front, seed: (now % 1000) / 1000 });
  if (now - lastLight > 500) { lastLight = now; readLight(v, crop); updateAdvice(); }
}
function run() { if (!state.looping) { state.looping = true; lastTime = -1; requestAnimationFrame(loop); } }
function readLight(v, [x, y, w, h]) {
  probe.drawImage(v, x * v.videoWidth, y * v.videoHeight, w * v.videoWidth, h * v.videoHeight, 0, 0, 24, 32);
  const d = probe.getImageData(0, 0, 24, 32).data; let all = 0, mid = 0, edge = 0, nm = 0, ne = 0;
  for (let i = 0; i < 768; i++) {
    const l = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114, cx = i % 24, cy = i / 24 | 0; all += l;
    if (cx > 7 && cx < 16 && cy > 8 && cy < 26) { mid += l; nm++; } else if (cx < 4 || cx > 19 || cy < 5) { edge += l; ne++; }
  }
  state.light = { mean: all / 768, middle: mid / nm, edge: edge / ne };
}

/* ---------- instructions in the viewfinder ---------- */
let wasOk = false, lastSaid = null, lastSay = 0;
function updateAdvice() {
  if (!state.on) return;
  const g = state.guide, front = cam.front, a = advise({ att: state.att, guide: g, light: brighten(state.light, preLook().light), mode: state.mode, front });
  const say = a.text || g.key, now = performance.now();
  // Numbers change many times a second; refresh the text at most four times a second unless the state flips.
  if (say !== lastSaid && (a.ok !== wasOk || now - lastSay > 250)) { $('#advice').textContent = say; $('#advice').hidden = !say; lastSaid = say; lastSay = now; }
  if (a.ok !== wasOk) { wasOk = a.ok; for (const id of ['#finder', '#shutter']) $(id).classList.toggle('ok', a.ok); if (a.ok) navigator.vibrate?.(18); }
  $('#aim').hidden = !state.att;
  if (state.att) { const p = aimPoint(state.att, g, front); $('#aim-mark').style.transform = `translate(${p.x}px,${p.y}px) rotate(${p.turn}deg)`; }
}
function onTilt(e) {
  if (e.beta == null || e.gamma == null) return;
  const n = attitude(e.beta, e.gamma), o = state.att;
  if (o && Math.abs(n.roll - o.roll) < 90) for (const k in n) n[k] = o[k] + (n[k] - o[k]) * .25;
  state.att = n; if (state.view === 'camera') updateAdvice();
}
async function startSensors() {
  if (!window.DeviceOrientationEvent) return; // outlines and tips still work
  // Listen straight away, because some browsers never answer the request. iPhone needs a fresh listener after "Allow".
  const listen = () => { removeEventListener('deviceorientation', onTilt); addEventListener('deviceorientation', onTilt); };
  listen();
  try { if (await DeviceOrientationEvent.requestPermission?.() === 'denied') toast('Angle help is off. Outlines still work.'); else listen(); } catch { /* keep the first listener */ }
}

/* ---------- opening the camera ---------- */
async function openCamera(front = cam.front) {
  $('#open-camera').disabled = true;
  try {
    live ||= new Renderer($('#live'));
    await cam.start(front);
    state.on = true; $('#start').hidden = true; $('#finder-ui').hidden = false; $('#shutter').disabled = false;
    cam.zoom = state.zoom; $('#zoom').textContent = cam.zoom + 'x'; remember('front', cam.front ? 1 : 0); $('#torch').setAttribute('aria-pressed', false); if (cam.hasExposure && state.pre.light) cam.exposure(state.pre.light);
    $('#swap').setAttribute('aria-label', cam.front ? 'Switch to back camera' : 'Switch to front camera');
    run(); updateAdvice();
  } catch (e) {
    console.warn(e);
    state.on = false; $('#start').hidden = false; $('#finder-ui').hidden = true; $('#aim').hidden = true; $('#shutter').disabled = true;
    $('#start-text').textContent = e.message === 'webgl' ? 'This browser cannot draw the live view. Update it, or try Safari or Chrome.' : cameraHelp(e);
  }
  $('#open-camera').disabled = false;
}
$('#open-camera').onclick = () => { startSensors(); openCamera(); }; // both must start inside the tap on iPhone
// Returning visitors who already allowed the camera go straight in. Angle help then starts with their first tap.
navigator.permissions?.query({ name: 'camera' }).then(p => { if (p.state === 'granted' && !state.on) { openCamera(); addEventListener('click', startSensors, { once: true }); } }).catch(() => {});
document.addEventListener('visibilitychange', () => {
  if (!state.on) return;
  if (document.hidden) cam.stop(); else if (state.view === 'camera') openCamera();
});

/* ---------- taking the photo ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms));
async function shoot() {
  if (state.busy) { state.cancel = true; return; }
  if (!cam.ready) return;
  state.busy = true; state.cancel = false;
  try {
    for (let n = state.timer; n > 0 && !state.cancel; n--) { $('#count').textContent = n; await wait(1000); }
    $('#count').textContent = '';
    if (state.cancel || !cam.ready || state.view !== 'camera') return;
    const v = cam.video, [x, y, w, h] = coverCrop(v.videoWidth, v.videoHeight, ratio(), cam.zoom);
    const adjust = preLook();
    const c = document.createElement('canvas'); c.width = Math.round(w * v.videoWidth); c.height = Math.round(h * v.videoHeight);
    const g = c.getContext('2d'); if (cam.front) { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(v, x * v.videoWidth, y * v.videoHeight, w * v.videoWidth, h * v.videoHeight, 0, 0, c.width, c.height);
    const b = $('#blades'); b.classList.remove('snap'); void b.offsetWidth; b.classList.add('snap'); navigator.vibrate?.(30);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .95)); c.width = c.height = 1;
    await addShot(blob, state.film, adjust);
  } catch (e) { console.warn(e); toast('That photo did not save. Try again.'); }
  finally { state.busy = false; $('#count').textContent = ''; }
}
$('#shutter').onclick = shoot;

async function addShot(blob, filmId, adjust = {}) {
  const shot = { id: Date.now(), blob, thumb: blob, edit: { ...freshEdit(filmId), adjust }, mode: state.mode };
  await edit(shot);
  await saveNow();
}

/* ---------- editor ---------- */
const editor = new Editor({ onChange: () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 600); } });
async function edit(shot) {
  if (!shot.blob) { toast('Opening photo'); shot = { ...shot, blob: await album.original(shot) }; }
  current = shot; go('edit');
  try { await editor.open(shot); } catch (e) { current = null; history.back(); throw e; }
}
async function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  if (!current || !editor.img) return;
  const shot = current; shot.edit = structuredClone(editor.edit); shot.thumb = await editor.thumb();
  if (!await album.put(shot) && !state.warned) { state.warned = true; toast('This browser will not keep photos. Save them before you close the page.'); }
  setLast(shot);
}
let lastUrl; function setLast(shot) { const i = $('#last'); if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = shot && URL.createObjectURL(shot.thumb); i.hidden = !shot; if (shot) i.src = lastUrl; else i.removeAttribute('src'); }

/* ---------- export ---------- */
// iPads say they are Macs, but Macs have no touch screen.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let file, fileUrl, job = 0;
async function prepare() {
  const mine = ++job, size = $('[name=size]:checked').value, type = $('[name=type]:checked').value, dl = $('#download'), sh = $('#share');
  file = null; dl.setAttribute('aria-disabled', true); dl.removeAttribute('href'); sh.disabled = true; $('#export-status').textContent = 'Preparing your photo';
  await wait(30);
  let made;
  try { made = await editor.export({ size, type }); }
  catch (e) { console.warn(e); if (mine === job) $('#export-status').textContent = size === 'full' ? 'Your phone could not make the full size. Choose 1080 px.' : 'Your phone could not make this photo. Close other apps and try again.'; return; }
  try {
    const { blob, dims } = made;
    if (mine !== job) return;
    const d = new Date(current.id), p = n => String(n).padStart(2, '0');
    file = new File([blob], `cam-guide-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${type === 'jpeg' ? 'jpg' : 'png'}`, { type: blob.type });
    if (fileUrl) URL.revokeObjectURL(fileUrl); fileUrl = URL.createObjectURL(file);
    dl.href = fileUrl; dl.download = file.name; dl.removeAttribute('aria-disabled');
    const can = !!navigator.canShare?.({ files: [file] }), photo = $('#export-photo');
    photo.src = fileUrl; photo.hidden = false;
    sh.hidden = !can; sh.disabled = false;
    // iPhone: only the share sheet (or holding the photo) can reach Photos; a download goes to the Files app.
    // Other phones: a download lands in the Download folder, which the gallery can show.
    sh.textContent = IOS ? 'Save to Photos' : 'Share'; dl.textContent = IOS ? 'Save to Files' : 'Save to phone';
    const main = IOS ? sh : dl; for (const b of [sh, dl]) b.classList.toggle('quiet', b !== main); sh.style.order = main === sh ? 0 : 1;
    $('#save-note').textContent = !IOS ? 'Look for it in your gallery, in the Download album.'
      : can ? 'Next, tap Save Image. You can also touch and hold the photo above.' : 'Touch and hold the photo above, then tap Save to Photos.';
    $('#export-status').textContent = `${dims[0]} x ${dims[1]} px, ${(blob.size / 1e6).toFixed(1)} MB`;
  } catch (e) { console.warn(e); if (mine === job) $('#export-status').textContent = 'Saving did not start. Reload the page and open this photo from your library.'; }
}
$('#save').onclick = () => { $('#export').showModal(); prepare(); };
$$('#export input').forEach(i => i.onchange = prepare);
$('#share').onclick = async () => { try { await navigator.share({ files: [file] }); $('#export').close(); } catch (e) { if (e.name !== 'AbortError') $('#export-status').textContent = 'That did not work. Touch and hold the photo above to save it.'; } };
$('#download').onclick = () => setTimeout(() => $('#export').close(), 300);

/* ---------- roll ---------- */
let urls = [], rollTurn = 0;
async function drawRoll() {
  const turn = ++rollTurn, shots = await album.all(); if (turn !== rollTurn) return; urls.forEach(URL.revokeObjectURL); urls = [];
  $('#empty').hidden = shots.length > 0;
  $('#grid').replaceChildren(...shots.map(s => {
    const d = document.createElement('div'), url = URL.createObjectURL(s.thumb); urls.push(url); d.className = 'shot';
    const when = new Date(s.id).toLocaleString();
    d.innerHTML = `<button aria-label="Edit photo from ${when}"><img src="${url}" alt=""></button><button class="del" aria-label="Delete photo from ${when}"><svg><use href="#i-bin"/></svg></button>`;
    d.children[0].onclick = () => edit(s).catch(e => toast(e.kind === 'offline' ? 'Connect to the internet to open this photo.' : 'That photo could not be opened.'));
    d.children[1].onclick = async () => { 
      if (!confirm(s.owner ? 'Delete this photo from your account? It disappears for everyone who uses this login. You cannot undo this.' : 'Delete this photo? You cannot undo this.')) return;
      try { await album.remove(s); } catch { toast('The photo was not deleted. Check your internet and try again.'); }
      await drawRoll(); setLast((await album.all())[0]);
    };
    return d;
  }));
}

/* ---------- account ---------- */
async function drawAccount() {
  const u = album.user(), n = u ? 0 : await album.waiting(), s = u && await album.status();
  $('#account').hidden = !album.enabled;
  $('#account-name').textContent = u ? u.email : 'Not signed in';
  $('#account-status').textContent = u ? s : n ? `Sign in to upload ${n} waiting ${n === 1 ? 'photo' : 'photos'}.` : 'Sign in to keep photos in your account.';
  $('#account-btn').textContent = u ? 'Sign out' : 'Sign in';
  $('#roll-note').textContent = u ? 'To put a photo in your phone\u2019s own gallery, open it and tap Save.' : 'Photos here are stored only in this browser. Save the ones you want to keep to your phone.';
}
let redraw; album.onChange(() => { clearTimeout(redraw); redraw = setTimeout(async () => { drawAccount(); if (state.view === 'roll') drawRoll(); if (!current) setLast((await album.all())[0]); }, 120); });
$('#account-btn').onclick = async () => {
  if (!album.user()) { $('#login-error').textContent = ''; $('#login').showModal(); return; }
  const n = await album.waiting();
  if (!confirm(n ? `${n} ${n === 1 ? 'photo has' : 'photos have'} not been uploaded yet. Signing out deletes them for good. Sign out anyway?` : 'Sign out? Your photos stay in your account.')) return;
  await album.signOut(); await drawAccount(); await drawRoll(); setLast((await album.all())[0]);
};
$('#login-form').onsubmit = async e => {
  e.preventDefault(); const go = $('#login-go'), err = $('#login-error'); go.disabled = true; err.textContent = '';
  try {
    await album.signIn($('#email').value.trim(), $('#password').value);
    $('#password').value = ''; $('#login').close();
    const n = (await album.unowned()).length;
    if (n && confirm(`Move the ${n} ${n === 1 ? 'photo' : 'photos'} on this phone into the account? Everyone who uses this login will see them.`)) await album.moveIn();
    await drawAccount(); album.sync();
  } catch (x) {
    err.textContent = { offline: 'Could not reach the account. Check your internet. If it is fine, the Supabase project may be paused.', refused: 'That email and password do not match.', busy: 'Too many tries. Wait a minute, then try again.' }[x.kind] || 'The account did not respond. Try again in a minute.';
  }
  go.disabled = false;
};

/* ---------- moving between screens ---------- */
function show(view) {
  const from = state.view; state.view = view; $('#toast').classList.remove('on');
  for (const v of ['camera', 'edit', 'roll']) $(`#view-${v}`).hidden = v !== view;
  $$('dialog[open]').forEach(d => d.close());
  if (from === 'edit' && view !== 'edit') leaveEditor().then(() => view === 'roll' && drawRoll());
  else if (view === 'roll') { drawRoll(); album.sync(); }
  if (view === 'camera') { layout(); if (state.on) cam.stream ? run() : openCamera(); }
}
async function leaveEditor() { if (saveTimer) await saveNow(); if (state.view !== 'edit') { current = null; editor.close(); } }
function go(view) { history.pushState({ view }, ''); show(view); }
addEventListener('popstate', e => show(e.state?.view === 'roll' ? 'roll' : 'camera'));
$$('[data-back]').forEach(b => b.onclick = () => history.back());
$$('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
$$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
$('#open-roll').onclick = () => go('roll');

/* ---------- buttons on the body ---------- */
$$('[data-set-mode]').forEach((b, i, l) => {
  b.onclick = () => { setMode(b.dataset.setMode); if (state.dock !== 'guides') openDock('guides'); };
  b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = l[(i + d + 3) % 3]; n.focus(); n.click(); } };
});
$('#film-now').onclick = () => openDock('film');
$('#p-guide').onclick = () => openDock('guides');
$('#adjust').onclick = () => openDock('adjust');
$('#p-light').onclick = () => openParam('light');
$('#p-warmth').onclick = () => openParam('warmth');
$('#drawer-close').onclick = () => openDock(state.dock);
$('#swap').onclick = () => state.on ? openCamera(!cam.front) : toast('Open the camera first.');
const drawTimer = () => { $('#timer-n').textContent = state.timer || ''; $('#timer').setAttribute('aria-label', state.timer ? `Self-timer ${state.timer} seconds` : 'Self-timer off'); };
$('#timer').onclick = () => { state.timer = { 0: 3, 3: 10, 10: 0 }[state.timer]; remember('timer', state.timer); drawTimer(); };
drawTimer();
$('#torch').onclick = async () => { if (!cam.hasTorch) return toast(state.on ? 'This browser cannot turn on the light for this camera.' : 'Open the camera first.'); const b = $('#torch'), on = b.getAttribute('aria-pressed') !== 'true'; try { await cam.torch(on); b.setAttribute('aria-pressed', on); } catch { toast('The light is not available on this camera.'); } };
$('#zoom').onclick = () => { cam.zoom = { 1: 1.5, 1.5: 2, 2: 1 }[cam.zoom]; $('#zoom').textContent = cam.zoom + 'x'; state.zoom = cam.zoom; remember('zoom', cam.zoom); };
$('#more').onclick = () => {
  const g = state.guide; $('#how-name').textContent = g.name; $('#how-art').innerHTML = guideSVG(g);
  $('#how-tips').replaceChildren(...g.tips.map(t => Object.assign(document.createElement('li'), { textContent: t }))); $('#how').showModal();
};
$('#guide-flip').onclick = () => { state.art.flip = !state.art.flip; placeGuide(); $('#how').close(); };
$('#guide-reset').onclick = () => { Object.assign(state.art, { x: 0, y: 0, s: 1, flip: false }); placeGuide(); $('#how').close(); };

gestures($('#finder'), {
  onMove: m => { if (!state.on) return; const a = state.art; a.x += m.dx; a.y += m.dy; a.s = Math.max(.4, Math.min(3, a.s * m.scale)); placeGuide(); },
  onEnd: ({ tap, x, y }) => { if (tap && state.on) meterAt(x, y); },
});

/* ---------- adding photos from the phone ---------- */
$$('[data-import]').forEach(b => b.onclick = () => $('#file').click());
$('#file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const c = await decode(f); const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .95)); c.close(); await addShot(blob, 'plain'); }
  catch { toast('That file could not be opened. Choose a JPG or PNG photo.'); }
};
$('#ghost-file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const i = $('#ghost'); if (i.src) URL.revokeObjectURL(i.src); i.src = URL.createObjectURL(f);
  try { await i.decode(); setGuide(guidesFor(state.mode).find(g => g.id === 'ghost')); } catch { i.removeAttribute('src'); toast('That file could not be opened. Choose a JPG or PNG photo.'); }
};

setInterval(() => { if (state.view === 'roll' && !document.hidden) album.check(); }, 10000);

/* ---------- start ---------- */
$('#addr').textContent = location.host + location.pathname; $('#anyway').onclick = () => { document.body.classList.add('anyway'); layout(); };
history.replaceState({ view: 'camera' }, '');
setMode(['food', 'people', 'scenery'].includes(recall('mode')) ? recall('mode') : 'food');
new ResizeObserver(layout).observe($('#finder-wrap'));
album.all().then(s => setLast(s[0])); drawAccount(); album.sync();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
