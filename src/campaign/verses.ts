/**
 * Verses of the Bhagavad Gita quoted in the game.
 *
 * Numbering follows the 700-verse vulgate as commonly printed in India (the
 * first chapter counted as 47 verses); editions that count 46 verses there
 * number 1.22-1.47 one lower. The Sanskrit is given in Devanagari and in IAST
 * transliteration; the English is a plain, close rendering written for this
 * game and is not taken from any published translation.
 */

export interface Verse {
  /** Chapter.verse, e.g. "2.47". */
  ref: string;
  /** Set where only one half (two of the four quarters) of the verse is quoted. */
  half?: 'first' | 'second';
  deva: string;
  iast: string;
  en: string;
  /** Who speaks the verse. */
  speaker: 'Dhritarashtra' | 'Sanjaya' | 'Arjuna' | 'Krishna';
}

export const VERSES = {
  field: {
    ref: '1.1',
    speaker: 'Dhritarashtra',
    deva: 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः ।\nमामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय ॥',
    iast: 'dharma-kṣetre kuru-kṣetre samavetā yuyutsavaḥ\nmāmakāḥ pāṇḍavāś caiva kim akurvata sañjaya',
    en: 'On the field of dharma, at Kurukshetra, gathered and eager for battle, what did my sons and the sons of Pandu do, Sanjaya?',
  },
  whiteHorses: {
    ref: '1.14',
    speaker: 'Sanjaya',
    deva: 'ततः श्वेतैर्हयैर्युक्ते महति स्यन्दने स्थितौ ।\nमाधवः पाण्डवश्चैव दिव्यौ शङ्खौ प्रदध्मतुः ॥',
    iast: 'tataḥ śvetair hayair yukte mahati syandane sthitau\nmādhavaḥ pāṇḍavaś caiva divyau śaṅkhau pradadhmatuḥ',
    en: 'Then, standing in a great chariot yoked with white horses, Madhava and the son of Pandu blew their divine conches.',
  },
  conches: {
    ref: '1.15',
    speaker: 'Sanjaya',
    deva: 'पाञ्चजन्यं हृषीकेशो देवदत्तं धनञ्जयः ।\nपौण्ड्रं दध्मौ महाशङ्खं भीमकर्मा वृकोदरः ॥',
    iast: 'pāñcajanyaṁ hṛṣīkeśo devadattaṁ dhanañjayaḥ\npauṇḍraṁ dadhmau mahā-śaṅkhaṁ bhīma-karmā vṛkodaraḥ',
    en: 'Hrishikesha blew Panchajanya, Dhananjaya blew Devadatta, and Vrikodara of terrible deeds blew the great conch Paundra.',
  },
  tumult: {
    ref: '1.19',
    speaker: 'Sanjaya',
    deva: 'स घोषो धार्तराष्ट्राणां हृदयानि व्यदारयत् ।\nनभश्च पृथिवीं चैव तुमुलो व्यनुनादयन् ॥',
    iast: 'sa ghoṣo dhārtarāṣṭrāṇāṁ hṛdayāni vyadārayat\nnabhaś ca pṛthivīṁ caiva tumulo vyanunādayan',
    en: 'That tumult, resounding through sky and earth, rent the hearts of the sons of Dhritarashtra.',
  },
  between: {
    ref: '1.21',
    half: 'second',
    speaker: 'Arjuna',
    deva: 'सेनयोरुभयोर्मध्ये रथं स्थापय मेऽच्युत ॥',
    iast: "senayor ubhayor madhye rathaṁ sthāpaya me 'cyuta",
    en: 'Achyuta, set my chariot between the two armies.',
  },
  gandivaSlips: {
    ref: '1.30',
    speaker: 'Arjuna',
    deva: 'गाण्डीवं स्रंसते हस्तात्त्वक्चैव परिदह्यते ।\nन च शक्नोम्यवस्थातुं भ्रमतीव च मे मनः ॥',
    iast: 'gāṇḍīvaṁ sraṁsate hastāt tvak caiva paridahyate\nna ca śaknomy avasthātuṁ bhramatīva ca me manaḥ',
    en: 'Gandiva slips from my hand and my skin burns; I cannot stand steady, and my mind seems to reel.',
  },
  sinksDown: {
    ref: '1.47',
    speaker: 'Sanjaya',
    deva: 'एवमुक्त्वार्जुनः सङ्ख्ये रथोपस्थ उपाविशत् ।\nविसृज्य सशरं चापं शोकसंविग्नमानसः ॥',
    iast: 'evam uktvārjunaḥ saṅkhye rathopastha upāviśat\nvisṛjya sa-śaraṁ cāpaṁ śoka-saṁvigna-mānasaḥ',
    en: 'Having spoken so on the field of battle, Arjuna sank down on the seat of the chariot, casting aside his bow and arrows, his mind overwhelmed by grief.',
  },
  arise: {
    ref: '2.3',
    speaker: 'Krishna',
    deva: 'क्लैब्यं मा स्म गमः पार्थ नैतत्त्वय्युपपद्यते ।\nक्षुद्रं हृदयदौर्बल्यं त्यक्त्वोत्तिष्ठ परन्तप ॥',
    iast: 'klaibyaṁ mā sma gamaḥ pārtha naitat tvayy upapadyate\nkṣudraṁ hṛdaya-daurbalyaṁ tyaktvottiṣṭha parantapa',
    en: 'Do not yield to this weakness, Partha; it does not become you. Cast off this petty faint-heartedness and arise, scorcher of foes.',
  },
  disciple: {
    ref: '2.7',
    half: 'second',
    speaker: 'Arjuna',
    deva: 'यच्छ्रेयः स्यान्निश्चितं ब्रूहि तन्मे\nशिष्यस्तेऽहं शाधि मां त्वां प्रपन्नम् ॥',
    iast: "yac chreyaḥ syān niścitaṁ brūhi tan me\nśiṣyas te 'haṁ śādhi māṁ tvāṁ prapannam",
    en: 'Tell me for certain what is best. I am your disciple; teach me, who have taken refuge in you.',
  },
  comeAndGo: {
    ref: '2.14',
    speaker: 'Krishna',
    deva: 'मात्रास्पर्शास्तु कौन्तेय शीतोष्णसुखदुःखदाः ।\nआगमापायिनोऽनित्यास्तांस्तितिक्षस्व भारत ॥',
    iast: "mātrā-sparśās tu kaunteya śītoṣṇa-sukha-duḥkha-dāḥ\nāgamāpāyino 'nityās tāṁs titikṣasva bhārata",
    en: 'The touches of the senses, son of Kunti, bring cold and heat, pleasure and pain. They come and go and do not last; bear them, Bharata.',
  },
  unborn: {
    ref: '2.20',
    speaker: 'Krishna',
    deva: 'न जायते म्रियते वा कदाचिन्नायं भूत्वा भविता वा न भूयः ।\nअजो नित्यः शाश्वतोऽयं पुराणो न हन्यते हन्यमाने शरीरे ॥',
    iast: "na jāyate mriyate vā kadācin nāyaṁ bhūtvā bhavitā vā na bhūyaḥ\najo nityaḥ śāśvato 'yaṁ purāṇo na hanyate hanyamāne śarīre",
    en: 'It is never born and never dies; having been, it will never cease to be. Unborn, eternal, everlasting, ancient, it is not slain when the body is slain.',
  },
  garments: {
    ref: '2.22',
    speaker: 'Krishna',
    deva: 'वासांसि जीर्णानि यथा विहाय नवानि गृह्णाति नरोऽपराणि ।\nतथा शरीराणि विहाय जीर्णान्यन्यानि संयाति नवानि देही ॥',
    iast: "vāsāṁsi jīrṇāni yathā vihāya navāni gṛhṇāti naro 'parāṇi\ntathā śarīrāṇi vihāya jīrṇāny anyāni saṁyāti navāni dehī",
    en: 'As a man casts off worn-out garments and puts on others that are new, so the embodied one casts off worn-out bodies and enters others that are new.',
  },
  uncut: {
    ref: '2.23',
    speaker: 'Krishna',
    deva: 'नैनं छिन्दन्ति शस्त्राणि नैनं दहति पावकः ।\nन चैनं क्लेदयन्त्यापो न शोषयति मारुतः ॥',
    iast: 'nainaṁ chindanti śastrāṇi nainaṁ dahati pāvakaḥ\nna cainaṁ kledayanty āpo na śoṣayati mārutaḥ',
    en: 'Weapons do not cut it, fire does not burn it, waters do not wet it, and the wind does not dry it.',
  },
  ownDuty: {
    ref: '2.31',
    speaker: 'Krishna',
    deva: 'स्वधर्ममपि चावेक्ष्य न विकम्पितुमर्हसि ।\nधर्म्याद्धि युद्धाच्छ्रेयोऽन्यत्क्षत्रियस्य न विद्यते ॥',
    iast: "sva-dharmam api cāvekṣya na vikampitum arhasi\ndharmyād dhi yuddhāc chreyo 'nyat kṣatriyasya na vidyate",
    en: 'Considering your own duty too, you should not waver; for a warrior there is nothing better than a righteous battle.',
  },
  resolved: {
    ref: '2.37',
    speaker: 'Krishna',
    deva: 'हतो वा प्राप्स्यसि स्वर्गं जित्वा वा भोक्ष्यसे महीम् ।\nतस्मादुत्तिष्ठ कौन्तेय युद्धाय कृतनिश्चयः ॥',
    iast: 'hato vā prāpsyasi svargaṁ jitvā vā bhokṣyase mahīm\ntasmād uttiṣṭha kaunteya yuddhāya kṛta-niścayaḥ',
    en: 'Slain, you will gain heaven; victorious, you will enjoy the earth. Therefore arise, son of Kunti, resolved to fight.',
  },
  alike: {
    ref: '2.38',
    speaker: 'Krishna',
    deva: 'सुखदुःखे समे कृत्वा लाभालाभौ जयाजयौ ।\nततो युद्धाय युज्यस्व नैवं पापमवाप्स्यसि ॥',
    iast: 'sukha-duḥkhe same kṛtvā lābhālābhau jayājayau\ntato yuddhāya yujyasva naivaṁ pāpam avāpsyasi',
    en: 'Holding pleasure and pain, gain and loss, victory and defeat alike, gird yourself for battle; so you will incur no sin.',
  },
  action: {
    ref: '2.47',
    speaker: 'Krishna',
    deva: 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन ।\nमा कर्मफलहेतुर्भूर्मा ते सङ्गोऽस्त्वकर्मणि ॥',
    iast: "karmaṇy evādhikāras te mā phaleṣu kadācana\nmā karma-phala-hetur bhūr mā te saṅgo 'stv akarmaṇi",
    en: 'Your right is to action alone, never to its fruits. Do not let the fruit of action be your motive, nor be attached to inaction.',
  },
  evenness: {
    ref: '2.48',
    speaker: 'Krishna',
    deva: 'योगस्थः कुरु कर्माणि सङ्गं त्यक्त्वा धनञ्जय ।\nसिद्ध्यसिद्ध्योः समो भूत्वा समत्वं योग उच्यते ॥',
    iast: 'yoga-sthaḥ kuru karmāṇi saṅgaṁ tyaktvā dhanañjaya\nsiddhy-asiddhyoḥ samo bhūtvā samatvaṁ yoga ucyate',
    en: 'Steadfast in yoga, perform your actions, Dhananjaya, abandoning attachment and even-minded in success and failure; evenness of mind is called yoga.',
  },
  feverGone: {
    ref: '3.30',
    speaker: 'Krishna',
    deva: 'मयि सर्वाणि कर्माणि संन्यस्याध्यात्मचेतसा ।\nनिराशीर्निर्ममो भूत्वा युध्यस्व विगतज्वरः ॥',
    iast: 'mayi sarvāṇi karmāṇi saṁnyasyādhyātma-cetasā\nnirāśīr nirmamo bhūtvā yudhyasva vigata-jvaraḥ',
    en: "Surrendering all actions to Me, with your mind on the Self, free from desire and from the sense of 'mine', fight, your fever gone.",
  },
  whenever: {
    ref: '4.7',
    speaker: 'Krishna',
    deva: 'यदा यदा हि धर्मस्य ग्लानिर्भवति भारत ।\nअभ्युत्थानमधर्मस्य तदात्मानं सृजाम्यहम् ॥',
    iast: 'yadā yadā hi dharmasya glānir bhavati bhārata\nabhyutthānam adharmasya tadātmānaṁ sṛjāmy aham',
    en: 'Whenever dharma declines, Bharata, and adharma rises, then I send forth Myself.',
  },
  ageAfterAge: {
    ref: '4.8',
    speaker: 'Krishna',
    deva: 'परित्राणाय साधूनां विनाशाय च दुष्कृताम् ।\nधर्मसंस्थापनार्थाय सम्भवामि युगे युगे ॥',
    iast: 'paritrāṇāya sādhūnāṁ vināśāya ca duṣkṛtām\ndharma-saṁsthāpanārthāya sambhavāmi yuge yuge',
    en: 'To protect the good, to destroy the wicked and to set dharma firmly in place, I come into being age after age.',
  },
  raiseYourself: {
    ref: '6.5',
    speaker: 'Krishna',
    deva: 'उद्धरेदात्मनात्मानं नात्मानमवसादयेत् ।\nआत्मैव ह्यात्मनो बन्धुरात्मैव रिपुरात्मनः ॥',
    iast: 'uddhared ātmanātmānaṁ nātmānam avasādayet\nātmaiva hy ātmano bandhur ātmaiva ripur ātmanaḥ',
    en: "Let a man raise himself by himself and not let himself sink; for the self alone is the self's friend, and the self alone its enemy.",
  },
  practice: {
    ref: '6.35',
    speaker: 'Krishna',
    deva: 'असंशयं महाबाहो मनो दुर्निग्रहं चलम् ।\nअभ्यासेन तु कौन्तेय वैराग्येण च गृह्यते ॥',
    iast: 'asaṁśayaṁ mahā-bāho mano durnigrahaṁ calam\nabhyāsena tu kaunteya vairāgyeṇa ca gṛhyate',
    en: 'Without doubt, mighty-armed one, the mind is restless and hard to restrain; yet by practice and by dispassion, son of Kunti, it is held.',
  },
  amongPandavas: {
    ref: '10.37',
    half: 'first',
    speaker: 'Krishna',
    deva: 'वृष्णीनां वासुदेवोऽस्मि पाण्डवानां धनञ्जयः ।',
    iast: "vṛṣṇīnāṁ vāsudevo 'smi pāṇḍavānāṁ dhanañjayaḥ",
    en: 'Among the Vrishnis I am Vasudeva; among the Pandavas, Dhananjaya.',
  },
  time: {
    ref: '11.32',
    half: 'first',
    speaker: 'Krishna',
    deva: 'कालोऽस्मि लोकक्षयकृत्प्रवृद्धो\nलोकान्समाहर्तुमिह प्रवृत्तः ।',
    iast: "kālo 'smi loka-kṣaya-kṛt pravṛddho\nlokān samāhartum iha pravṛttaḥ",
    en: 'I am Time, the mighty destroyer of worlds, come forth here to gather the worlds in.',
  },
  instrument: {
    ref: '11.33',
    speaker: 'Krishna',
    deva: 'तस्मात्त्वमुत्तिष्ठ यशो लभस्व जित्वा शत्रून्भुङ्क्ष्व राज्यं समृद्धम् ।\nमयैवैते निहताः पूर्वमेव निमित्तमात्रं भव सव्यसाचिन् ॥',
    iast: 'tasmāt tvam uttiṣṭha yaśo labhasva jitvā śatrūn bhuṅkṣva rājyaṁ samṛddham\nmayaivaite nihatāḥ pūrvam eva nimitta-mātraṁ bhava savya-sācin',
    en: 'Therefore arise and win glory; conquer your foes and enjoy a prosperous kingdom. By Me they are slain already. Be only the instrument, Savyasachin.',
  },
  alreadySlain: {
    ref: '11.34',
    speaker: 'Krishna',
    deva: 'द्रोणं च भीष्मं च जयद्रथं च कर्णं तथान्यानपि योधवीरान् ।\nमया हतांस्त्वं जहि मा व्यथिष्ठा युध्यस्व जेतासि रणे सपत्नान् ॥',
    iast: 'droṇaṁ ca bhīṣmaṁ ca jayadrathaṁ ca karṇaṁ tathānyān api yodha-vīrān\nmayā hatāṁs tvaṁ jahi mā vyathiṣṭhā yudhyasva jetāsi raṇe sapatnān',
    en: 'Drona and Bhishma, Jayadratha and Karna, and the other heroic warriors too, slain already by Me: strike them down. Do not falter. Fight; you shall conquer your rivals in battle.',
  },
  refuge: {
    ref: '18.66',
    speaker: 'Krishna',
    deva: 'सर्वधर्मान्परित्यज्य मामेकं शरणं व्रज ।\nअहं त्वा सर्वपापेभ्यो मोक्षयिष्यामि मा शुचः ॥',
    iast: 'sarva-dharmān parityajya mām ekaṁ śaraṇaṁ vraja\nahaṁ tvā sarva-pāpebhyo mokṣayiṣyāmi mā śucaḥ',
    en: 'Setting aside all duties, take refuge in Me alone. I shall free you from all evil; do not grieve.',
  },
  doubtsGone: {
    ref: '18.73',
    speaker: 'Arjuna',
    deva: 'नष्टो मोहः स्मृतिर्लब्धा त्वत्प्रसादान्मयाच्युत ।\nस्थितोऽस्मि गतसन्देहः करिष्ये वचनं तव ॥',
    iast: "naṣṭo mohaḥ smṛtir labdhā tvat-prasādān mayācyuta\nsthito 'smi gata-sandehaḥ kariṣye vacanaṁ tava",
    en: 'My delusion is destroyed; by your grace, Achyuta, I have regained my memory. I stand firm, my doubts gone. I will do as you say.',
  },
  whereKrishna: {
    ref: '18.78',
    speaker: 'Sanjaya',
    deva: 'यत्र योगेश्वरः कृष्णो यत्र पार्थो धनुर्धरः ।\nतत्र श्रीर्विजयो भूतिर्ध्रुवा नीतिर्मतिर्मम ॥',
    iast: 'yatra yogeśvaraḥ kṛṣṇo yatra pārtho dhanur-dharaḥ\ntatra śrīr vijayo bhūtir dhruvā nītir matir mama',
    en: 'Where there is Krishna, the lord of yoga, and where there is Partha, the bearer of the bow, there are fortune, victory, well-being and steadfast right conduct. Such is my conviction.',
  },
} as const satisfies Record<string, Verse>;

export type VerseId = keyof typeof VERSES;

/** Verses of counsel shown when Arjuna falls and must rise again. */
export const COUNSEL: readonly VerseId[] = [
  'action',
  'raiseYourself',
  'alike',
  'comeAndGo',
  'evenness',
  'resolved',
  'practice',
  'feverGone',
];

export function verse(id: VerseId): Verse {
  return VERSES[id];
}

/** "Bhagavad Gītā 2.47", or "Bhagavad Gītā 1.21, second half" where only half the verse is quoted. */
export function citation(v: Verse): string {
  return `Bhagavad Gītā ${v.ref}${v.half ? `, ${v.half} half` : ''}`;
}
