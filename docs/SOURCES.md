# Sources

What in GANDIVA comes from the Bhagavad Gita and the Mahabharata, where each thing is told, and what the game made up.

The game takes its events, its people and their looks from two texts:

- **The Bhagavad Gita**, quoted in Sanskrit. Thirty verses appear in the game, each in Devanagari, in transliteration and in English.
- **The Mahabharata**, read in the complete English prose translation of Kisari Mohan Ganguli (1883–1896), the only complete English translation in the public domain. It is cited below by book (*parva*) and section, for example Droṇa §145.

## How this was checked, and what that does not prove

**The verses.** Every verse's Devanagari was compared, letter for letter, with an open dataset of the Gita ([gita/gita](https://github.com/gita/gita), `data/verse.json`). Twenty-seven of the thirty are identical. The other three differ by one spelling each, and in all three the dataset is the one at fault ([see below](#three-spellings)). Every transliteration was then checked by machine against its own Devanagari.

**The Mahabharata.** Every passage set below between curly double quotation marks is Ganguli's wording, and a script confirms that each one stands, word for word, in the section cited beside it. Nothing else in this file uses those marks. Lines from the game are set in *italics*, and glosses of Sanskrit words in single quotation marks.

**Re-running the checks.** `python3 scripts/check_sources.py` downloads the dataset and the four volumes of the translation and repeats both checks. It also runs on every push, as the `sources` job of the CI workflow.

**What this does not prove.**

- Ganguli translated one recension of the epic, in Victorian English. The critical edition made at Pune, and other printed editions, leave out or reword some passages and number everything differently. A section number here is the number printed in the Project Gutenberg text of Ganguli (EBooks 15474 to 15477), and nothing else.
- The epic's own Sanskrit was not consulted, only that translation. The Gita is the exception: it was read in Sanskrit.
- The script proves that the quotations are exact. It cannot prove that a summary is fair. The summaries below were written by reading the sections cited, and they can be wrong in the ordinary way.
- The English of the verses was written for this game. It follows no published translation and has no authority beyond being close to the Sanskrit.

## The people

Each table sets what the game draws beside what the text says. Where the text is silent, the last column says so: those choices are the game's.

![The nine named figures of the game, in a row](img/cast.jpg)

### Arjuna

| The game draws | The text | Whose choice |
| --- | --- | --- |
| Dark skin | Explaining his ten names, he says the name Krishna “was given to me by my father out of affection towards his black-skinned boy of great purity” (Virāṭa §44). On the seventeenth day he is “the dark complexioned and youthful Partha” (Karṇa §90). | The text's |
| A golden diadem, the *kirīṭa* | “I am named Kiritin from a diadem, resplendent like the sun, having been placed of old on my head by Indra” (Virāṭa §44). In heaven, “Indra himself set on my (head) this diadem” (Vana §173). The Gita calls him *kirīṭin* at 11.35. | The text's |
| The diadem is lost in the last chapter, and he ties his hair in white cloth | “Reft of diadem, the dark complexioned and youthful Partha looked beautiful like a blue mountain of lofty summit. Binding then his locks with a white cloth, Arjuna stood perfectly unmoved.” (Karṇa §90) | The text's |
| Two quivers on his back, and no count of arrows | “Varuna also gave two inexhaustible quivers” (Ādi §227) | The text's |
| Leather guards on the forearms | He rides out against the Kurus “with fingers cased in leathern fences of the Iguana skin” (Virāṭa §46). The text speaks of the fingers; the game draws a bracer. | Loosely the text's |
| He draws with either hand | “since both of my hands are capable of drawing the Gandiva, I am known as Savyasachin” (Virāṭa §44); *savyasācin*, Gita 11.33 | The text's. The game does not model it: he always draws with the right. |
| Jewels | In heaven Indra gave him “unearthly apparels and unearthly ornaments” (Vana §173). | The text's |
| Gold armour, white lower cloth, saffron sash | Indra also gave “his celestial mail impenetrable and capable of protecting the body” (Vana §173). No colour is given for it, or for his dress. | The game's |

### Krishna

| The game draws | The text | Whose choice |
| --- | --- | --- |
| Dark skin and yellow silk | On the ninth day he runs at Bhishma “Robed in yellow silk, and himself dark as the lapis lazuli” (Bhīṣma §107). When Arjuna chooses him he is “clad in yellow attire” (Udyoga §7). | The text's |
| No armour and no weapon | He offers the two sides his army, or himself: “I alone, resolved not to fight on the field, and laying down my arms, will go to the other” (Udyoga §7). On the ninth day he has “his bare arms alone for his weapons” (Bhīṣma §107). | The text's |
| He holds the reins | “I will act as thy charioteer; let thy wish be fulfilled.” (Udyoga §7) | The text's |
| A peacock feather in his hair | The books of the war never describe one. The nearest the translation comes is one of the thousand names of Vishnu: “He that has an ornament of (peacock's) feathers on His headgear” (Anuśāsana §149). The feather is how later devotional art pictures Krishna. | The game's, after tradition |
| A pale garland | Not described in the passages used. | The game's |

### The chariot, the horses and the banner

| The game draws | The text | Whose choice |
| --- | --- | --- |
| Four white horses | Gita 1.14: *śvetair hayair yukte*, ‘yoked with white horses’. Varuna's gift was a car with “steeds white as silver of the fleecy clouds” (Ādi §227). “I am called Swetavahana because when battling with the foe, white horses decked in golden armour are always yoked unto my car.” (Virāṭa §44) | The text's |
| An ape on the banner | Gita 1.20: *kapi-dhvajaḥ*, ‘he whose banner is the ape’. The car came with a banner that “bore a large ape” (Ādi §227). | The text's |
| The ape is Hanuman | Hanuman's promise to Bhima: “Remaining on the flagstaff of Arjuna's car will I emit fierce shouts that will damp the energy of thy foes.” (Vana §150) | The text's. The mace and crown that the game gives the banner's ape are its own. |
| The chariot is gone on the ending screen | When Krishna steps down after the war, “the celestial Ape that topped the mantle of Arjuna's vehicle, disappeared there and then”, and the car “fell down, reduced to ashes” (Śalya §62). | The text's |

### The bow and the conch

| The game has | The text | Whose choice |
| --- | --- | --- |
| The bow Gāṇḍīva, large and trimmed with gold | “Arjuna's bow, of world-wide fame, called Gandiva, capable of devastating hostile hosts. Embellished with gold, this Gandiva, the highest and largest of all weapons belonged to Arjuna.” (Virāṭa §43) | The text's |
| It slips from his hand in chapter I | Gita 1.30: *gāṇḍīvaṁ sraṁsate hastāt* | The text's |
| The conch Devadatta | Gita 1.15: *devadattaṁ dhanañjayaḥ*. The translation gives it two origins. Maya promises Arjuna “a large conch-shell called Devadatta of loud sound, that came from Varuna” (Sabhā §3). Later Arjuna says of Indra: “the lord Maghavan granted me this golden garland and this shell, Devadatta, of mighty roars” (Vana §173). The game's codex follows the first. | The text's |
| Its blast scatters men and maddens elephants | Gita 1.19 says only that the sound of the conches tore the hearts of Dhritarashtra's sons. How far the blast reaches and what it does are rules of the game. | The game's |

### Bhishma

| The game draws | The text | Whose choice |
| --- | --- | --- |
| White headgear, a white parasol, silver-white mail | “With his white head-gear, white umbrella, and white mail, O monarch, we beheld Bhishma of unfailing prowess look like the risen moon.” (Bhīṣma §16) | The text's |
| A car of silver | “His standard bearing the device of a palmyra of gold himself stationed on a car made of silver” (Bhīṣma §16) | The text's |
| A banner with a golden palm and five stars | The same passage, and “with his large palmyra-standard decked with five stars” (Bhīṣma §17) | The text's. The blue of the field is the game's. |
| White horses, grey hair and beard | Not in the passages used for the tenth day. | The game's |
| He cannot be hurt in the first stage of chapter II | His father gave him “the boon of death at will, saying, 'Death shall never come to thee as long as thou desirest to live.” (Ādi §100) | The text's; the game turns it into a rule |
| He can be hurt only while Shikhandi is near | His own counsel to the Pandavas: “let Arjuna, keeping Sikhandin before him, attack me with his sharp shafts” (Bhīṣma §108) | The text's; the game turns it into a rule |

### Drona

![The five banners the epic describes](img/banners.jpg)

| The game draws | The text | Whose choice |
| --- | --- | --- |
| Dark skin, white hair | “The venerable Drona, full five and eighty years of age, dark in hue and with white locks descending to his ears, careered in battle like a youth of sixteen.” (Droṇa §124) | The text's |
| White dress | At the tournament he comes “dressed in white (attire), with a white sacred thread, white locks, white beard, white garlands” (Ādi §136). | The text's, from a different day |
| A golden car and red horses | “on a golden car unto which were yoked red steeds, the high-souled Drona” (Bhīṣma §20) | The text's |
| A banner with an altar, a water-pot and a bow | “The standard of Drona, the foremost of preceptors, bore the device of a golden altar decked with a water-pot and the figure of a bow.” (Bhīṣma §17) | The text's |
| Bronze armour | Not described. | The game's |

### Shikhandi

| The game has | The text | Whose choice |
| --- | --- | --- |
| He drives before Arjuna on the tenth day, and Bhishma will not shoot at him | Bhishma: Shikhandi “was a female before but subsequently obtained manhood”, and so “I will never seek, though armed with bow and arrow, to strike him” (Bhīṣma §108). Arjuna fights “placing Sikhandin to the fore” (Bhīṣma §120). | The text's |
| Saffron cloth, bronze armour and helmet, bay horses | Not described in the passages used. | The game's |

### The Samsaptakas

| The game has | The text | Whose choice |
| --- | --- | --- |
| Susharma of Trigarta and his brothers swear before fire to kill Arjuna or die | They take the oath “clad in robes of Kusa grass”, and say: “Let the earth today be without Arjuna or let it be without the Trigartas.” (Droṇa §17) | The text's |
| They draw him to the south | “summoning Arjuna towards the southern part of the field” (Droṇa §17) | The text's |
| Teal cloth and a teal banner | Not described. | The game's |

### Bhagadatta and Supratika

| The game has | The text | Whose choice |
| --- | --- | --- |
| A king who fights from an elephant better than anyone living | “he, I think, is the foremost of all elephant-warriors in the world” (Droṇa §25) | The text's |
| The elephant does not panic at fire or at the conch, as the lesser elephants do | Supratika is “Capable of bearing every weapon and even the touch of fire” (Droṇa §25). | The text's; that lesser elephants panic is the game's |
| He is drawn grey | Krishna calls him “the old friend of thy father” (Sabhā §14), speaking to Yudhishthira. The translation does not call him aged. | The game's inference |
| Green cloth, gold armour, a turban | Not described. | The game's |

### Jayadratha

| The game has | The text | Whose choice |
| --- | --- | --- |
| A silver boar on his banner | “his beautiful standard of silver bearing the device of the boar” (Bhīṣma §17) | The text's |
| He alone held back the Pandavas on the thirteenth day | His boon from Shiva: “Alone, on a single car, I shall check in battle all the sons of Pandu” (Droṇa §40) | The text's |
| Purple cloth, iron armour, a silver crown, grey horses, a parasol | Not described. | The game's |

### Karna and Shalya

| The game has | The text | Whose choice |
| --- | --- | --- |
| Karna wears ordinary armour and no earrings | He was born with armour and earrings: at the tournament he is “that hero with his natural mail and face brightened with ear-rings” (Ādi §138). He cut both from his body for Indra before the war, when “Karna began to peel off his natural mail” (Vana §308), so on the seventeenth day he has neither. | The text's |
| He is tall | “tall in stature like a golden palm tree” (Ādi §138) | The text's |
| The bow Vijaya | “My bow, called Vijaya, is the foremost of all weapons (of its kind).” (Karṇa §31) | The text's |
| White horses | His car has “white steeds yoked unto it” (Karṇa §37). | The text's |
| An elephant's girth-rope on his banner | “the standard of the high-souled Karna, bearing the device of the elephant's rope” (Karṇa §86) | The text's |
| Shalya, a crowned king, drives him | Shalya agrees: “I will become the driver of Radha's son” (Karṇa §32). Duryodhana asks him to “hold the reins in battle of Karna's foremost of steeds” (Karṇa §36). | The text's |
| Crimson cloth, bronze armour, a dark car; Shalya's indigo and iron | Not described. | The game's |

## The field

| The game has | The text | Whose choice |
| --- | --- | --- |
| The Pandava host in the west, facing east | They “stationed themselves with their troops on the western part (of the plain), their faces turned towards the east” (Bhīṣma §1). | The text's |
| A river along the edge of the field | The Pandava camp is made at “the holy Hiranwati which flows through Kurukshetra” (Udyoga §153). | The text's river; where the game puts it is the game's |
| The two hosts drawn in the proportion seven to eleven | “seven Akshauhini of troops” for the Pandavas (Udyoga §19); Duryodhana “had a force which numbered eleven Akshauhinis” (Udyoga §19). | The text's |
| Saffron and white for one host, crimson and iron for the other; the plain banners of the rank and file | Not in the text. They are there so that the two sides can be told apart at a glance. | The game's |

## The astras

An astra is a weapon called down by a mantra and loosed on an arrow. The game gives Arjuna five. Their names and what each does come from the text. Their costs, their reach and the *tejas* they draw on are rules of the game.

| Astra | In the game | The text |
| --- | --- | --- |
| Āgneyāstra, of fire | Bursts into flame and leaves the ground burning | At the tournament of the princes: “By the Agneya weapon, he created fire” (Ādi §137). He names its line of teachers, down to “Drona, who gave it away to me” (Ādi §172). |
| Vāyavyāstra, of wind | Throws men down and sweeps arrows from the air | Against the Samsaptakas he “dispelled, by means of the Vayavya weapon, that arrowy downpour shot by his foes”, and the wind bore them away “as if these were dry leaves of trees” (Droṇa §19). |
| Vāruṇāstra, of water | Quenches fire, knocks men down and leaves mud | “by the Varuna weapon he created water” (Ādi §137) |
| Tvāṣṭrāstra, of the shaper | Each enemy takes his neighbour for Arjuna | “he shot the weapon called Tvashtra”, and “the troops began to strike each other, each regarding the other as Arjuna's self” (Droṇa §19). |
| Aindrāstra, of Indra | One arrow becomes a rain of arrows | “he invoked with proper mantras the highly wonderful and terrible Mahendra weapon”, and with it “checked the entire Kaurava host” (Bhīṣma §59). He had learnt Indra's weapons in heaven: “I have learnt weapons from Sakra, Vayu, and the manifest Siva” (Vana §164). |
| Añjalika, the last arrow of the game | The single shot that ends chapter V | Arjuna “took up a shaft, fatal as the rod of Death, and called anjalika” (Karṇa §91). |
| Pāśupata | Left out of the game | Shiva's warning when he gives it: “this weapon should not be hurled without adequate cause” (Vana §40). |

## The five chapters

Each chapter is one day of the war. The tables give what the game shows, where the translation tells it, and what the game changed. The Gita itself stands in the translation at Bhīṣma §25–42.

### I. The Despair: the first day

| The game shows | Where it is told | What the game changed |
| --- | --- | --- |
| Dhritarashtra asks what happened; Sanjaya answers | Gita 1.1 | Nothing |
| A practice ground in the camp: straw men, a wooden bird on a mast, a wrestling post | Drona's test is real. Arjuna answers him: “I see only the head of the vulture, not its body.” (Ādi §135) | The practice ground is invented, to teach the controls. The test happened in his boyhood, and the bird was a vulture set in a tree. |
| Bhishma's conch; Krishna and Arjuna answer with theirs | Gita 1.12–1.15 | The player sounds Devadatta |
| Arjuna asks to be driven out between the two armies | Gita 1.21–1.25 | Nothing |
| He sees his kin, his limbs fail, the bow slips, and he sits down | Gita 1.26–1.47 | Shortened |
| Krishna speaks | Gita 2.3, 2.7, 2.20, 2.31, 2.47, and Arjuna's answer at 18.73 | Seven hundred verses become six |
| The roar of the conches | Gita 1.19 | Moved: in the Gita it comes before Arjuna's despair, here after it |
| A battle: the vanguard, three standards, two chariots | The fighting of the first day opens when “the terrible battle that mangled the bodies of (so many) kings commenced” (Bhīṣma §45). | The three tasks are invented. The game does not follow the day's real course. |

### II. The Bed of Arrows: the ninth evening and the tenth day

| The game shows | Where it is told | What the game changed |
| --- | --- | --- |
| Arjuna cannot hurt Bhishma. Krishna leaps down and runs at Bhishma himself | He “rushed towards Bhishma, whip in hand” (Bhīṣma §107). | Nothing |
| Bhishma welcomes it | “Come, come, O thou of eyes like lotus petals. O God of the gods, I bow to thee.” (Bhīṣma §107) | Nothing |
| Arjuna catches Krishna and swears to bring Bhishma down | He stopped him “with great difficulty at the tenth step”, and said: “I will slay the grandsire. I swear, O Kesava, by my weapons, by truth, and my good deeds” (Bhīṣma §107). | Nothing |
| That night the brothers go unarmed to Bhishma and ask how he may be killed | They went “casting aside their coats of mail and weapons” (Bhīṣma §108). | Nothing |
| Afterwards Arjuna remembers climbing into Bhishma's lap as a child | “I am not thy father but thy father's father, O Bharata!” (Bhīṣma §108) | Nothing |
| The tenth day: Shikhandi before Arjuna, and Bhishma knows whose arrows hurt him | “These arrows coursing towards me in one continuous line, whose touch resembleth that of heaven's bolt, have been shot by Arjuna. These are not Sikhandin's.” They cut “like the cold of winter cutting kine to the quick” (Bhīṣma §120). | The fight is a few minutes long |
| He falls, and the arrows hold him off the ground | “he fell down from his car with his head to the east, a little before sunset”; “Pierced all over with arrows, his body touched not the ground.” (Bhīṣma §120) | Nothing |
| Both armies stop fighting | “the kings of both armies, putting off their armour, all repaired to Bhishma” (Bhīṣma §121) | Nothing |
| The kings bring soft pillows, and he laughs | “My head is hanging down greatly. Let a pillow be given to me!” Then: “These, ye kings, do not become a hero's bed.” (Bhīṣma §121) | Nothing |
| Arjuna gives him a pillow of three arrows | “with three keen shafts endued with great force, supported Bhishma's head” (Bhīṣma §122) | The player shoots them |
| He will lie there until the sun turns north | “I will sleep on this bed till the Sun turneth to the northern solstice!” (Bhīṣma §122) | Nothing |
| Arjuna brings water out of the earth | Arjuna “pierced the Earth a little to the south of where Bhishma lay. Then there arose a jet of water that was pure, and auspicious, and cool” (Bhīṣma §123), with an arrow “identified … with the Parjanya weapon” (Bhīṣma §123). | In the translation this is the next morning; the game keeps it to the same evening |
| Fifty-eight nights | “I have been lying on my bed here for eight and fifty nights.” (Anuśāsana §167) | Nothing |
| Drona takes command | “After Drona's installation in the command, the joy of the army expressed itself by the sound of drums” (Droṇa §7) | Nothing |

### III. The Sworn: the twelfth day

| The game shows | Where it is told | What the game changed |
| --- | --- | --- |
| The oath of the Trigartas, and Arjuna's answer | “Summoned, I never turn back. This is my fixed vow.” (Droṇa §17) | Nothing |
| He leaves Satyajit to guard the king | “This Satyajit, O king, will today become thy protector in battle.” (Droṇa §17) | Nothing |
| Three waves of the sworn men | Droṇa §18–19 | The three waves are the game's arrangement |
| Supratika breaks Bhima's chariot | The elephant “pounded Vrikodara's car with the steed yoked thereto into dust” (Droṇa §24). | Told, not shown |
| Bhagadatta turns his elephant-hook into the weapon of Vishnu; Krishna takes it on his own chest | He “turned his hook into the Vaishnava weapon and hurled it at Arjuna's breast”; “that weapon became a triumphal garland on Kesava's breast” (Droṇa §27). | Nothing |
| Arjuna reproaches Krishna for acting | “without battling thyself, thou art to only guide my steed!” (Droṇa §27) | Nothing |
| The arrow between the globes of the elephant's brow | He “struck a long arrow between the frontal globes of his enemy's elephant”, and it went in “like a snake penetrating into an ant-hill” (Droṇa §27). | The player makes the shot. The game makes that spot the elephant's weak point all through the fight. |
| The crescent arrow | “with a straight shaft furnished with a crescent-shaped head, pierced the bosom of king Bhagadatta” (Droṇa §27) | Shown in the closing scene |
| Bhagadatta as the friend of Indra | He “resembled Indra himself in prowess and … was Indra's friend” (Droṇa §27). | Nothing |

### IV. Before the Sun Sets: the fourteenth day

| The game shows | Where it is told | What the game changed |
| --- | --- | --- |
| The day before: Abhimanyu enters the wheel and cannot get out | Abhimanyu: “I shall not be able, however, to come out if any kind of danger overtakes me.” (Droṇa §33) | Told, not shown |
| Six great bowmen close round the boy | “these six car-warriors,--encompassed Abhimanyu” (Droṇa §44) | Told, not shown |
| The vow | “If tomorrow's sun set without my slaying that wretch, then even here I shall enter the blazing fire!” (Droṇa §73) | Nothing |
| Three arrays, one behind another, and the needle at the back | “within that lotus was another dense array called the needle” (Droṇa §87) | Three lines of ordinary troops stand for them |
| Arjuna drives past Drona and will not fight him | Drona: “Whither dost thou proceed, O son of Pandu!” Arjuna: “Thou art my preceptor and not my foe.” (Droṇa §90) | In the game Drona cannot be hurt at all |
| The horses tire. Arjuna makes a lake and holds off the army on foot while they drink | “he pierced the earth with a weapon and made an excellent lake from which the steeds could drink” (Droṇa §98) | The translation names no weapon. The game uses the Vāruṇāstra. |
| Krishna asks whether to stop or press on, and the player may refuse the lake | The text has no such question: Arjuna stops and makes the lake. | The question and the second road, with everything said on it, are the game's. The card and the chapter's summary say so. |
| A hall of arrows over the horses | He “constructed there an arrowy hall, having arrows for its beams and rafters, arrows for its pillars, and arrows for its roof” (Droṇa §98). | Told, not shown |
| Three chariots guard Jayadratha | Krishna speaks of “those six car-warriors” who guard him (Droṇa §145). | Six great warriors become three nameless chariots |
| Krishna darkens the sun | “I shall, therefore, resort to Yoga for shrouding the sun.” (Droṇa §145) | Nothing |
| The Kurus look up, and so does Jayadratha | “All of them stood, with heads thrown backwards. King Jayadratha also was in the same attitude.” (Droṇa §145) | Nothing |
| One arrow | Droṇa §145 | The player makes the shot, at full draw |
| The head must not fall to the ground | His father's curse on whoever lets it fall: “the head of that man will certainly crack into a hundred pieces” (Droṇa §145). | Told, not shown |
| It falls into his father's lap at prayer | The head “was thrown upon Vriddhakshatra's lap, as the latter was saying his prayers in a sitting posture” (Droṇa §145). | Told, not shown |
| The darkness lifts | “that darkness, O bull of Bharata's race, was withdrawn by Vasudeva” (Droṇa §145) | Nothing |
| A clock: the sun moves across the sky as the day runs out | The vow sets the limit. | The length of the day, 11 minutes, is the game's |

### V. The Wheel: the seventeenth day

| The game shows | Where it is told | What the game changed |
| --- | --- | --- |
| Karna's wish | “either I shall slay Arjuna or Arjuna will slay me” (Karṇa §50) | Nothing |
| The gods take sides | “The gods, the Danavas, the Gandharvas, the Pishacas, the Snakes, the Rakshasas, adopted opposite sides in that encounter between Karna and Arjuna.” (Karṇa §87) | One sentence of narration |
| The serpent arrow, kept in sandal dust | “that ever-worshipped weapon which lay within a golden quiver amid sandal dust” (Karṇa §90) | Nothing |
| The serpent in it is Ashvasena, whose mother died at Khandava | “the snake Aswasena, who was hostile to Arjuna”, “recollecting the death of his mother” (Karṇa §90) | Nothing |
| Shalya tells him to aim again | “This arrow, O Karna, will not succeed in striking off Arjuna's head.” Karna: “O Shalya, Karna never aimeth an arrow twice.” (Karṇa §90) | Nothing |
| Krishna presses the chariot into the earth; the arrow takes the diadem | Krishna “pressed down with his feet that excellent car, causing it to sink about a cubit deep” (Karṇa §90). | Nothing |
| The serpent asks to be shot again, and Karna refuses | “I will not, O snake, still shoot the same shaft twice.” (Karṇa §90) | Nothing |
| The earth takes the left wheel, and Karna forgets his greatest weapon | “the earth also began to devour the left wheel of his car”; the weapon his teacher gave him “escaped from his memory” (Karṇa §90). | Nothing |
| Karna asks Arjuna to wait | “O Partha, O Partha, wait for a moment, that is, till I lift this sunken wheel.” (Karṇa §90) | Nothing |
| Krishna asks where that law was before | Draupadi “clad in a single piece of raiment” in the assembly; and “When many mighty car-warriors, encompassing the boy Abhimanyu in battle, slew him, whither had this virtue of thine then gone?” (Karṇa §91) | Nothing |
| Karna is ashamed, and fights on | “Karna hung down his head in shame and gave no answer.” (Karṇa §91) | Nothing |
| The last arrow | Arjuna “cut off the head of Vaikartana in the afternoon” (Karṇa §91). | The player makes the shot, at full draw |
| A sunset behind Karna as he falls | The head fell “like the sun of bloody disc dropped down from the Asta hills” (Karṇa §91). | The translation has this as a comparison; the hour was the afternoon. The game paints the sky to match. |
| A light goes up from the body into the sun | “from that body of the fallen Karna a light passing through the welkin penetrated the sun” (Karṇa §91) | Nothing |
| Gita 4.7 and 4.8 at the moment of Karna's plea | The Gita, spoken on the first morning | Placed here by the game |
| The ending: the chariot burns when Krishna steps down | Śalya §62 | Nothing |

## The verses

Verse numbers follow the Gita as commonly printed in India, with 47 verses in chapter 1. Editions that count 46 verses there number 1.22 to 1.47 one lower. The dataset used for the check has 701 verses because it splits chapter 13 into 35; the game quotes nothing from chapter 13.

Where a row says ‘half’, the game quotes two of the verse's four quarters and says so on screen.

| Verse | Speaker | Opens | Where the game shows it |
| --- | --- | --- | --- |
| 1.1 | Dhritarashtra | *dharma-kṣetre kuru-kṣetre* | The first screen of chapter I |
| 1.14 | Sanjaya | *tataḥ śvetair hayair* | I, as Krishna and Arjuna stand in the chariot |
| 1.15 | Sanjaya | *pāñcajanyaṁ hṛṣīkeśo* | I, after the player sounds the conch |
| 1.19 | Sanjaya | *sa ghoṣo dhārtarāṣṭrāṇāṁ* | I, after the Gita, as the battle begins |
| 1.21 | Arjuna | *senayor ubhayor madhye* (second half) | I, before driving out between the armies |
| 1.30 | Arjuna | *gāṇḍīvaṁ sraṁsate hastāt* | I, as the bow slips |
| 1.47 | Sanjaya | *evam uktvārjunaḥ saṅkhye* | I, as he sits down in the chariot |
| 2.3 | Krishna | *klaibyaṁ mā sma* | I, the first words of the teaching |
| 2.7 | Arjuna | *yac chreyaḥ syān* (second half) | I, as he asks to be taught |
| 2.14 | Krishna | *mātrā-sparśās tu kaunteya* | II, at the bed of arrows; and after a fall |
| 2.20 | Krishna | *na jāyate mriyate* | I, in the teaching |
| 2.22 | Krishna | *vāsāṁsi jīrṇāni yathā* | II, at the bed of arrows |
| 2.23 | Krishna | *nainaṁ chindanti śastrāṇi* | II, at the start of the tenth day |
| 2.31 | Krishna | *sva-dharmam api cāvekṣya* | I, in the teaching |
| 2.37 | Krishna | *hato vā prāpsyasi* | III, as Arjuna turns south; and after a fall |
| 2.38 | Krishna | *sukha-duḥkhe same kṛtvā* | V, before the duel; and after a fall |
| 2.47 | Krishna | *karmaṇy evādhikāras te* | I, in the teaching; and after a fall |
| 2.48 | Krishna | *yoga-sthaḥ kuru karmāṇi* | III, between the waves; and after a fall |
| 3.30 | Krishna | *mayi sarvāṇi karmāṇi* | II, after the night visit; and after a fall |
| 4.7 | Krishna | *yadā yadā hi* | V, at Karna's plea |
| 4.8 | Krishna | *paritrāṇāya sādhūnāṁ* | V, at Karna's plea |
| 6.5 | Krishna | *uddhared ātmanātmānaṁ* | Only after a fall |
| 6.35 | Krishna | *asaṁśayaṁ mahā-bāho* | Only after a fall |
| 10.37 | Krishna | *vṛṣṇīnāṁ vāsudevo 'smi* (first half) | The title screen |
| 11.32 | Krishna | *kālo 'smi loka-kṣaya-kṛt* (first half) | IV, at the end |
| 11.33 | Krishna | *tasmāt tvam uttiṣṭha* | IV, after the vow |
| 11.34 | Krishna | *droṇaṁ ca bhīṣmaṁ* | IV, before the last arrow |
| 18.66 | Krishna | *sarva-dharmān parityajya* | III, after Krishna takes the weapon of Vishnu |
| 18.73 | Arjuna | *naṣṭo mohaḥ smṛtir* | I, as he takes up the bow again |
| 18.78 | Sanjaya | *yatra yogeśvaraḥ kṛṣṇo* | V, at the end; and on the ending screen |

‘After a fall’ means the screen shown when Arjuna falls in battle, where one of eight verses of counsel is shown in turn.

### Three spellings

In three verses the game's Devanagari differs from the dataset by one spelling. In each the dataset is wrong and the game follows the received text.

| Verse | The dataset has | The game has | Why |
| --- | --- | --- | --- |
| 2.7 | निश्िचतं | निश्चितं | The dataset has the vowel sign in the wrong place. The word is *niścitam*. |
| 2.31 | युद्धाछ्रेयो | युद्धाच्छ्रेयो | The dataset drops the doubled consonant. The words are *yuddhāc chreyaḥ*. |
| 6.35 | चलं | चलम् | Before the pause at the half-verse the final *m* is written out: *calam*. |

The checking script sets these three spellings right before it compares, and reports that it has done so.

## What the game invents

These are not in either text. They exist because a game needs rules.

- Health, and the way wounds close after a few breaths out of danger.
- *Tejas*, the store that the astras draw on, and every cost, radius, duration and damage figure.
- The roll, the jump, and the blow with the stave of the bow.
- What the conch does to men and elephants, and how far it carries.
- The practice ground in the camp.
- The plan of the field: its size, its slopes, where the river runs, where each stage is fought.
- The colours of the two hosts, the plain banners of the rank and file, and the teal of the Trigartas.
- The armour and dress of Arjuna, Karna, Jayadratha, Bhagadatta, Shikhandi and Shalya, wherever the tables above say ‘the game's’.
- Every objective that asks for a number: three standards, two chariots, three waves, three guard chariots.
- The length of the fourteenth day on the clock.
- The weak point between the globes of the elephant's brow, as a rule that holds for the whole fight.
- The placing of Gita verses in chapters II to V. In the epic the Gita is spoken once, on the first morning.

## Where the paintings differ from the text

The fourteen paintings on the game's screens and on the home page were made with ChatGPT's image generator
from prompts written for this game, and checked against the passages above. Three things in them do not
follow the text, and the pictures were kept as they are rather than cut or altered:

- **Bhishma's car is gold.** The epic gives him “a car made of silver” (Bhīṣma §16).
- **Bhishma lies on the arrows, not pierced by them** (chapter II). In the text the bed is the arrows in his
  body: “Pierced all over with arrows, his body touched not the ground” (Bhīṣma §120).
- **Arjuna still wears his diadem, and the sunken wheel is the near one** (chapter V). In the Karṇa Parva the
  diadem is struck from his head before the wheel sinks, and it is the left wheel the earth takes (Karṇa §90);
  the game itself follows the text in both.

## What the game leaves out

Eighteen days of war fill five books of the epic. The game shows parts of five days and follows one man. Among much else it leaves out: the other Pandavas' battles; the third day, when Krishna takes up the discus; the death of Abhimanyu, which is told but not shown; Ghatotkacha and the night battle of the fourteenth day; the death of Drona on the fifteenth; Bhima and Duhshasana; the eighteenth day and the mace fight; the night raid on the sleeping camp; and everything after the war. The Pāśupata weapon is left out on purpose, for the reason given in the table of astras.

The Gita is represented by thirty verses of seven hundred. They were chosen to fit the moments of the story, and they are not a summary of its teaching.
