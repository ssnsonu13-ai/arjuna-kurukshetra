/**
 * Objective markers: a tall shaft of saffron light standing on the ground,
 * which the HUD also points to with a chakra glyph and a distance.
 */
import {
  AdditiveBlending,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  type Scene,
} from 'three';
import { smoothstep } from '../core/math';
import { heightAt } from './terrain';

export interface Marker {
  x: number;
  y: number;
  z: number;
  label: string;
  /** Height above the ground at which the HUD glyph floats. */
  lift: number;
  /** If set, the marker follows this each frame. */
  follow: { x: number; y: number; z: number } | null;
  /** Draw the shaft of light (off for markers that ride on a moving foe). */
  pillar: boolean;
  shaft: Mesh | null;
  ring: Mesh | null;
}

function gradient(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  // texture v runs up the shaft: bright at the foot, gone at the top
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  return new CanvasTexture(c);
}

const SHAFT_HEIGHT = 46;
/** A shaft is a beacon to steer by from afar: it thins out as the camera comes up to it. */
const FADE_NEAR = 5;
const FADE_FAR = 26;

export class Markers {
  readonly list: Marker[] = [];
  private readonly shaftGeo: CylinderGeometry;
  private readonly ringGeo: RingGeometry;
  private readonly shaftMat: MeshBasicMaterial;
  private readonly ringMat: MeshBasicMaterial;

  constructor(private readonly scene: Scene) {
    this.shaftGeo = new CylinderGeometry(0.55, 0.9, SHAFT_HEIGHT, 14, 1, true);
    this.shaftGeo.translate(0, SHAFT_HEIGHT / 2, 0);
    this.ringGeo = new RingGeometry(1.5, 1.9, 40);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.shaftMat = new MeshBasicMaterial({
      color: 0xffb347,
      map: gradient(),
      transparent: true,
      opacity: 0.5,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
    });
    this.ringMat = new MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0.7,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
  }

  add(x: number, z: number, label = '', opts: { lift?: number; follow?: Marker['follow']; pillar?: boolean } = {}): Marker {
    const pillar = opts.pillar ?? true;
    const y = heightAt(x, z);
    const m: Marker = {
      x,
      y,
      z,
      label,
      lift: opts.lift ?? 2.6,
      follow: opts.follow ?? null,
      pillar,
      shaft: null,
      ring: null,
    };
    if (pillar) {
      // its own material, so each shaft can fade by its own distance from the camera
      m.shaft = new Mesh(this.shaftGeo, this.shaftMat.clone());
      m.shaft.renderOrder = 5;
      m.ring = new Mesh(this.ringGeo, this.ringMat);
      m.ring.renderOrder = 5;
      m.shaft.position.set(x, y, z);
      m.ring.position.set(x, y + 0.15, z);
      this.scene.add(m.shaft, m.ring);
    }
    this.list.push(m);
    return m;
  }

  remove(m: Marker | null): void {
    if (!m) return;
    const i = this.list.indexOf(m);
    if (i < 0) return;
    this.list.splice(i, 1);
    if (m.shaft) {
      this.scene.remove(m.shaft);
      (m.shaft.material as MeshBasicMaterial).dispose();
    }
    if (m.ring) this.scene.remove(m.ring);
  }

  clear(): void {
    while (this.list.length > 0) this.remove(this.list[0]!);
  }

  /** `camX`, `camZ`: where the camera stands, so that a shaft it has reached does not fill the screen. */
  update(t: number, camX: number, camZ: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    const glow = 0.36 + 0.2 * pulse;
    this.ringMat.opacity = 0.45 + 0.35 * pulse;
    for (const m of this.list) {
      if (m.follow) {
        m.x = m.follow.x;
        m.y = m.follow.y;
        m.z = m.follow.z;
      }
      if (m.shaft) {
        m.shaft.position.set(m.x, m.y, m.z);
        const near = smoothstep(FADE_NEAR, FADE_FAR, Math.hypot(m.x - camX, m.z - camZ));
        (m.shaft.material as MeshBasicMaterial).opacity = glow * (0.12 + 0.88 * near);
      }
      if (m.ring) {
        m.ring.position.set(m.x, m.y + 0.15, m.z);
        const s = 1 + 0.25 * pulse;
        m.ring.scale.set(s, 1, s);
        m.ring.rotation.y = t * 0.6;
      }
    }
  }
}
