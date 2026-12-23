// Keyboard, mouse and touch, passed on to whichever viewpoint is active: drag(dx, dy, pan), zoom(k, x, y), press(code)
const KEY = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'shift', ShiftRight: 'shift', Space: 'space', Equal: 'in', NumpadAdd: 'in', Minus: 'out', NumpadSubtract: 'out' };

export class Input {
  constructor(dom, lock) {
    this.lock = lock; lock.addEventListener('move', (e) => this.to?.drag(e.dx, e.dy)); // mouse captured: walking and flying
    this.k = {}; this.to = null; const P = new Map(); let span = 0;
    // leave keys that a focused control needs to that control
    const taken = (e) => e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('select, dialog, input') || (e.target.closest?.('button, a') && !/^Key|^Shift/.test(e.code));
    addEventListener('keydown', (e) => { if (!this.to || taken(e)) return; if (KEY[e.code]) { e.preventDefault(); if (!e.repeat && !this.k[KEY[e.code]]) { this.k[KEY[e.code]] = true; this.to.press?.(KEY[e.code]); } } else if (!e.repeat) this.to.press?.(e.code); });
    addEventListener('keyup', (e) => { if (KEY[e.code]) this.k[KEY[e.code]] = false; });
    addEventListener('blur', () => { this.k = {}; });
    dom.addEventListener('pointerdown', (e) => { if (lock.isLocked) return; if (e.pointerType === 'mouse' && !e.button && this.to?.locks) { lock.lock(); } P.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey }); dom.setPointerCapture(e.pointerId); span = 0; if (e.pointerType === 'touch') this.k.touch = P.size > 1; });
    dom.addEventListener('pointermove', (e) => {
      const p = P.get(e.pointerId); if (!p || lock.isLocked) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (!this.to) return;
      if (P.size < 2) { this.to.drag(dx, dy, p.pan); return; }
      const [a, b] = [...P.values()], s = Math.hypot(a.x - b.x, a.y - b.y); if (span && this.to.zoom) this.to.zoom(span / Math.max(1, s), (a.x + b.x) / 2, (a.y + b.y) / 2); span = s; this.to.drag(dx / 2, dy / 2, true);
    });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) dom.addEventListener(n, (e) => { P.delete(e.pointerId); span = 0; this.k.touch = false; });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('wheel', (e) => { e.preventDefault(); const u = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1; this.to?.zoom?.(Math.exp(Math.max(-240, Math.min(240, e.deltaY * u)) * (e.ctrlKey ? .008 : .0016)), e.clientX, e.clientY); }, { passive: false });
  }
  set(to) { this.k = {}; this.to = to; if (!to?.locks) this.lock.unlock(); }
  // forward and sideways, normalised. On touch screens a second finger means forward
  move() { const k = this.k, f = (k.f || k.touch ? 1 : 0) - (k.b ? 1 : 0), r = (k.r ? 1 : 0) - (k.l ? 1 : 0), l = Math.hypot(f, r) || 1; return [f / l, r / l]; }
}
