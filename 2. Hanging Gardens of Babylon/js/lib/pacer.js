// Even frame pacing. A steady 60, 40 or 30 pictures a second looks smoother than a rate that keeps jumping, so every picture is shown for the same
// number of screen refreshes. When pictures come late the resolution goes down in steps first, then the rate.
const STEPS = [[0, 1], [0, .88], [0, .76], [1, .85], [1, .7], [2, .7], [3, .6]]; // [extra refreshes per picture, resolution]

export class Pacer {
  constructor(onScale) { this.onScale = onScale; this.T = 1000 / 60; this.ticks = []; this.prev = this.shown = 0; this.level = 0; this.clear(); this.calm = 0; this.patience = 900; }
  clear() { this.count = this.late = this.busy = 0; this.hold = 20; }
  get every() { return Math.max(1, Math.floor(1000 / this.T / 58)) + STEPS[this.level][0]; }
  get scale() { return STEPS[this.level][1]; }
  // called on every animation frame; true when the next picture is due
  due(now) {
    const d = now - this.prev; this.prev = now; if (d > 2 && d < 60) { this.ticks.push(d); if (this.ticks.length >= 90) { this.ticks.sort((a, b) => a - b); this.T = Math.max(4, Math.min(34, this.ticks[9])); this.ticks.length = 0; } }
    if (now - this.shown < (this.every - .5) * this.T) return false; this.gap = now - this.shown; this.shown = now; return true;
  }
  // after each picture: `work` is the script time in ms. `free`: this is a good moment for a change of resolution (a cut, or outside the film)
  adapt(work, free) {
    if (this.gap > 250) { this.clear(); return; } if (this.hold > 0) { this.hold--; return; } this.count++; if (this.gap > (this.every + .5) * this.T) this.late++; if (work > .8 * this.every * this.T) this.busy++;
    if (this.late > 5 && this.level < STEPS.length - 1) { const slow = this.level && this.busy > this.count / 2; do this.level++; while (slow && this.level < STEPS.length - 1 && !(STEPS[this.level][0] > STEPS[this.level - 1][0])); /* a lower resolution was tried and does not help the processor */ this.patience = Math.min(20000, this.patience * 2); this.calm = 0; this.clear(); this.onScale(); }
    else if (this.count >= 90) { this.late > 1 ? (this.calm = 0) : (this.calm += this.count); this.clear(); this.hold = 0; }
    if (free && this.level && this.calm > this.patience) { this.level--; this.calm = 0; this.clear(); this.onScale(); }
  }
}
