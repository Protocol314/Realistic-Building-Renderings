// Assembles the world
import { Builder } from './builder.js';
import { buildPalette } from './palette.js';
import { buildArchitecture } from './architecture.js';
import { buildTerrain } from './terrain.js';
import { buildCity } from './city.js';
import { buildVegetation } from './vegetation.js';
import { generate, People, placeStatues } from '../people/people.js';
import { surface } from '../core/materials.js';
import { addMotes } from './motes.js';
import { Pigeon } from './pigeon.js';
import { propMaterials, buildProps } from './props.js';

export async function buildWorld(eng, T, onStep) {
  const figs = generate(); const M = buildPalette(T); M.statue = surface(T.marble, { tile: .9, nrm: .5, age: [.35, 0, .5, .15], level: [0, 40, 0, 0], tint: [.95, .91, .83], rough: .16 }); const b = new Builder(eng.scene, M); await onStep('Library architecture', .1); const info = buildArchitecture(b); propMaterials(M, T); await onStep('Harbour and city', .25); buildTerrain(b, M); buildCity(b); await onStep('Planting', .4); buildVegetation(b, M); await onStep('Stacks and objects', .6); const pr = buildProps(b, M, T, info); await onStep('People', .8); const geo = await figs; placeStatues(b, geo, pr.statues, M, pr.donkeys); b.build(); const people = new People(b, T, geo, { ...info, ...pr }); people.update(0); addMotes(eng.scene, info); const visitor = people.visitor(), pigeon = new Pigeon(b);
  return { meshes: b.meshes, solids: b.solids, lamps: pr.lamps, info, props: pr, people, visitor, pigeon, update(t, cam) { people.update(t, cam); } };
}
