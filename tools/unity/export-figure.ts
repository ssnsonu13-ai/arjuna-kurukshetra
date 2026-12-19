/**
 * Writes one of the game's figures, dressed, in its sculpting (rest) pose to
 * JSON, for tools/unity/build_figure.py to rig in Blender for Unity.
 * Every mesh comes with the body part it rides on; the body keeps its skin weights.
 *   npx vite-node tools/unity/export-figure.ts arjuna OUT.json
 */
import { writeFileSync } from 'node:fs';
import { BufferGeometry, Matrix4, Mesh, Vector3 } from 'three';
import { HeroRig } from '../../src/art/rig';
import * as F from '../../src/art/figures';
import { PAL } from '../../src/art/palette';
import { P } from '../../src/art/skeleton';

const looks: Record<string, F.Look> = {
  arjuna: F.LOOK_ARJUNA,
  krishna: F.LOOK_KRISHNA,
  // a Kaurava foot-soldier: bronze mail, iron helmet, crimson cloth
  soldier: {
    skin: PAL.skinB, hair: PAL.hair, dhoti: PAL.crimsonDeep, sash: PAL.crimson,
    armor: PAL.bronze, trim: PAL.goldDeep, headgear: 'helmet', headgearColor: PAL.iron,
    beard: PAL.hair, bracers: PAL.leather,
  },
};
const name = process.argv[2] ?? 'arjuna';
const look = looks[name];
if (!look) throw new Error(`unknown figure ${name}`);

const rig = new HeroRig(look, 1, false) as unknown as {
  pose: Record<string, number>; solve(): void; settleCloth(): void; group: { children: unknown[] };
  m: Matrix4[]; rigid: { mesh: Mesh; part: number }[]; meshes: Mesh[];
  strands: { mesh: Mesh; spec: { part: number }; step(m: Matrix4[], dt: number, t: number, c: unknown[]): void }[];
  body: Mesh; hull: { update(m: Matrix4[], s: number): void; capsules: unknown[] };
};
// the sculpting pose (see REST in src/art/body.ts)
rig.pose.lAbd = 0.78; rig.pose.rAbd = 0.78; rig.pose.lHipAbd = 0.13; rig.pose.rHipAbd = 0.13;
rig.solve();
rig.hull.update(rig.m, 1);
for (let i = 0; i < 240; i++) for (const s of rig.strands) s.step(rig.m, 1 / 60, i / 60, rig.hull.capsules);

const parts = Object.keys(P).filter((k) => isNaN(Number(k)));
const out: { parts: string[]; meshes: unknown[] } = { parts, meshes: [] };
const v = new Vector3();
function dump(label: string, geo: BufferGeometry, matrix: Matrix4 | null, part: number, skinned: boolean): void {
  const pos = geo.getAttribute('position');
  if (!pos || pos.count === 0) return;
  const col = geo.getAttribute('color');
  const position: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (matrix) v.applyMatrix4(matrix);
    position.push(+v.x.toFixed(5), +v.y.toFixed(5), +v.z.toFixed(5));
  }
  const color: number[] = [];
  if (col) for (let i = 0; i < col.count; i++) color.push(+col.getX(i).toFixed(4), +col.getY(i).toFixed(4), +col.getZ(i).toFixed(4));
  const index = geo.index ? Array.from(geo.index.array) : Array.from({ length: pos.count }, (_, i) => i);
  const m: Record<string, unknown> = { label, part, position, color, index };
  if (skinned) {
    const si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight');
    m.skinIndex = Array.from(si.array); m.skinWeight = Array.from(sw.array).map((x) => +Number(x).toFixed(4));
  }
  out.meshes.push(m);
}
dump('body', rig.body.geometry, null, P.Pelvis, true);
for (const r of rig.rigid) dump(`rigid-${parts[r.part]}`, r.mesh.geometry, rig.m[r.part]!, r.part, false);
rig.meshes.forEach((mesh, i) => { if (mesh.visible) dump(`wear-${parts[i]}`, mesh.geometry, rig.m[i]!, i, false); });
for (const s of rig.strands) dump(`strand-${parts[s.spec.part]}`, s.mesh.geometry, null, s.spec.part, false);
writeFileSync(process.argv[3]!, JSON.stringify(out));
console.log(name, out.meshes.map((m) => (m as { label: string; position: number[] }).label + ':' + (m as { position: number[] }).position.length / 3).join(' '));
