// One finger drags, two fingers pinch. Calls onStart({x, y}), onMove({dx, dy, scale}) and onEnd({tap, x, y}).
export function gestures(el, { onStart, onMove, onEnd }) {
  const pts = new Map(); let moved = 0;
  const spread = () => { const [a, b] = [...pts.values()]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const mid = () => { const p = [...pts.values()]; return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length }; };
  el.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    el.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) { moved = 0; onStart?.({ x: e.clientX, y: e.clientY }); }
  });
  el.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || pts.size > 2) return;
    const m0 = mid(), s0 = spread();
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const m1 = mid(), s1 = spread();
    moved += Math.hypot(m1.x - m0.x, m1.y - m0.y) + Math.abs(s1 - s0);
    if (moved > 6) onMove({ dx: m1.x - m0.x, dy: m1.y - m0.y, scale: s0 && s1 ? s1 / s0 : 1 });
  });
  const end = e => { if (pts.delete(e.pointerId) && !pts.size) onEnd?.({ tap: moved <= 6 && e.type === 'pointerup', x: e.clientX, y: e.clientY }); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
