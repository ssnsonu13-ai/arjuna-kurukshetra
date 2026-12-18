/**
 * The fourteen paintings, as the game's screens ask for them.
 *
 * Nothing is fetched here. The build lists the files and gives each the name it will be served under,
 * and the functions below hand a screen the addresses of one painting's cuts. A screen asks for a
 * painting only when it is about to show it; `warm` asks for one a moment early, where that helps.
 *
 * The paintings themselves, their crops and their descriptions are listed in paintings/paintings.json,
 * and tests/paintings.test.ts holds that list and this file to each other.
 */

/** Every cut the build emitted, by file name. */
const FILES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(import.meta.glob('../../paintings/web/*.webp', { query: '?url', import: 'default', eager: true })).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url as string]),
);

/** One painting, ready for an `<img>`. */
export interface Art {
  src: string;
  srcset: string;
  /** What the picture is of, for a reader who cannot see it; empty where the painting is only a ground. */
  alt: string;
  width: number;
  height: number;
}

/** What each painting is of, word for word as paintings/paintings.json has it. */
const ALT: Readonly<Record<string, string>> = {
  arjuna: 'Arjuna stands beneath the Hanuman banner with Gandiva in his hand.',
  krishna: 'Krishna holds the reins of four white horses at sunrise.',
  bhishma: 'White-bearded Bhishma stands beneath a palm and five stars.',
  bhagadatta: 'King Bhagadatta rides Supratika, an elephant in red and gold.',
  jayadratha: 'Jayadratha stands behind his guards under a silver boar banner.',
  karna: 'Karna stands in crimson and bronze under a golden rope banner.',
  drona: 'Drona looks out over an army arranged in concentric rings.',
  ch1: 'Arjuna lowers his bow as Krishna turns to him between two armies.',
  ch2: 'The armies fall silent around Bhishma on his bed of arrows.',
  ch3: 'Bhagadatta and Supratika face Arjuna as chariots close in.',
  ch4: 'Arjuna pursues the silver boar banner as a red sun reflects in a pond.',
  ch5: 'Karna struggles to free a sunken wheel while Arjuna and Krishna wait.',
};

/** The warriors painted as portraits, in the order the Codex lists them. */
export const PORTRAITS = ['arjuna', 'krishna', 'bhishma', 'drona', 'bhagadatta', 'jayadratha', 'karna'] as const;
export type PortraitId = (typeof PORTRAITS)[number];

/** Which portrait belongs to a speaker. Those who are only heard, never painted, are left out. */
export const SPEAKER_FACE: Readonly<Record<string, PortraitId>> = {
  Arjuna: 'arjuna',
  Krishna: 'krishna',
  Bhishma: 'bhishma',
  Drona: 'drona',
  Bhagadatta: 'bhagadatta',
  Jayadratha: 'jayadratha',
  Karna: 'karna',
};

/** The smallest is the thumbnail the game's list of chapters shows; the rest are for a whole screen. */
const CHAPTER_WIDTHS = [384, 768, 1152, 1536] as const;
const PORTRAIT_WIDTHS = [300, 600, 900] as const;

function set(id: string, widths: readonly number[]): string | null {
  const parts: string[] = [];
  for (const w of widths) {
    const url = FILES[`${id}-${w}.webp`];
    if (!url) return null;
    parts.push(`${url} ${w}w`);
  }
  return parts.join(', ');
}

/** The painting that opens a chapter, 16:9. `sizes` is the caller's to give. */
export function chapterArt(index: number): Art | null {
  const id = `ch${index + 1}`;
  const srcset = set(id, CHAPTER_WIDTHS);
  const src = FILES[`${id}-1152.webp`];
  if (!srcset || !src) return null;
  return { src, srcset, alt: ALT[id] ?? '', width: 1536, height: 864 };
}

/** A warrior's portrait, 3:4. */
export function portrait(id: PortraitId): Art | null {
  const srcset = set(id, PORTRAIT_WIDTHS);
  const src = FILES[`${id}-600.webp`];
  if (!srcset || !src) return null;
  return { src, srcset, alt: ALT[id] ?? '', width: 1020, height: 1360 };
}

/** The opening painting the title screen stands on: wide for a landscape screen, tall for a phone held upright. */
export function opening(shape: 'wide' | 'tall'): Art | null {
  const id = `hero-${shape}`;
  const widths = shape === 'wide' ? [768, 1152, 1536] : [432, 648, 864];
  const srcset = set(id, widths);
  const src = FILES[`${id}-${widths[1]}.webp`];
  if (!srcset || !src) return null;
  return shape === 'wide' ? { src, srcset, alt: '', width: 1536, height: 864 } : { src, srcset, alt: '', width: 864, height: 1536 };
}

/** The small round face cut from a portrait: one for ordinary screens, one for fine ones. */
export function face(id: PortraitId): { src: string; srcset: string } | null {
  const one = FILES[`${id}-face-128.webp`];
  const two = FILES[`${id}-face-256.webp`];
  if (!one || !two) return null;
  return { src: one, srcset: `${one} 1x, ${two} 2x` };
}

/** Ask for a chapter's painting before the screen that shows it appears. Harmless if it is already here. */
export function warmChapter(index: number): void {
  const art = chapterArt(index);
  if (!art || typeof Image !== 'function') return;
  const img = new Image();
  img.decoding = 'async';
  img.srcset = art.srcset;
  // what a full screen will ask of it, so the same cut is fetched and then found
  img.sizes = 'max(100vw, 177.78vh)';
  img.src = art.src;
}

let facesWarm = false;
/**
 * Ask, once, for the seven small faces, so that a face is there the moment its warrior speaks. They are
 * small (a few kilobytes each), and are asked for only when a chapter begins, never on the title screen.
 */
export function warmFaces(): void {
  if (facesWarm || typeof Image !== 'function') return;
  facesWarm = true;
  for (const id of PORTRAITS) {
    const f = face(id);
    if (!f) continue;
    const img = new Image();
    img.decoding = 'async';
    img.srcset = f.srcset;
    img.src = f.src;
  }
}

/** Put a painting into an `<img>`, with the widths the page should choose between. */
export function dress(img: HTMLImageElement, art: Art, sizes: string, alt = art.alt): void {
  img.width = art.width;
  img.height = art.height;
  img.sizes = sizes;
  img.srcset = art.srcset;
  img.src = art.src;
  img.alt = alt;
  img.decoding = 'async';
}
