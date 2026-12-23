/**
 * Decor – alberi, cespugli, fiori e sassi dentro le aree (v0.7).
 * Stanno lungo i corridoi d'erba che dividono il cotone in sezioni (vedi
 * Territory.decor) e lungo le staccionate. Gli alberi hanno un collisore.
 */
import * as THREE from 'three';
import { decor, fieldHeight } from '../logic/Territory.js';
import { mulberry32 } from '../logic/random.js';
import { buildTree, buildBush, instanceVegetation, foliageTint, createFlowers, createStones } from './Vegetation.js';

export class Decor {
  constructor(scene) {
    const items = decor();
    const rng = mulberry32(515);
    const treeModels = [buildTree(71, 'oak'), buildTree(72, 'round'), buildTree(73, 'tall')];
    const bushModels = [buildBush(81), buildBush(82)];
    const tint = () => foliageTint(new THREE.Color(), rng, 0.18);
    const at = (it) => ({ x: it.x, y: fieldHeight(it.x, it.z) - 0.05, z: it.z, rot: it.rnd * Math.PI * 2 });
    const trees = items.filter((i) => i.type === 'tree').map((it) => ({ ...at(it), s: it.s, sy: 0.9 + rng() * 0.25, model: it.model, tint: tint() }));
    const bushes = items.filter((i) => i.type === 'bush').map((it) => ({ ...at(it), s: it.s, sy: 0.8 + rng() * 0.4, model: it.model, tint: tint() }));
    this.trees = instanceVegetation(treeModels, trees, { shadows: true });
    this.bushes = instanceVegetation(bushModels, bushes, { shadows: false });
    this.flowers = createFlowers(items.filter((i) => i.type === 'flower').map((it) => [it.x, fieldHeight(it.x, it.z) - 0.02, it.z]));
    this.stones = createStones(items.filter((i) => i.type === 'stone').map((it) => [it.x, fieldHeight(it.x, it.z), it.z, it.s]));
    scene.add(this.trees.group, this.bushes.group, this.flowers, this.stones);
    this.colliders = trees.map((t) => ({ x: t.x, z: t.z, r: 0.42 * t.s }));
  }
}
