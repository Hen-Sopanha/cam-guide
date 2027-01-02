// Turns an original photo plus its saved edit into a finished picture. The editor, the previews and saving all use this.
import { Renderer, mix } from './looks.js';
import { drawCrop, editCrop } from './geometry.js';

export const freshEdit = (film = 'plain') => ({ film, strength: 1, adjust: {}, ratio: 0, box: null, turns: 0, flip: false, angle: 0, zoom: 1, x: 0, y: 0, border: 'none', caption: '', stamp: false });

export class Painter {
  constructor() { this.work = document.createElement('canvas'); }
  async load(shot) {
    this.unload();
    this.shot = shot; this.edit = { ...freshEdit(), ...structuredClone(shot.edit) };
    this.img = await decode(shot.blob); this.w = this.img.width; this.h = this.img.height;
    this.gl ||= new Renderer();
  }
  unload() { this.img?.close?.(); this.img = null; }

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

}

// One photo at a time, in the order asked, so a long save never mixes with a new shot.
let painter, queue = Promise.resolve();
export function renderShot(shot, long, { type = 'jpeg', quality = .94 } = {}) {
  const job = queue.then(async () => {
    painter ||= new Painter(); const out = document.createElement('canvas');
    try {
      await document.fonts.load('600 20px Saira');
      await painter.load(shot); painter.paint(out, long);
      const dims = [out.width, out.height], blob = await new Promise(r => out.toBlob(r, `image/${type}`, quality));
      if (!blob) throw new Error('export');
      return { blob, dims };
    } finally { painter.unload(); out.width = out.height = 1; }
  });
  queue = job.catch(() => {}); return job;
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
