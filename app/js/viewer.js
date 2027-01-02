// Full-screen photos you swipe through. Shows the small preview first, then a sharp version of the photo you stop on.
export class Viewer {
  constructor(strip, { sharp, onMove }) {
    Object.assign(this, { strip, sharp, onMove, shots: [], index: 0, key: '' });
    strip.addEventListener('scroll', () => { this.frame ||= requestAnimationFrame(() => { this.frame = 0; this.settle(Math.round(strip.scrollLeft / (strip.clientWidth || 1))); }); }, { passive: true });
    new ResizeObserver(() => this.jump()).observe(strip);
  }
  get shot() { return this.shots[this.index]; }

  // Shows `shots`, opened at photo `id`. When that photo is gone, stays at the same place in the row.
  set(shots, id = this.shot?.id) {
    const key = shots.map(s => `${s.id}:${s.updated}`).join(); this.shots = shots;
    const at = shots.findIndex(s => s.id === id); this.index = Math.max(0, Math.min(shots.length - 1, at < 0 ? this.index : at));
    if (key !== this.key) {
      this.key = key; this.urls?.forEach(URL.revokeObjectURL); this.urls = [];
      this.strip.replaceChildren(...shots.map(s => { const d = document.createElement('div'); d.className = 'slide'; d.append(Object.assign(document.createElement('img'), { alt: 'Photo from ' + new Date(s.id).toLocaleString() })); return d; }));
    }
    this.jump(); this.show();
  }
  jump() { this.strip.scrollLeft = this.index * this.strip.clientWidth; }
  step(n) { const i = this.index + n; if (this.shots[i]) this.strip.scrollTo({ left: i * this.strip.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }
  settle(i) { if (i !== this.index && this.shots[i]) { this.index = i; this.show(); } }

  show() {
    for (let i = this.index - 2; i <= this.index + 2; i++) {
      const img = this.strip.children[i]?.firstChild;
      if (img && !img.src) { const url = URL.createObjectURL(this.shots[i].thumb); this.urls.push(url); img.src = url; }
    }
    if (this.shot) this.onMove(this.index, this.shots.length, this.shot);
    clearTimeout(this.timer); this.timer = setTimeout(() => this.sharpen(), 250);
  }
  async sharpen() {
    const shot = this.shot, img = this.strip.children[this.index]?.firstChild; if (!shot || !this.strip.clientWidth) return;
    try { const url = await this.sharp(shot); if (img.isConnected && img.src !== url) { const ready = new Image(); ready.src = url; await ready.decode(); img.src = url; } } catch { /* keep the small preview */ }
  }
}
