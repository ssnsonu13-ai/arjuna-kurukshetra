/**
 * War elephants. Unlike soldiers and horses there are only ever a few on the
 * field at once, so each is an ordinary scene-graph hierarchy with jointed
 * legs, trunk, ears and tail.
 *
 * Local frame: origin on the ground under the middle of the body, +Z forward.
 */
import { Group, Mesh, Object3D, type BufferGeometry } from 'three';
import { ball, box, cone, cyl, limb, merge, sphere } from './geo';
import { PAL } from './palette';
import { PAINT } from './rig';

const HIDE = 0x6f6a66;
const HIDE_DARK = 0x58534f;
const LEG = 1.75;

/** Skeleton root for whoever rides in the howdah. */
export const ELEPHANT_RIDER = { x: 0, y: 3.32, z: -0.25 } as const;
/** Centre and radius of the head, the weak point (the frontal globes). */
export const ELEPHANT_HEAD = { y: 2.95, z: 2.15, r: 0.85 } as const;
export const ELEPHANT_RADIUS = 1.55;
export const ELEPHANT_HEIGHT = 3.3;

export interface ElephantModel {
  group: Group;
  body: Object3D;
  head: Object3D;
  trunk: Object3D[];
  ears: Object3D[];
  legs: Object3D[];
  tail: Object3D;
}

function mesh(geo: BufferGeometry, shadows: boolean): Mesh {
  const m = new Mesh(geo, PAINT);
  m.castShadow = shadows;
  return m;
}

export function buildElephant(cloth: number, trim: number, shadows: boolean): ElephantModel {
  const group = new Group();

  // --- body, caparison and howdah ---
  const body = new Object3D();
  body.add(
    mesh(
      merge([
        sphere(1, HIDE, { t: [0, 2.2, 0], s: [1.05, 0.98, 1.8] }, 10, 8),
        sphere(0.7, HIDE, { t: [0, 2.75, -0.5], s: [1.1, 0.6, 1.4] }, 8, 6),
        // caparison: a cloth over the back with a bordered hem
        box(2.16, 0.08, 1.9, cloth, { t: [0, 3.14, -0.1] }),
        box(0.07, 1.25, 1.9, cloth, { t: [1.08, 2.5, -0.1], r: [0, 0, 0.08] }),
        box(0.07, 1.25, 1.9, cloth, { t: [-1.08, 2.5, -0.1], r: [0, 0, -0.08] }),
        box(0.09, 0.12, 1.94, trim, { t: [1.13, 1.9, -0.1] }),
        box(0.09, 0.12, 1.94, trim, { t: [-1.13, 1.9, -0.1] }),
        // howdah: a railed platform
        box(1.5, 0.12, 1.7, PAL.wood, { t: [0, 3.25, -0.15] }),
        box(1.5, 0.45, 0.07, PAL.woodDark, { t: [0, 3.5, 0.7] }),
        box(1.5, 0.45, 0.07, PAL.woodDark, { t: [0, 3.5, -1.0] }),
        box(0.07, 0.45, 1.7, PAL.woodDark, { t: [0.75, 3.5, -0.15] }),
        box(0.07, 0.45, 1.7, PAL.woodDark, { t: [-0.75, 3.5, -0.15] }),
        box(1.56, 0.05, 0.1, trim, { t: [0, 3.74, 0.7] }),
        box(1.56, 0.05, 0.1, trim, { t: [0, 3.74, -1.0] }),
        // bells on the flank
        ball(0.09, trim, { t: [1.16, 1.78, 0.5] }, 0),
        ball(0.09, trim, { t: [-1.16, 1.78, 0.5] }, 0),
      ]),
      shadows,
    ),
  );
  group.add(body);

  // --- head ---
  const head = new Object3D();
  head.position.set(0, 2.55, 1.55);
  head.add(
    mesh(
      merge([
        sphere(0.72, HIDE, { t: [0, 0.05, 0.55], s: [1, 1.12, 1] }, 9, 7),
        ball(0.34, HIDE, { t: [0.26, 0.62, 0.5] }),
        ball(0.34, HIDE, { t: [-0.26, 0.62, 0.5] }),
        // frontal ornament
        ball(0.3, trim, { t: [0, 0.42, 1.14], s: [1, 1.2, 0.3] }, 1),
        ball(0.09, 0xd03a4a, { t: [0, 0.46, 1.25] }, 0),
        ball(0.05, 0x161210, { t: [0.56, 0.12, 0.92] }, 0),
        ball(0.05, 0x161210, { t: [-0.56, 0.12, 0.92] }, 0),
        cone(0.1, 1.05, PAL.bone, { t: [0.36, -0.42, 1.42], r: [1.2, 0, 0.1] }, 6),
        cone(0.1, 1.05, PAL.bone, { t: [-0.36, -0.42, 1.42], r: [1.2, 0, -0.1] }, 6),
        cyl(0.11, 0.11, 0.1, trim, { t: [0.34, -0.55, 1.08], r: [1.2, 0, 0.1] }, 6),
        cyl(0.11, 0.11, 0.1, trim, { t: [-0.34, -0.55, 1.08], r: [1.2, 0, -0.1] }, 6),
      ]),
      shadows,
    ),
  );
  group.add(head);

  const ears: Object3D[] = [];
  for (const sx of [1, -1]) {
    const ear = new Object3D();
    ear.position.set(0.6 * sx, 0.3, 0.42);
    ear.add(mesh(ball(0.62, HIDE_DARK, { t: [0.3 * sx, -0.12, -0.22], s: [0.12, 1.1, 0.9] }), shadows));
    head.add(ear);
    ears.push(ear);
  }

  const trunk: Object3D[] = [];
  let parent: Object3D = head;
  const radii = [0.27, 0.22, 0.17, 0.13, 0.095];
  for (let i = 0; i < 4; i++) {
    const seg = new Object3D();
    if (i === 0) seg.position.set(0, -0.28, 1.12);
    else seg.position.set(0, -0.5, 0);
    seg.add(mesh(limb(0.54, radii[i]!, radii[i + 1]!, HIDE, 7), shadows));
    parent.add(seg);
    trunk.push(seg);
    parent = seg;
  }

  // --- legs ---
  const legs: Object3D[] = [];
  const hips: readonly [number, number][] = [
    [0.62, 1.08],
    [-0.62, 1.08],
    [0.62, -1.05],
    [-0.62, -1.05],
  ];
  const legGeo = merge([
    limb(LEG, 0.36, 0.31, HIDE, 8),
    cyl(0.33, 0.34, 0.14, HIDE_DARK, { t: [0, -LEG + 0.07, 0] }, 8),
    box(0.4, 0.07, 0.1, PAL.bone, { t: [0, -LEG + 0.05, 0.3] }),
  ]);
  for (const [hx, hz] of hips) {
    const leg = new Object3D();
    leg.position.set(hx, LEG, hz);
    leg.add(mesh(legGeo, shadows));
    group.add(leg);
    legs.push(leg);
  }

  const tail = new Object3D();
  tail.position.set(0, 2.5, -1.74);
  tail.add(mesh(merge([limb(1.1, 0.07, 0.03, HIDE_DARK, 5), ball(0.08, 0x2a2624, { t: [0, -1.12, 0] }, 0)]), shadows));
  group.add(tail);

  return { group, body, head, trunk, ears, legs, tail };
}

const LEG_OFFSETS = [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5];

/**
 * @param phase stride phase
 * @param stride 0 standing .. 1 charging
 * @param t clock, for idle motion
 * @param rage 0..1: trunk up, head thrown back
 */
export function animateElephant(m: ElephantModel, phase: number, stride: number, t: number, rage: number): void {
  const amp = 0.34 * stride;
  for (let i = 0; i < 4; i++) {
    m.legs[i]!.rotation.x = -amp * Math.sin(phase + LEG_OFFSETS[i]!);
  }
  m.body.rotation.z = 0.03 * stride * Math.sin(phase);
  m.body.position.y = 0.05 * stride * Math.abs(Math.sin(phase * 2));
  m.head.rotation.x = 0.05 * Math.sin(phase * 2) * stride - 0.42 * rage + 0.03 * Math.sin(t * 0.9);
  m.head.rotation.y = 0.08 * Math.sin(t * 0.6) * (1 - rage);
  for (let i = 0; i < m.trunk.length; i++) {
    const idle = 0.1 * Math.sin(t * 1.3 + i * 0.8) - 0.06;
    m.trunk[i]!.rotation.x = idle * (1 - rage) - (0.75 - i * 0.05) * rage;
    m.trunk[i]!.rotation.z = 0.06 * Math.sin(t * 0.9 + i) * (1 - rage);
  }
  const flap = 0.28 + 0.3 * Math.sin(t * 2.2) + 0.5 * rage;
  m.ears[0]!.rotation.y = flap;
  m.ears[1]!.rotation.y = -flap;
  m.tail.rotation.x = 0.2 + 0.18 * Math.sin(t * 1.7);
}

/** A standing elephant baked into one geometry, for the hosts on the horizon. */
export function standingElephantGeometry(cloth: number, trim: number): BufferGeometry {
  const model = buildElephant(cloth, trim, false);
  animateElephant(model, 0, 0, 0, 0);
  model.group.updateMatrixWorld(true);
  const parts: BufferGeometry[] = [];
  model.group.traverse((o) => {
    if (o instanceof Mesh) {
      const g = (o.geometry as BufferGeometry).clone();
      g.applyMatrix4(o.matrixWorld);
      parts.push(g);
    }
  });
  return merge(parts);
}
