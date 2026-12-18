/**
 * Writes the game's hero body and its skeleton's rest pose to JSON, for
 * build_hero.py to rebuild in Blender. Run: npx vite-node tools/blender/export-body.ts OUT.json
 */
import { writeFileSync } from 'node:fs';
import { bodyForExport } from '../../src/art/body';
import { P } from '../../src/art/skeleton';

const b = bodyForExport();
const out = {
  parts: Object.keys(P),
  rest: b.rest,
  position: Array.from(b.position),
  normal: Array.from(b.normal),
  index: Array.from(b.index),
  region: Array.from(b.region),
  skinIndex: Array.from(b.skinIndex),
  skinWeight: Array.from(b.skinWeight),
};
writeFileSync(process.argv[2]!, JSON.stringify(out));
console.log(`body: ${b.position.length / 3} vertices, ${b.index.length / 3} triangles`);
