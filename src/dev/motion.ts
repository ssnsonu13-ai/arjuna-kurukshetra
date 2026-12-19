/**
 * Motion bench: the game's moving models on their own, at a chosen moment, so
 * that their animation can be filmed frame by frame and compared. Open with
 * `?motion` on the dev server, then call `window.__motion(subject, t)`.
 * Not part of the game, and left out of the build.
 */
import { PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { poseChariotStand, poseDrive, poseGuard, poseIdle, poseRun, poseSlash, type Carry } from '../art/anim';
import { CHARIOT_ARJUNA, DRIVER_SEAT, TEAM_Z, WARRIOR_STAND, WHEEL_RADIUS, buildChariot, waveFlag } from '../art/chariot';
import { animateElephant, buildElephant } from '../art/elephant';
import { LOOK_ARJUNA, LOOK_KRISHNA } from '../art/figures';
import { HORSE_COLORS, HorseRenderer } from '../art/horse';
import { Bow, HeroRig, solveArcher } from '../art/rig';
import { ClipPose, applyClip, clip, handsFollowForearms, lowerBody, sampleClip, sampleMovement } from '../art/clips';
import { Pose, makeMatrices, solveSkeleton } from '../art/skeleton';
import { BlobShadows, GEAR, SKINS, SoldierRenderer, TINTS } from '../art/soldiers';
import { GANDIVA } from '../art/weapons';
import { resolveQuality } from '../core/quality';
import { Battlefield } from '../world/Battlefield';
import { Sky } from '../world/Sky';
import { heightAt } from '../world/terrain';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
const scene = new Scene();
const camera = new PerspectiveCamera(40, 1, 0.1, 2400);
const spec = resolveQuality('high', { coarsePointer: false, cores: 8, memory: 8 });
const sky = new Sky(scene, true, 2048);
sky.setMood('morning');
const field = new Battlefield(scene, spec);
const soldiers = new SoldierRenderer(scene, 64);
const horses = new HorseRenderer(scene, 32);
const blobs = new BlobShadows(scene, 128);

const ox = -200;
const oz = 0;
const g = (x: number, z: number): number => heightAt(x, z);

// the chariot, Krishna driving and Arjuna on the floor
const car = buildChariot(CHARIOT_ARJUNA, true);
scene.add(car.group);
const krishna = new HeroRig(LOOK_KRISHNA, 1.05);
const arjuna = new HeroRig(LOOK_ARJUNA, 1.06);
const gandiva = new Bow(GANDIVA);
scene.add(krishna.group, arjuna.group, gandiva.group);

const elephant = buildElephant(0x8f2227, 0xe6b84a, true);
scene.add(elephant.group);

const pose = new Pose();
const mats = makeMatrices();
const aim = new Vector3(0, 0.1, 1).normalize();

type Subject = 'horses' | 'elephant' | 'troops' | 'car';

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function look(px: number, py: number, pz: number, lx: number, ly: number, lz: number): void {
  camera.position.set(ox + px, g(ox, oz) + py, oz + pz);
  camera.lookAt(ox + lx, g(ox, oz) + ly, oz + lz);
  sky.follow(ox + lx, g(ox, oz) + ly, oz + lz);
}

function motion(subject: Subject, t: number): void {
  soldiers.begin(ox, oz, ox, oz);
  horses.begin(ox, oz, t);
  blobs.begin();
  car.group.visible = subject === 'car';
  krishna.visible = subject === 'car';
  arjuna.visible = subject === 'car';
  gandiva.group.visible = subject === 'car';
  elephant.group.visible = subject === 'elephant';

  if (subject === 'horses') {
    // a chariot team at full gallop, a horse at a walk and one standing
    for (const [i, x] of [-0.5, 0.5].entries()) {
      const z = oz + x;
      horses.add(ox, g(ox, z), z, Math.PI / 2, t * 15.6 + x * 0.9, 1, i ? HORSE_COLORS.white : HORSE_COLORS.grey);
    }
    horses.add(ox, g(ox, oz + 4), oz + 4, Math.PI / 2, t * 4.4, 0.35, HORSE_COLORS.bay);
    horses.add(ox + 4.5, g(ox + 4.5, oz - 3), oz - 3, Math.PI / 2 + 0.5, 0, 0, HORSE_COLORS.bay, 1, 0, 3.3);
    look(0.5, 1.6, -11, 0.5, 1.3, 3.5);
  } else if (subject === 'elephant') {
    elephant.group.position.set(ox, g(ox, oz), oz);
    elephant.group.rotation.y = Math.PI / 2;
    animateElephant(elephant, t * 3.4, 0.55, t, 0);
    look(0, 2.4, -13, 0, 2.2, 0);
  } else if (subject === 'troops') {
    const row: [number, Carry, number][] = [
      [0, 'spear', GEAR.Helm | GEAR.Spear | GEAR.Shield],
      [1, 'sword', GEAR.Helm | GEAR.Sword | GEAR.Shield],
      [2, 'bow', GEAR.Bow],
      [3, 'spear', GEAR.Helm | GEAR.Spear | GEAR.Shield],
      [4, 'sword', GEAR.Helm | GEAR.Sword | GEAR.Shield],
      [5, 'spear', GEAR.Helm | GEAR.Spear | GEAR.Shield],
    ];
    for (const [i, carry, gear] of row) {
      const x = ox - 3.5 + i * 1.4;
      const z = oz;
      pose.reset();
      if (i < 3) poseIdle(pose, t + i * 7.3, carry);
      else if (i < 5) poseGuard(pose, t + i * 7.3, carry);
      else poseRun(pose, t * 9 + i, 0.8, carry);
      solveSkeleton(pose, x, g(x, z), z, -0.15, 1, mats);
      soldiers.add(mats, i % 2 ? TINTS.pandava : TINTS.kaurava, SKINS[i % 3]!, gear, -0.25, 1);
      blobs.add(x, g(x, z), z, 0.55);
    }
    look(-1.5, 1.6, 7, 0, 1.0, 0);
  } else {
    const cx = ox;
    const cz = oz;
    const cy = g(cx, cz);
    const speed = 12;
    car.group.position.set(cx, cy, cz);
    car.group.rotation.set(0, Math.PI / 2, 0);
    car.wheelL.rotation.x = (t * speed) / WHEEL_RADIUS;
    car.wheelR.rotation.x = -(t * speed) / WHEEL_RADIUS;
    waveFlag(car.flag, t, 0.5 + speed * 0.08);
    for (const tx of car.teamX) {
      const hx = cx + TEAM_Z;
      const hz = cz - tx;
      horses.add(hx, g(hx, hz), hz, Math.PI / 2, t * speed * 1.2 + tx * 0.9, speed / 13, HORSE_COLORS.white);
      blobs.add(hx, g(hx, hz), hz, 0.9, 1.6, Math.PI / 2);
    }
    krishna.setPosition(cx + DRIVER_SEAT.z, cy + DRIVER_SEAT.y, cz, Math.PI / 2);
    krishna.pose.reset();
    const turn = 0.7 * Math.sin(t * 0.9);
    poseDrive(krishna.pose, t, 0.85, turn);
    krishna.solve();
    arjuna.setPosition(cx + WARRIOR_STAND.z, cy + WARRIOR_STAND.y, cz, Math.PI / 2);
    arjuna.pose.reset();
    poseChariotStand(arjuna.pose, t, 1, turn);
    solveArcher(arjuna, gandiva, aim, 0, 0);
    look(1.2, 2.2, -9.5, 1.2, 1.6, 0);
  }
  soldiers.end();
  horses.end();
  blobs.end();
  field.update(t);
  HeroRig.stepAll(1 / 30, t);
  renderer.render(scene, camera);
}

/** Swordsmen at four moments a of the captured cut (or the coded one, if coded), seen from the side. */
const cutPose = new ClipPose();
const cutMask = new Float32Array(13);
function swords(a0: number, coded = false): void {
  motion('car', 0);
  car.group.visible = false;
  krishna.visible = false;
  arjuna.visible = false;
  gandiva.group.visible = false;
  elephant.group.visible = false;
  soldiers.begin(ox, oz + 30, ox, oz + 30);
  const c = clip('slash');
  for (let i = 0; i < 4; i++) {
    const a = (a0 + i * 0.25) % 1;
    const x = ox;
    const z = oz + 27.3 + i * 1.8;
    pose.reset();
    poseSlash(pose, a);
    solveSkeleton(pose, x, g(x, z), z, 0, 1, mats);
    if (c && !coded) {
      const sec = a < 0.42 ? 0.15 + (a / 0.42) * 0.68 : 0.83 + ((a - 0.42) / 0.58) * 0.72;
      cutMask.fill(Math.min(1, a / 0.1, (1 - a) / 0.15));
      applyClip(mats, handsFollowForearms(sampleClip(c, sec, cutPose)), cutMask, x, g(x, z), z, 0, 1);
    }
    soldiers.add(mats, TINTS.kaurava, SKINS[i % 3]!, GEAR.Helm | GEAR.Sword | GEAR.Shield, 0, 1);
  }
  soldiers.end();
  look(8.5, 1.5, 30, 0, 1.0, 30);
  field.update(0);
  renderer.render(scene, camera);
}

/** Krishna on the standing car, speaking (the talking clip over his arms and head) at t seconds. */
const talkPose = new ClipPose();
const TALK = [0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1];
function talk(t: number, k = 1): void {
  motion('car', 0);
  const cx = ox;
  const cz = oz;
  const cy = g(cx, cz);
  krishna.pose.reset();
  poseDrive(krishna.pose, t, 0, 0);
  const c = clip('talk');
  krishna.clipPose = c ? sampleMovement(c, t, 1.6, talkPose) : null;
  krishna.clipAdditive = true;
  for (let i = 0; i < 13; i++) krishna.clipMask[i] = k * TALK[i]!;
  krishna.setPosition(cx + DRIVER_SEAT.z, cy + DRIVER_SEAT.y, cz, Math.PI / 2);
  krishna.solve();
  krishna.clipPose = null;
  look(DRIVER_SEAT.z + 2.2, 2.3, -2.6, DRIVER_SEAT.z, 1.95, 0);
  renderer.render(scene, camera);
}

/** Arjuna alone playing one motion-capture clip at t seconds, seen from the angle `view` (degrees round him). */
const played = new ClipPose();
function mocap(name: string, t: number, view = 90, upper = 1): boolean {
  motion('car', 0);
  const c = clip(name);
  if (!c) return false;
  car.group.visible = false;
  krishna.visible = false;
  elephant.group.visible = false;
  arjuna.visible = true;
  gandiva.group.visible = true;
  arjuna.setPosition(ox, g(ox, oz + 30), oz + 30, 0);
  arjuna.pose.reset();
  poseIdle(arjuna.pose, t, 'bow');
  arjuna.clipPose = sampleClip(c, t, played);
  lowerBody(1, upper, arjuna.clipMask);
  solveArcher(arjuna, gandiva, aim, 0, 0);
  const r = (view * Math.PI) / 180;
  look(Math.sin(r) * 5.2, 1.3, 30 + Math.cos(r) * 5.2, 0, 0.95, 30);
  HeroRig.stepAll(1 / 30, t);
  renderer.render(scene, camera);
  return true;
}

declare global {
  interface Window {
    __motion?: typeof motion;
    __mocap?: typeof mocap;
    __swords?: typeof swords;
    __talk?: typeof talk;
  }
}
window.__motion = motion;
window.__mocap = mocap;
window.__swords = swords;
window.__talk = talk;
motion('car', 0);
