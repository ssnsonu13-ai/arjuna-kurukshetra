/**
 * Every sound in the game is synthesised here with the Web Audio API: there
 * are no audio files. Effects are built from oscillators and filtered noise;
 * the score is a tanpura-like drone, war drums and a bamboo-flute line that
 * are generated as they play.
 */
import type { AstraId } from '../combat/astras';

export type MusicMood = 'silence' | 'calm' | 'march' | 'battle' | 'boss' | 'lament';

interface Placed {
  gain: number;
  pan: number;
}

interface MoodMix {
  drone: number;
  drums: number;
  flute: number;
  /** Drum steps (eighth notes) per second. */
  rate: number;
  /** Chance of extra strokes between the main beats. */
  busy: number;
  /** Scale the flute plays, as ratios above Sa. */
  scale: readonly number[];
  murmur: number;
}

/** Bhoopali (major pentatonic) for the quiet hours, Shivaranjani for grief. */
const BHOOPALI = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2] as const;
const SHIVARANJANI = [1, 9 / 8, 6 / 5, 3 / 2, 5 / 3, 2] as const;

const MIXES: Record<MusicMood, MoodMix> = {
  silence: { drone: 0, drums: 0, flute: 0, rate: 3, busy: 0, scale: BHOOPALI, murmur: 0 },
  calm: { drone: 1, drums: 0, flute: 1, rate: 3, busy: 0, scale: BHOOPALI, murmur: 0.25 },
  march: { drone: 1, drums: 0.5, flute: 0.35, rate: 2.9, busy: 0.05, scale: BHOOPALI, murmur: 0.6 },
  battle: { drone: 0.9, drums: 0.9, flute: 0, rate: 3.6, busy: 0.2, scale: BHOOPALI, murmur: 1 },
  boss: { drone: 1, drums: 1, flute: 0, rate: 4.3, busy: 0.34, scale: SHIVARANJANI, murmur: 1 },
  lament: { drone: 1, drums: 0, flute: 1, rate: 3, busy: 0, scale: SHIVARANJANI, murmur: 0.15 },
};

/** Sa of the drone, Hz (about C#3, where a tanpura for a man's voice sits). */
const SA = 138.6;
/** The four plucks of the tanpura: Pa below, Sa, Sa, and Sa an octave down. */
const TANPURA = [0.75, 1, 1, 0.5] as const;
/** A 3-3-2 war-drum cycle of eight steps: 2 = the great drum, 1 = the small. */
const DRUM_CYCLE = [2, 0, 1, 2, 0, 1, 2, 1] as const;

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;
  private echo: GainNode | null = null;
  private droneBus: GainNode | null = null;
  private drumBus: GainNode | null = null;
  private fluteBus: GainNode | null = null;
  private murmurGain: GainNode | null = null;
  private rideGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private failed = false;

  private sfxOn = true;
  private musicOn = true;
  private lx = 0;
  private lz = 0;
  private lyaw = 0;
  private readonly last = new Map<string, number>();

  private mood: MusicMood = 'silence';
  private mix: MoodMix = MIXES.silence;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextPluck = 0;
  private pluckIndex = 0;
  private nextDrum = 0;
  private drumStep = 0;
  private nextFlute = 0;
  private fluteDegree = 2;
  private rideSpeed = 0;
  private hoofT = 0;
  private hoofBeat = 0;

  // --- lifecycle ------------------------------------------------------------

  /** Create (or wake) the audio context. Must be called from a user gesture. */
  unlock(): void {
    if (this.failed) return;
    if (!this.ctx) this.build();
    const ctx = this.ctx;
    if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  private build(): void {
    try {
      // Play even when an iPhone's ring switch is set to silent.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
    } catch {
      /* not supported */
    }
    try {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) {
        this.failed = true;
        return;
      }
      const ctx = new Ctor();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = 0.9;
      // a gentle limiter so a volley of sounds cannot clip
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.2;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.master = master;

      this.sfx = ctx.createGain();
      this.sfx.gain.value = this.sfxOn ? 0.85 : 0;
      this.sfx.connect(master);
      this.music = ctx.createGain();
      this.music.gain.value = this.musicOn ? 0.5 : 0;
      this.music.connect(master);

      // A small feedback echo used as "space" for the conch, bells and the flute.
      const send = ctx.createGain();
      send.gain.value = 1;
      const d1 = ctx.createDelay(1);
      d1.delayTime.value = 0.23;
      const d2 = ctx.createDelay(1);
      d2.delayTime.value = 0.37;
      const fb = ctx.createGain();
      fb.gain.value = 0.34;
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 2200;
      const wet = ctx.createGain();
      wet.gain.value = 0.5;
      send.connect(d1);
      send.connect(d2);
      d1.connect(damp);
      d2.connect(damp);
      damp.connect(fb);
      fb.connect(d1);
      damp.connect(wet);
      wet.connect(master);
      this.echo = send;

      this.droneBus = ctx.createGain();
      this.droneBus.gain.value = 0;
      this.droneBus.connect(this.music);
      this.drumBus = ctx.createGain();
      this.drumBus.gain.value = 0;
      this.drumBus.connect(this.music);
      this.fluteBus = ctx.createGain();
      this.fluteBus.gain.value = 0;
      this.fluteBus.connect(this.music);
      this.fluteBus.connect(send);

      // two seconds of white noise, shared by everything that hisses or thuds
      const len = Math.floor(ctx.sampleRate * 2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;

      // the far murmur of two hosts
      const mur = ctx.createBufferSource();
      mur.buffer = buf;
      mur.loop = true;
      const murBand = ctx.createBiquadFilter();
      murBand.type = 'bandpass';
      murBand.frequency.value = 420;
      murBand.Q.value = 0.5;
      this.murmurGain = ctx.createGain();
      this.murmurGain.gain.value = 0;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.13;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(murBand.frequency);
      mur.connect(murBand);
      murBand.connect(this.murmurGain);
      this.murmurGain.connect(this.sfx);
      mur.start();
      lfo.start();

      // the rumble of the chariot's wheels
      const ride = ctx.createBufferSource();
      ride.buffer = buf;
      ride.loop = true;
      const rideLow = ctx.createBiquadFilter();
      rideLow.type = 'lowpass';
      rideLow.frequency.value = 170;
      this.rideGain = ctx.createGain();
      this.rideGain.gain.value = 0;
      ride.connect(rideLow);
      rideLow.connect(this.rideGain);
      this.rideGain.connect(this.sfx);
      ride.start(0, 0.7);

      const now = ctx.currentTime;
      this.nextPluck = now + 0.2;
      this.nextDrum = now + 0.4;
      this.nextFlute = now + 3;
      this.applyMood(0.1);
      this.timer = setInterval(() => this.schedule(), 110);
    } catch {
      this.failed = true;
      this.ctx = null;
    }
  }

  /** Silence everything at once (tab hidden) or bring it back. */
  setPaused(paused: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (paused && ctx.state === 'running') void ctx.suspend().catch(() => undefined);
    else if (!paused && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  setSfx(on: boolean): void {
    this.sfxOn = on;
    if (this.sfx && this.ctx) this.sfx.gain.setTargetAtTime(on ? 0.85 : 0, this.ctx.currentTime, 0.05);
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.music && this.ctx) this.music.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.2);
  }

  /** Where the camera is and which way it looks; positions sounds in the stereo field. */
  setListener(x: number, z: number, yaw: number): void {
    this.lx = x;
    this.lz = z;
    this.lyaw = yaw;
  }

  setMood(mood: MusicMood): void {
    if (mood === this.mood) return;
    this.mood = mood;
    this.mix = MIXES[mood];
    this.applyMood(1.6);
  }

  private applyMood(seconds: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const m = this.mix;
    this.droneBus?.gain.setTargetAtTime(m.drone * 0.5, t, seconds);
    this.drumBus?.gain.setTargetAtTime(m.drums * 0.85, t, seconds * 0.5);
    this.fluteBus?.gain.setTargetAtTime(m.flute * 0.42, t, seconds);
    this.murmurGain?.gain.setTargetAtTime(m.murmur * 0.035, t, seconds);
  }

  /** Chariot speed in m/s (0 when on foot): wheel rumble and hoofbeats. */
  setRide(speed: number): void {
    this.rideSpeed = speed;
    if (this.rideGain && this.ctx) {
      this.rideGain.gain.setTargetAtTime(Math.min(0.5, speed * 0.03), this.ctx.currentTime, 0.15);
    }
  }

  /** Per-frame bookkeeping (hoofbeats follow the game clock, so they stop when it pauses). */
  update(dt: number): void {
    if (!this.ctx || this.rideSpeed < 1.5) return;
    this.hoofT -= dt * (1.6 + this.rideSpeed * 0.42);
    if (this.hoofT <= 0) {
      this.hoofT += 1;
      this.hoofBeat = (this.hoofBeat + 1) % 4;
      const vol = Math.min(0.2, 0.05 + this.rideSpeed * 0.009) * (this.hoofBeat === 0 ? 1 : 0.7);
      this.noise(0.05, vol, (this.hoofBeat & 1) * 0.4 - 0.2, 'bandpass', 700 + this.hoofBeat * 130, 420, 1.4);
    }
  }

  // --- building blocks ----------------------------------------------------------

  private place(x: number, z: number, range: number): Placed | null {
    const dx = x - this.lx;
    const dz = z - this.lz;
    const d = Math.hypot(dx, dz);
    if (d > range) return null;
    const u = 1 - d / range;
    // the listener's right-hand side for a heading of lyaw
    const pan = d < 0.5 ? 0 : ((dx * -Math.cos(this.lyaw) + dz * Math.sin(this.lyaw)) / d) * 0.8;
    return { gain: u * u, pan };
  }

  /** At most one of each kind of sound per `gap` seconds. */
  private ok(key: string, gap: number): boolean {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn) return false;
    const t = ctx.currentTime;
    const prev = this.last.get(key) ?? -1;
    if (t - prev < gap) return false;
    this.last.set(key, t);
    return true;
  }

  /** A gain node with an attack/decay envelope, panned, feeding a bus. */
  private voice(vol: number, pan: number, when: number, attack: number, dur: number, dest: AudioNode | null, wet = 0): GainNode | null {
    const ctx = this.ctx;
    const out = dest ?? this.sfx;
    if (!ctx || !out) return null;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + dur);
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(out);
    } else {
      g.connect(out);
    }
    if (wet > 0 && this.echo) {
      const s = ctx.createGain();
      s.gain.value = wet;
      g.connect(s);
      s.connect(this.echo);
    }
    return g;
  }

  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    pan = 0,
    when = 0,
    attack = 0.005,
    dest: AudioNode | null = null,
    wet = 0,
  ): void {
    const ctx = this.ctx;
    const g = this.voice(vol, pan, when, attack, dur, dest, wet);
    if (!ctx || !g) return;
    const o = ctx.createOscillator();
    const t0 = ctx.currentTime + when;
    o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + attack + dur);
    o.connect(g);
    o.start(t0);
    o.stop(t0 + attack + dur + 0.05);
  }

  private noise(
    dur: number,
    vol: number,
    pan: number,
    filter: BiquadFilterType,
    f0: number,
    f1: number,
    q = 0.8,
    when = 0,
    attack = 0.003,
    dest: AudioNode | null = null,
    wet = 0,
  ): void {
    const ctx = this.ctx;
    const buf = this.noiseBuf;
    const g = this.voice(vol, pan, when, attack, dur, dest, wet);
    if (!ctx || !buf || !g) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    const t0 = ctx.currentTime + when;
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + attack + dur);
    src.connect(f);
    f.connect(g);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + attack + dur + 0.05);
  }

  // --- the bow --------------------------------------------------------------------

  bowDraw(): void {
    if (!this.ok('draw', 0.12)) return;
    this.tone('sawtooth', 62, 96, 0.5, 0.035, 0, 0, 0.08);
    this.noise(0.45, 0.02, 0, 'bandpass', 900, 1500, 6, 0, 0.1);
  }

  bowLoose(power: number): void {
    if (!this.ok('loose', 0.05)) return;
    const v = 0.35 + 0.65 * power;
    this.tone('triangle', 190 + 60 * power, 84, 0.2, 0.34 * v);
    this.tone('sine', 380, 150, 0.09, 0.14 * v);
    this.noise(0.05, 0.22 * v, 0, 'highpass', 2600, 1800, 0.7);
    this.noise(0.24, 0.16 * v, 0.15, 'bandpass', 1500, 520, 1.2, 0.02, 0.02);
  }

  astraLoose(): void {
    if (!this.ok('astraLoose', 0.1)) return;
    this.tone('sine', 520, 1500, 0.4, 0.16, 0, 0, 0.02, null, 0.5);
    this.tone('triangle', 780, 2200, 0.35, 0.07, 0, 0.03, 0.02, null, 0.5);
    this.noise(0.4, 0.07, 0, 'highpass', 3000, 6000, 0.6, 0, 0.05);
  }

  /** An enemy bowstring somewhere on the field. */
  twang(x: number, z: number, vol = 0.6): void {
    const p = this.place(x, z, 80);
    if (!p || !this.ok('twang', 0.07)) return;
    const v = p.gain * vol;
    this.tone('triangle', 170, 90, 0.14, 0.2 * v, p.pan);
    this.noise(0.12, 0.07 * v, p.pan, 'bandpass', 1300, 600, 1.2);
  }

  arrowHit(x: number, z: number, strong: boolean): void {
    const p = this.place(x, z, 110);
    if (!p || !this.ok('hit', 0.04)) return;
    // an arrow's strike is heard clearly however far it flew
    const v = 0.35 + 0.65 * p.gain;
    this.tone('sine', 170, 58, 0.1, 0.42 * v, p.pan);
    this.noise(0.06, 0.3 * v, p.pan, 'lowpass', 1100, 400, 0.7);
    if (strong) {
      this.tone('square', 900, 420, 0.07, 0.1 * v, p.pan);
      this.noise(0.09, 0.16 * v, p.pan, 'bandpass', 2600, 1400, 1.5);
    }
  }

  thud(x: number, z: number, vol = 0.5): void {
    const p = this.place(x, z, 70);
    if (!p || !this.ok('thud', 0.04)) return;
    this.noise(0.07, 0.3 * vol * p.gain, p.pan, 'lowpass', 520, 160, 0.7);
    this.tone('sine', 110, 60, 0.06, 0.15 * vol * p.gain, p.pan);
  }

  // --- steel, wood and beasts ---------------------------------------------------

  /** An arrow turned by a shield. */
  clang(x: number, z: number): void {
    const p = this.place(x, z, 90);
    if (!p || !this.ok('clang', 0.06)) return;
    const v = 0.3 + 0.7 * p.gain;
    this.tone('square', 1760, 1700, 0.22, 0.07 * v, p.pan);
    this.tone('sine', 2640, 2600, 0.3, 0.07 * v, p.pan);
    this.tone('sine', 3910, 3880, 0.18, 0.04 * v, p.pan);
    this.noise(0.04, 0.16 * v, p.pan, 'highpass', 3200, 2400, 0.7);
  }

  /** Blade on blade, a blow landing. */
  clash(x: number, z: number): void {
    const p = this.place(x, z, 60);
    if (!p || !this.ok('clash', 0.09)) return;
    const v = p.gain;
    const f = 760 + Math.random() * 500;
    this.tone('square', f, f * 0.82, 0.1, 0.07 * v, p.pan);
    this.noise(0.07, 0.2 * v, p.pan, 'bandpass', 2800, 1500, 1.1);
    this.tone('sine', 140, 70, 0.08, 0.14 * v, p.pan);
  }

  /** A chariot overturning, a standard coming down. */
  crash(x: number, z: number): void {
    const p = this.place(x, z, 160);
    if (!p || !this.ok('crash', 0.2)) return;
    const v = 0.25 + 0.75 * p.gain;
    this.noise(0.8, 0.5 * v, p.pan, 'lowpass', 1500, 140, 0.6);
    this.tone('sine', 96, 38, 0.6, 0.4 * v, p.pan);
    this.noise(0.25, 0.2 * v, p.pan, 'bandpass', 2400, 900, 1, 0.05);
    this.noise(0.3, 0.14 * v, p.pan, 'bandpass', 1700, 700, 2, 0.22);
  }

  /** A war elephant. */
  trumpet(x: number, z: number): void {
    const ctx = this.ctx;
    const p = this.place(x, z, 150);
    if (!ctx || !p || !this.ok('trumpet', 1.2)) return;
    const v = 0.2 + 0.8 * p.gain;
    const g = this.voice(0.2 * v, p.pan, 0, 0.08, 0.95, null, 0.3);
    if (!g) return;
    const t0 = ctx.currentTime;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 950;
    band.Q.value = 1.4;
    band.connect(g);
    for (const mul of [1, 1.503]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(250 * mul, t0);
      o.frequency.exponentialRampToValueAtTime(560 * mul, t0 + 0.3);
      o.frequency.exponentialRampToValueAtTime(470 * mul, t0 + 0.7);
      o.frequency.exponentialRampToValueAtTime(300 * mul, t0 + 1.05);
      const vib = ctx.createOscillator();
      vib.frequency.value = 11;
      const vg = ctx.createGain();
      vg.gain.value = 14;
      vib.connect(vg);
      vg.connect(o.frequency);
      o.connect(band);
      o.start(t0);
      vib.start(t0);
      o.stop(t0 + 1.1);
      vib.stop(t0 + 1.1);
    }
    this.noise(0.6, 0.05 * v, p.pan, 'bandpass', 1500, 900, 2, 0.05, 0.1);
  }

  // --- the hero's body --------------------------------------------------------------

  whoosh(vol: number): void {
    if (!this.ok('whoosh', 0.1)) return;
    this.noise(0.26, 0.2 * vol, 0, 'bandpass', 500, 1900, 1.1, 0, 0.06);
  }

  step(vol: number): void {
    if (!this.ok('step', 0.12)) return;
    this.noise(0.05, 0.1 * vol, 0, 'lowpass', 380, 160, 0.7);
  }

  hurt(): void {
    if (!this.ok('hurt', 0.12)) return;
    this.tone('sine', 120, 50, 0.22, 0.5);
    this.noise(0.12, 0.25, 0, 'lowpass', 800, 250, 0.7);
  }

  /** The hero falls. */
  fall(): void {
    if (!this.ok('fall', 1)) return;
    this.tone('sine', 300, 70, 1.4, 0.3, 0, 0, 0.02, null, 0.5);
    this.tone('triangle', 150, 52, 1.6, 0.2, 0, 0.1, 0.05, null, 0.5);
  }

  /** Devadatta. A conch is a single long note that swells and bends up as it is blown. */
  conch(): void {
    const ctx = this.ctx;
    if (!ctx || !this.ok('conch', 0.8)) return;
    const t0 = ctx.currentTime;
    const dur = 2.3;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(0.34, t0 + 0.3);
    out.gain.setValueAtTime(0.34, t0 + dur - 0.5);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(520, t0);
    formant.frequency.linearRampToValueAtTime(880, t0 + 0.5);
    formant.Q.value = 1.1;
    formant.connect(out);
    if (this.sfx) out.connect(this.sfx);
    if (this.echo) out.connect(this.echo);
    const f = 233;
    for (const [mul, type, level] of [
      [1, 'sawtooth', 1],
      [1.004, 'sawtooth', 0.7],
      [2, 'sine', 0.5],
      [3, 'sine', 0.22],
    ] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      g.gain.value = level;
      o.type = type;
      o.frequency.setValueAtTime(f * mul * 0.93, t0);
      o.frequency.exponentialRampToValueAtTime(f * mul, t0 + 0.28);
      o.frequency.setValueAtTime(f * mul, t0 + dur - 0.6);
      o.frequency.exponentialRampToValueAtTime(f * mul * 1.03, t0 + dur);
      o.connect(g);
      g.connect(formant);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    }
    this.noise(dur - 0.3, 0.03, 0, 'bandpass', 1400, 1700, 1.5, 0.05, 0.3);
  }

  // --- astras ---------------------------------------------------------------------------

  astra(id: AstraId, x: number, z: number): void {
    const p = this.place(x, z, 220);
    if (!p || !this.ok(`astra-${id}`, 0.15)) return;
    const v = 0.3 + 0.7 * p.gain;
    const pan = p.pan;
    switch (id) {
      case 'agneya':
        this.noise(1.2, 0.6 * v, pan, 'lowpass', 1800, 110, 0.6);
        this.tone('sine', 84, 30, 0.9, 0.5 * v, pan);
        this.noise(0.5, 0.2 * v, pan, 'bandpass', 3200, 1200, 1.2, 0.08);
        this.noise(1.6, 0.1 * v, pan, 'highpass', 2400, 3000, 0.7, 0.3, 0.3);
        break;
      case 'vayavya':
        this.noise(1.5, 0.42 * v, pan, 'bandpass', 280, 2600, 0.9, 0, 0.25, null, 0.3);
        this.noise(1.2, 0.2 * v, -pan, 'bandpass', 1800, 380, 1.4, 0.3, 0.3);
        this.tone('sine', 220, 660, 1.1, 0.05 * v, pan, 0, 0.3, null, 0.6);
        break;
      case 'varuna':
        this.noise(0.9, 0.5 * v, pan, 'lowpass', 3400, 380, 0.7);
        this.noise(1.1, 0.22 * v, pan, 'highpass', 1800, 4200, 0.7, 0.05, 0.1);
        for (let i = 0; i < 4; i++) this.tone('sine', 420 + i * 170, 900 + i * 240, 0.12, 0.07 * v, pan, 0.25 + i * 0.13);
        break;
      case 'tvashtra':
        this.tone('sine', 415, 404, 1.7, 0.13 * v, pan, 0, 0.3, null, 0.8);
        this.tone('sine', 428, 440, 1.7, 0.13 * v, -pan, 0, 0.3, null, 0.8);
        this.tone('triangle', 831, 622, 1.4, 0.06 * v, 0, 0.2, 0.4, null, 0.8);
        this.noise(1.4, 0.05 * v, 0, 'bandpass', 2400, 900, 5, 0, 0.4);
        break;
      case 'aindra':
        this.noise(0.25, 0.5 * v, pan, 'highpass', 1500, 500, 0.6);
        this.noise(2, 0.5 * v, pan, 'lowpass', 420, 70, 0.6, 0.08, 0.05, null, 0.3);
        this.tone('sine', 70, 34, 1.6, 0.4 * v, pan, 0.05);
        break;
    }
  }

  /** Water on fire. */
  hiss(x: number, z: number): void {
    const p = this.place(x, z, 120);
    if (!p || !this.ok('hiss', 0.3)) return;
    this.noise(1.1, 0.3 * (0.3 + 0.7 * p.gain), p.pan, 'highpass', 2600, 5200, 0.7, 0, 0.05);
  }

  // --- interface --------------------------------------------------------------------------

  ui(kind: 'move' | 'select' | 'back'): void {
    if (!this.ok('ui', 0.03)) return;
    if (kind === 'move') this.tone('sine', 880, 860, 0.05, 0.08);
    else if (kind === 'select') {
      this.tone('sine', 660, 990, 0.09, 0.14);
      this.tone('triangle', 1320, 1980, 0.12, 0.05, 0, 0.03);
    } else this.tone('sine', 520, 370, 0.1, 0.1);
  }

  /** A hit registered on the crosshair: a small bright tick. */
  tick(kill: boolean): void {
    if (!this.ok('tick', 0.03)) return;
    if (kill) {
      this.tone('sine', 1180, 1760, 0.1, 0.12);
      this.tone('sine', 1760, 2350, 0.14, 0.08, 0, 0.05);
    } else this.tone('sine', 1500, 1400, 0.04, 0.07);
  }

  /** A temple bell: the game's mark for a verse of the Gita. */
  bell(): void {
    if (!this.ok('bell', 0.3)) return;
    const f = 523;
    const parts: readonly (readonly [number, number, number])[] = [
      [1, 0.2, 2.8],
      [2.76, 0.1, 2],
      [5.4, 0.05, 1.3],
      [8.93, 0.025, 0.8],
    ];
    for (const [mul, vol, dur] of parts) this.tone('sine', f * mul, f * mul * 0.998, dur, vol, 0, 0, 0.004, null, 0.6);
    this.noise(0.03, 0.08, 0, 'highpass', 4000, 3000, 0.7);
  }

  /** A deep gong for the opening of a chapter. */
  gong(): void {
    if (!this.ok('gong', 0.5)) return;
    const f = 98;
    const parts: readonly (readonly [number, number, number])[] = [
      [1, 0.34, 4.2],
      [1.48, 0.16, 3.4],
      [2.37, 0.12, 2.6],
      [3.09, 0.07, 2],
      [4.6, 0.04, 1.3],
    ];
    for (const [mul, vol, dur] of parts) this.tone('sine', f * mul, f * mul * 0.99, dur, vol, 0, 0, 0.012, null, 0.5);
    this.noise(0.5, 0.12, 0, 'lowpass', 900, 200, 0.7);
  }

  // --- the score ----------------------------------------------------------------------------

  /** Queue up the next fraction of a second of music. Runs on a timer, off the frame loop. */
  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.musicOn) return;
    const now = ctx.currentTime;
    const ahead = now + 0.35;
    const m = this.mix;

    // If the tab slept, do not try to catch up on everything that was missed.
    if (this.nextPluck < now - 0.5) this.nextPluck = now;
    if (this.nextDrum < now - 0.5) this.nextDrum = now;
    if (this.nextFlute < now - 0.5) this.nextFlute = now + 1;

    while (this.nextPluck < ahead) {
      if (m.drone > 0) this.pluck(SA * TANPURA[this.pluckIndex % 4]!, this.nextPluck - now);
      this.pluckIndex++;
      this.nextPluck += 1.12;
    }
    while (this.nextDrum < ahead) {
      if (m.drums > 0) {
        const step = this.drumStep % 8;
        const hit = DRUM_CYCLE[step]!;
        const when = this.nextDrum - now;
        if (hit === 2) this.drum(true, when, step === 0 ? 1 : 0.8);
        else if (hit === 1) this.drum(false, when, 0.7);
        else if (Math.random() < m.busy) this.drum(false, when, 0.45);
        if (hit !== 0 && Math.random() < m.busy * 0.5) this.drum(false, when + 0.5 / m.rate, 0.4);
      }
      this.drumStep++;
      this.nextDrum += 1 / m.rate;
    }
    while (this.nextFlute < ahead) {
      if (m.flute > 0) this.nextFlute += this.phrase(this.nextFlute - now, m.scale);
      else this.nextFlute += 2;
    }
  }

  /** One string of the tanpura: a bright buzz that mellows as it rings. */
  private pluck(freq: number, when: number): void {
    const ctx = this.ctx;
    const bus = this.droneBus;
    if (!ctx || !bus) return;
    const t0 = ctx.currentTime + Math.max(0, when);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.5;
    lp.frequency.setValueAtTime(2600, t0);
    lp.frequency.exponentialRampToValueAtTime(420, t0 + 3);
    lp.connect(g);
    g.connect(bus);
    for (const cents of [-4, 5]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq * 2 ** (cents / 1200);
      o.connect(lp);
      o.start(t0);
      o.stop(t0 + 4.3);
    }
  }

  /** A kettledrum stroke: the great drum is a falling sine, the small one adds a slap of noise. */
  private drum(great: boolean, when: number, accent: number): void {
    const bus = this.drumBus;
    if (!bus) return;
    const w = Math.max(0, when);
    if (great) {
      this.tone('sine', 92, 44, 0.3, 0.6 * accent, 0, w, 0.004, bus);
      this.noise(0.05, 0.14 * accent, 0, 'lowpass', 600, 200, 0.7, w, 0.002, bus);
    } else {
      this.tone('sine', 190, 128, 0.13, 0.3 * accent, 0.25, w, 0.003, bus);
      this.noise(0.04, 0.12 * accent, 0.25, 'bandpass', 1700, 900, 1.2, w, 0.002, bus);
    }
  }

  /** A short wandering phrase on the flute. Returns the seconds until the next one may start. */
  private phrase(when: number, scale: readonly number[]): number {
    const notes = 3 + Math.floor(Math.random() * 4);
    let t = Math.max(0, when);
    for (let i = 0; i < notes; i++) {
      // mostly by step, sometimes a leap; hover around the middle of the scale
      const move = Math.random() < 0.72 ? (Math.random() < 0.5 ? -1 : 1) : Math.random() < 0.5 ? -2 : 2;
      this.fluteDegree = Math.max(0, Math.min(scale.length - 1, this.fluteDegree + move));
      const last = i === notes - 1;
      const dur = last ? 1.5 + Math.random() * 1.2 : 0.32 + Math.random() * 0.5;
      this.fluteNote(SA * 4 * scale[this.fluteDegree]!, t, dur);
      t += dur * 0.92;
    }
    return t - Math.max(0, when) + 2.5 + Math.random() * 4.5;
  }

  private fluteNote(freq: number, when: number, dur: number): void {
    const ctx = this.ctx;
    const bus = this.fluteBus;
    if (!ctx || !bus) return;
    const t0 = ctx.currentTime + when;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.09);
    g.gain.setValueAtTime(0.16, t0 + Math.max(0.1, dur - 0.18));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    g.connect(bus);
    const o = ctx.createOscillator();
    o.type = 'sine';
    // a breath of a slide up into each note
    o.frequency.setValueAtTime(freq * 0.965, t0);
    o.frequency.exponentialRampToValueAtTime(freq, t0 + 0.07);
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vg = ctx.createGain();
    vg.gain.setValueAtTime(0, t0);
    vg.gain.linearRampToValueAtTime(freq * 0.006, t0 + Math.min(dur, 0.5));
    vib.connect(vg);
    vg.connect(o.frequency);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.16;
    o.connect(g);
    o2.connect(g2);
    g2.connect(g);
    o.start(t0);
    o2.start(t0);
    vib.start(t0);
    o.stop(t0 + dur + 0.05);
    o2.stop(t0 + dur + 0.05);
    vib.stop(t0 + dur + 0.05);
    this.noise(Math.max(0.05, dur - 0.1), 0.016, 0, 'bandpass', freq * 2, freq * 2, 3, when, 0.08, bus);
  }

  /** Stop the music timer (hot reload, tests). */
  dispose(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.master?.disconnect();
    this.master = null;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}
