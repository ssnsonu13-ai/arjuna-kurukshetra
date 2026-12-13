/** Graphics presets. `auto` picks one from what the device reports. */
import type { Quality } from './save';

export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualitySpec {
  level: QualityLevel;
  /** Upper bound on rendered pixels; the canvas is drawn smaller than the screen if need be. */
  pixelBudget: number;
  antialias: boolean;
  shadows: boolean;
  shadowSize: number;
  groundSegments: number;
  /** Size of the standing hosts on the horizon (Kaurava count; the Pandava host is 7/11 of it). */
  hostSize: number;
  /** Most soldiers alive at once. */
  unitCap: number;
  particleCap: number;
}

const SPECS: Record<QualityLevel, QualitySpec> = {
  low: {
    level: 'low',
    pixelBudget: 1_150_000,
    antialias: false,
    shadows: false,
    shadowSize: 0,
    groundSegments: 110,
    hostSize: 900,
    unitCap: 110,
    particleCap: 1200,
  },
  medium: {
    level: 'medium',
    pixelBudget: 2_100_000,
    antialias: true,
    shadows: true,
    shadowSize: 1024,
    groundSegments: 170,
    hostSize: 1700,
    unitCap: 170,
    particleCap: 2400,
  },
  high: {
    level: 'high',
    pixelBudget: 3_200_000,
    antialias: true,
    shadows: true,
    shadowSize: 2048,
    groundSegments: 220,
    hostSize: 2750,
    unitCap: 230,
    particleCap: 3600,
  },
};

export interface DeviceHints {
  /** The primary pointer is a finger (phones, tablets). */
  coarsePointer: boolean;
  cores: number;
  /** Reported device memory in GB, or 0 when unknown. */
  memory: number;
}

export function resolveQuality(setting: Quality, hints: DeviceHints): QualitySpec {
  if (setting !== 'auto') return SPECS[setting];
  if (hints.coarsePointer) return hints.cores >= 8 && hints.memory >= 6 ? SPECS.medium : SPECS.low;
  if (hints.cores <= 4 || (hints.memory > 0 && hints.memory <= 4)) return SPECS.medium;
  return SPECS.high;
}

/** Pixel ratio to render at so that width * height * ratio^2 stays within the budget. */
export function pixelRatioFor(width: number, height: number, deviceRatio: number, budget: number): number {
  const px = Math.max(1, width * height);
  const cap = Math.sqrt(budget / px);
  return Math.max(0.5, Math.min(deviceRatio, cap));
}
