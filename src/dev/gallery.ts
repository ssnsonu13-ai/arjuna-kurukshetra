/**
 * Art gallery: a static line-up of the game's models, used while developing to
 * check proportions, poses and lighting. Open with `?gallery`.
 */
import { Color, PerspectiveCamera, Scene, Vector3, WebGLRenderer, PCFShadowMap } from 'three';
import { poseAimBow, poseDrive, poseFall, poseGuard, poseIdle, poseRun, poseSlash, poseThrust, poseChariotStand } from '../art/anim';
import { CHARIOT_ARJUNA, CHARIOT_KAURAVA, DRIVER_SEAT, TEAM_Z, WARRIOR_STAND, buildChariot } from '../art/chariot';
import { animateElephant, buildElephant } from '../art/elephant';
import { LOOK_ARJUNA, LOOK_BHISHMA, LOOK_KARNA, LOOK_KRISHNA } from '../art/figures';
import { HORSE_COLORS, HorseRenderer } from '../art/horse';
import { Bow, HeroRig, solveArcher } from '../art/rig';
import { Pose, makeMatrices, solveSkeleton } from '../art/skeleton';
import { BlobShadows, GEAR, SKINS, SoldierRenderer, TINTS } from '../art/soldiers';
import { GANDIVA, VIJAYA, WARBOW } from '../art/weapons';
import { resolveQuality } from '../core/quality';
import { Battlefield } from '../world/Battlefield';
import { Sky, type MoodId } from '../world/Sky';
import { heightAt } from '../world/terrain';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
const scene = new Scene();
const camera = new PerspectiveCamera(55, 1, 0.1, 2400);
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

// Arjuna aiming east
const arjuna = new HeroRig(LOOK_ARJUNA, 1.06);
const gandiva = new Bow(GANDIVA);
scene.add(arjuna.group, gandiva.group);
arjuna.setPosition(ox, g(ox, oz), oz, Math.PI / 2);
poseIdle(arjuna.pose, 0, 'bow');
const dir = new Vector3(1, 0.12, 0).normalize();
solveArcher(arjuna, gandiva, dir, 1, 1);

// Arjuna at rest
const arjuna2 = new HeroRig(LOOK_ARJUNA, 1.06);
const gandiva2 = new Bow(GANDIVA);
scene.add(arjuna2.group, gandiva2.group);
arjuna2.setPosition(ox, g(ox, oz + 2.5), oz + 2.5, Math.PI / 2);
poseIdle(arjuna2.pose, 0, 'bow');
solveArcher(arjuna2, gandiva2, dir, 0, 0);

// Bhishma and Karna
const bhishma = new HeroRig(LOOK_BHISHMA, 1.08);
const bbow = new Bow(WARBOW);
scene.add(bhishma.group, bbow.group);
bhishma.setPosition(ox, g(ox, oz + 5), oz + 5, Math.PI / 2);
poseIdle(bhishma.pose, 0, 'bow');
solveArcher(bhishma, bbow, dir, 0.5, 1);
const karna = new HeroRig(LOOK_KARNA, 1.06);
const kbow = new Bow(VIJAYA);
scene.add(karna.group, kbow.group);
karna.setPosition(ox, g(ox, oz + 7.5), oz + 7.5, Math.PI / 2);
poseRun(karna.pose, 1.2, 0.8, 'bow');
solveArcher(karna, kbow, dir, 0, 0);

// The chariot with Krishna and a second Arjuna
const car = buildChariot(CHARIOT_ARJUNA, true);
const cx = ox + 2;
const cz = oz - 7;
const cy = g(cx, cz);
car.group.position.set(cx, cy, cz);
car.group.rotation.y = Math.PI / 2;
scene.add(car.group);
const krishna = new HeroRig(LOOK_KRISHNA, 1.05);
scene.add(krishna.group);
krishna.setPosition(cx + DRIVER_SEAT.z, cy + DRIVER_SEAT.y, cz, Math.PI / 2);
poseDrive(krishna.pose, 0, 0.3);
krishna.solve();
const arjuna3 = new HeroRig(LOOK_ARJUNA, 1.06);
const gandiva3 = new Bow(GANDIVA);
scene.add(arjuna3.group, gandiva3.group);
arjuna3.setPosition(cx + WARRIOR_STAND.z, cy + WARRIOR_STAND.y, cz, Math.PI / 2);
poseChariotStand(arjuna3.pose, 0, 0);
solveArcher(arjuna3, gandiva3, new Vector3(0.8, 0.2, -0.56).normalize(), 0.7, 1);

const car2 = buildChariot(CHARIOT_KAURAVA, true);
car2.group.position.set(ox + 16, g(ox + 16, oz - 6), oz - 6);
car2.group.rotation.y = -Math.PI / 2 + 0.4;
scene.add(car2.group);

const elephant = buildElephant(0x8f2227, 0xe6b84a, true);
elephant.group.position.set(ox + 14, g(ox + 14, oz + 12), oz + 12);
elephant.group.rotation.y = -Math.PI / 2;
animateElephant(elephant, 1, 0.6, 2, 0.3);
scene.add(elephant.group);

const pose = new Pose();
const mats = makeMatrices();
const tmp = new Color();
function frame(): void {
  soldiers.begin();
  horses.begin();
  blobs.begin();
  const row: [(p: Pose) => void, number, number][] = [
    [(p) => poseIdle(p, 0, 'spear'), GEAR.Helm | GEAR.Spear | GEAR.Shield, 0],
    [(p) => poseGuard(p, 0, 'sword'), GEAR.Helm | GEAR.Sword | GEAR.Shield, 0],
    [(p) => poseSlash(p, 0.3), GEAR.Helm | GEAR.Sword | GEAR.Shield, 0],
    [(p) => poseSlash(p, 0.48), GEAR.Helm | GEAR.Sword | GEAR.Shield, 0],
    [(p) => poseThrust(p, 0.46), GEAR.Helm | GEAR.Spear | GEAR.Shield | GEAR.Levelled, 0],
    [(p) => poseAimBow(p, 0.9, 0.15), GEAR.Bow | GEAR.Aiming, 0],
    [(p) => poseIdle(p, 0, 'bow'), GEAR.Bow, 0],
    [(p) => poseRun(p, 0.9, 0.9, 'sword'), GEAR.Helm | GEAR.Sword | GEAR.Shield, 0],
    [(p) => poseFall(p, 1, 0), GEAR.Helm, 0],
    [(p) => poseFall(p, 1, 1), GEAR.Helm, 0],
  ];
  let i = 0;
  for (const [fn, gear] of row) {
    const x = ox + 9;
    const z = oz - 4 + i * 1.7;
    pose.reset();
    fn(pose);
    const yaw = -Math.PI / 2;
    solveSkeleton(pose, x, g(x, z), z, yaw, 1, mats);
    const tint = i % 3 === 0 ? TINTS.kaurava : i % 3 === 1 ? TINTS.pandava : TINTS.trigarta;
    soldiers.add(mats, tint, SKINS[i % 3]!, gear, yaw, 1);
    blobs.add(x, g(x, z), z, 0.55);
    i++;
  }
  const yawCar = Math.PI / 2;
  for (const tx of car.teamX) {
    const hx = cx + TEAM_Z;
    const hz = cz - tx;
    horses.add(hx, g(hx, hz), hz, yawCar, 0.8 + tx, 0.5, HORSE_COLORS.white);
    blobs.add(hx, g(hx, hz), hz, 0.9, 1.6, yawCar);
  }
  horses.add(ox + 6, g(ox + 6, oz + 16), oz + 16, 2.2, 1.3, 1, HORSE_COLORS.bay);
  horses.add(ox + 3, g(ox + 3, oz + 18), oz + 18, 2.2, 0, 0, HORSE_COLORS.black, 1, -0.5);
  soldiers.end();
  horses.end();
  blobs.end();
  void tmp;
}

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

function shot(px: number, py: number, pz: number, lx: number, ly: number, lz: number, mood: MoodId = 'morning', fov = 55): void {
  sky.setMood(mood);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.position.set(px, py, pz);
  camera.lookAt(lx, ly, lz);
  sky.follow(lx, ly, lz);
  field.update(performance.now() / 1000);
  frame();
  renderer.render(scene, camera);
}

declare global {
  interface Window {
    __shot?: typeof shot;
    __origin?: { x: number; y: number; z: number };
  }
}
window.__shot = shot;
window.__origin = { x: ox, y: g(ox, oz), z: oz };
shot(ox - 7, g(ox, oz) + 2.6, oz + 3, ox + 4, g(ox, oz) + 1.2, oz + 2);
