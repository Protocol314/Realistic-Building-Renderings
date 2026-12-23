import { build } from './figure.js';
import { curtain } from './cloth.js';
self.onmessage = (e) => { const { id, spec } = e.data; try { const r = spec.curtain ? curtain(spec.curtain) : build(spec), tr = []; for (const p of [...r.parts, ...r.lo]) for (const k of ['P', 'N', 'I', 'C', 'U', 'E', 'SI', 'SW']) if (p[k] && !tr.includes(p[k].buffer)) tr.push(p[k].buffer); self.postMessage({ id, r }, tr); } catch (err) { self.postMessage({ id, err: String(err.stack || err) }); } };
