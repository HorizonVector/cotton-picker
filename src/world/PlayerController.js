/**
 * PlayerController – movimento in prima persona.
 * WASD/frecce: movimento · Shift: corsa · Spazio: salto · Mouse: visuale.
 * Collisioni: confine dell'area più avanzata sbloccata (le recinzioni chiuse
 * bloccano il passaggio) + collisori circolari degli edifici dell'hub.
 */
import * as THREE from 'three';

const EYE_HEIGHT = 1.7;
const GRAVITY = 22;
const JUMP_SPEED = 7;
const BASE_SENSITIVITY = 0.0022; // radianti per pixel a sensibilità 1.0
const PLAYER_RADIUS = 0.45;

export class PlayerController {
  constructor(camera, input) {
    this.camera = camera;
    this.input = input;
    this.position = new THREE.Vector3(0, 0, 6);
    this.velocityY = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.sensitivity = 1;
    this.invertY = false;
    this.moving = false;
    this.speedNow = 0;
    this.camera.rotation.order = 'YXZ';
  }

  setState({ x, y, z, yaw, pitch }) {
    this.position.set(x, y || 0, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.velocityY = 0;
    this._applyCamera();
  }

  getState() {
    const r = (v) => Math.round(v * 100) / 100;
    return { x: r(this.position.x), y: 0, z: r(this.position.z), yaw: r(this.yaw), pitch: r(this.pitch) };
  }

  /** Aggiorna solo la visuale (mouse). */
  look() {
    const d = this.input.consumeMouse();
    const k = BASE_SENSITIVITY * this.sensitivity;
    this.yaw -= d.x * k;
    this.pitch -= d.y * k * (this.invertY ? -1 : 1);
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
  }

  update(dt, { moveSpeed, boundsHalf, colliders }) {
    const i = this.input;
    let fx = 0, fz = 0;
    if (i.isDown('KeyW') || i.isDown('ArrowUp')) fz -= 1;
    if (i.isDown('KeyS') || i.isDown('ArrowDown')) fz += 1;
    if (i.isDown('KeyA') || i.isDown('ArrowLeft')) fx -= 1;
    if (i.isDown('KeyD') || i.isDown('ArrowRight')) fx += 1;
    const len = Math.hypot(fx, fz);
    this.moving = len > 0;
    const sprint = i.isDown('ShiftLeft') || i.isDown('ShiftRight');
    const speed = moveSpeed * (sprint ? 1.6 : 1);
    this.speedNow = this.moving ? speed : 0;
    if (len > 0) {
      fx /= len; fz /= len;
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      // Ruota il vettore locale (fx, fz) attorno a Y secondo lo yaw.
      this.position.x += (fx * cos + fz * sin) * speed * dt;
      this.position.z += (-fx * sin + fz * cos) * speed * dt;
    }

    // Salto e gravità.
    const grounded = this.position.y <= 0.0001;
    if (grounded && i.isDown('Space')) this.velocityY = JUMP_SPEED;
    this.velocityY -= GRAVITY * dt;
    this.position.y = Math.max(0, this.position.y + this.velocityY * dt);
    if (this.position.y === 0) this.velocityY = Math.max(0, this.velocityY);

    // Confini dell'area sbloccata.
    const lim = boundsHalf - 0.6;
    this.position.x = Math.max(-lim, Math.min(lim, this.position.x));
    this.position.z = Math.max(-lim, Math.min(lim, this.position.z));

    // Collisori circolari: spinge fuori il giocatore.
    for (const c of colliders) {
      const dx = this.position.x - c.x, dz = this.position.z - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.r + PLAYER_RADIUS;
      if (d < min && d > 1e-4) {
        this.position.x = c.x + (dx / d) * min;
        this.position.z = c.z + (dz / d) * min;
      }
    }
    this._applyCamera();
  }

  _applyCamera() {
    this.camera.position.set(this.position.x, this.position.y + EYE_HEIGHT, this.position.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
