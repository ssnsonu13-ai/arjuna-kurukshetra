/**
 * Procedural animation: each function writes joint angles into a Pose.
 * There are no keyframe files; motion is built from sines and easing curves.
 */
import { bump, clamp01, easeInOut, easeOut, lerp, smoothstep } from '../core/math';
import type { Pose } from './skeleton';

export type Carry = 'none' | 'sword' | 'spear' | 'bow';

/**
 * Standing at ease, breathing. `t` should carry a per-figure offset: it also
 * decides each man's habits, so that no two stand alike.
 */
export function poseIdle(p: Pose, t: number, carry: Carry = 'none'): void {
  const breath = Math.sin(t * 1.7);
  // weight drifts from foot to foot, and the gaze wanders over the field
  const shift = Math.sin(t * 0.55) * 0.6 + Math.sin(t * 0.23 + 1.1) * 0.4;
  // now and then a man rolls his shoulders, shifts his grip or glances behind him
  const fidget = Math.max(0, Math.sin(t * 0.29 + 0.7)) ** 12;
  const glance = Math.max(0, Math.sin(t * 0.17 + 2.1)) ** 8;
  p.roll = shift * 0.025;
  p.torsoRoll = -shift * 0.03 + 0.05 * fidget * Math.sin(t * 6);
  p.lHip = 0.04 + shift * 0.03;
  p.rHip = 0.04 - shift * 0.03;
  p.lKnee = 0.06 + Math.max(0, -shift) * 0.1;
  p.rKnee = 0.06 + Math.max(0, shift) * 0.1;
  p.lHipAbd = 0.05 + Math.max(0, -shift) * 0.04;
  p.rHipAbd = 0.05 + Math.max(0, shift) * 0.04;
  p.headYaw = Math.sin(t * 0.31 + 0.4) * 0.22 + Math.sin(t * 0.77) * 0.05 + glance * 0.75;
  p.torsoYaw = glance * 0.22;
  p.torsoPitch = 0.03 + breath * 0.014;
  p.headPitch = -0.02 - breath * 0.01 + 0.08 * fidget * Math.sin(t * 3.3);
  p.lAbd = 0.1 + breath * 0.012;
  p.rAbd = 0.1 + breath * 0.012;
  p.lElbow = 0.18 + breath * 0.02;
  p.rElbow = 0.18 + breath * 0.02;
  applyCarry(p, carry, 0);
  p.rFlex += 0.22 * fidget;
  p.rElbow += 0.3 * fidget;
  p.lFlex += 0.05 * Math.sin(t * 0.41);
}

/** Guard stance for a soldier facing a foe: light on his feet, feinting, never still. */
export function poseGuard(p: Pose, t: number, carry: Carry): void {
  const sway = Math.sin(t * 2.6);
  const bounce = Math.abs(Math.sin(t * 4.1));
  const step = Math.sin(t * 1.15);
  const feint = Math.max(0, Math.sin(t * 1.9 + 0.5)) ** 5;
  p.y = -0.06 + 0.022 * bounce;
  p.lean = 0.1 + 0.05 * feint;
  p.lHip = 0.3 + 0.08 * step;
  p.lKnee = 0.36 + 0.06 * (1 - bounce) - 0.05 * step;
  p.rHip = -0.22 + 0.06 * step;
  p.rKnee = 0.26 + 0.06 * (1 - bounce) + 0.05 * step;
  p.lHipAbd = 0.1;
  p.rHipAbd = 0.1;
  p.torsoYaw = 0.25 + sway * 0.05 - 0.12 * feint;
  p.torsoPitch = 0.06 + 0.02 * Math.sin(t * 2.2);
  p.roll = 0.03 * step;
  p.headYaw = -0.18 + 0.12 * Math.sin(t * 0.7) + 0.1 * feint;
  p.headPitch = 0.02;
  applyCarry(p, carry, 1);
  p.rFlex += sway * 0.05 + 0.3 * feint;
  p.rElbow -= 0.35 * feint;
  p.lFlex += 0.06 * Math.sin(t * 1.7);
}

function applyCarry(p: Pose, carry: Carry, ready: number): void {
  switch (carry) {
    case 'sword':
      // shield arm across the body, sword arm cocked
      p.lFlex = lerp(0.25, 0.85, ready);
      p.lYaw = -0.5 * ready;
      p.lElbow = lerp(0.9, 1.45, ready);
      p.rFlex = lerp(0.15, 0.55, ready);
      p.rAbd = lerp(0.12, 0.35, ready);
      p.rElbow = lerp(0.5, 1.25, ready);
      break;
    case 'spear':
      p.lFlex = lerp(0.2, 0.9, ready);
      p.lYaw = -0.4 * ready;
      p.lElbow = lerp(0.8, 1.3, ready);
      p.rFlex = lerp(0.1, 0.25, ready);
      p.rAbd = 0.2;
      p.rElbow = lerp(0.6, 1.5, ready);
      break;
    case 'bow':
      p.lFlex = 0.35;
      p.lElbow = 0.7;
      p.rElbow = 0.35;
      break;
    case 'none':
      break;
  }
}

/**
 * Walk/run cycle.
 * @param phase stride phase in radians
 * @param speed 0 = walk, 1 = sprint
 */
export function poseRun(p: Pose, phase: number, speed: number, carry: Carry = 'none'): void {
  const s = clamp01(speed);
  const sn = Math.sin(phase);
  const cs = Math.cos(phase);
  const amp = lerp(0.42, 0.98, s);
  p.lHip = amp * sn + 0.08 * s;
  p.rHip = -amp * sn + 0.08 * s;
  const kneeAmp = lerp(0.65, 1.7, s);
  p.lKnee = 0.12 + kneeAmp * Math.max(0, cs) ** 1.4;
  p.rKnee = 0.12 + kneeAmp * Math.max(0, -cs) ** 1.4;
  // the body is highest as a leg passes under it (twice a stride), lowest at each footfall
  p.y = -0.025 - 0.035 * s + 0.05 * (1 - Math.abs(sn)) ** 0.8 * lerp(0.6, 1, s) - 0.02;
  p.lean = lerp(0.07, 0.3, s) + 0.025 * Math.abs(cs);
  // hips swing with the legs, shoulders against them; the head stays level
  p.twist = 0.07 * sn * lerp(1, 0.6, s);
  p.torsoYaw = -0.2 * sn * lerp(0.7, 1, s);
  p.roll = 0.035 * sn * lerp(1, 0.5, s);
  p.torsoRoll = 0.03 * cs - p.roll * 0.6;
  p.headYaw = -(p.twist + p.torsoYaw) * 0.7;
  p.headPitch = -lerp(0.03, 0.16, s);
  p.lHipAbd = 0.03;
  p.rHipAbd = 0.03;
  const armAmp = lerp(0.35, 0.95, s);
  p.lFlex = -armAmp * sn;
  p.rFlex = armAmp * sn;
  p.lAbd = 0.1;
  p.rAbd = 0.1;
  p.lElbow = lerp(0.3, 1.25, s) + 0.2 * Math.max(0, -sn);
  p.rElbow = lerp(0.3, 1.25, s) + 0.2 * Math.max(0, sn);
  if (carry === 'sword' || carry === 'spear') {
    // keep the weapon arm steadier and the shield up
    p.rFlex = 0.45 + 0.25 * sn;
    p.rElbow = 1.1;
    p.lFlex = 0.6 - 0.2 * sn;
    p.lYaw = -0.35;
    p.lElbow = 1.3;
  } else if (carry === 'bow') {
    p.lFlex = 0.35 - 0.25 * sn;
    p.lElbow = 0.8;
  }
}

/** Overhead sword cut. u runs 0..1 over the whole swing; the blow lands near u = 0.45. */
export function poseSlash(p: Pose, u: number): void {
  const wind = smoothstep(0, 0.32, u);
  const strike = smoothstep(0.32, 0.5, u);
  const recover = smoothstep(0.6, 1, u);
  p.y = -0.06;
  p.lean = 0.08 + 0.22 * strike * (1 - recover);
  p.lHip = 0.45;
  p.lKnee = 0.4;
  p.rHip = -0.3;
  p.rKnee = 0.3;
  p.torsoYaw = lerp(lerp(0.2, -0.55, wind), 0.6, strike) * (1 - recover * 0.7);
  p.rFlex = lerp(lerp(0.55, 2.7, wind), 0.35, strike);
  p.rAbd = lerp(0.35, 0.15, strike);
  p.rElbow = lerp(lerp(1.25, 1.7, wind), 0.25, strike);
  p.rFlex = lerp(p.rFlex, 0.55, recover);
  p.rElbow = lerp(p.rElbow, 1.25, recover);
  p.lFlex = 0.85;
  p.lYaw = -0.5;
  p.lElbow = 1.45;
}

/** Spear thrust. The point arrives near u = 0.45. */
export function poseThrust(p: Pose, u: number): void {
  const wind = smoothstep(0, 0.3, u);
  const strike = smoothstep(0.3, 0.48, u);
  const recover = smoothstep(0.6, 1, u);
  const out = strike * (1 - recover);
  p.y = -0.07;
  p.lean = 0.1 + 0.25 * out;
  p.lHip = 0.4 + 0.3 * out;
  p.lKnee = 0.45;
  p.rHip = -0.35;
  p.rKnee = 0.2;
  p.torsoYaw = lerp(-0.5 * wind, 0.45, strike) * (1 - recover * 0.6);
  p.rFlex = lerp(lerp(0.25, -0.5, wind), 1.35, strike);
  p.rElbow = lerp(lerp(1.5, 1.9, wind), 0.15, strike);
  p.rFlex = lerp(p.rFlex, 0.25, recover);
  p.rElbow = lerp(p.rElbow, 1.5, recover);
  p.lFlex = 0.9;
  p.lYaw = -0.4;
  p.lElbow = 1.3;
}

/**
 * Archer's stance for the rank-and-file (angles only, no reach solving).
 * @param draw 0..1 how far the string is pulled
 * @param pitch aim elevation in radians
 */
export function poseAimBow(p: Pose, draw: number, pitch: number): void {
  const d = clamp01(draw);
  p.y = -0.03;
  p.lHip = 0.22;
  p.lKnee = 0.12;
  p.rHip = -0.2;
  p.rKnee = 0.1;
  p.lHipAbd = 0.12;
  p.rHipAbd = 0.12;
  p.torsoYaw = -1.2;
  p.headYaw = 1.05;
  // rolling the side-on torso lifts the bow shoulder for a high shot
  p.torsoRoll = pitch * 0.35;
  // bow arm straight out to the figure's left, which now points at the target
  p.lAbd = Math.PI / 2 + pitch * 0.65;
  p.lYaw = -0.37;
  p.lFlex = 0;
  p.lElbow = 0.05;
  // string arm: elbow back in line with the arrow, forearm folding in to the cheek
  p.rAbd = Math.PI / 2 + 0.1 - pitch * 0.65;
  p.rFlex = 0;
  p.rElbow = lerp(1.5, 2.72, d);
}

/** Flinch from a blow; u 0..1. */
export function poseHit(p: Pose, u: number, side = 1): void {
  const k = bump(u);
  p.lean = -0.25 * k;
  p.torsoYaw = 0.5 * k * side;
  p.torsoPitch = -0.2 * k;
  p.headPitch = -0.3 * k;
  p.y = -0.06 * k;
  p.lAbd = 0.5 * k;
  p.rAbd = 0.5 * k;
  p.lElbow = 0.6;
  p.rElbow = 0.6;
  p.lKnee = 0.3 * k;
  p.rKnee = 0.3 * k;
}

/**
 * Falling dead. u 0..1; the body ends flat on its back (variant 0) or face (variant 1).
 * Combine with the caller sinking the root to the ground.
 */
export function poseFall(p: Pose, u: number, variant: number): void {
  const k = easeOut(u);
  const back = variant % 2 === 0;
  p.lean = (back ? -1 : 1) * (Math.PI / 2) * k;
  p.y = -(0.98 - 0.13) * k;
  p.torsoPitch = (back ? -0.1 : 0.15) * k;
  p.headPitch = (back ? -0.3 : 0.2) * k;
  p.lAbd = lerp(0.1, back ? 1.2 : 0.6, k);
  p.rAbd = lerp(0.1, back ? 0.8 : 1.3, k);
  p.lElbow = 0.5 * k;
  p.rElbow = 0.9 * k;
  p.lHip = (back ? 0.25 : -0.1) * k;
  p.lKnee = (back ? 0.7 : 0.2) * k;
  p.rHip = 0.05 * k;
  p.rKnee = 0.15 * k;
  p.lHipAbd = 0.2 * k;
  p.rHipAbd = 0.15 * k;
  p.roll = (variant % 3 === 0 ? 0.25 : -0.2) * k;
}

/** Knocked off the feet and getting up again. u 0..1: down by 0.25, up from 0.7. */
export function poseKnocked(p: Pose, u: number): void {
  const down = smoothstep(0, 0.22, u) * (1 - smoothstep(0.68, 1, u));
  p.lean = -(Math.PI / 2) * down;
  p.y = -0.84 * down;
  p.lAbd = 0.9 * down;
  p.rAbd = 1.1 * down;
  p.lElbow = 0.4;
  p.rElbow = 0.7;
  p.lHip = 0.5 * down;
  p.lKnee = 1.0 * down;
  p.rHip = 0.15 * down;
  p.rKnee = 0.4 * down;
}

/** Asleep or stupefied: slumped on the knees. */
export function poseSlump(p: Pose, t: number): void {
  const sway = Math.sin(t * 1.1);
  p.y = -0.5;
  p.lHip = 1.25;
  p.lKnee = 2.3;
  p.rHip = 1.25;
  p.rKnee = 2.3;
  p.lean = 0.25;
  p.torsoPitch = 0.45 + sway * 0.03;
  p.headPitch = 0.55;
  p.lElbow = 0.2;
  p.rElbow = 0.2;
  p.lAbd = 0.15;
  p.rAbd = 0.15;
}

/** Bewildered: staggering, clutching the head. */
export function poseDazed(p: Pose, t: number): void {
  const a = Math.sin(t * 3.1);
  const b = Math.sin(t * 2.3 + 1);
  p.lean = 0.08 * a;
  p.roll = 0.1 * b;
  p.torsoYaw = 0.4 * a;
  p.headYaw = 0.5 * b;
  p.lFlex = 2.4;
  p.lAbd = 0.5;
  p.lElbow = 2.2;
  p.rFlex = 0.6 + 0.3 * a;
  p.rElbow = 1.0;
  p.lHip = 0.2 * a;
  p.rHip = -0.2 * a;
  p.lKnee = 0.25;
  p.rKnee = 0.25;
}

/** Sitting astride a horse. */
export function poseRide(p: Pose, phase: number, gallop: number): void {
  const b = Math.sin(phase * 2);
  p.lHip = 1.0;
  p.rHip = 1.0;
  p.lHipAbd = 0.5;
  p.rHipAbd = 0.5;
  p.lKnee = 1.15;
  p.rKnee = 1.15;
  p.lean = 0.12 + 0.2 * gallop + 0.04 * b * gallop;
  p.y = 0.02 * b * gallop;
  p.lFlex = 0.75;
  p.lElbow = 0.9;
  p.rFlex = 0.5;
  p.rAbd = 0.3;
  p.rElbow = 1.2;
  p.headPitch = -0.15 - 0.15 * gallop;
}

/**
 * Charioteer on the driving-seat, reins in both hands: the hands work the reins
 * with the horses' stride, he shakes them out to urge the team on, and he leans
 * and looks into a turn.
 * @param turn -1..1, the way and how hard the car is turning (positive to his left)
 */
export function poseDrive(p: Pose, t: number, urgency: number, turn = 0): void {
  const b = Math.sin(t * 9) * urgency;
  const jolt = Math.abs(Math.sin(t * 7.5)) * urgency;
  const shake = Math.max(0, Math.sin(t * 1.9)) ** 8 * urgency;
  const calm = 1 - urgency;
  p.y = -0.38 + 0.025 * jolt;
  p.lHip = 1.35;
  p.rHip = 1.35;
  p.lKnee = 1.45;
  p.rKnee = 1.45;
  p.lHipAbd = 0.14;
  p.rHipAbd = 0.14;
  p.lean = 0.1 + 0.14 * urgency + 0.06 * shake;
  p.roll = -0.1 * turn;
  p.torsoPitch = 0.05 + 0.03 * b + 0.04 * shake;
  p.torsoYaw = 0.12 * turn + 0.03 * calm * Math.sin(t * 0.5);
  p.torsoRoll = -0.05 * turn + 0.02 * b;
  // the hands give and take with the horses' heads, and pull on the side of a turn
  p.lFlex = 0.95 + 0.08 * b + 0.45 * shake + 0.12 * Math.max(0, -turn);
  p.rFlex = 0.95 - 0.08 * b + 0.45 * shake + 0.12 * Math.max(0, turn);
  p.lElbow = 0.75 + 0.25 * Math.max(0, turn) - 0.3 * shake;
  p.rElbow = 0.75 + 0.25 * Math.max(0, -turn) - 0.3 * shake;
  p.lAbd = 0.08 + 0.04 * calm * Math.sin(t * 1.7);
  p.rAbd = 0.08;
  p.headPitch = -0.1 - 0.02 * jolt;
  p.headYaw = 0.35 * turn + 0.12 * calm * Math.sin(t * 0.33);
}

/**
 * A warrior braced on a moving chariot floor: the knees take the jolts, the
 * body leans into a turn, and the head stays level.
 * @param turn -1..1, the way and how hard the car is turning (positive to his left)
 */
export function poseChariotStand(p: Pose, t: number, sway: number, turn = 0): void {
  const b = Math.sin(t * 7.5) * sway;
  const jolt = Math.abs(Math.sin(t * 7.5 + 0.4)) * sway;
  const drift = Math.sin(t * 1.3) * sway;
  const breath = Math.sin(t * 1.6);
  p.y = -0.06 - 0.02 * b - 0.035 * jolt;
  p.lHip = 0.3 + 0.06 * jolt;
  p.lKnee = 0.4 + 0.12 * jolt;
  p.rHip = -0.12 + 0.04 * jolt;
  p.rKnee = 0.3 + 0.1 * jolt;
  p.lHipAbd = 0.16 + 0.04 * sway;
  p.rHipAbd = 0.16 + 0.04 * sway;
  p.lean = 0.04 + 0.02 * b + 0.03 * sway;
  p.roll = -0.09 * turn + 0.03 * drift;
  p.torsoRoll = 0.05 * turn - 0.02 * drift;
  p.torsoPitch = 0.02 + 0.01 * breath - 0.015 * b;
  p.headPitch = 0.015 * b - 0.01 * breath;
  p.headYaw = 0.2 * turn;
  p.lAbd = 0.1 + 0.06 * jolt;
  p.rAbd = 0.1 + 0.06 * jolt;
  p.lElbow = 0.3;
  p.rElbow = 0.3;
}

/** Dodge-roll: a forward tumble. u 0..1. */
export function poseTumble(p: Pose, u: number): void {
  const tuck = bump(u);
  p.lean = easeInOut(u) * Math.PI * 2;
  p.y = -0.55 * tuck;
  p.torsoPitch = 0.7 * tuck;
  p.headPitch = 0.5 * tuck;
  p.lHip = 1.5 * tuck;
  p.rHip = 1.5 * tuck;
  p.lKnee = 2.0 * tuck;
  p.rKnee = 2.0 * tuck;
  p.lFlex = 1.0 * tuck;
  p.rFlex = 1.0 * tuck;
  p.lElbow = 1.6 * tuck;
  p.rElbow = 1.6 * tuck;
}

/** In the air. `rise` is +1 going up, -1 coming down. */
export function poseAir(p: Pose, rise: number): void {
  const up = clamp01(rise * 0.5 + 0.5);
  p.lHip = lerp(0.15, 0.75, up);
  p.lKnee = lerp(0.3, 1.2, up);
  p.rHip = lerp(-0.25, 0.2, up);
  p.rKnee = lerp(0.5, 0.9, up);
  p.lean = 0.1;
  p.lAbd = 0.5;
  p.rAbd = 0.5;
  p.lFlex = 0.3;
  p.rFlex = -0.2;
  p.lElbow = 0.6;
  p.rElbow = 0.6;
}

/** Sweep of the bow-stave used as a club at arm's length. u 0..1, lands near 0.4. */
export function poseBowStrike(p: Pose, u: number): void {
  const wind = smoothstep(0, 0.25, u);
  const strike = smoothstep(0.25, 0.45, u);
  const recover = smoothstep(0.55, 1, u);
  const k = 1 - recover;
  p.y = -0.08 * k;
  p.lean = 0.14 * strike * k;
  p.lHip = 0.4 * k;
  p.lKnee = 0.35 * k;
  p.rHip = -0.3 * k;
  p.rKnee = 0.25 * k;
  p.torsoYaw = lerp(1.0 * wind, -1.1, strike) * k;
  p.lFlex = lerp(0.5, 1.45, strike) * k + 0.3 * recover;
  p.lAbd = lerp(1.3 * wind, 0.2, strike) * k;
  p.lElbow = lerp(1.2, 0.2, strike) * k + 0.6 * recover;
  p.rFlex = -0.4 * k;
  p.rAbd = 0.4 * k;
  p.rElbow = 0.8;
}

/** Raising the conch to the lips and blowing. u 0..1. */
export function poseConch(p: Pose, u: number): void {
  const k = smoothstep(0, 0.18, u) * (1 - smoothstep(0.85, 1, u));
  p.lean = -0.12 * k;
  p.torsoPitch = -0.18 * k;
  p.headPitch = -0.35 * k;
  p.rFlex = 1.75 * k;
  p.rAbd = 0.25 * k;
  p.rYaw = 0.35 * k;
  p.rElbow = 2.25 * k;
  p.lFlex = 0.3;
  p.lElbow = 0.6;
  p.lAbd = 0.25 * k;
  p.lHipAbd = 0.14 * k;
  p.rHipAbd = 0.14 * k;
}

/** Sunk down in grief on the chariot seat (Gita 1.47). k 0..1 blends into the pose. */
export function poseDespair(p: Pose, t: number, k: number): void {
  const sway = Math.sin(t * 0.9) * 0.02;
  p.y = -0.4 * k;
  p.lHip = 1.35 * k;
  p.rHip = 1.35 * k;
  p.lKnee = 1.5 * k;
  p.rKnee = 1.5 * k;
  p.lean = 0.18 * k;
  p.torsoPitch = (0.5 + sway) * k;
  p.headPitch = 0.6 * k;
  p.lFlex = 0.55 * k;
  p.rFlex = 0.55 * k;
  p.lElbow = 1.5 * k;
  p.rElbow = 1.5 * k;
  p.lAbd = 0.1;
  p.rAbd = 0.1;
}

/** Hands joined in salutation. */
export function poseNamaste(p: Pose, k: number): void {
  p.torsoPitch = 0.22 * k;
  p.headPitch = 0.25 * k;
  p.lFlex = 0.75 * k;
  p.rFlex = 0.75 * k;
  p.lYaw = -0.5 * k;
  p.rYaw = 0.5 * k;
  p.lElbow = 2.0 * k;
  p.rElbow = 2.0 * k;
}

/** Krishna's raised hand of assurance. */
export function poseBlessing(p: Pose, k: number): void {
  p.rFlex = 1.25 * k;
  p.rAbd = 0.3 * k;
  p.rElbow = 1.7 * k;
  p.headPitch = -0.05;
  p.lFlex = 0.3;
  p.lElbow = 0.5;
}

/** Fleeing in terror: a run with the arms thrown up. */
export function poseFlee(p: Pose, phase: number): void {
  poseRun(p, phase, 1, 'none');
  p.lFlex = 2.2 + 0.2 * Math.sin(phase);
  p.rFlex = 2.2 - 0.2 * Math.sin(phase);
  p.lElbow = 0.9;
  p.rElbow = 0.9;
  p.lAbd = 0.5;
  p.rAbd = 0.5;
  p.headPitch = -0.3;
}
