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
export function editCrop(iw, ih, e) {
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
