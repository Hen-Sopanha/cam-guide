import { Renderer, FILMS, mix } from './looks.js';
import { drawCrop, editCrop, wholePicture, dragBox, turnBox } from './geometry.js';
import { gestures } from './gestures.js';

const $ = s => document.querySelector(s);
export const freshEdit = (film = 'plain') => ({ film, strength: 1, adjust: {}, ratio: 0, box: null, turns: 0, flip: false, angle: 0, zoom: 1, x: 0, y: 0, border: 'none', caption: '', stamp: false });

export const ADJUST = [['light', 'Brightness', -1], ['contrast', 'Contrast', -1], ['warmth', 'Warmth', -1], ['color', 'Colour', -1], ['fade', 'Fade', -1], ['grain', 'Grain', -1], ['corners', 'Dark edges', -1], ['leak', 'Light leak', -1]];
const RATIOS = [['Free', 'free'], ['Original', 0], ['1:1', 1], ['4:5', 4 / 5], ['3:4', 3 / 4], ['9:16', 9 / 16], ['4:3', 4 / 3], ['16:9', 16 / 9]];
const BORDERS = [['none', 'None'], ['white', 'White'], ['black', 'Black'], ['print', 'Instant print']];

export class Editor {
  constructor({ onChange }) {
    this.onChange = onChange; this.out = $('#photo'); this.panel = $('#panel');
    this.work = document.createElement('canvas'); this.tab = 'film';
    document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => this.show(b.dataset.edit));
    $('#reset').onclick = () => { this.edit = freshEdit(); this.changed(true); this.show(this.tab); };
    gestures($('#table'), {
      onStart: p => { if (this.freeing) return this.grab(p); if (this.tab !== 'crop') this.hold = setTimeout(() => { this.peek = true; this.render(); }, 180); },
      onMove: m => this.freeing ? this.dragCrop(m) : this.tab === 'crop' ? this.pan(m) : clearTimeout(this.hold),
      onEnd: () => { clearTimeout(this.hold); if (this.peek) { this.peek = false; this.render(); } },
    });
    // Arrow keys move the crop box on a laptop; with Shift they resize it.
    $('#cropper').onkeydown = ev => {
      const d = { ArrowLeft: [-.01, 0], ArrowRight: [.01, 0], ArrowUp: [0, -.01], ArrowDown: [0, .01] }[ev.key]; if (!d) return;
      ev.preventDefault(); this.edit.box = dragBox(this.edit.box, ev.shiftKey ? { r: 1, b: 1 } : { move: true }, ...d); this.placeCropper(); this.onChange(this.edit);
    };
    addEventListener('resize', () => this.img && this.render(true));
  }

  async open(shot) {
    this.img?.close?.();
    this.shot = shot; this.edit = { ...freshEdit(), ...structuredClone(shot.edit) };
    this.img = await decode(shot.blob); this.w = this.img.width; this.h = this.img.height;
    this.gl ||= new Renderer();
    this.show('film'); this.render(true);
  }
  close() { this.img?.close?.(); this.img = null; clearTimeout(this.hold); this.peek = false; }

  // True while the free crop box is on screen. The whole photo is shown then, not the cropped one.
  get freeing() { return this.tab === 'crop' && !!this.edit?.box; }

  changed(geometry) { this.onChange(this.edit); this.render(geometry); }
  render(geometry) {
    this.dirty ||= geometry;
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0; if (!this.img) return;
      const free = this.freeing, box = $('#table').getBoundingClientRect(), long = Math.min(1400, Math.max(box.width, box.height) * Math.min(devicePixelRatio, 2));
      this.paint(this.out, long, this.dirty, free ? { ...wholePicture(this.edit), border: 'none', stamp: false } : this.edit); this.dirty = false;
      // Room around the photo, so a finger on the box's edge does not trigger the phone's own swipe-back.
      const k = (free ? .88 : 1) * Math.min(box.width / this.out.width, box.height / this.out.height);
      this.out.style.width = this.out.width * k + 'px'; this.out.style.height = this.out.height * k + 'px';
      const t = $('#thirds'), p = this.place;
      t.hidden = this.tab !== 'crop' || free; $('#crop-stage').hidden = !free;
      Object.assign(t.style, { width: p.w * k + 'px', height: p.h * k + 'px', left: (box.width - this.out.width * k) / 2 + p.x * k + 'px', top: (box.height - this.out.height * k) / 2 + p.y * k + 'px' });
      if (free) { for (const key of ['width', 'height', 'left', 'top']) $('#crop-stage').style[key] = t.style[key]; this.placeCropper(); }
    });
  }

  // Draws the finished picture on `out`. `long` is the longest side of the photo itself, without its border.
  paint(out, long, recrop = true, e = this.edit) {
    const b = editCrop(this.w, this.h, e), k = Math.min(1, long / Math.max(b.w, b.h), this.gl.max / Math.max(b.w, b.h));
    const w = Math.max(1, Math.round(b.w * k)), h = Math.max(1, Math.round(b.h * k));
    if (recrop || this.work.width !== w || this.work.height !== h) { this.work.width = w; this.work.height = h; drawCrop(this.work.getContext('2d'), this.img, this.w, this.h, e, w, h); }
    const look = this.peek ? mix('plain') : mix(e.film, e.strength, e.adjust);
    const photo = this.gl.draw(this.work, w, h, look, { seed: .37 });
    const s = Math.min(w, h), m = e.border === 'none' ? 0 : Math.round(s * .05), foot = e.border === 'print' ? Math.round(s * .2) : m;
    out.width = w + m * 2; out.height = h + m + foot;
    const c = out.getContext('2d');
    c.fillStyle = e.border === 'black' ? '#151614' : '#fbfaf5'; c.fillRect(0, 0, out.width, out.height);
    c.drawImage(photo, m, m);
    this.place = { x: m, y: m, w, h };
    if (e.stamp) {
      const d = new Date(this.shot.id), t = `${String(d.getFullYear()).slice(2)}\u2002${d.getMonth() + 1}\u2002${d.getDate()}`;
      c.font = `600 ${s * .05}px Saira, sans-serif`; c.textAlign = 'right'; c.fillStyle = '#ffb45c'; c.shadowColor = '#ff5a14'; c.shadowBlur = s * .014;
      c.fillText(`'${t}`, m + w - s * .05, m + h - s * .05); c.shadowBlur = 0;
    }
    if (e.border === 'print' && e.caption) {
      c.font = `500 ${s * .07}px Saira, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#2a2c29';
      c.fillText(e.caption, out.width / 2, m + h + foot * .5, w);
      c.textBaseline = 'alphabetic';
    }
  }

  async export({ size, type }) {
    const out = document.createElement('canvas');
    await document.fonts.load('600 20px Saira');
    this.paint(out, size === 'full' ? 4096 : 1080, true);
    const blob = await new Promise(r => out.toBlob(r, `image/${type}`, .94));
    const dims = [out.width, out.height]; out.width = out.height = 1; this.render(true);
    if (!blob) throw new Error('export');
    return { blob, dims };
  }
  async thumb() {
    const out = document.createElement('canvas'); this.paint(out, 360, true); this.render(true);
    return new Promise(r => out.toBlob(r, 'image/jpeg', .82));
  }

  pan({ dx, dy, scale }) {
    const e = this.edit, b = editCrop(this.w, this.h, e), px = b.w / $('#thirds').getBoundingClientRect().width, a = -e.angle * Math.PI / 180;
    e.zoom = Math.max(1, Math.min(6, e.zoom * scale));
    e.x = (b.x - (dx * Math.cos(a) - dy * Math.sin(a)) * px) / b.W; e.y = (b.y - (dx * Math.sin(a) + dy * Math.cos(a)) * px) / b.H;
    this.changed(true);
  }

  /* free crop: drag an edge or corner to resize, drag inside to move */
  placeCropper() { const [x, y, w, h] = this.edit.box.map(v => v * 100 + '%'); Object.assign($('#cropper').style, { left: x, top: y, width: w, height: h }); }
  grab({ x, y }) {
    const r = $('#cropper').getBoundingClientRect(), out = 30, inX = Math.min(30, r.width / 4), inY = Math.min(30, r.height / 4);
    this.grip = null; this.from = this.edit.box; this.sum = [0, 0];
    if (x < r.left - out || x > r.right + out || y < r.top - out || y > r.bottom + out) return;
    const g = { l: x < r.left + inX, r: x > r.right - inX, t: y < r.top + inY, b: y > r.bottom - inY };
    this.grip = g.l || g.r || g.t || g.b ? g : { move: true };
  }
  dragCrop({ dx, dy }) {
    if (!this.grip) return;
    const s = $('#crop-stage').getBoundingClientRect(); this.sum[0] += dx / s.width; this.sum[1] += dy / s.height;
    this.edit.box = dragBox(this.from, this.grip, ...this.sum, [Math.min(1, 44 / s.width), Math.min(1, 44 / s.height)]);
    this.placeCropper(); this.onChange(this.edit);
  }

  show(tab) {
    this.tab = tab;
    document.querySelectorAll('[data-edit]').forEach(b => b.setAttribute('aria-selected', b.dataset.edit === tab));
    this.panel.replaceChildren(); this.panel.scrollTop = 0; this[tab](); this.render(true);
  }
  slider(name, value, set, min = -1, max = 1, unit = 100, suffix = '') {
    const row = document.createElement('label'); row.className = 'slider';
    row.innerHTML = `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${(max - min) / 200}"><output></output>`;
    const i = row.querySelector('input'), o = row.querySelector('output'), say = () => o.textContent = Math.round(i.value * unit) + suffix;
    i.value = value; say(); i.oninput = () => { say(); set(+i.value); };
    i.ondblclick = () => { i.value = 0; i.oninput(); };
    this.panel.append(row); return row;
  }
  chips(list, isOn, pick) {
    const box = document.createElement('div'); box.className = 'chips';
    const sync = () => [...box.children].forEach((b, n) => b.setAttribute('aria-pressed', !!isOn(list[n])));
    for (const item of list) { const b = document.createElement('button'); b.className = 'chip'; b.innerHTML = item.html || item[1]; b.onclick = () => { pick(item); sync(); }; box.append(b); }
    sync(); this.panel.append(box); return box;
  }

  film() {
    const strip = document.createElement('div'); strip.className = 'strip';
    const small = document.createElement('canvas'); small.width = 128; small.height = 156;
    const k = Math.max(128 / this.w, 156 / this.h); small.getContext('2d').drawImage(this.img, 64 - this.w * k / 2, 78 - this.h * k / 2, this.w * k, this.h * k);
    const s = { row: null };
    for (const f of FILMS) {
      const b = document.createElement('button'), c = document.createElement('canvas'); c.width = 128; c.height = 156;
      c.getContext('2d').drawImage(this.gl.draw(small, 128, 156, mix(f.id)), 0, 0);
      b.className = 'pick look'; b.append(c, f.name); b.setAttribute('aria-pressed', f.id === this.edit.film);
      b.onclick = () => { this.edit.film = f.id; [...strip.children].forEach(x => x.setAttribute('aria-pressed', x === b)); s.row.hidden = f.id === 'plain'; this.changed(); };
      strip.append(b);
    }
    this.panel.append(strip);
    strip.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    s.row = this.slider('Strength', this.edit.strength, v => { this.edit.strength = v; this.changed(); }, 0, 1);
    s.row.hidden = this.edit.film === 'plain';
  }
  adjust() { for (const [k, name, min] of ADJUST) this.slider(name, this.edit.adjust[k] || 0, v => { this.edit.adjust[k] = v; this.changed(); }, min); }
  crop() {
    const e = this.edit; let hint;
    const tell = () => { hint.textContent = e.box ? 'Drag the edges to resize, or the box to move it.' : 'Drag the photo to move it. Pinch to zoom.'; };
    this.chips(RATIOS.map(([n, r]) => [r, n]), i => i[0] === (e.box ? 'free' : e.ratio), i => {
      const free = i[0] === 'free'; e.box = free ? e.box || [0, 0, 1, 1] : null; e.ratio = free ? 0 : i[0];
      if (!free) e.x = e.y = 0; tell(); this.changed(true);
    });
    this.slider('Straighten', e.angle, v => { e.angle = v; this.changed(true); }, -20, 20, 1, '°');
    this.chips([{ html: '<svg><use href="#i-turn"/></svg>Rotate', do: () => { if (e.box) e.box = turnBox(e.box, !e.flip); e.turns = (e.turns + 1) % 4; e.x = e.y = 0; } }, { html: '<svg><use href="#i-flip"/></svg>Flip', do: () => { if (e.box) e.box = [1 - e.box[0] - e.box[2], ...e.box.slice(1)]; e.flip = !e.flip; e.x = -e.x; } }], () => false, i => { i.do(); this.changed(true); });
    hint = this.note(''); tell();
  }
  border() {
    const e = this.edit, cap = document.createElement('input');
    Object.assign(cap, { className: 'caption', type: 'text', maxLength: 32, placeholder: 'Write on the print', value: e.caption }); cap.setAttribute('aria-label', 'Caption');
    cap.oninput = () => { e.caption = cap.value; this.changed(); };
    this.chips(BORDERS, i => i[0] === e.border, i => { e.border = i[0]; cap.hidden = i[0] !== 'print'; this.changed(); });
    this.chips([[1, 'Date stamp']], () => e.stamp, () => { e.stamp = !e.stamp; this.changed(); });
    cap.hidden = e.border !== 'print'; this.panel.append(cap);
  }
  note(t) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = t; this.panel.append(p); return p; }
}

// Reads a photo the right way up and keeps it under 4096 px, the safe canvas size on phones.
export async function decode(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    c.close = () => { c.width = c.height = 1; };
    return c;
  } finally { URL.revokeObjectURL(url); }
}
