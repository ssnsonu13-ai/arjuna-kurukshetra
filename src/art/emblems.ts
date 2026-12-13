/**
 * War standards. The devices are the ones the Mahabharata gives its heroes:
 *
 *  - Arjuna: the ape (Hanuman) - "kapi-dhvaja", Gita 1.20
 *  - Bhishma: a palmyra of gold with five stars, on blue (Bhishma Parva / Virata Parva)
 *  - Drona: a golden altar with a water-pot and a bow (Bhishma Parva)
 *  - Karna: the elephant's girth-rope, hasti-kakshya (Drona Parva / Karna Parva)
 *  - Jayadratha: a silver boar (Bhishma Parva / Drona Parva)
 *
 * The plain host banners (pandava, kaurava, trigarta) are this game's own.
 *
 * They are drawn at start-up on small canvases; no image files are shipped.
 */
import { CanvasTexture, SRGBColorSpace } from 'three';

export type EmblemId = 'kapi' | 'palmyra' | 'altar' | 'rope' | 'boar' | 'pandava' | 'kaurava' | 'trigarta';

const W = 128;
const H = 176;

function field(ctx: CanvasRenderingContext2D, top: string, bottom: string, border: string): void {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = border;
  ctx.lineWidth = 7;
  ctx.strokeRect(5, 5, W - 10, H - 10);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(13, 13, W - 26, H - 26);
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

/** Hanuman leaping with his mace, tail curled over his head. */
function drawKapi(ctx: CanvasRenderingContext2D): void {
  field(ctx, '#e8611c', '#b3261e', '#f4cf63');
  ctx.fillStyle = '#f7d774';
  ctx.strokeStyle = '#f7d774';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // tail: a long curl rising behind the back
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(52, 112);
  ctx.bezierCurveTo(14, 118, 12, 58, 40, 46);
  ctx.bezierCurveTo(58, 38, 62, 62, 46, 62);
  ctx.stroke();
  // torso, leaning into the leap
  ctx.beginPath();
  ctx.moveTo(50, 118);
  ctx.quadraticCurveTo(52, 84, 72, 72);
  ctx.quadraticCurveTo(88, 76, 84, 98);
  ctx.quadraticCurveTo(74, 122, 50, 118);
  ctx.fill();
  // legs
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(56, 114);
  ctx.lineTo(40, 134);
  ctx.lineTo(54, 148);
  ctx.moveTo(70, 112);
  ctx.lineTo(82, 132);
  ctx.lineTo(70, 150);
  ctx.stroke();
  // head with muzzle and crown
  ctx.beginPath();
  ctx.arc(82, 60, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(92, 65, 7, 5, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(72, 51);
  ctx.lineTo(77, 38);
  ctx.lineTo(82, 47);
  ctx.lineTo(87, 37);
  ctx.lineTo(92, 51);
  ctx.closePath();
  ctx.fill();
  // arm raised with the mace
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(78, 80);
  ctx.lineTo(100, 66);
  ctx.lineTo(104, 44);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(104, 50);
  ctx.lineTo(104, 26);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(104, 24, 9, 0, Math.PI * 2);
  ctx.fill();
  // other arm thrown forward
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(72, 84);
  ctx.lineTo(96, 96);
  ctx.stroke();
}

/** The grandsire's device: a palmyra of gold and five stars, on a blue flag. */
function drawPalmyra(ctx: CanvasRenderingContext2D): void {
  field(ctx, '#27356b', '#151c3d', '#d9dde6');
  ctx.strokeStyle = '#f0c75a';
  ctx.fillStyle = '#f0c75a';
  ctx.lineCap = 'round';
  // the trunk, a little thicker at the foot
  ctx.beginPath();
  ctx.moveTo(57, 158);
  ctx.quadraticCurveTo(58, 118, 60, 84);
  ctx.lineTo(68, 84);
  ctx.quadraticCurveTo(70, 118, 71, 158);
  ctx.closePath();
  ctx.fill();
  // the crown: a fan of stiff leaves, as a palmyra carries them
  const cx = 64;
  const cy = 84;
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * 0.92 + (i / 8) * Math.PI * 1.16;
    const len = 38 + (i % 2) * 5;
    const ux = Math.cos(a);
    const uy = Math.sin(a) * 0.92;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + ux * len * 0.55 - uy * 6, cy + uy * len * 0.55 + ux * 6);
    ctx.lineTo(cx + ux * len, cy + uy * len);
    ctx.lineTo(cx + ux * len * 0.55 + uy * 6, cy + uy * len * 0.55 - ux * 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f3f5fa';
  star(ctx, 64, 27, 6);
  star(ctx, 36, 33, 5);
  star(ctx, 92, 33, 5);
  star(ctx, 23, 52, 5);
  star(ctx, 105, 52, 5);
}

/** The teacher's device: a golden altar, a water-pot standing on it, and a bow. */
function drawAltar(ctx: CanvasRenderingContext2D): void {
  field(ctx, '#2a211c', '#120e0c', '#f4cf63');
  ctx.fillStyle = '#f4cf63';
  ctx.strokeStyle = '#f4cf63';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // the altar: three courses of brick, widest at the foot
  ctx.fillRect(28, 132, 72, 14);
  ctx.fillRect(36, 118, 56, 14);
  ctx.fillRect(44, 104, 40, 14);
  // the water-pot (kamandalu): belly, neck, lip and spout
  ctx.beginPath();
  ctx.ellipse(64, 86, 17, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(58, 62, 12, 12);
  ctx.fillRect(53, 58, 22, 6);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(79, 84);
  ctx.quadraticCurveTo(94, 80, 94, 66);
  ctx.stroke();
  // the bow, strung, arching over both
  ctx.beginPath();
  ctx.moveTo(22, 96);
  ctx.quadraticCurveTo(64, -8, 106, 96);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, 96);
  ctx.lineTo(106, 96);
  ctx.stroke();
  // joints between the courses
  ctx.strokeStyle = '#8a5a12';
  ctx.beginPath();
  ctx.moveTo(37, 132);
  ctx.lineTo(91, 132);
  ctx.moveTo(45, 118);
  ctx.lineTo(83, 118);
  ctx.stroke();
}

/** The golden elephant-rope of Karna. */
function drawRope(ctx: CanvasRenderingContext2D): void {
  field(ctx, '#7a1a1f', '#2b0c10', '#f4cf63');
  ctx.strokeStyle = '#f4cf63';
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.lineWidth = pass === 0 ? 9 : 2;
    ctx.strokeStyle = pass === 0 ? '#f4cf63' : '#8a5a12';
    ctx.setLineDash(pass === 0 ? [] : [5, 6]);
    ctx.beginPath();
    ctx.ellipse(64, 84, 34, 46, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(30, 84);
    ctx.bezierCurveTo(48, 62, 80, 106, 98, 84);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = '#f4cf63';
  ctx.beginPath();
  ctx.arc(64, 38, 8, 0, Math.PI * 2);
  ctx.arc(64, 130, 8, 0, Math.PI * 2);
  ctx.fill();
}

/** The silver boar of the king of Sindhu. */
function drawBoar(ctx: CanvasRenderingContext2D): void {
  field(ctx, '#3b2a55', '#1c1430', '#c9ced6');
  ctx.fillStyle = '#d9dde6';
  ctx.strokeStyle = '#d9dde6';
  ctx.lineCap = 'round';
  // body
  ctx.beginPath();
  ctx.ellipse(58, 92, 36, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // head and snout
  ctx.beginPath();
  ctx.ellipse(92, 88, 17, 14, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(108, 94, 9, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // ridge of bristles
  ctx.beginPath();
  ctx.moveTo(30, 76);
  for (let i = 0; i <= 8; i++) ctx.lineTo(30 + i * 7, i % 2 === 0 ? 62 : 72);
  ctx.lineTo(90, 76);
  ctx.closePath();
  ctx.fill();
  // legs
  ctx.lineWidth = 8;
  ctx.beginPath();
  for (const x of [36, 50, 72, 84]) {
    ctx.moveTo(x, 106);
    ctx.lineTo(x, 128);
  }
  ctx.stroke();
  // tusk
  ctx.strokeStyle = '#f4cf63';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(104, 98);
  ctx.quadraticCurveTo(110, 84, 100, 78);
  ctx.stroke();
  // tail
  ctx.strokeStyle = '#d9dde6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, 88);
  ctx.quadraticCurveTo(10, 80, 16, 70);
  ctx.stroke();
}

/** Plain host banners. */
function drawHost(ctx: CanvasRenderingContext2D, top: string, bottom: string, border: string, device: string): void {
  field(ctx, top, bottom, border);
  ctx.fillStyle = device;
  ctx.beginPath();
  ctx.arc(64, 78, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = device;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 28, 78 + Math.sin(a) * 28);
    ctx.lineTo(64 + Math.cos(a) * 38, 78 + Math.sin(a) * 38);
    ctx.stroke();
  }
}

/** Canvas size the devices are drawn for. */
export const EMBLEM_WIDTH = W;
export const EMBLEM_HEIGHT = H;

/** Draw one standard onto a context whose user space is EMBLEM_WIDTH by EMBLEM_HEIGHT. */
export function drawEmblem(ctx: CanvasRenderingContext2D, id: EmblemId): void {
  switch (id) {
    case 'kapi':
      drawKapi(ctx);
      break;
    case 'palmyra':
      drawPalmyra(ctx);
      break;
    case 'altar':
      drawAltar(ctx);
      break;
    case 'rope':
      drawRope(ctx);
      break;
    case 'boar':
      drawBoar(ctx);
      break;
    case 'pandava':
      drawHost(ctx, '#f39a2e', '#d86a1a', '#fff3d6', '#fff3d6');
      break;
    case 'kaurava':
      drawHost(ctx, '#8f1d22', '#4a0e14', '#d6b25a', '#1a1214');
      break;
    case 'trigarta':
      drawHost(ctx, '#2f6a6f', '#173a3e', '#d6b25a', '#d6b25a');
      break;
  }
}

const cache = new Map<EmblemId, CanvasTexture>();

export function emblemTexture(id: EmblemId): CanvasTexture {
  const hit = cache.get(id);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) drawEmblem(ctx, id);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(id, tex);
  return tex;
}
