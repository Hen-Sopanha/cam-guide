// Crop maths, shared by the viewfinder, the editor and the export.

// Largest centred crop of a w x h picture with the given ratio, as fractions [x, y, w, h].
export function coverCrop(w, h, ratio, zoom = 1) {
  let cw = 1, ch = 1;
  if (w / h > ratio) cw = (h * ratio) / w; else ch = (w / ratio) / h;
  cw /= zoom; ch /= zoom;
  return [(1 - cw) / 2, (1 - ch) / 2, cw, ch];
}

// Crop box for the editor, in source pixels, relative to the picture's centre.
// Turning the picture shrinks the box so empty corners never show.
// A free crop (e.box) is a part [x, y, w, h], in fractions, of the whole picture after turning and straightening.
export function editCrop(iw, ih, e) {
  if (e.box) {
    const s = editCrop(iw, ih, wholePicture(e)), [x, y, w, h] = e.box, a = -e.angle * Math.PI / 180;
    const ox = (x + w / 2 - .5) * s.w, oy = (y + h / 2 - .5) * s.h;
    return { ...s, w: s.w * w, h: s.h * h, x: ox * Math.cos(a) - oy * Math.sin(a), y: ox * Math.sin(a) + oy * Math.cos(a) };
  }
  const W = e.turns % 2 ? ih : iw, H = e.turns % 2 ? iw : ih;
  const ratio = e.ratio || W / H;
  let w = W, h = H;
  if (W / H > ratio) w = H * ratio; else h = W / ratio;
  const a = Math.abs(e.angle) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const k = Math.max((w * c + h * s) / W, (w * s + h * c) / H, 1) * e.zoom;
  w /= k; h /= k;
  const mx = Math.max(0, (W - (w * c + h * s)) / 2), my = Math.max(0, (H - (w * s + h * c)) / 2);
  const clamp = (v, m) => Math.max(-m, Math.min(m, v));
  return { w, h, x: clamp(e.x * W, mx), y: clamp(e.y * H, my), W, H };
}

export const wholePicture = e => ({ ...e, box: null, ratio: 0, zoom: 1, x: 0, y: 0 });

// Moves or resizes a free crop box. grip says what is being dragged: { l, r, t, b } for edges, or { move: true }.
// dx, dy are fractions of the picture. min is the smallest allowed [width, height].
export function dragBox([x, y, w, h], grip, dx, dy, min = [.08, .08]) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  if (grip.move) return [clamp(x + dx, 0, 1 - w), clamp(y + dy, 0, 1 - h), w, h];
  let r = x + w, b = y + h;
  if (grip.l) x = clamp(x + dx, 0, r - min[0]); if (grip.r) r = clamp(r + dx, x + min[0], 1);
  if (grip.t) y = clamp(y + dy, 0, b - min[1]); if (grip.b) b = clamp(b + dy, y + min[1], 1);
  return [x, y, r - x, b - y];
}
// Keeps the box on the same part of the picture after a quarter turn.
export const turnBox = ([x, y, w, h], clockwise) => clockwise ? [1 - y - h, x, h, w] : [y, 1 - x - w, h, w];

export function drawCrop(ctx, img, iw, ih, e, ow, oh) {
  const b = editCrop(iw, ih, e);
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(ow / 2, oh / 2);
  ctx.scale(ow / b.w, oh / b.h);
  ctx.rotate(e.angle * Math.PI / 180);
  ctx.translate(-b.x, -b.y);
  if (e.flip) ctx.scale(-1, 1);
  ctx.rotate(e.turns * Math.PI / 2);
  ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
  ctx.restore();
  return b;
}
