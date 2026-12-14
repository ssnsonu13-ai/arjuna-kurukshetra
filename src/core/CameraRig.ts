/**
 * Third-person camera: orbits a point above the hero's shoulder, pulls in for
 * a steady aim, pulls back when he mounts the chariot, and can be taken over
 * by scripted shots for the story scenes.
 */
import { PerspectiveCamera, Vector3 } from 'three';
import { heightAt } from '../world/terrain';
import { clamp, damp, easeInOut, lerp } from './math';

export interface Followed {
  x: number;
  y: number;
  z: number;
  mounted: boolean;
}

const LOOK_SCALE = 0.0023;
const PITCH_MIN = -1.2;
const PITCH_MAX = 1.15;

export class CameraRig {
  /** Heading of the view: forward is (sin yaw, cos yaw) on the ground plane. */
  yaw = Math.PI / 2;
  /** Elevation of the view; positive looks up. */
  pitch = -0.12;
  /** Unit vector the camera looks along (ignoring shake and scripted shots). */
  readonly forward = new Vector3(1, 0, 0);
  /** Where the aiming ray starts. */
  readonly origin = new Vector3();
  /** 0 = normal view, 1 = fully zoomed for a steady aim. */
  focus = 0;
  shakeEnabled = true;

  private readonly pivot = new Vector3();
  private readonly look = new Vector3();
  private dist = 4.3;
  private side = 0.62;
  private lift = 0.35;
  private trauma = 0;
  private fresh = true;

  private shotK = 0;
  private shotGoal = 0;
  private shotRate = 1;
  private readonly shotPos = new Vector3();
  /** What a scripted shot is looking at (the shadows are centred here while one runs). */
  readonly shotLook = new Vector3();
  private shotFov = 50;

  constructor(readonly camera: PerspectiveCamera) {}

  /** Turn the view by a mouse/touch movement in pixels. */
  addLook(dx: number, dy: number, sensitivity: number, invertY: boolean): void {
    const k = LOOK_SCALE * sensitivity * lerp(1, 0.45, this.focus);
    this.yaw -= dx * k;
    this.pitch = clamp(this.pitch - dy * k * (invertY ? -1 : 1), PITCH_MIN, PITCH_MAX);
  }

  /** Point the view along a heading at once (after a teleport or a scene change). */
  face(yaw: number, pitch = -0.12): void {
    this.yaw = yaw;
    this.pitch = pitch;
    this.fresh = true;
  }

  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Blend to a fixed viewpoint over `seconds`. */
  setShot(px: number, py: number, pz: number, lx: number, ly: number, lz: number, fov = 50, seconds = 1.2): void {
    this.shotPos.set(px, py, pz);
    this.shotLook.set(lx, ly, lz);
    this.shotFov = fov;
    this.shotGoal = 1;
    this.shotRate = seconds > 0 ? 1 / seconds : 1000;
    if (seconds <= 0) this.shotK = 1;
  }

  /** Slide a running shot to a new viewpoint without blending back to the hero. */
  moveShot(px: number, py: number, pz: number, lx: number, ly: number, lz: number): void {
    this.shotPos.set(px, py, pz);
    this.shotLook.set(lx, ly, lz);
  }

  clearShot(seconds = 1): void {
    this.shotGoal = 0;
    this.shotRate = seconds > 0 ? 1 / seconds : 1000;
    if (seconds <= 0) this.shotK = 0;
  }

  get inShot(): boolean {
    return this.shotGoal > 0 || this.shotK > 0;
  }

  /**
   * @param focusing the player is holding a steady aim
   * @param rush 0..1 sense of speed (sprint, gallop) that widens the view
   */
  update(dt: number, who: Followed, focusing: boolean, rush: number): void {
    const cam = this.camera;
    const ty = who.y + (who.mounted ? 2.0 : 1.62);
    if (this.fresh) this.pivot.set(who.x, ty, who.z);
    else {
      this.pivot.x = damp(this.pivot.x, who.x, 22, dt);
      this.pivot.z = damp(this.pivot.z, who.z, 22, dt);
      this.pivot.y = damp(this.pivot.y, ty, 12, dt);
    }
    this.focus = this.fresh ? (focusing ? 1 : 0) : damp(this.focus, focusing ? 1 : 0, 11, dt);
    const f = this.focus;
    const wantDist = who.mounted ? lerp(8.4, 3.6, f) : lerp(3.8, 2.0, f);
    const wantSide = who.mounted ? lerp(1.25, 0.95, f) : lerp(0.62, 0.52, f);
    const wantLift = who.mounted ? lerp(1.55, 0.8, f) : lerp(0.42, 0.16, f);
    if (this.fresh) {
      this.dist = wantDist;
      this.side = wantSide;
      this.lift = wantLift;
    } else {
      this.dist = damp(this.dist, wantDist, 9, dt);
      this.side = damp(this.side, wantSide, 9, dt);
      this.lift = damp(this.lift, wantLift, 9, dt);
    }
    this.fresh = false;

    const cp = Math.cos(this.pitch);
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);
    this.forward.set(sy * cp, Math.sin(this.pitch), cy * cp);
    // the figure's right-hand side for this heading
    const rx = -cy;
    const rz = sy;
    const o = this.origin;
    o.set(
      this.pivot.x - this.forward.x * this.dist + rx * this.side,
      this.pivot.y - this.forward.y * this.dist + this.lift,
      this.pivot.z - this.forward.z * this.dist + rz * this.side,
    );
    const floor = heightAt(o.x, o.z) + 0.35;
    if (o.y < floor) o.y = floor;

    cam.position.copy(o);
    this.look.copy(o).addScaledVector(this.forward, 30);

    // scripted shot
    if (this.shotK !== this.shotGoal) {
      const step = this.shotRate * dt;
      this.shotK = this.shotGoal > this.shotK ? Math.min(this.shotGoal, this.shotK + step) : Math.max(this.shotGoal, this.shotK - step);
    }
    let fov = lerp((cam.aspect < 1 ? 76 : 60) + rush * 7, cam.aspect < 1 ? 44 : 34, f);
    if (this.shotK > 0) {
      const k = easeInOut(this.shotK);
      cam.position.lerp(this.shotPos, k);
      this.look.lerp(this.shotLook, k);
      fov = lerp(fov, this.shotFov, k);
    }
    cam.lookAt(this.look);

    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.7);
      if (this.shakeEnabled) {
        const s = this.trauma * this.trauma;
        cam.position.x += (Math.random() - 0.5) * s * 0.45;
        cam.position.y += (Math.random() - 0.5) * s * 0.45;
        cam.position.z += (Math.random() - 0.5) * s * 0.45;
        cam.rotateZ((Math.random() - 0.5) * s * 0.05);
      }
    }
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
