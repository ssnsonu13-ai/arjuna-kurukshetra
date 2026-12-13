/** Names and summaries of the five chapters, kept apart from their scripts so the menus can list them. */

export interface ChapterMeta {
  index: number;
  numeral: string;
  /** English title. */
  title: string;
  /** Sanskrit title in IAST and Devanagari. */
  iast: string;
  deva: string;
  /** The day of the eighteen-day war. */
  day: string;
  /** The book of the Mahabharata the chapter draws on. */
  parva: string;
  blurb: string;
}

export const CHAPTER_META: readonly ChapterMeta[] = [
  {
    index: 0,
    numeral: 'I',
    title: 'The Despair',
    iast: 'Viṣāda',
    deva: 'विषाद',
    day: 'The first day',
    parva: 'Bhīṣma Parva · Bhagavad Gītā',
    blurb: 'Dawn over two hosts. Arjuna asks to be driven between them, and Gandiva slips from his hand.',
  },
  {
    index: 1,
    numeral: 'II',
    title: 'The Bed of Arrows',
    iast: 'Śara-śayyā',
    deva: 'शरशय्या',
    day: 'The tenth day',
    parva: 'Bhīṣma Parva',
    blurb: 'None can beat the grandsire while he fights. Shikhandi goes before, and Bhishma lowers his bow.',
  },
  {
    index: 2,
    numeral: 'III',
    title: 'The Sworn',
    iast: 'Saṁśaptaka',
    deva: 'संशप्तक',
    day: 'The twelfth day',
    parva: 'Droṇa Parva',
    blurb: 'The Trigartas have sworn to kill Arjuna or die, and draw him south. Then Bhagadatta comes on Supratika.',
  },
  {
    index: 3,
    numeral: 'IV',
    title: 'Before the Sun Sets',
    iast: 'Jayadratha-vadha',
    deva: 'जयद्रथवध',
    day: 'The fourteenth day',
    parva: 'Droṇa Parva',
    blurb: 'Abhimanyu is dead. Arjuna has vowed that Jayadratha falls before sunset, or he himself enters the fire.',
  },
  {
    index: 4,
    numeral: 'V',
    title: 'The Wheel',
    iast: 'Karṇa-vadha',
    deva: 'कर्णवध',
    day: 'The seventeenth day',
    parva: 'Karṇa Parva',
    blurb: 'Karna and Arjuna meet at last: a serpent arrow, a sinking wheel, and the arrow called Anjalika.',
  },
];
