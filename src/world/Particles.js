/**
 * Particles – batuffoli che volano dalla pianta verso il giocatore quando si raccoglie,
 * e scintille dorate per vendite/acquisti. Pool fisso di mesh riutilizzate.
 */
import * as THREE from 'three';

export class Particles {
  constructor(scene, size = 80) {
    this.scene = scene;
    const geo = new THREE.IcosahedronGeometry(0.08, 0);
    this.pool = [];
    for (let i = 0; i < size; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      scene.add(m);
      this.pool.push({ mesh: m, life: 0, max: 1, from: new THREE.Vector3(), vel: new THREE.Vector3(), target: null });
    }
  }

  _take() {
    return this.pool.find((p) => p.life <= 0) || this.pool[0];
  }

  /** Batuffoli che volano verso `targetObj` (es. la camera). */
  burst(from, count, targetObj, color = 0xffffff) {
    for (let i = 0; i < count; i++) {
      const p = this._take();
      p.mesh.position.copy(from).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, Math.random() * 0.3, (Math.random() - 0.5) * 0.5));
      p.vel.set((Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2);
      p.mesh.material.color.set(color);
      p.mesh.material.opacity = 1;
      p.mesh.visible = true;
      p.mesh.scale.setScalar(1 + Math.random());
      p.life = p.max = 0.6 + Math.random() * 0.3;
      p.target = targetObj;
    }
  }

  update(dt) {
    const tmp = new THREE.Vector3();
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const t = 1 - p.life / p.max;
      if (p.target && t > 0.35) {
        // Seconda fase: attrazione verso il giocatore (lo "zaino").
        tmp.copy(p.target.position).sub(p.mesh.position);
        tmp.y -= 0.6;
        p.vel.lerp(tmp.multiplyScalar(6), Math.min(1, dt * 8));
      } else {
        p.vel.y -= 6 * dt;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.material.opacity = 1 - t * t;
      if (p.life <= 0) p.mesh.visible = false;
    }
  }
}
