/**
 * mergeStatic – unisce le mesh ferme di un gruppo in poche mesh grandi,
 * una per "materiale equivalente". I chioschi, il pozzo e l'arredo della piazza
 * sono fatti di centinaia di pezzetti: senza unione ogni pezzo è una chiamata di
 * disegno (anche nella mappa d'ombra). Dopo l'unione restano poche decine.
 * Le mesh instanced, le persone animate e ciò che è in `exclude` restano com'erano.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function materialKey(m) {
  const c = (x) => (x ? x.getHexString() : '-');
  return [m.type, c(m.color), c(m.emissive), m.emissiveIntensity ?? '-', m.map?.uuid ?? '-', m.roughness ?? '-', m.metalness ?? '-',
    m.side, m.vertexColors, m.transparent, m.alphaTest, m.opacity].join('|');
}

export function mergeStatic(root, exclude = []) {
  root.updateMatrixWorld(true);
  const skip = new Set();
  for (const o of exclude) o.traverse((c) => skip.add(c));
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const victims = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || skip.has(o) || Array.isArray(o.material)) return;
    const g = o.geometry;
    const attrs = Object.keys(g.attributes).filter((a) => ['position', 'normal', 'uv', 'color'].includes(a)).sort();
    if (!attrs.includes('position') || !attrs.includes('normal')) return;
    const key = `${materialKey(o.material)}#${attrs.join(',')}#${g.index ? 'i' : 'n'}#${o.castShadow}${o.receiveShadow}`;
    if (!buckets.has(key)) buckets.set(key, { material: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [] });
    const geo = new THREE.BufferGeometry();
    for (const a of attrs) geo.setAttribute(a, g.attributes[a].clone());
    if (g.index) geo.setIndex(g.index.clone());
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    buckets.get(key).geos.push(geo);
    victims.push(o);
  });
  for (const o of victims) o.parent.remove(o);
  let made = 0;
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    root.add(mesh);
    made++;
  }
  return { before: victims.length, after: made };
}
