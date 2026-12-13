/**
 * Cast sheet: the named figures in a row, or their standards, for the pictures
 * in the docs. Development only: open the dev server with `?cast` for the
 * figures and `?cast=banners` for the standards.
 */
import { PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { poseIdle } from '../art/anim';
import { EMBLEM_HEIGHT, EMBLEM_WIDTH, drawEmblem, type EmblemId } from '../art/emblems';
import {
  LOOK_ARJUNA,
  LOOK_BHAGADATTA,
  LOOK_BHISHMA,
  LOOK_JAYADRATHA,
  LOOK_KARNA,
  LOOK_KRISHNA,
  LOOK_SHALYA,
  LOOK_SHIKHANDI,
  type Look,
} from '../art/figures';
import { Bow, HeroRig, solveArcher } from '../art/rig';
import { GANDIVA, VIJAYA, WARBOW, type BowStyle } from '../art/weapons';
import { LOOK_DRONA } from '../campaign/common';
import { resolveQuality } from '../core/quality';
import { Battlefield } from '../world/Battlefield';
import { Sky } from '../world/Sky';
import { heightAt } from '../world/terrain';

declare global {
  interface Window {
    __castReady?: boolean;
  }
}

interface Member {
  name: string;
  look: Look;
  bow?: BowStyle;
  scale: number;
}

const CAST: readonly Member[] = [
  { name: 'Arjuna', look: LOOK_ARJUNA, bow: GANDIVA, scale: 1.06 },
  { name: 'Krishna', look: LOOK_KRISHNA, scale: 1.05 },
  { name: 'Shikhandi', look: LOOK_SHIKHANDI, bow: WARBOW, scale: 1.02 },
  { name: 'Bhishma', look: LOOK_BHISHMA, bow: WARBOW, scale: 1.08 },
  { name: 'Drona', look: LOOK_DRONA, bow: WARBOW, scale: 1.04 },
  { name: 'Bhagadatta', look: LOOK_BHAGADATTA, scale: 1.04 },
  { name: 'Jayadratha', look: LOOK_JAYADRATHA, bow: WARBOW, scale: 1.04 },
  { name: 'Karna', look: LOOK_KARNA, bow: VIJAYA, scale: 1.06 },
  { name: 'Shalya', look: LOOK_SHALYA, scale: 1.04 },
];

const BANNERS: readonly { id: EmblemId; who: string; what: string }[] = [
  { id: 'kapi', who: 'Arjuna', what: 'the ape' },
  { id: 'palmyra', who: 'Bhishma', what: 'palmyra of gold, five stars' },
  { id: 'altar', who: 'Drona', what: 'golden altar, water-pot, bow' },
  { id: 'rope', who: 'Karna', what: 'elephant-rope of gold' },
  { id: 'boar', who: 'Jayadratha', what: 'silver boar' },
];

function label(text: string, sub = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.style.cssText = "font-family:'Tiro',serif;color:#f6ecd2;text-align:center;line-height:1.25;text-shadow:0 1px 3px rgba(0,0,0,.85)";
  const name = document.createElement('div');
  name.textContent = text;
  name.style.fontSize = '17px';
  el.append(name);
  if (sub) {
    const s = document.createElement('div');
    s.textContent = sub;
    s.style.cssText = 'font-size:12px;opacity:.8';
    el.append(s);
  }
  return el;
}

function banners(): void {
  const scale = 3;
  const page = document.createElement('div');
  page.style.cssText =
    'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;gap:26px;background:radial-gradient(ellipse at 50% 30%,#3a2a1c,#14100c)';
  for (const b of BANNERS) {
    const cell = document.createElement('div');
    const canvas = document.createElement('canvas');
    canvas.width = EMBLEM_WIDTH * scale;
    canvas.height = EMBLEM_HEIGHT * scale;
    canvas.style.cssText = `display:block;width:${EMBLEM_WIDTH}px;height:${EMBLEM_HEIGHT}px;margin:0 auto 10px;box-shadow:0 6px 18px rgba(0,0,0,.55)`;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(scale, scale);
      drawEmblem(ctx, b.id);
    }
    cell.append(canvas, label(b.who, b.what));
    page.append(cell);
  }
  document.body.append(page);
}

function figures(): void {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const camera = new PerspectiveCamera(20, 1, 0.1, 2400);
  const sky = new Sky(scene, true, 2048);
  sky.setMood('morning');
  const field = new Battlefield(scene, resolveQuality('high', { coarsePointer: false, cores: 8, memory: 8 }));

  // The row faces east, into the morning sun, and is seen from the east: so the
  // first of the cast stands furthest south, to be on the left of the picture.
  const gap = 1.42;
  const z0 = ((CAST.length - 1) * gap) / 2;
  // Stand them where the plain is most nearly level, so that the row reads as a row.
  let x = -200;
  let best = Infinity;
  for (let cx = -250; cx <= -150; cx += 2) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < CAST.length; i++) {
      const h = heightAt(cx, z0 - i * gap);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    if (hi - lo < best) {
      best = hi - lo;
      x = cx;
    }
  }
  const east = new Vector3(1, 0, 0);
  const feet: Vector3[] = [];
  CAST.forEach((m, i) => {
    const z = z0 - i * gap;
    const y = heightAt(x, z);
    const rig = new HeroRig(m.look, m.scale);
    scene.add(rig.group);
    rig.setPosition(x, y, z, Math.PI / 2);
    poseIdle(rig.pose, 0, m.bow ? 'bow' : 'none');
    if (m.bow) {
      const bow = new Bow(m.bow);
      scene.add(bow.group);
      solveArcher(rig, bow, east, 0, 0);
    } else {
      rig.solve();
    }
    feet.push(new Vector3(x, y, z));
  });

  const labels = document.createElement('div');
  labels.style.cssText = 'position:fixed;inset:0;pointer-events:none';
  document.body.append(labels);

  const draw = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const ground = heightAt(x, 0);
    camera.position.set(x + 13.2, ground + 1.25, 0);
    camera.lookAt(x, ground + 1.02, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.follow(x, ground, 0);
    field.update(0);
    renderer.render(scene, camera);
    labels.replaceChildren();
    CAST.forEach((m, i) => {
      const p = feet[i]!.clone().project(camera);
      const el = label(m.name);
      el.style.position = 'absolute';
      el.style.left = `${((p.x + 1) / 2) * w}px`;
      el.style.top = `${((1 - p.y) / 2) * h + 8}px`;
      el.style.transform = 'translateX(-50%)';
      labels.append(el);
    });
  };
  window.addEventListener('resize', draw);
  draw();
}

if (new URLSearchParams(location.search).get('cast') === 'banners') banners();
else figures();
window.__castReady = true;
