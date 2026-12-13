/**
 * The astras (mantra-charged arrows) Arjuna can loose from Gandiva.
 *
 * Each one is named in the Mahabharata as a weapon Arjuna held and used; the
 * `source` field says where. Their in-game effects are this game's own
 * interpretation of what the text says they do.
 */

export type AstraId = 'agneya' | 'varuna' | 'vayavya' | 'aindra' | 'tvashtra';

export interface AstraDef {
  id: AstraId;
  /** Name in IAST. */
  name: string;
  /** Name in Devanagari. */
  deva: string;
  /** Presiding deity / plain gloss. */
  gloss: string;
  /** What it does in the game, one line. */
  effect: string;
  /** Tejas spent per arrow. */
  cost: number;
  /** Radius of the effect in metres. */
  radius: number;
  /** CSS colour for HUD and particles. */
  color: string;
  /** Chapter index (0-based) from which it may be used. */
  unlock: number;
  /** Where the Mahabharata places it in Arjuna's hands. */
  source: string;
}

export const ASTRAS: readonly AstraDef[] = [
  {
    id: 'agneya',
    name: 'Āgneyāstra',
    deva: 'आग्नेयास्त्र',
    gloss: 'the weapon of Agni, fire',
    effect: 'Bursts into flame where it strikes and leaves the ground burning.',
    cost: 30,
    radius: 7,
    color: '#ff8a3c',
    unlock: 0,
    source:
      'Adi Parva: at the princes\' tournament, "By the Agneya weapon, he created fire"; later he burns the chariot of the gandharva Angaraparna with it, a weapon handed down to him through Drona.',
  },
  {
    id: 'vayavya',
    name: 'Vāyavyāstra',
    deva: 'वायव्यास्त्र',
    gloss: 'the weapon of Vayu, wind',
    effect: 'A gale that throws men off their feet and sweeps arrows out of the air.',
    cost: 20,
    radius: 11,
    color: '#bfe3ff',
    unlock: 1,
    source:
      'Drona Parva: Arjuna scatters the arrow-storm of the Samsaptakas with the Vayavya, and the wind carries their ranks away like dry leaves.',
  },
  {
    id: 'varuna',
    name: 'Vāruṇāstra',
    deva: 'वारुणास्त्र',
    gloss: 'the weapon of Varuna, the waters',
    effect: 'A flood that quenches fire, knocks foes down and slows them in the mud.',
    cost: 20,
    radius: 9,
    color: '#4fb6ff',
    unlock: 2,
    source:
      'Adi Parva: at the tournament, "by the Varuna weapon he created water". Varuna, lord of the waters, is also the god who hands him Gandiva and the two quivers at Khandava.',
  },
  {
    id: 'tvashtra',
    name: 'Tvāṣṭrāstra',
    deva: 'त्वाष्ट्रास्त्र',
    gloss: 'the weapon of Tvashtri, the shaper',
    effect: 'Bewilders foes: each takes his neighbour for Arjuna and they turn on one another.',
    cost: 35,
    radius: 12,
    color: '#c79bff',
    unlock: 2,
    source:
      'Drona Parva: against the Samsaptakas the Tvashtra raises thousands of forms of Arjuna, and the sworn warriors strike each other down.',
  },
  {
    id: 'aindra',
    name: 'Aindrāstra',
    deva: 'ऐन्द्रास्त्र',
    gloss: 'the weapon of Indra, his father',
    effect: 'One arrow becomes a storm: a rain of shafts falls on everything below.',
    cost: 45,
    radius: 10,
    color: '#ffe27a',
    unlock: 3,
    source:
      "Vana Parva: Arjuna learns Indra's weapons in his father's heaven. Bhishma Parva: he invokes Indra's (Mahendra) weapon and checks the Kaurava host under showers of arrows.",
  },
];

export const ASTRA_BY_ID: Readonly<Record<AstraId, AstraDef>> = Object.fromEntries(
  ASTRAS.map((a) => [a.id, a]),
) as Record<AstraId, AstraDef>;

export function astrasForChapter(chapter: number): AstraDef[] {
  return ASTRAS.filter((a) => a.unlock <= chapter);
}

/** Tejas (spiritual fire, the energy astras draw on). */
export const TEJAS_MAX = 100;
export const TEJAS_REGEN_PER_SECOND = 2.2;
export const TEJAS_PER_KILL = 4;

export function canAfford(tejas: number, id: AstraId): boolean {
  return tejas >= ASTRA_BY_ID[id].cost;
}
