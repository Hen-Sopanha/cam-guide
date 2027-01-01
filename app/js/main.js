import { guidesFor, guideSVG, SIZES } from './guides.js';
import { attitude, advise } from './level.js';
import { FILMS, film, mix, Renderer } from './looks.js';
import { coverCrop } from './geometry.js';
import { Camera, cameraHelp } from './camera.js';
import { Editor, freshEdit, decode } from './editor.js';
import { gestures } from './gestures.js';
import * as store from './store.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const remember = (k, v) => { try { localStorage.setItem('cam-guide-' + k, v); } catch { /* private mode */ } };
const recall = k => { try { return localStorage.getItem('cam-guide-' + k); } catch { return null; } };

const cam = new Camera($('#video'));
const state = { mode: 'food', guide: null, film: film(recall('film')).id, tray: 'guides', timer: 0, att: null, light: null, view: 'camera', on: false, art: { x: 0, y: 0, s: 1, flip: false }, busy: false };
let live, current = null, saveTimer, toastTimer;

const toast = t => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3200); };

/* ---------- guides and film ---------- */
function setMode(mode) {
  state.mode = mode; document.body.dataset.mode = mode; remember('mode', mode);
  $$('[data-set-mode]').forEach(b => { const on = b.dataset.setMode === mode; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
  $('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue('--skin').trim();
  setGuide(guidesFor(mode)[0]); $('#strip').scrollLeft = 0;
}
function setGuide(g) {
  state.guide = g; state.art = { x: 0, y: 0, s: 1, flip: false };
  $('#guide').innerHTML = g.id === 'ghost' ? '' : guideSVG(g);
  $('#start-art').innerHTML = guideSVG(g);
  $('#ghost').hidden = g.id !== 'ghost' || !$('#ghost').src;
  placeGuide(); layout(); drawStrip(); updateAdvice();
}
function placeGuide() {
  const { x, y, s, flip } = state.art, t = `translate(${x}px,${y}px) scale(${flip ? -s : s},${s})`;
  $('#guide').style.transform = t; $('#ghost').style.transform = t; $('#guide').classList.toggle('mirrored', flip);
}
function setFilm(id) { state.film = id; remember('film', id); drawStrip(); toast(film(id).name); }
const can = f => `<span class="can" style="--c:${f.label}"></span>`;

function drawStrip() {
  const strip = $('#strip'), keep = strip.scrollLeft;
  // The right-hand button swaps the strip between guides and film, and shows what you would switch to.
  const other = $('#film-now'), films = state.tray === 'films';
  other.innerHTML = films ? guideSVG(state.guide, { thumb: true }) : can(film(state.film));
  other.setAttribute('aria-label', films ? 'Choose guide' : 'Choose film');
  const items = state.tray === 'guides'
    ? guidesFor(state.mode).map(g => ({ name: g.name, on: g === state.guide, pic: guideSVG(g, { thumb: true }), pick: () => g.id === 'ghost' ? $('#ghost-file').click() : setGuide(g) }))
    : FILMS.map(f => ({ name: f.name, on: f.id === state.film, pic: can(f), pick: () => setFilm(f.id) }));
  strip.replaceChildren(...items.map(i => {
    const b = document.createElement('button'); b.className = 'pick'; b.setAttribute('aria-pressed', i.on);
    b.innerHTML = `<span class="pic">${i.pic}</span>${i.name}`; b.onclick = i.pick; return b;
  }));
  strip.scrollLeft = keep;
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
  live.draw(v, w, h, mix(state.film), { crop, mirror: cam.front, seed: (now % 1000) / 1000 });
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

/* ---------- instructions on the small screen ---------- */
let wasOk = false, lastSaid = '', lastSay = 0;
function updateAdvice() {
  const g = state.guide, a = state.on ? advise({ att: state.att, guide: g, light: state.light, mode: state.mode, front: cam.front }) : { text: null, ok: false };
  const main = a.text || g.name, now = performance.now();
  // Numbers change many times a second; refresh the text at most four times a second unless the state flips.
  if (a.ok !== wasOk || now - lastSay > 250 || !a.text) { if (main !== lastSaid) { $('#lcd-main').textContent = main; lastSaid = main; } lastSay = now; }
  if ($('#lcd-sub').textContent !== g.key) $('#lcd-sub').textContent = g.key;
  if (a.ok !== wasOk) { wasOk = a.ok; $('#finder').classList.toggle('ok', a.ok); $('#shutter').classList.toggle('ok', a.ok); if (a.ok) navigator.vibrate?.(18); }
  const t = state.att, flat = t && Math.abs(t.down) >= 65;
  $('#level').hidden = !state.on || !t || flat; $('#bubble').hidden = !state.on || !flat;
  if (t && !flat) $('#level i').style.transform = `rotate(${Math.max(-45, Math.min(45, cam.front ? t.roll : -t.roll))}deg)`;
  if (flat) { const c = v => Math.max(-20, Math.min(20, v)) * 2; $('#bubble i').style.transform = `translate(${c(t.tx)}px,${c(-t.ty)}px)`; }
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
    state.on = true; $('#start').hidden = true; $('#zoom').hidden = false; $('#shutter').disabled = false;
    $('#zoom').textContent = '1x'; $('#torch').hidden = !cam.hasTorch; $('#torch').setAttribute('aria-pressed', false);
    $('#swap').setAttribute('aria-label', cam.front ? 'Switch to back camera' : 'Switch to front camera');
    run(); updateAdvice();
  } catch (e) {
    console.warn(e);
    state.on = false; $('#start').hidden = false; $('#zoom').hidden = true; $('#shutter').disabled = true;
    $('#start-text').textContent = e.message === 'webgl' ? 'This browser cannot draw the live view. Update it, or try Safari or Chrome.' : cameraHelp(e);
  }
  $('#open-camera').disabled = false;
}
$('#open-camera').onclick = () => { startSensors(); openCamera(); }; // both must start inside the tap on iPhone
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
    const c = document.createElement('canvas'); c.width = Math.round(w * v.videoWidth); c.height = Math.round(h * v.videoHeight);
    const g = c.getContext('2d'); if (cam.front) { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(v, x * v.videoWidth, y * v.videoHeight, w * v.videoWidth, h * v.videoHeight, 0, 0, c.width, c.height);
    const b = $('#blades'); b.classList.remove('snap'); void b.offsetWidth; b.classList.add('snap'); navigator.vibrate?.(30);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .95)); c.width = c.height = 1;
    await addShot(blob, state.film);
  } catch (e) { console.warn(e); toast('That photo did not save. Try again.'); }
  finally { state.busy = false; $('#count').textContent = ''; }
}
$('#shutter').onclick = shoot;

async function addShot(blob, filmId) {
  const shot = { id: Date.now(), blob, thumb: blob, edit: freshEdit(filmId), mode: state.mode };
  await edit(shot);
  await saveNow();
}

/* ---------- editor ---------- */
const editor = new Editor({ onChange: () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 600); } });
async function edit(shot) {
  current = shot; go('edit');
  try { await editor.open(shot); } catch (e) { current = null; history.back(); throw e; }
}
async function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  if (!current || !editor.img) return;
  const shot = current; shot.edit = structuredClone(editor.edit); shot.thumb = await editor.thumb();
  if (!await store.put(shot) && !state.warned) { state.warned = true; toast('This browser will not keep photos. Save them before you close the page.'); }
  setLast(shot);
}
let lastUrl; function setLast(shot) { const i = $('#last'); if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = shot && URL.createObjectURL(shot.thumb); i.hidden = !shot; if (shot) i.src = lastUrl; else i.removeAttribute('src'); }

/* ---------- export ---------- */
let file, fileUrl, job = 0;
async function prepare() {
  const mine = ++job, size = $('[name=size]:checked').value, type = $('[name=type]:checked').value, dl = $('#download'), sh = $('#share');
  file = null; dl.setAttribute('aria-disabled', true); dl.removeAttribute('href'); sh.disabled = true; $('#export-status').textContent = 'Preparing your photo';
  await wait(30);
  try {
    const { blob, dims } = await editor.export({ size, type });
    if (mine !== job) return;
    const d = new Date(current.id), p = n => String(n).padStart(2, '0');
    file = new File([blob], `cam-guide-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${type === 'jpeg' ? 'jpg' : 'png'}`, { type: blob.type });
    if (fileUrl) URL.revokeObjectURL(fileUrl); fileUrl = URL.createObjectURL(file);
    dl.href = fileUrl; dl.download = file.name; dl.removeAttribute('aria-disabled');
    const can = !!navigator.canShare?.({ files: [file] }); sh.hidden = !can; sh.disabled = false;
    $('#ios-note').hidden = !can || !/iPhone|iPad/.test(navigator.userAgent);
    $('#export-status').textContent = `${dims[0]} x ${dims[1]} px, ${(blob.size / 1e6).toFixed(1)} MB`;
  } catch (e) { console.warn(e); if (mine === job) $('#export-status').textContent = 'This size is too big for your phone. Choose 1080 px.'; }
}
$('#save').onclick = () => { $('#export').showModal(); prepare(); };
$$('#export input').forEach(i => i.onchange = prepare);
$('#share').onclick = async () => { try { await navigator.share({ files: [file] }); $('#export').close(); } catch (e) { if (e.name !== 'AbortError') $('#export-status').textContent = 'Sharing did not work. Use Download instead.'; } };
$('#download').onclick = () => setTimeout(() => $('#export').close(), 300);

/* ---------- roll ---------- */
let urls = [];
async function drawRoll() {
  const shots = await store.all(); urls.forEach(URL.revokeObjectURL); urls = [];
  $('#empty').hidden = shots.length > 0;
  $('#grid').replaceChildren(...shots.map(s => {
    const d = document.createElement('div'), url = URL.createObjectURL(s.thumb); urls.push(url); d.className = 'shot';
    const when = new Date(s.id).toLocaleString();
    d.innerHTML = `<button aria-label="Edit photo from ${when}"><img src="${url}" alt=""></button><button class="del" aria-label="Delete photo from ${when}"><svg><use href="#i-bin"/></svg></button>`;
    d.children[0].onclick = () => edit(s).catch(() => toast('That photo could not be opened.'));
    d.children[1].onclick = async () => { if (confirm('Delete this photo? You cannot undo this.')) { await store.remove(s.id); await drawRoll(); setLast((await store.all())[0]); } };
    return d;
  }));
}

/* ---------- moving between screens ---------- */
function show(view) {
  const from = state.view; state.view = view;
  for (const v of ['camera', 'edit', 'roll']) $(`#view-${v}`).hidden = v !== view;
  $$('dialog[open]').forEach(d => d.close());
  if (from === 'edit' && view !== 'edit') leaveEditor().then(() => view === 'roll' && drawRoll());
  else if (view === 'roll') drawRoll();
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
  b.onclick = () => setMode(b.dataset.setMode);
  b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = l[(i + d + 3) % 3]; n.focus(); n.click(); } };
});
$('#film-now').onclick = () => { state.tray = state.tray === 'films' ? 'guides' : 'films'; drawStrip(); $('#strip [aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); };
$('#swap').onclick = () => state.on ? openCamera(!cam.front) : toast('Open the camera first.');
$('#timer').onclick = () => { state.timer = { 0: 3, 3: 10, 10: 0 }[state.timer]; $('#timer-n').textContent = state.timer || ''; $('#timer').setAttribute('aria-label', state.timer ? `Self-timer ${state.timer} seconds` : 'Self-timer off'); };
$('#torch').onclick = async () => { const b = $('#torch'), on = b.getAttribute('aria-pressed') !== 'true'; try { await cam.torch(on); b.setAttribute('aria-pressed', on); } catch { toast('The light is not available on this camera.'); } };
$('#zoom').onclick = () => { cam.zoom = { 1: 1.5, 1.5: 2, 2: 1 }[cam.zoom]; $('#zoom').textContent = cam.zoom + 'x'; };
$('#lcd').onclick = () => {
  const g = state.guide; $('#how-name').textContent = g.name; $('#how-art').innerHTML = guideSVG(g);
  $('#how-tips').replaceChildren(...g.tips.map(t => Object.assign(document.createElement('li'), { textContent: t }))); $('#how').showModal();
};
$('#guide-flip').onclick = () => { state.art.flip = !state.art.flip; placeGuide(); $('#how').close(); };

let lastTap = 0;
gestures($('#finder'), {
  onMove: m => { if (!state.on) return; const a = state.art; a.x += m.dx; a.y += m.dy; a.s = Math.max(.4, Math.min(3, a.s * m.scale)); placeGuide(); },
  onEnd: ({ tap }) => { const now = Date.now(); if (tap && now - lastTap < 350) { Object.assign(state.art, { x: 0, y: 0, s: 1 }); placeGuide(); } lastTap = tap ? now : 0; },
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

/* ---------- start ---------- */
$('#addr').textContent = location.host + location.pathname; $('#anyway').onclick = () => { document.body.classList.add('anyway'); layout(); };
history.replaceState({ view: 'camera' }, '');
setMode(['food', 'people', 'scenery'].includes(recall('mode')) ? recall('mode') : 'food');
new ResizeObserver(layout).observe($('#finder-wrap'));
store.all().then(s => setLast(s[0]));
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
