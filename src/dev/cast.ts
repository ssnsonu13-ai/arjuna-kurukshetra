/**
 * Cast sheet: the named figures in a row, their standards, or one figure alone,
 * for the pictures in the docs and on the home page. Development only: open the
 * dev server with `?cast` for the figures, `?cast=banners` for the standards,
 * `?cast=portrait&who=Karna` for one of them alone and `?cast=troops` for the
 * common soldiers of the three hosts as they are drawn near the eye.
 */
import { Mesh, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGLRenderer } from 'three';
import { animateElephant, buildElephant } from '../art/elephant';
import { poseAimBow, poseGuard, poseIdle, poseRun, poseSlash } from '../art/anim';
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
import { Pose, makeMatrices, solveSkeleton } from '../art/skeleton';
import { GEAR, SKINS, SoldierRenderer, TINTS } from '../art/soldiers';
import { GANDIVA, VIJAYA, WARBOW, type BowStyle } from '../art/weapons';
import { LOOK_DRONA } from '../campaign/common';
import { resolveQuality } from '../core/quality';
import { Battlefield } from '../world/Battlefield';
import { Sky } from '../world/Sky';
import { heightAt } from '../world/terrain';

declare global {
  interface Window {
    __castReady?: boolean;
    /** In the portrait view: draws the figure and returns the picture as a PNG data URL. */
    __castPortrait?: () => string;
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

/**
 * One of the cast alone with nothing behind him, for the portraits on the home
 * page. Besides `who`, the address may give `turn` (degrees the camera stands
 * round from his front), `draw` (how far the bow is bent, 0 to 1), `lift` (how
 * far the aim is raised, as a slope), `h` (the height the camera looks at, in
 * metres) and `span` (the metres of height the picture takes in).
 */
function portrait(params: URLSearchParams): void {
  const num = (key: string, fallback: number): number => {
    const raw = params.get(key);
    const v = raw === null || raw === '' ? NaN : Number(raw);
    return Number.isFinite(v) ? v : fallback;
  };
  const who = (params.get('who') ?? '').toLowerCase();
  const m = CAST.find((c) => c.name.toLowerCase() === who) ?? CAST[0]!;
  const turn = (num('turn', 30) * Math.PI) / 180;
  const draw = Math.min(1, Math.max(0, num('draw', 0)));
  const lift = num('lift', 0.1);
  const span = num('span', 2.5);
  const lookAt = num('h', 1.02);

  // Nothing but the figure is drawn, so the picture can be laid over any ground.
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  canvas.style.background = 'transparent';
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const fov = 16;
  const camera = new PerspectiveCamera(fov, 1, 0.1, 200);
  // The morning light of the field, without its sky or its haze.
  const sky = new Sky(scene, true, 2048);
  sky.setMood('morning');
  sky.dome.visible = false;
  scene.fog = null;

  const rig = new HeroRig(m.look, m.scale);
  if (who === 'elephant') {
    const e = buildElephant(num('far', 0) ? 0x8f2227 : 0x9a1f24, 0xe6b84a, true);
    e.group.rotation.y = Math.PI / 2;
    animateElephant(e, num('phase', 0), num('stride', 0), num('t', 0), num('rage', 0));
    scene.add(e.group);
    const ground = new Mesh(new PlaneGeometry(30, 30), new MeshLambertMaterial({ color: 0xb89a66 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
  } else {
    scene.add(rig.group);
  }
  rig.setPosition(0, 0, 0, Math.PI / 2);
  poseIdle(rig.pose, 0, m.bow ? 'bow' : 'none');
  if (who === 'elephant') {
    // nothing to pose
  } else if (m.bow) {
    const bow = new Bow(m.bow);
    scene.add(bow.group);
    solveArcher(rig, bow, new Vector3(1, lift, 0).normalize(), draw, draw > 0 ? 1 : 0);
  } else {
    rig.solve();
  }

  const draw3d = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const distance = span / 2 / Math.tan((fov * Math.PI) / 360);
    camera.position.set(Math.cos(turn) * distance, lookAt + 0.12, Math.sin(turn) * distance);
    camera.lookAt(0, lookAt, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.follow(0, 0, 0);
    renderer.render(scene, camera);
  };
  window.addEventListener('resize', draw3d);
  draw3d();
  window.__castPortrait = (): string => {
    draw3d();
    return canvas.toDataURL('image/png');
  };
}

/**
 * The common soldiers, drawn by the game's own renderer: a row seen from `turn`
 * degrees round from their front, `far=1` for the simple figures of the distance.
 */
function troops(params: URLSearchParams): void {
  const turn = ((Number(params.get('turn') ?? 25) || 0) * Math.PI) / 180;
  const far = params.get('far') === '1';
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(20, 1, 0.1, 2400);
  const sky = new Sky(scene, true, 2048);
  sky.setMood(params.get('mood') === 'dusk' ? 'dusk' : 'morning');
  const field = new Battlefield(scene, resolveQuality('high', { coarsePointer: false, cores: 8, memory: 8 }));
  const soldiers = new SoldierRenderer(scene, 40);
  const x = -200;
  const mats = makeMatrices();
  const pose = new Pose();
  const row: readonly { tint: keyof typeof TINTS; gear: number; set: (p: Pose) => void }[] = [
    { tint: 'pandava', gear: GEAR.Helm | GEAR.Sword | GEAR.Shield, set: (p) => poseGuard(p, 0.4, 'sword') },
    { tint: 'pandava', gear: GEAR.Helm | GEAR.Spear, set: (p) => poseIdle(p, 0.2, 'spear') },
    { tint: 'kaurava', gear: GEAR.Helm | GEAR.Sword | GEAR.Shield, set: (p) => poseSlash(p, 0.45) },
    { tint: 'kaurava', gear: GEAR.Helm | GEAR.Bow | GEAR.Aiming, set: (p) => poseAimBow(p, 0.8, 0.1) },
    { tint: 'kaurava', gear: GEAR.Spear, set: (p) => poseRun(p, 1.1, 1, 'spear') },
    { tint: 'trigarta', gear: GEAR.Helm | GEAR.Sword | GEAR.Shield, set: (p) => poseRun(p, 2.6, 1, 'sword') },
    { tint: 'trigarta', gear: GEAR.Helm | GEAR.Spear | GEAR.Shield, set: (p) => poseGuard(p, 1.3, 'spear') },
  ];
  const gap = 1.15;
  const z0 = ((row.length - 1) * gap) / 2;
  const draw = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const ground = heightAt(x, 0);
    const d = 11.2;
    camera.position.set(x + Math.cos(turn) * d, ground + 1.2, Math.sin(turn) * d);
    camera.lookAt(x, ground + 0.92, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.follow(x, ground, 0);
    field.update(0);
    soldiers.begin(far ? 1e6 : camera.position.x, far ? 1e6 : camera.position.z, -Math.cos(turn), -Math.sin(turn));
    row.forEach((r, i) => {
      const z = z0 - i * gap;
      pose.reset();
      r.set(pose);
      solveSkeleton(pose, x, heightAt(x, z), z, Math.PI / 2, 1, mats);
      soldiers.add(mats, TINTS[r.tint], SKINS[i % SKINS.length]!, r.gear, Math.PI / 2, 1);
    });
    soldiers.end();
    renderer.render(scene, camera);
  };
  window.addEventListener('resize', draw);
  draw();
}

const params = new URLSearchParams(location.search);
if (params.get('cast') === 'banners') banners();
else if (params.get('cast') === 'troops') troops(params);
else if (params.get('cast') === 'portrait') portrait(params);
else figures();
window.__castReady = true;
