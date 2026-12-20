/**
 * World – scena 3D statica: cielo, luci, terreno delle aree, hub centrale con
 * chiosco utensili e punto vendita, alberi di contorno ed erba decorativa.
 * Le parti dinamiche (piante, recinzioni, particelle) sono in moduli separati.
 */
import * as THREE from 'three';
import { AREAS, HUB_HALF } from '../config/balance.js';
import { mulberry32 } from '../logic/random.js';
import { makeSignTexture, makeStripesTexture, makeSoilTexture } from './textures.js';

/** Posizioni dei punti interattivi nell'hub. */
export const KIOSK_POS = new THREE.Vector3(-4.5, 0, -3);
export const SELL_POS = new THREE.Vector3(4.5, 0, -3);
export const INTERACT_DISTANCE = 3.9;

export class World {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fd3f0);
    this.scene.fog = new THREE.Fog(0x9fd3f0, 30, 190);
    /** Collisori circolari statici: { x, z, r } */
    this.colliders = [];

    this._buildLights();
    this._buildGround();
    this._buildHub();
    this._buildScenery();
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0xdff3ff, 0x5a4a2a, 1.1);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
    this.sun.position.set(40, 70, 25);
    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera;
    cam.left = -45; cam.right = 45; cam.top = 45; cam.bottom = -45; cam.near = 1; cam.far = 200;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    // Luce di riempimento: attiva solo su qualità Alta.
    this.fill = new THREE.DirectionalLight(0xbcd8ff, 0.5);
    this.fill.position.set(-30, 25, -40);
    this.scene.add(this.fill);
  }

  /** Anello quadrato (lato esterno `outer`, foro `inner`) come geometria piana. */
  static squareRing(outer, inner) {
    const s = new THREE.Shape();
    s.moveTo(-outer, -outer); s.lineTo(outer, -outer); s.lineTo(outer, outer); s.lineTo(-outer, outer); s.closePath();
    if (inner > 0) {
      const h = new THREE.Path();
      h.moveTo(-inner, -inner); h.lineTo(-inner, inner); h.lineTo(inner, inner); h.lineTo(inner, -inner); h.closePath();
      s.holes.push(h);
    }
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(-Math.PI / 2);
    // UV in metri per ripetere la texture.
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 6, pos.getZ(i) / 6);
    return g;
  }

  _buildGround() {
    const meadow = new THREE.Mesh(
      World.squareRing(600, AREAS[AREAS.length - 1].half),
      new THREE.MeshStandardMaterial({ color: 0x6f9a3c, roughness: 1 }),
    );
    meadow.receiveShadow = true;
    this.scene.add(meadow);

    AREAS.forEach((a, i) => {
      const inner = i === 0 ? HUB_HALF : AREAS[i - 1].half;
      const mesh = new THREE.Mesh(
        World.squareRing(a.half, inner),
        new THREE.MeshStandardMaterial({ map: makeSoilTexture(a.soil), roughness: 1 }),
      );
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    });

    // Hub in ghiaia.
    const hub = new THREE.Mesh(
      World.squareRing(HUB_HALF, 0),
      new THREE.MeshStandardMaterial({ map: makeSoilTexture(0xb9a789), roughness: 1 }),
    );
    hub.position.y = 0.01;
    hub.receiveShadow = true;
    this.scene.add(hub);

    // Viottoli verso i cancelli.
    const pathMat = new THREE.MeshStandardMaterial({ map: makeSoilTexture(0xa8926c), roughness: 1 });
    const L = AREAS[AREAS.length - 1].half;
    for (const rot of [0, Math.PI / 2]) {
      const g = new THREE.PlaneGeometry(4.2, L * 2);
      g.rotateX(-Math.PI / 2);
      g.rotateY(rot);
      const m = new THREE.Mesh(g, pathMat);
      m.position.y = 0.005;
      m.receiveShadow = true;
      this.scene.add(m);
    }
  }

  _box(w, h, d, color, x, y, z, parent, opts = {}) {
    const mat = opts.material || new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  _buildHub() {
    const wood = 0x8a5a33;
    // ---- Chiosco utensili ----
    const kiosk = new THREE.Group();
    kiosk.position.copy(KIOSK_POS);
    this._box(3.2, 1.1, 1.2, 0xa8743f, 0, 0.55, 0.4, kiosk);               // bancone
    this._box(3.4, 0.08, 1.4, 0x6b4423, 0, 1.12, 0.4, kiosk);              // piano
    for (const x of [-1.6, 1.6]) for (const z of [-0.6, 1.0]) this._box(0.15, 2.7, 0.15, wood, x, 1.35, z, kiosk);
    this._box(3.4, 1.6, 0.1, 0xc9a26b, 0, 1.6, -0.65, kiosk);              // parete fondo
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(3.9, 0.08, 2.2),
      new THREE.MeshStandardMaterial({ map: makeStripesTexture('#d9412b', '#f6efe2', 10), roughness: 0.9 }),
    );
    awning.position.set(0, 2.75, 0.3);
    awning.rotation.x = 0.18;
    awning.castShadow = true;
    kiosk.add(awning);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.75),
      new THREE.MeshStandardMaterial({ map: makeSignTexture([{ text: 'CHIOSCO ATTREZZI', size: 60 }, { text: '[E] per entrare', size: 34, weight: 'normal' }]) }),
    );
    sign.position.set(0, 3.25, 1.2);
    kiosk.add(sign);
    // Attrezzi esposti sul bancone (decorativi).
    this._box(0.5, 0.08, 0.2, 0xb0b8c0, -0.8, 1.2, 0.4, kiosk);
    this._box(0.25, 0.35, 0.25, 0xe0462f, 0.2, 1.33, 0.4, kiosk);
    this._box(0.3, 0.3, 0.3, 0x2f7de0, 0.9, 1.31, 0.3, kiosk);
    this.scene.add(kiosk);
    this.colliders.push({ x: KIOSK_POS.x, z: KIOSK_POS.z + 0.2, r: 2.0 });

    // ---- Punto vendita (carro con bilancia e balle di cotone) ----
    const sell = new THREE.Group();
    sell.position.copy(SELL_POS);
    this._box(3.0, 0.9, 1.6, 0x7d5230, 0, 0.75, 0, sell);
    for (const x of [-1.1, 1.1]) for (const z of [-0.85, 0.85]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 16), new THREE.MeshStandardMaterial({ color: 0x3b2a1a }));
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, 0.38, z);
      wheel.castShadow = true;
      sell.add(wheel);
    }
    const cottonMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
    for (let i = 0; i < 3; i++) this._box(0.8, 0.6, 1.2, 0, -0.9 + i * 0.9, 1.5, 0, sell, { material: cottonMat });
    this._box(0.12, 1.6, 0.12, 0x555555, 1.8, 0.8, 0.9, sell);              // bilancia
    this._box(0.7, 0.05, 0.7, 0x999999, 1.8, 1.62, 0.9, sell);
    const sellSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.8),
      new THREE.MeshStandardMaterial({ map: makeSignTexture([{ text: 'PUNTO VENDITA', size: 64, color: '#1f5d1f' }, { text: '[E] vendi il cotone', size: 34, weight: 'normal' }]) }),
    );
    sellSign.position.set(0, 2.6, 0.9);
    sell.add(sellSign);
    for (const x of [-1.15, 1.15]) this._box(0.1, 2.0, 0.1, wood, x, 1.6, 0.85, sell);
    this.scene.add(sell);
    this.colliders.push({ x: SELL_POS.x, z: SELL_POS.z, r: 1.9 });

    // Lampioni decorativi agli angoli dell'hub.
    for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
      this._box(0.12, 3, 0.12, 0x333333, x, 1.5, z, this.scene);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshStandardMaterial({ color: 0xfff2b0, emissive: 0xffd76a, emissiveIntensity: 0.8 }));
      bulb.position.set(x, 3.1, z);
      this.scene.add(bulb);
    }
  }

  _buildScenery() {
    const rng = mulberry32(99);
    const edge = AREAS[AREAS.length - 1].half;
    // Alberi attorno al campo.
    const N = 260;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 2.4, 6), new THREE.MeshStandardMaterial({ color: 0x5a3d22 }), N);
    const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(2.0, 5, 7), new THREE.MeshStandardMaterial({ color: 0x2f5d2a, flatShading: true }), N);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const side = Math.floor(rng() * 4);
      const along = (rng() * 2 - 1) * (edge + 40);
      const out = edge + 8 + rng() * 45;
      const x = side === 0 ? along : side === 1 ? along : side === 2 ? out : -out;
      const z = side === 0 ? out : side === 1 ? -out : along;
      const k = 0.8 + rng() * 0.8;
      m.compose(p.set(x, 1.2 * k, z), q, s.set(k, k, k));
      trunk.setMatrixAt(i, m);
      m.compose(p.set(x, (2.4 + 2.5) * k, z), q, s.set(k, k, k));
      crown.setMatrixAt(i, m);
    }
    trunk.castShadow = crown.castShadow = true;
    this.scene.add(trunk, crown);

    // Ciuffi d'erba decorativi (densità dipendente dalla qualità).
    const G = 5000;
    const blade = new THREE.ConeGeometry(0.12, 0.45, 4);
    blade.translate(0, 0.22, 0);
    this.grass = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ color: 0x5f8f2f, roughness: 1 }), G);
    const col = new THREE.Color();
    for (let i = 0; i < G; i++) {
      let x, z;
      do {
        x = (rng() * 2 - 1) * (edge + 30);
        z = (rng() * 2 - 1) * (edge + 30);
      } while (Math.max(Math.abs(x), Math.abs(z)) < HUB_HALF);
      const k = 0.6 + rng() * 0.9;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI);
      m.compose(p.set(x, 0, z), q, s.set(k, k * (0.8 + rng()), k));
      this.grass.setMatrixAt(i, m);
      this.grass.setColorAt(i, col.setHSL(0.24 + rng() * 0.06, 0.5, 0.3 + rng() * 0.12));
    }
    this.grassTotal = G;
    this.scene.add(this.grass);
  }

  /** Applica il preset di qualità a luci, ombre, nebbia ed erba. */
  applyQuality(preset) {
    this.sun.castShadow = preset.shadows;
    if (this.sun.shadow.mapSize.x !== preset.shadowMap) {
      this.sun.shadow.mapSize.set(preset.shadowMap, preset.shadowMap);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.sun.shadow.radius = preset.shadowRadius;
    this.scene.fog.far = preset.fogFar;
    this.scene.fog.near = preset.fogFar * 0.25;
    this.fill.visible = preset.fill;
    this.grass.count = Math.floor(this.grassTotal * preset.grass);
    this.grass.visible = this.grass.count > 0;
    this.shadowsHigh = preset.shadowMap >= 2048;
  }

  /** Il sole segue il giocatore così la mappa d'ombra copre sempre l'area vicina. */
  followPlayer(pos) {
    this.sun.position.set(pos.x + 40, 70, pos.z + 25);
    this.sun.target.position.set(pos.x, 0, pos.z);
  }
}
