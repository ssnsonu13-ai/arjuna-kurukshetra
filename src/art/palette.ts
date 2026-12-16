/**
 * Colours. The two hosts are told apart at a glance: the Pandava army wears
 * saffron and white, the Kaurava army crimson and iron. (The epic does not
 * assign army colours; this is a readability choice.)
 */
export const PAL = {
  // earth and sky
  dust: 0xb89a66,
  dustDark: 0x8a6f47,
  dustLight: 0xd6bd8a,
  grassDry: 0x9a9552,
  river: 0x6f93a8,
  // materials
  wood: 0x6b4a2c,
  woodDark: 0x4a321d,
  woodLight: 0x94703f,
  gold: 0xe6b84a,
  goldDeep: 0xb9852a,
  bronze: 0x9a6a3a,
  iron: 0x5b5f66,
  ironDark: 0x34373c,
  silver: 0xc9ced6,
  bone: 0xe9e2cf,
  straw: 0xcdb36a,
  rope: 0xa58a5a,
  leather: 0x6f4a2b,
  // cloth
  white: 0xf2ede0,
  saffron: 0xf08a24,
  saffronDeep: 0xc9601a,
  crimson: 0x9a1f24,
  crimsonDeep: 0x61121a,
  indigo: 0x27356b,
  yellowSilk: 0xf2c230,
  peacock: 0x1f8a7a,
  peacockEye: 0x2447b8,
  // skin
  skinDark: 0x6b432d, // Arjuna: "Krishna", the dark one
  skinKrishna: 0x3a4f8f, // the conventional blue-dark of Krishna
  skinA: 0x9a6a48,
  skinB: 0x7d5237,
  skinC: 0xb5835c,
  hair: 0x17120f,
  hairGrey: 0xd9d6cf,
  // effects
  fire: 0xff7a1e,
  ember: 0xffc24a,
  water: 0x7fc8ff,
  wind: 0xdff1ff,
  spirit: 0xc79bff,
  blood: 0x7a1016,
} as const;

/** Tints for instanced soldiers, by host: cuirass, lower cloth and helmet (`crest`). */
export const FACTION_TINT = {
  pandava: { armor: 0xf0963a, cloth: 0xf2ede0, crest: 0xdcaa48 },
  kaurava: { armor: 0x8f2227, cloth: 0x3d3338, crest: 0x4a4d55 },
  trigarta: { armor: 0x2f5e63, cloth: 0x8e8468, crest: 0xc2a04a },
} as const;
