/**
 * World – assembla la scena: cielo, nuvole, luci, terreno di gioco, paesaggio
 * (colline, montagne, lago, alberi, rocce), erba e hub centrale.
 * Le parti legate alla partita (piante, cancelli) sono in moduli separati.
 */
import * as THREE from 'three';
import { createSkyDome, createClouds, updateSkyDome, SKY_HORIZON } from './Sky.js';
import { DayCycle } from './DayCycle.js';
import { bakeGround, bakeHeightTexture, groundGeometry, createLandscape, createTrees, createRocks } from './Terrain.js';
import { Grass } from './Grass.js';
import { Decor } from './Decor.js';
import { windUniform } from './Vegetation.js';
import { Countryside } from './Countryside.js';
import { Buildings, KIOSK_POS, SELL_POS, INTERACT_DISTANCE } from './Buildings.js';

export { KIOSK_POS, SELL_POS, INTERACT_DISTANCE };

export class World {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = SKY_HORIZON.clone();
    this.scene.fog = new THREE.FogExp2(SKY_HORIZON.clone(), 0.003);

    this.sky = createSkyDome();
    this.scene.add(this.sky);
    this.clouds = createClouds(26);
    this.scene.add(this.clouds);

    this._buildLights();
    this.cycle = new DayCycle();

    // Terreno di gioco (texture cotta per partita in setField()).
    this.groundMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    this.ground = new THREE.Mesh(groundGeometry(), this.groundMat);
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    const land = createLandscape();
    this.landscape = land.group;
    this.water = land.water;
    this.scene.add(this.landscape);
    const trees = createTrees(300);
    this.trees = trees;
    this.scene.add(trees.group);
    this.decor = new Decor(this.scene);
    this.rocks = createRocks(46);
    this.scene.add(this.rocks);
    this.countryside = new Countryside(this.scene);

    this.grass = new Grass(this.scene, 160000);
    this.grass.setHeight(bakeHeightTexture());
    this.buildings = new Buildings(this.scene);
    this.colliders = [...this.buildings.colliders, ...this.decor.colliders];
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
    this.setTime(this.cycle.t);
    this.trees.setDensity(p.trees);
    this.clouds.count = Math.floor(this.clouds.userData.total * p.clouds);
    this.grass.setQuality(p);
    this.buildings.setQuality(p);
    this.countryside.setQuality(p);
    if (this._field && this.groundSize !== p.groundTexture) this.setField(this._field, p.groundTexture);
  }

  /** Il sole segue il giocatore così la mappa d'ombra copre sempre l'area vicina. */
  followPlayer(pos) {
    const d = this.cycle.lightDir;
    this.sun.position.set(pos.x + d.x * 120, d.y * 120, pos.z + d.z * 120);
    this.sun.target.position.set(pos.x, 0, pos.z);
  }

  /**
   * Imposta l'ora del giorno (0..1) e aggiorna cielo, luci, nebbia, nuvole e lampioni.
   */
  setTime(t) {
    const c = this.cycle.set(t);
    updateSkyDome(this.sky, c);
    this.scene.background.copy(c.horizon);
    this.scene.fog.color.copy(c.horizon).lerp(c.zenith, 0.15);
    this.sun.color.copy(c.light);
    this.sun.intensity = c.lightI;
    this.hemi.color.copy(c.hemiSky);
    this.hemi.groundColor.copy(c.hemiGround);
    const envOn = this.preset?.envMap;
    this.hemi.intensity = c.hemiI * (envOn ? 0.75 : 1.15);
    this.scene.environmentIntensity = 0.55 * (0.2 + 0.8 * c.daylight);
    this.fill.intensity = 0.6 * (0.3 + 0.7 * c.daylight);
    this.clouds.material.color.copy(c.cloud);
    // Di giorno lampioni e finestre restano spenti.
    this.buildings.setNight(c.night);
    this.countryside.setNight(c.night);
    this.water.material.emissive?.setRGB(0, 0, 0);
  }

  update(dt, time, camera, playerPos) {
    this.clouds.material.uniforms.uRot.value += dt * 0.004;
    this.clouds.material.uniforms.uSunDir.value.copy(this.cycle.sunDir);
    this.sky.position.copy(camera.position);
    this.grass.update(time, camera.position, playerPos);
    this.buildings.update(dt, time, playerPos || camera.position);
    windUniform.value = time;
    this.countryside.update(dt);
    if (this.water) this.water.material.color.setHSL(0.56, 0.72, 0.5 + Math.sin(time * 0.8) * 0.015);
  }
}
