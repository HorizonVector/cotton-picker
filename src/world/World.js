/**
 * World – assembla la scena: cielo, nuvole, luci, terreno di gioco, paesaggio
 * (colline, montagne, lago, alberi, rocce), erba e hub centrale.
 * Le parti legate alla partita (piante, cancelli) sono in moduli separati.
 */
import * as THREE from 'three';
import { createSkyDome, createClouds, SKY_HORIZON, SUN_DIR } from './Sky.js';
import { bakeGround, createLandscape, createTrees, createRocks, GROUND_HALF } from './Terrain.js';
import { Grass } from './Grass.js';
import { Buildings, KIOSK_POS, SELL_POS, INTERACT_DISTANCE } from './Buildings.js';

export { KIOSK_POS, SELL_POS, INTERACT_DISTANCE };

export class World {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = SKY_HORIZON.clone();
    this.scene.fog = new THREE.FogExp2(SKY_HORIZON.clone(), 0.003);

    this.sky = createSkyDome();
    this.scene.add(this.sky);
    this.clouds = createClouds(30);
    this.scene.add(this.clouds);

    this._buildLights();

    // Terreno di gioco (texture cotta per partita in setField()).
    this.groundMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const groundGeo = new THREE.PlaneGeometry(GROUND_HALF * 2, GROUND_HALF * 2);
    groundGeo.rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(groundGeo, this.groundMat);
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    const land = createLandscape();
    this.landscape = land.group;
    this.water = land.water;
    this.scene.add(this.landscape);
    const trees = createTrees(380);
    this.trees = trees;
    this.scene.add(trees.trunkMesh, trees.crownMesh);
    this.rocks = createRocks(46);
    this.scene.add(this.rocks);

    this.grass = new Grass(this.scene, 90000);
    this.buildings = new Buildings(this.scene);
    this.colliders = this.buildings.colliders;
    this.groundSize = 0;
    this.envMap = null;
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5d8a3a, 1.0);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d2, 3.0);
    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera;
    cam.left = -40; cam.right = 40; cam.top = 40; cam.bottom = -40; cam.near = 1; cam.far = 260;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);
    // Controluce fredda: dà volume alle forme (qualità Media/Alta).
    this.fill = new THREE.DirectionalLight(0xa8ccff, 0.6);
    this.fill.position.set(-60, 40, -80);
    this.scene.add(this.fill);
  }

  /** Genera la mappa d'ambiente dal cielo (riflessi morbidi su tutti i materiali). */
  initEnvironment(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(createSkyDome(100));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4f8f35 }));
    ground.position.y = -5;
    envScene.add(ground);
    this.envMap = pmrem.fromScene(envScene, 0.02).texture;
    pmrem.dispose();
  }

  /** Cuoce la texture del terreno per il campo della partita corrente. */
  setField(field, size) {
    this._field = field;
    this.groundSize = size;
    const { colorTex, maskTex } = bakeGround(field, size);
    this.groundMat.map?.dispose();
    this.groundMat.map = colorTex;
    this.groundMat.needsUpdate = true;
    this.grass.uniforms.uMask.value?.dispose();
    this.grass.setMask(maskTex);
  }

  /** Applica il preset di qualità a luci, ombre, nebbia, vegetazione e dettagli. */
  applyQuality(p) {
    this.preset = p;
    this.sun.castShadow = p.shadows;
    if (this.sun.shadow.mapSize.x !== p.shadowMap) {
      this.sun.shadow.mapSize.set(p.shadowMap, p.shadowMap);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.sun.shadow.radius = p.shadowRadius;
    const ext = p.shadowExtent;
    const cam = this.sun.shadow.camera;
    cam.left = -ext; cam.right = ext; cam.top = ext; cam.bottom = -ext;
    cam.updateProjectionMatrix();
    this.scene.fog.density = p.fogDensity;
    this.fill.visible = p.fill;
    this.scene.environment = p.envMap ? this.envMap : null;
    this.scene.environmentIntensity = 0.55;
    this.hemi.intensity = p.envMap ? 0.75 : 1.15;
    this.trees.trunkMesh.count = this.trees.crownMesh.count = Math.floor(this.trees.total * p.trees);
    this.trees.crownMesh.castShadow = this.trees.trunkMesh.castShadow = p.shadows;
    this.clouds.count = Math.floor(this.clouds.userData.total * p.clouds);
    this.grass.setQuality(p);
    this.buildings.setQuality(p);
    if (this._field && this.groundSize !== p.groundTexture) this.setField(this._field, p.groundTexture);
  }

  /** Il sole segue il giocatore così la mappa d'ombra copre sempre l'area vicina. */
  followPlayer(pos) {
    this.sun.position.set(pos.x + SUN_DIR.x * 120, SUN_DIR.y * 120, pos.z + SUN_DIR.z * 120);
    this.sun.target.position.set(pos.x, 0, pos.z);
  }

  update(dt, time, camera, playerPos) {
    this.clouds.rotation.y += dt * 0.004;
    this.sky.position.copy(camera.position);
    this.grass.update(time, camera.position, playerPos);
    this.buildings.update(dt, time, playerPos || camera.position);
    if (this.water) this.water.material.color.setHSL(0.56, 0.72, 0.5 + Math.sin(time * 0.8) * 0.015);
  }
}
