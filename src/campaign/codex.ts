/**
 * The in-game codex: who and what the player meets, and where in the
 * Bhagavad Gita or the Mahabharata each detail comes from. Where the game has
 * made something up for the sake of play, the entry says so.
 */
import { ASTRAS } from '../combat/astras';

export interface CodexEntry {
  id: string;
  title: string;
  deva: string;
  body: readonly string[];
  /** Chapter-and-verse or parva references. */
  sources: readonly string[];
}

export const CODEX: readonly CodexEntry[] = [
  {
    id: 'arjuna',
    title: 'Arjuna',
    deva: 'अर्जुन',
    body: [
      'Third of the five sons of Pandu, born to Kunti by Indra, king of the gods. The finest archer of his age and the friend to whom Krishna speaks the Gita.',
      'The Gita calls him Pārtha (son of Pritha), Dhanañjaya (winner of wealth), Guḍākeśa (master of sleep), Kirīṭin (the diademed), Kapi-dhvaja (he of the ape banner) and Savyasācin, the one who can draw the bow with either hand. Among the ten names he gives in the Virata Parva is Kṛṣṇa, "the dark one", which is why he is drawn dark-skinned here.',
      'In the game he wears the diadem Indra set on his head, carries the two quivers that never empty, and loses that diadem on the seventeenth day exactly as the Karna Parva tells it.',
    ],
    sources: [
      'Bhagavad Gītā 1.14–1.15, 1.20, 1.24, 10.37, 11.33, 11.35',
      'Mahābhārata, Ādi Parva: birth; Drona and the bird on the tree',
      'Virāṭa Parva: the ten names of Arjuna',
      'Vana Parva: the diadem given by Indra',
    ],
  },
  {
    id: 'krishna',
    title: 'Krishna',
    deva: 'कृष्ण',
    body: [
      'Vāsudeva Krishna of the Vrishnis: Arjuna\'s cousin, his friend, and the brother of his wife Subhadra. Before the war he offered the two sides a choice, his armies or himself unarmed; Arjuna chose Krishna, and Krishna took the reins of his chariot.',
      'He does not fight. In this game he drives, counsels and, twice, saves: he takes Bhagadatta\'s Vaishnava weapon on his own chest, and he presses the chariot into the earth so Karna\'s serpent arrow strikes the diadem instead of the head.',
      'The Gita names him Hṛṣīkeśa, Mādhava, Acyuta, Govinda, Keśava and Janārdana, and his conch Pāñcajanya.',
      'The yellow silk and the dark skin are the epic\'s own: on the ninth day, as he runs at Bhishma, he is "Robed in yellow silk, and himself dark as the lapis lazuli". The peacock feather is how devotional tradition pictures him. The books of the war never describe it; the nearest the epic comes is one of the thousand names of Vishnu, which its translator renders "He that has an ornament of (peacock\'s) feathers on His headgear". It is worn here so that he can be known at a glance.',
    ],
    sources: [
      'Bhagavad Gītā 1.14–1.15, 1.21, 4.7–4.8, 11.32–11.34, 18.66, 18.78',
      'Udyoga Parva: Arjuna chooses Krishna unarmed',
      'Bhīṣma Parva: Krishna runs at Bhishma on the ninth day',
      'Anuśāsana Parva: the thousand names of Vishnu',
      'Droṇa Parva: the Vaishnavastra becomes a garland',
      'Karṇa Parva: Krishna presses the chariot down',
    ],
  },
  {
    id: 'gandiva',
    title: 'Gāṇḍīva',
    deva: 'गाण्डीव',
    body: [
      'The bow of the game\'s title. When Agni wished to consume the Khandava forest he had Varuna, lord of the waters, give Arjuna the bow Gandiva, two quivers whose arrows are never spent, and a chariot.',
      'So the game never counts arrows: you hold to draw, and release to loose. A deeper draw flies faster and flatter, hits harder and will pierce a shield.',
      'It is the same bow that slips from his hand in the first chapter of the Gita: "Gandiva slips from my hand and my skin burns."',
    ],
    sources: ['Ādi Parva (Khāṇḍava-dāha): the gifts of Varuna', 'Bhagavad Gītā 1.30'],
  },
  {
    id: 'ratha',
    title: 'The Chariot',
    deva: 'रथ',
    body: [
      'A great car yoked with white horses, with the ape on its banner. The Gita opens on it: Krishna and Arjuna stand in it and sound their conches, and Arjuna asks to be driven out between the two armies.',
      'The ape is Hanuman, who promised Bhima that he would sit on his brother\'s standard and add his roar to the battle.',
      'In the game Krishna holds the reins. You tell him where to go; your hands stay on the bow.',
    ],
    sources: ['Bhagavad Gītā 1.14, 1.20–1.21', 'Vana Parva: Hanuman\'s promise to Bhima', 'Ādi Parva (Khāṇḍava-dāha)'],
  },
  {
    id: 'devadatta',
    title: 'Devadatta',
    deva: 'देवदत्त',
    body: [
      'Arjuna\'s conch, "god-given", which the builder Maya brought him along with a club for Bhima. On the first morning each of the Pandavas blows his own conch, and the sound "rent the hearts of the sons of Dhritarashtra".',
      'In the game its blast breaks the nerve of the soldiers near you and sends them running, and maddens the war-elephants: all but Supratika, whom the epic calls able to bear even the touch of fire. How far it carries, and how long men run, are the game\'s own numbers.',
    ],
    sources: ['Bhagavad Gītā 1.15, 1.19', 'Sabhā Parva: the gifts of Maya'],
  },
  {
    id: 'astras',
    title: 'The Astras',
    deva: 'अस्त्र',
    body: [
      'Weapons called down by mantra and loosed on an arrow. Arjuna learns them from Drona, from the gods in his father Indra\'s heaven, and from Shiva himself.',
      ...ASTRAS.map((a) => `${a.name} (${a.gloss}). ${a.effect} ${a.source}`),
      'The Pāśupata, which Shiva gave him, is left out on purpose: the epic says it is not to be used on lesser foes. The last arrow of the game, the Añjalika, is the one the Karna Parva names.',
      'Tejas, the fire the astras draw on, their costs and their exact reach are inventions of the game.',
    ],
    sources: ['Ādi Parva: the tournament of the princes', 'Vana Parva: Kairāta and Indraloka', 'Droṇa Parva', 'Karṇa Parva'],
  },
  {
    id: 'foes',
    title: 'Those He Faces',
    deva: 'प्रतिपक्ष',
    body: [
      'Bhīṣma, grandsire of both houses, under the banner of the palmyra palm. He could choose the hour of his own death and would not fight Shikhandi; on the tenth day Arjuna, with Shikhandi before him, brought him down onto a bed of arrows, then gave him a pillow of three arrows and drew water from the earth for him.',
      'The Saṁśaptakas, Susharma of Trigarta and his brothers, who swore before fire to kill Arjuna or die and drew him away from the main battle; and Bhagadatta of Pragjyotisha on the elephant Supratika.',
      'Jayadratha of Sindhu, under the silver boar, who held the gate of the wheel-array behind Abhimanyu. Arjuna vowed to kill him before the next sunset or burn himself, and did, when Krishna veiled the sun and Jayadratha looked up.',
      'Karṇa, son of the Sun and, unknown to the Pandavas, their eldest brother, with the bow Vijaya and the banner of the elephant\'s rope. His wheel sank on the seventeenth day.',
    ],
    sources: ['Bhīṣma Parva (day 10)', 'Droṇa Parva (days 12 and 14)', 'Karṇa Parva (day 17)'],
  },
  {
    id: 'invented',
    title: 'What the Game Invents',
    deva: 'कल्पना',
    body: [
      'The epic gives the events; a game needs rules. These are the game\'s own: health and tejas, the reach and cost of every astra, the roll and the stroke of the bow-stave, the practice ground in the camp, the plan of the field, and the saffron and crimson that tell the two hosts apart.',
      'Battles that the Mahabharata tells over hundreds of verses and many hours are compressed into a few minutes, and many warriors who were there are left out.',
      'At the lake in chapter IV the game lets you refuse to stop and drive on with spent horses. In the Mahabharata Arjuna stops, makes the lake and waters them; the other road, and everything said on it, is the game\'s.',
      'The English of the verses was written for this game from the Sanskrit and follows no published translation. Verse numbers follow the common Indian printing that counts 47 verses in the first chapter.',
    ],
    sources: ['docs/SOURCES.md in the repository lists every reference'],
  },
];
