import { build } from './figure.js';
self.onmessage = (e) => { const { id, spec } = e.data; try { const r = build(spec), tr = []; for (const p of r.parts) for (const k of ['P', 'N', 'I', 'C', 'SI', 'SW']) if (p[k]) tr.push(p[k].buffer); self.postMessage({ id, r }, tr); } catch (err) { self.postMessage({ id, err: String(err.stack || err) }); } };
