/**
 * Models made in Blender (tools/blender), loaded before the game builds its
 * figures. Each is optional: if a file cannot be had, the figure is sculpted
 * in code as before, so a slow or failed download never stops the game.
 */
import { BufferAttribute, type BufferGeometry, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useModelBody } from './body';
import { P } from './skeleton';

/** Set once the game has started without the models: one that arrives later is not used. */
let tooLate = false;

/** The game is starting: from here on, a model still on its way is let go. */
export function closeModels(): void {
  tooLate = true;
}

/** Load the hero body; resolves false (and leaves the clay body in use) on any failure. */
export async function loadModels(lite: boolean): Promise<boolean> {
  try {
    const url = new URL(`../models/hero-body${lite ? '-lite' : ''}.glb`, location.href).href;
    const gltf = await new GLTFLoader().loadAsync(url);
    let mesh: SkinnedMesh | null = null;
    gltf.scene.traverse((o) => {
      if (!mesh && (o as SkinnedMesh).isSkinnedMesh) mesh = o as SkinnedMesh;
    });
    if (!mesh) return false;
    const m = mesh as SkinnedMesh;
    if (tooLate) return false;
    useModelBody(readBody(m.geometry, m.skeleton.bones.map((b) => b.name)));
    return true;
  } catch (err) {
    console.warn('[models] using the sculpted body:', err);
    return false;
  }
}

function floats(g: BufferGeometry, name: string, size: number): Float32Array {
  const a = g.getAttribute(name) as BufferAttribute;
  const out = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++) {
    for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
  }
  return out;
}

function readBody(g: BufferGeometry, boneNames: string[]): Parameters<typeof useModelBody>[0] {
  const count = g.getAttribute('position').count;
  // the bones of the file, renumbered as the game's body parts
  const toPart = boneNames.map((n) => {
    const i = (P as Record<string, number>)[n];
    if (i === undefined) throw new Error(`unknown bone ${n}`);
    return i;
  });
  const joints = g.getAttribute('skinIndex') as BufferAttribute;
  const skinIndex = new Uint16Array(count * 4);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 4; k++) skinIndex[i * 4 + k] = toPart[joints.getComponent(i, k)] ?? 0;
  }
  const regionAttr = g.getAttribute('_region') ?? g.getAttribute('_REGION');
  if (!regionAttr) throw new Error('no _REGION attribute');
  const region = new Uint8Array(count);
  for (let i = 0; i < count; i++) region[i] = Math.round(regionAttr.getX(i));
  const color = g.getAttribute('color');
  let ao: Float32Array | null = null;
  if (color) {
    ao = new Float32Array(count);
    for (let i = 0; i < count; i++) ao[i] = color.getX(i);
  }
  const idx = g.getIndex();
  if (!idx) throw new Error('no index');
  return {
    position: floats(g, 'position', 3),
    normal: floats(g, 'normal', 3),
    index: Uint32Array.from(idx.array as ArrayLike<number>),
    region,
    ao,
    skinIndex,
    skinWeight: floats(g, 'skinWeight', 4),
  };
}
