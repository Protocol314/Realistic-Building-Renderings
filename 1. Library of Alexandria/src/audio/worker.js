import { make } from './synth.js';
onmessage = () => { for (const [id, ch] of make()) postMessage({ id, ch }, ch.map((c) => c.buffer)); postMessage({ id: null }); };
