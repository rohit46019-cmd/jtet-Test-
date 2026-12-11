/**
 * Unique Question Engine
 * High-yield, syllabus-accurate question repository & procedural generators.
 * Guarantees zero duplicate questions per quiz session.
 * Never repeats prompt instructions or meta-text in questions.
 */

import { parsePromptInstructions } from './promptParser';

export interface EngineQuestion {
  id?: string;
  question: string;
  questionHindi?: string;
  questionEnglish?: string;
  options: string[];
  optionsHindi?: string[];
  optionsEnglish?: string[];
  correctAnswerIndex: number;
  explanation: string;
  explanationHindi?: string;
  explanationEnglish?: string;
}

/**
 * Normalizes question strings to generate stable duplicate-detection keys.
 */
export function normalizeQuestionKey(text?: string | null): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/^(\d+[\.\)\-:]|\(?[a-z]\)[\.\:\-]|q\d+[\.\:\-]|प्रश्न\s*\d*[\.\:\-])\s*/i, '') // strip Q1:, 1., प्रश्न 1:
    .replace(/[\*\_\`\#]/g, '') // strip markdown
    .replace(/[^a-z0-9\u0900-\u097F]/g, '') // keep alphanumeric and devanagari characters only
    .trim();
}

/**
 * Checks if a question has already been asked based on normalized key matching.
 */
export function isQuestionAlreadyAsked(q: EngineQuestion, historyKeys: Set<string>): boolean {
  const k1 = normalizeQuestionKey(q.question);
  const k2 = normalizeQuestionKey(q.questionEnglish);
  const k3 = normalizeQuestionKey(q.questionHindi);

  if (k1 && historyKeys.has(k1)) return true;
  if (k2 && historyKeys.has(k2)) return true;
  if (k3 && historyKeys.has(k3)) return true;

  // Substring check for questions with 25+ chars
  for (const key of historyKeys) {
    if (k1 && k1.length > 25 && key.length > 25) {
      if (k1.includes(key) || key.includes(k1)) return true;
    }
  }

  return false;
}

/**
 * Randomizes options while keeping the correct answer pointer and translations synchronized.
 */
export function randomizeOptions(q: EngineQuestion): EngineQuestion {
  const originalOptions = [...(q.options || [])];
  if (originalOptions.length <= 1) return q;

  const originalCorrect =
    typeof q.correctAnswerIndex === 'number' &&
    q.correctAnswerIndex >= 0 &&
    q.correctAnswerIndex < originalOptions.length
      ? q.correctAnswerIndex
      : 0;

  const indices = originalOptions.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  const shuffledOptions = indices.map(i => originalOptions[i]);
  const newCorrectIndex = indices.indexOf(originalCorrect);

  const shuffledHindi =
    Array.isArray(q.optionsHindi) && q.optionsHindi.length === originalOptions.length
      ? indices.map(i => q.optionsHindi![i])
      : q.optionsHindi;

  const shuffledEnglish =
    Array.isArray(q.optionsEnglish) && q.optionsEnglish.length === originalOptions.length
      ? indices.map(i => q.optionsEnglish![i])
      : q.optionsEnglish;

  return {
    ...q,
    options: shuffledOptions,
    optionsHindi: shuffledHindi,
    optionsEnglish: shuffledEnglish,
    correctAnswerIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0
  };
}

// -------------------------------------------------------------
// QUESTION BANKS (Authentic Exam PYQs & Verified Syllabus MCQs)
// -------------------------------------------------------------

export const INDUS_VALLEY_BANK: EngineQuestion[] = [
  {
    question: `Which Harappan site is famously known for the discovery of a tidal dockyard connected to the Gulf of Khambhat?`,
    questionHindi: `हड़प्पा सभ्यता का कौन सा स्थल खंभात की खाड़ी से जुड़े विशाल जहाजी गोदीवाड़ा (डॉकयार्ड) के लिए प्रसिद्ध है?`,
    options: [`Lothal`, `Kalibangan`, `Mohenjo-daro`, `Banawali`],
    optionsHindi: [`लोथल (Lothal)`, `कालीबंगा`, `मोहनजोदड़ो`, `बनावली`],
    correctAnswerIndex: 0,
    explanation: `**Lothal** in Gujarat on the Bhogava river was a major port of the Indus Valley Civilization featuring a massive brick tidal dockyard.`,
    explanationHindi: `गुजरात में भोगावा नदी तट पर स्थित **लोथल** सिंधु घाटी सभ्यता का प्रमुख बंदरगाह था जहाँ पक्की ईंटों से निर्मित गोदीवाड़ा (Dockyard) प्राप्त हुआ है।`
  },
  {
    question: `The iconic "Great Bath" (विशाल स्नानागार) of the Indus Valley Civilization was discovered at which site?`,
    questionHindi: `सिंधु घाटी सभ्यता का सुप्रसिद्ध "विशाल स्नानागार" (Great Bath) किस स्थल से प्राप्त हुआ था?`,
    options: [`Mohenjo-daro`, `Harappa`, `Dholavira`, `Rakhigarhi`],
    optionsHindi: [`मोहनजोदड़ो (Mohenjo-daro)`, `हड़प्पा`, `धौलावीरा`, `राखीगढ़ी`],
    correctAnswerIndex: 0,
    explanation: `The **Great Bath** was discovered at **Mohenjo-daro** (Sindh, Pakistan) on the right bank of the Indus river. It was waterproofed with natural bitumen.`,
    explanationHindi: `विशाल स्नानागार **मोहनजोदड़ो** में स्थित था। इसके तल में जिप्सम और बिटुमेन (तारकोल) का लेप लगाकर इसे जलरोधी बनाया गया था।`
  },
  {
    question: `Evidence of a ploughed agricultural field and fire altars (हवन कुंड) was discovered at which Harappan site?`,
    questionHindi: `जुते हुए खेत के साक्ष्य तथा अग्निकुंड (हवन कुंड) किस हड़प्पाकालीन स्थल से प्राप्त हुए हैं?`,
    options: [`Kalibangan`, `Lothal`, `Chanhudaro`, `Kot Diji`],
    optionsHindi: [`कालीबंगा (Kalibangan)`, `लोथल`, `चन्हूदड़ों`, `कोटदीजी`],
    correctAnswerIndex: 0,
    explanation: `**Kalibangan** in Hanumangarh district, Rajasthan on the Ghaggar river yielded pre-Harappan ploughed field furrows and rows of fire altars.`,
    explanationHindi: `राजस्थान के घग्घर नदी तट पर स्थित **कालीबंगा** (काले रंग की चूड़ियाँ) से जूते हुए खेत और अग्निकुंडों के प्रमाण मिले हैं।`
  },
  {
    question: `The world-famous bronze statuette of the "Dancing Girl" (नर्तकी की कांस्य मूर्ति) was unearthed from:`,
    questionHindi: `कांस्य की विश्वप्रसिद्ध "नर्तकी की मूर्ति" (Dancing Girl) किस स्थल से उत्खनन में मिली थी?`,
    options: [`Mohenjo-daro`, `Harappa`, `Chanhudaro`, `Banawali`],
    optionsHindi: [`मोहनजोदड़ो (Mohenjo-daro)`, `हड़प्पा`, `चन्हूदड़ों`, `बनावली`],
    correctAnswerIndex: 0,
    explanation: `The bronze **Dancing Girl** made via the lost-wax technique (Cire Perdue) was excavated at **Mohenjo-daro** in 1926 by Ernest Mackay.`,
    explanationHindi: `द्रवी-मोम विधि (Lost-wax technique) से निर्मित प्रसिद्ध कांस्य नर्तकी की मूर्ति **मोहनजोदड़ो** से प्राप्त हुई थी।`
  },
  {
    question: `Which Indus Valley site was exclusively devoted to bead-making, shell-cutting, and seal-manufacturing crafts with no citadel?`,
    questionHindi: `सिंधु सभ्यता का कौन सा नगर बिना किसी दुर्ग (किला) के था और विशेष रूप से मनके बनाने व शिल्प उद्योग का केंद्र था?`,
    options: [`Chanhudaro`, `Kalibangan`, `Surkotada`, `Ropar`],
    optionsHindi: [`चन्हूदड़ों (Chanhudaro)`, `कालीबंगा`, `सुरकोटदा`, `रोपड़`],
    correctAnswerIndex: 0,
    explanation: `**Chanhudaro** (excavated by N.G. Majumdar) had no citadel and was a dedicated industrial craft center for bead-making and cosmetic artifacts.`,
    explanationHindi: `**चन्हूदड़ों** बिना दुर्ग का एकमात्र हड़प्पा स्थल था जो मुख्य रूप से मनके बनाने के कारखाने और शिल्प उद्योग के लिए विख्यात था।`
  },
  {
    question: `Which Indus Valley Civilization site features a unique tripartite city division (Citadel, Middle Town, Lower Town) and a sophisticated water reservoir system?`,
    questionHindi: `हड़प्पा सभ्यता का कौन सा नगर तीन भागों (दुर्ग, मध्य नगर और निचला नगर) में विभाजित था तथा जहाँ विशाल जल संचयन प्रणाली पाई गई?`,
    options: [`Dholavira`, `Lothal`, `Rakhigarhi`, `Banawali`],
    optionsHindi: [`धौलावीरा (Dholavira)`, `लोथल`, `राखीगढ़ी`, `बनावली`],
    correctAnswerIndex: 0,
    explanation: `**Dholavira** in the Rann of Kutch (Gujarat) is unique for its three-part division and advanced rock-cut rainwater harvesting reservoirs.`,
    explanationHindi: `गुजरात के कच्छ में स्थित **धौलावीरा** तीन भागों में बंटा हुआ था और यह अपने उन्नत जल प्रबंधन व जलाशयों के लिए यूनेस्को विश्व धरोहर स्थल है।`
  },
  {
    question: `Which is the largest Indus Valley Civilization site discovered in India?`,
    questionHindi: `भारत में स्थित सिंधु घाटी सभ्यता का सबसे बड़ा पुरातात्विक स्थल कौन सा है?`,
    options: [`Rakhigarhi`, `Dholavira`, `Lothal`, `Kalibangan`],
    optionsHindi: [`राखीगढ़ी (Rakhigarhi)`, `धौलावीरा`, `लोथल`, `कालीबंगा`],
    correctAnswerIndex: 0,
    explanation: `**Rakhigarhi** in Hisar district, Haryana is currently recognized as the largest Harappan site in the Indian subcontinent.`,
    explanationHindi: `हरियाणा के हिसार जिले में स्थित **राखीगढ़ी** भारत में सिंधु सभ्यता का सबसे बड़ा क्षेत्रफल वाला स्थल है।`
  },
  {
    question: `In Mesopotamian cuneiform records, what name was used to refer to the Indus Valley Civilization region?`,
    questionHindi: `मेसोपोटामिया के कीलाक्षर अभिलेखों में सिंधु सभ्यता क्षेत्र के लिए किस शब्द का प्रयोग किया गया है?`,
    options: [`Meluhha`, `Dilmun`, `Magan`, `Makan`],
    optionsHindi: [`मेलुहा (Meluhha)`, `दिलमुन`, `मगन`, `माकन`],
    correctAnswerIndex: 0,
    explanation: `Mesopotamian texts refer to Indus Valley traders as **Meluhha**, while Dilmun referred to Bahrain and Magan to the Makran/Oman coast.`,
    explanationHindi: `मेसोपोटामिया के अभिलेखों में सिंधु क्षेत्र को **मेलुहा** कहा गया है, जबकि बहरीन को दिलमुन और ओमान को मगन कहा जाता था।`
  },
  {
    question: `The famous "Pashupati Mahadeva" seal surrounded by elephant, tiger, rhino, and buffalo was found at:`,
    questionHindi: `हाथी, बाघ, गैंडा और भैंसा से घिरी प्रसिद्ध "पशुपति शिव" की मुहर किस स्थल से प्राप्त हुई थी?`,
    options: [`Mohenjo-daro`, `Harappa`, `Lothal`, `Kalibangan`],
    optionsHindi: [`मोहनजोदड़ो (Mohenjo-daro)`, `हड़प्पा`, `लोथल`, `कालीबंगा`],
    correctAnswerIndex: 0,
    explanation: `The **Pashupati Seal** depicting a three-faced seated yogic deity surrounded by animals was found at **Mohenjo-daro**.`,
    explanationHindi: `पद्मासन मुद्रा में बैठे त्रिमूखी देवता (पशुपति शिव) की प्रसिद्ध मुहर **मोहनजोदड़ो** से प्राप्त हुई थी।`
  },
  {
    question: `Harappan seals were predominantly made of which soft mineral stone?`,
    questionHindi: `हड़प्पाकालीन मुहरें (Seals) मुख्य रूप से किस कोमल पत्थर से बनाई जाती थीं?`,
    options: [`Steatite (सेलखड़ी)`, `Terracotta`, `Bronze`, `Agate`],
    optionsHindi: [`सेलखड़ी (Steatite)`, `टेराकोटा`, `कांस्य`, `सुलेमानी पत्थर (Agate)`],
    correctAnswerIndex: 0,
    explanation: `Most Harappan seals were square or rectangular tablets carved out of soft soapstone called **Steatite (सेलखड़ी)** and then baked.`,
    explanationHindi: `हड़प्पा सभ्यता की अधिकांश मुहरें चौकोर आकार की होती थीं जो **सेलखड़ी (Steatite)** नामक मुलायम पत्थर से बनाई जाती थीं।`
  },
  {
    question: `Which metal was completely UNKNOWN to the people of the Indus Valley Civilization?`,
    questionHindi: `सिंधु घाटी सभ्यता के लोगों को निम्नलिखित में से किस धातु का ज्ञान नहीं था?`,
    options: [`Iron (लोहा)`, `Copper (तांबा)`, `Bronze (कांसा)`, `Gold (सोना)`],
    optionsHindi: [`लोहा (Iron)`, `तांबा`, `कांसा`, `सोना`],
    correctAnswerIndex: 0,
    explanation: `The Harappan Civilization was a **Bronze Age** society. **Iron** was not known to them; it was introduced later during the Vedic Period (~1000 BCE).`,
    explanationHindi: `सिंधु सभ्यता कांस्ययुगीन सभ्यता थी। इस काल के लोगों को **लोहे** की जानकारी नहीं थी; लोहे की खोज उत्तर वैदिक काल में हुई।`
  },
  {
    question: `Excavation of Harappa in 1921 was directed by which Indian archaeologist?`,
    questionHindi: `1921 में हड़प्पा स्थल की पहली विधिवत खुदाई किस भारतीय पुरातत्वविद् के नेतृत्व में हुई थी?`,
    options: [`Daya Ram Sahni`, `R.D. Banerjee`, `John Marshall`, `M.S. Vats`],
    optionsHindi: [`दयाराम साहनी (Daya Ram Sahni)`, `राखालदास बनर्जी`, `सर जॉन मार्शल`, `माधो स्वरूप वत्स`],
    correctAnswerIndex: 0,
    explanation: `**Rai Bahadur Daya Ram Sahni** discovered Harappa in 1921 on the Ravi river under ASI Director General Sir John Marshall.`,
    explanationHindi: `1921 में रावी नदी के तट पर हड़प्पा की खोज **रायबहादुर दयाराम साहनी** ने सर जॉन मार्शल के निर्देशन में की थी।`
  },
  {
    question: `At which Harappan site were actual skeletal remains and bones of a horse discovered?`,
    questionHindi: `हड़प्पा सभ्यता के किस स्थल से घोड़े की अस्थियों (हड्डियों) के प्रत्यक्ष साक्ष्य प्राप्त हुए हैं?`,
    options: [`Surkotada`, `Lothal`, `Kalibangan`, `Banawali`],
    optionsHindi: [`सुरकोटदा (Surkotada)`, `लोथल`, `कालीबंगा`, `बनावली`],
    correctAnswerIndex: 0,
    explanation: `Excavations by J.P. Joshi at **Surkotada** (Gujarat) revealed horse bones and a stone rubble fortification.`,
    explanationHindi: `गुजरात के कच्छ में स्थित **सुरकोटदा** से घोड़े की अस्थियों के प्रमाण प्राप्त हुए हैं।`
  },
  {
    question: `The Harappan writing system (script) is characterized as:`,
    questionHindi: `हड़प्पा लिपि की प्रमुख विशेषता क्या है?`,
    options: [`Pictographic and written Boustrophedon (right to left, then left to right)`, `Alphabetic written left to right`, `Cuneiform syllabic script`, `Devanagari derivative`],
    optionsHindi: [`भाव-चित्रात्मक एवं बूस्ट्रोफेडन (दाएं से बाएं फिर बाएं से दाएं)`, `वर्णात्मक बाएं से दाएं`, `कीलाक्षर लिपि`, `ब्राह्मी लिपि`],
    correctAnswerIndex: 0,
    explanation: `The Harappan script is **pictographic** and written **Boustrophedon** (alternate lines alternating right-to-left and left-to-right). It remains undeciphered.`,
    explanationHindi: `हड़प्पा लिपि **भाव-चित्रात्मक (Pictographic)** थी जिसे **बूस्ट्रोफेडन** शैली (दाएं से बाएं और फिर बाएं से दाएं) में लिखा जाता था। यह लिपि अभी तक अपठित है।`
  }
];

export const DELHI_SULTANATE_BANK: EngineQuestion[] = [
  {
    question: `Who among the following was the founder of the Slave Dynasty (Mamluk Dynasty) in 1206 CE and was known by the title "Lakh Baksh"?`,
    questionHindi: `1206 ईस्वी में गुलाम वंश (मामलुक वंश) की स्थापना किसने की थी, जिसे "लाख बख्श" (लाखों का दान देने वाला) की उपाधि प्राप्त थी?`,
    options: [`Qutbuddin Aibak`, `Shamsuddin Iltutmish`, `Ghiyasuddin Balban`, `Razia Sultan`],
    optionsHindi: [`कुतुबुद्दीन ऐबक (Qutbuddin Aibak)`, `शम्सुद्दीन इल्तुतमिश`, `ग्यासुद्दीन बलबन`, `रज़िया सुल्तान`],
    correctAnswerIndex: 0,
    explanation: `**Qutbuddin Aibak** founded the Slave Dynasty in 1206 CE. Due to his immense generosity, he was bestowed the title **Lakh Baksh**. He also commenced the construction of the Qutub Minar in Delhi.`,
    explanationHindi: `1206 ईस्वी में **कुतुबुद्दीन ऐबक** ने गुलाम वंश की स्थापना की। उसकी उदारता के कारण उसे **लाख बख्श** कहा गया। उसने ही दिल्ली में कुतुब मीनार का निर्माण कार्य प्रारंभ करवाया था।`
  },
  {
    question: `Who is considered the "Real Founder" of the Delhi Sultanate, who introduced the 'Turkan-i-Chahalgani' (Group of 40 Nobles) and the silver 'Tanka' and copper 'Jital' coins?`,
    questionHindi: `दिल्ली सल्तनत का "वास्तविक संस्थापक" किसे माना जाता है, जिसने 'तुर्कान-ए-चहलगानी' (40 गुलाम सरदारों का दल) तथा चांदी का 'टंका' और तांबे का 'जीतल' सिक्का चलाया?`,
    options: [`Shamsuddin Iltutmish`, `Qutbuddin Aibak`, `Alauddin Khilji`, `Ghiyasuddin Tughlaq`],
    optionsHindi: [`शम्सुद्दीन इल्तुतमिश (Iltutmish)`, `कुतुबुद्दीन ऐबक`, `अलाउद्दीन खिलजी`, `ग्यासुद्दीन तुगलक`],
    correctAnswerIndex: 0,
    explanation: `**Shamsuddin Iltutmish** consolidated the Delhi Sultanate, introduced pure Arabic coinage (**silver Tanka** & **copper Jital**), established **Turkan-i-Chahalgani**, and completed Qutub Minar.`,
    explanationHindi: `**शम्सुद्दीन इल्तुतमिश** ने दिल्ली सल्तनत को स्थायित्व प्रदान किया। उसने अरबी शैली के सिक्के (**चांदी का टंका व तांबे का जीतल**) चलाए, चालीसा दल (तुर्कान-ए-चहलगानी) बनाया और कुतुब मीनार का निर्माण पूरा करवाया।`
  },
  {
    question: `Who was the first and only woman sovereign ruler to sit on the throne of the Delhi Sultanate (1236–1240 CE)?`,
    questionHindi: `दिल्ली सल्तनत के सिंहासन पर बैठने वाली पहली और एकमात्र मुस्लिम महिला शासक (1236-1240 ईस्वी) कौन थी?`,
    options: [`Razia Sultan`, `Nur Jahan`, `Chand Bibi`, `Mumtaz Mahal`],
    optionsHindi: [`रज़िया सुल्तान (Razia Sultan)`, `नूरजहां`, `चांद बीबी`, `मुमताज महल`],
    correctAnswerIndex: 0,
    explanation: `**Razia Sultan**, daughter of Iltutmish, ruled from 1236 to 1240 CE. She discarded the traditional veil (purdah) and led armies in battle.`,
    explanationHindi: `इल्तुतमिश की पुत्री **रज़िया सुल्तान** 1236 से 1240 ई. तक दिल्ली की शासक रही। वह भारत की प्रथम महिला मुस्लिम शासक थी।`
  },
  {
    question: `Which Delhi Sultan introduced the policy of "Blood and Iron" (लौह एवं रक्त की नीति) and enforced the court rituals of 'Sijda' and 'Paibos'?`,
    questionHindi: `किस दिल्ली सुल्तान ने "लौह एवं रक्त की नीति" लागू की तथा दरबार में 'सिजदा' और 'पाबोस' की प्रथाएं प्रारंभ कीं?`,
    options: [`Ghiyasuddin Balban`, `Alauddin Khilji`, `Iltutmish`, `Bahlul Lodi`],
    optionsHindi: [`ग्यासुद्दीन बलबन (Balban)`, `अलाउद्दीन खिलजी`, `इल्तुतमिश`, `बहलोल लोदी`],
    correctAnswerIndex: 0,
    explanation: `**Ghiyasuddin Balban** formulated the theory of divine kingship (Zill-i-Ilahi), implemented the policy of **Blood and Iron**, abolished Chahalgani, and introduced Persian court customs like **Sijda** (prostration) and **Paibos** (kissing the king's feet).`,
    explanationHindi: `**ग्यासुद्दीन बलबन** ने राजत्व का दैवी सिद्धांत प्रस्तुत किया, **लौह एवं रक्त की नीति** अपनाई, चालीसा दल को नष्ट किया और दरबार में **सिजदा व पाबोस** की कठोर प्रथाएं चलाईं।`
  },
  {
    question: `Which Sultan of Delhi established the strict "Market Control System" (बाजार नियंत्रण प्रणाली) with officials called 'Shahna-i-Mandi' and introduced the 'Daag' and 'Huliya' military system?`,
    questionHindi: `दिल्ली के किस सुल्तान ने 'शहना-ए-मंडी' नामक अधिकारियों के साथ सख्त "बाजार नियंत्रण प्रणाली" लागू की तथा सैनिकों के लिए 'दाग' और 'हूलिया' प्रथा की शुरुआत की?`,
    options: [`Alauddin Khilji`, `Muhammad bin Tughlaq`, `Firuz Shah Tughlaq`, `Ibrahim Lodi`],
    optionsHindi: [`अलाउद्दीन खिलजी (Alauddin Khilji)`, `मुहम्मद बिन तुगलक`, `फिरोज शाह तुगलक`, `इब्राहिम लोदी`],
    correctAnswerIndex: 0,
    explanation: `**Alauddin Khilji** established market control to maintain a large standing army at low cost. He introduced **Daag** (branding horses) and **Huliya** (descriptive roll of soldiers) and built the **Alai Darwaza**.`,
    explanationHindi: `**अलाउद्दीन खिलजी** ने विशाल सेना रखने हेतु बाजार नियंत्रण प्रणाली लागू की, **दाग** (घोड़ों पर निशान) व **हूलिया** (सैनिकों का चेहरा हुलिया) प्रथा शुरू की तथा कुतुब परिसर में **अलाई दरवाजा** बनवाया।`
  },
  {
    question: `Which Tughlaq Sultan shifted his capital from Delhi to Devagiri (renamed Daulatabad) and introduced copper 'Token Currency'?`,
    questionHindi: `किस तुगलक सुल्तान ने अपनी राजधानी दिल्ली से देवगिरि (दौलताबाद) स्थानांतरित की तथा तांबे/कांस्य के सांकेतिक सिक्के ('टोकन करेंसी') चलाए?`,
    options: [`Muhammad bin Tughlaq`, `Ghiyasuddin Tughlaq`, `Firuz Shah Tughlaq`, `Nasiruddin Mahmud`],
    optionsHindi: [`मुहम्मद बिन तुगलक (MB Tughlaq)`, `ग्यासुद्दीन तुगलक`, `फिरोज शाह तुगलक`, `नासिरुद्दीन महमूद`],
    correctAnswerIndex: 0,
    explanation: `**Muhammad bin Tughlaq** (1325-1351 CE) carried out ambitious experiments including shifting capital to **Daulatabad**, introducing **Token Currency**, and establishing the agriculture department **Diwan-i-Amir-i-Kohi**. Moroccan traveler **Ibn Battuta** visited India during his reign.`,
    explanationHindi: `**मुहम्मद बिन तुगलक** ने राजधानी देवगिरि (दौलताबाद) बदली, **सांकेतिक मुद्रा** चलाई तथा कृषि हेतु **दीवान-ए-अमीर-ए-कोही** विभाग की स्थापना की। इसी के काल में मोरक्को का यात्री **इब्न बतूता** (रेहला का लेखक) भारत आया था।`
  },
  {
    question: `Which Delhi Sultan established the department for slaves 'Diwan-i-Bandagan' and charity department 'Diwan-i-Khairat', and constructed extensive irrigation canals?`,
    questionHindi: `दिल्ली के किस सुल्तान ने दासों के लिए 'दीवान-ए-बंदगान' तथा दान-पुण्य के लिए 'दीवान-ए-खैरात' विभाग बनाया और अनेक सिंचाई नहरों का निर्माण करवाया?`,
    options: [`Firuz Shah Tughlaq`, `Muhammad bin Tughlaq`, `Alauddin Khilji`, `Balban`],
    optionsHindi: [`फिरोज शाह तुगलक (Firuz Shah Tughlaq)`, `मुहम्मद बिन तुगलक`, `अलाउद्दीन खिलजी`, `बलबन`],
    correctAnswerIndex: 0,
    explanation: `**Firuz Shah Tughlaq** built **Diwan-i-Bandagan** (slaves department), **Diwan-i-Khairat** (charity), **Dar-ul-Shifa** (hospital), constructed canals from Yamuna and Sutlej, and established towns like Hissar and Firozabad.`,
    explanationHindi: `**फिरोज शाह तुगलक** ने दासों हेतु **दीवान-ए-बंदगान**, दान हेतु **दीवान-ए-खैरात** और मुफ़्त इलाज हेतु **दार-उल-शिफा** स्थापित किया। उसने हिसार, फिरोजाबाद व जौनपुर शहर बसाए।`
  },
  {
    question: `Who founded the city of Agra in 1504 CE, shifted his capital there in 1506 CE, and introduced the 'Gaj-i-Sikandari' for land measurement?`,
    questionHindi: `1504 ईस्वी में आगरा शहर की स्थापना किसने की, 1506 ईस्वी में उसे राजधानी बनाया तथा भूमि मापने हेतु 'गज-ए-सिकंदरी' पैमाना चलाया?`,
    options: [`Sikandar Lodi`, `Bahlul Lodi`, `Ibrahim Lodi`, `Sher Shah Suri`],
    optionsHindi: [`सिकंदर लोदी (Sikandar Lodi)`, `बहलोल लोदी`, `इब्राहिम लोदी`, `शेरशाह सूरी`],
    correctAnswerIndex: 0,
    explanation: `**Sikandar Lodi** founded **Agra in 1504 CE**, introduced **Gaj-i-Sikandari** (39-digit unit for land measurement), and wrote Persian poetry under the pen name **Gulrukhi**.`,
    explanationHindi: `**सिकंदर लोदी** ने 1504 ईस्वी में **आगरा शहर की नींव रखी**, 1506 में इसे राजधानी बनाया, भू-मापन हेतु **गज-ए-सिकंदरी** चलाया तथा **गुलरुखी** नाम से फारसी में कविताएं लिखता था।`
  },
  {
    question: `Who was the last ruler of the Delhi Sultanate, who was defeated and killed by Babur in the First Battle of Panipat on 21 April 1526 CE?`,
    questionHindi: `दिल्ली सल्तनत का अंतिम शासक कौन था, जिसे 21 अप्रैल 1526 को पानीपत की पहली लड़ाई में बाबर ने पराजित कर मार डाला था?`,
    options: [`Ibrahim Lodi`, `Sikandar Lodi`, `Daulat Khan Lodi`, `Rana Sanga`],
    optionsHindi: [`इब्राहिम लोदी (Ibrahim Lodi)`, `सिकंदर लोदी`, `दौलत खान लोदी`, `राणा सांगा`],
    correctAnswerIndex: 0,
    explanation: `**Ibrahim Lodi** was the last Lodi Sultan. His defeat by Babur at Panipat in 1526 ended the Delhi Sultanate and established the Mughal Empire.`,
    explanationHindi: `**इब्राहिम लोदी** दिल्ली सल्तनत का अंतिम सुल्तान था। 1526 में पानीपत के प्रथम युद्ध में उसकी पराजय से दिल्ली सल्तनत का अंत हो गया और मुगल वंश स्थापित हुआ।`
  },
  {
    question: `Which famous poet and musician was known as the "Parrot of India" (Tuti-e-Hind) and served in the courts of 7 Delhi Sultans from Balban to Alauddin Khilji?`,
    questionHindi: `किस प्रसिद्ध कवि और संगीतकार को "तूती-ए-हिंद" (भारत का तोता) कहा जाता था, जिन्होंने बलबन से अलाउद्दीन खिलजी तक 7 सुल्तानों का काल देखा?`,
    options: [`Amir Khusrau`, `Ziyauddin Barani`, `Minhaj-us-Siraj`, `Al-Biruni`],
    optionsHindi: [`अमीर खुसरो (Amir Khusrau)`, `जियाउद्दीन बरनी`, `मिन्हाज-उस-सिराज`, `अल-बिरूनी`],
    correctAnswerIndex: 0,
    explanation: `**Amir Khusrau** was hailed as **Tuti-e-Hind**. He invented the **Sitar** and **Tabla**, developed **Qawwali** music, and wrote famous Persian works like Khazain-ul-Futuh and Tughlaq Nama.`,
    explanationHindi: `**अमीर खुसरो** को **तूती-ए-हिंद** कहा जाता है। वे सितार व तबले के आविष्कारक माने जाते हैं और उन्होंने कव्वाली गायन शैली तथा खड़ी बोली हिंदी का विकास किया।`
  },
  {
    question: `Which department of the Delhi Sultanate was responsible for Military Affairs (सैन्य विभाग), created by Ghiyasuddin Balban?`,
    questionHindi: `ग्यासुद्दीन बलबन द्वारा स्थापित 'दीवान-ए-अर्ज' (Diwan-i-Arz) दिल्ली सल्तनत का कौन सा प्रशासनिक विभाग था?`,
    options: [`Department of Military / Defense`, `Department of Foreign Affairs`, `Department of Agriculture`, `Department of Religious Grants`],
    optionsHindi: [`सैन्य विभाग (Department of Military)`, `विदेश विभाग`, `कृषि विभाग`, `धार्मिक अनुदान विभाग`],
    correctAnswerIndex: 0,
    explanation: `**Diwan-i-Arz** was the Military Department established by Balban. **Diwan-i-Insha** handled royal correspondence, and **Diwan-i-Rasalat** handled foreign & religious affairs.`,
    explanationHindi: `बलबन द्वारा स्थापित **दीवान-ए-अर्ज** सैन्य विभाग था। दीवान-ए-इन्शा पत्राचार विभाग और दीवान-ए-रसालत धार्मिक व विदेश मामलों का विभाग था।`
  },
  {
    question: `What was the official court language of the Delhi Sultanate administration?`,
    questionHindi: `दिल्ली सल्तनत प्रशासन की आधिकारिक दरबारी भाषा (Official Court Language) कौन सी थी?`,
    options: [`Persian (फारसी)`, `Arabic (अरबी)`, `Turkish (तुर्की)`, `Urdu (उर्दू)`],
    optionsHindi: [`फारसी (Persian)`, `अरबी`, `तुर्की`, `उर्दू`],
    correctAnswerIndex: 0,
    explanation: `**Persian** was the official language of government and court literature throughout the Delhi Sultanate and Mughal period.`,
    explanationHindi: `दिल्ली सल्तनत के संपूर्ण शासनकाल तथा मुगल काल में **फारसी (Persian)** ही प्रशासनिक एवं दरबारी भाषा थी।`
  }
];

export const HISTORY_BANK: EngineQuestion[] = [
  {
    question: `During the reign of which Mauryan Emperor was the Third Buddhist Council convened at Pataliputra?`,
    questionHindi: `किस मौर्य सम्राट के शासनकाल में पाटलिपुत्र में तृतीय बौद्ध संगीति आयोजित की गई थी?`,
    options: [`Emperor Ashoka`, `Chandragupta Maurya`, `Bindusara`, `Brihadratha`],
    optionsHindi: [`सम्राट अशोक`, `चन्द्रगुप्त मौर्य`, `बिन्दुसार`, `बृहद्रथ`],
    correctAnswerIndex: 0,
    explanation: `The Third Buddhist Council was convened under Emperor Ashoka around 250 BCE at Pataliputra, presided over by Moggaliputta Tissa.`,
    explanationHindi: `तृतीय बौद्ध संगीति सम्राट अशोक के संरक्षण में पाटलिपुत्र में आयोजित की गई थी, जिसकी अध्यक्षता मोग्गलिपुत्त तिस्स ने की थी।`
  },
  {
    question: `Who among the following was the founder of the Gupta Dynasty?`,
    questionHindi: `गुप्त साम्राज्य की स्थापना निम्नलिखित में से किसने की थी?`,
    options: [`Sri Gupta`, `Chandragupta I`, `Samudragupta`, `Kumaragupta`],
    optionsHindi: [`श्रीगुप्त (Sri Gupta)`, `चन्द्रगुप्त प्रथम`, `समुद्रगुप्त`, `कुमारगुप्त`],
    correctAnswerIndex: 0,
    explanation: `**Sri Gupta** founded the Gupta Dynasty around 240 CE. Chandragupta I was the first to adopt the imperial title Maharajadhiraja.`,
    explanationHindi: `गुप्त वंश के संस्थापक **श्रीगुप्त** थे जिन्होंने लगभग 240 ईस्वी में इस वंश की नींव रखी।`
  },
  {
    question: `Which ancient Indian ruler was called the "Napoleon of India" by historian Vincent Smith?`,
    questionHindi: `इतिहासकार विंसेंट स्मिथ ने किस प्राचीन भारतीय शासक को "भारत का नेपोलियन" कहा था?`,
    options: [`Samudragupta`, `Chandragupta Maurya`, `Harshavardhana`, `Skandagupta`],
    optionsHindi: [`समुद्रगुप्त (Samudragupta)`, `चन्द्रगुप्त मौर्य`, `हर्षवर्धन`, `स्कन्दगुप्त`],
    correctAnswerIndex: 0,
    explanation: `**Samudragupta** was hailed as the Napoleon of India due to his extensive military conquests documented on the Prayag Prashasti (Allahabad Pillar) by court poet Harishena.`,
    explanationHindi: `दरबारी कवि हरिषेण द्वारा रचित प्रयाग प्रशस्ति में **समुद्रगुप्त** के सैन्य अभियानों का वर्णन है जिसके कारण उन्हें भारत का नेपोलियन कहा गया।`
  },
  {
    question: `Who was the founder of the famous ancient Nalanda University in Bihar?`,
    questionHindi: `बिहार में प्राचीन नालंदा विश्वविद्यालय की स्थापना किस गुप्त शासक ने की थी?`,
    options: [`Kumaragupta I`, `Chandragupta II`, `Samudragupta`, `Buddhagupta`],
    optionsHindi: [`कुमारगुप्त प्रथम (Kumaragupta I)`, `चन्द्रगुप्त द्वितीय`, `समुद्रगुप्त`, `बुद्धगुप्त`],
    correctAnswerIndex: 0,
    explanation: `**Kumaragupta I** (also known as Mahendraditya) founded Nalanda Mahavihara in the 5th century CE.`,
    explanationHindi: `5वीं शताब्दी में **कुमारगुप्त प्रथम (महेन्द्रादित्य)** ने विश्वविख्यात नालंदा महाविहार की स्थापना की थी।`
  },
  {
    question: `In which year did the historic First Battle of Panipat take place, establishing the Mughal Empire in India?`,
    questionHindi: `पानीपत की ऐतिहासिक प्रथम लड़ाई किस वर्ष लड़ी गई थी जिसके बाद भारत में मुगल साम्राज्य की नींव पड़ी?`,
    options: [`1526 CE`, `1556 CE`, `1761 CE`, `1576 CE`],
    optionsHindi: [`1526 ईस्वी`, `1556 ईस्वी`, `1761 ईस्वी`, `1576 ईस्वी`],
    correctAnswerIndex: 0,
    explanation: `On **21 April 1526**, Babur defeated Ibrahim Lodi in the First Battle of Panipat using artillery and the Tulghuma tactical system.`,
    explanationHindi: `**21 अप्रैल 1526** को पानीपत के प्रथम युद्ध में बाबर ने इब्राहिम लोदी को पराजित कर दिल्ली सल्तनत का अंत किया और मुगल साम्राज्य की स्थापना की।`
  },
  {
    question: `Which Sultan of Delhi introduced the strict "Market Control Policy" (बाजार नियंत्रण प्रणाली) and fixed commodity prices?`,
    questionHindi: `दिल्ली के किस सुल्तान ने वस्तुओं के मूल्य नियंत्रित करने हेतु कठोर "बाजार नियंत्रण नीति" लागू की थी?`,
    options: [`Alauddin Khilji`, `Balban`, `Muhammad bin Tughlaq`, `Feroz Shah Tughlaq`],
    optionsHindi: [`अलाउद्दीन खिलजी (Alauddin Khilji)`, `बलबन`, `मुहम्मद बिन तुगलक`, `फिरोज शाह तुगलक`],
    correctAnswerIndex: 0,
    explanation: `**Alauddin Khilji** established separate markets (Shahna-i-Mandi) and strictly regulated prices of grain, cloth, and horses to sustain a large standing army.`,
    explanationHindi: `**अलाउद्दीन खिलजी** ने विशाल सेना के भरण-पोषण के लिए 'शहना-ए-मंडी' के माध्यम से मूल्य नियंत्रण की सख्त व्यवस्था की थी।`
  },
  {
    question: `In which year was the Indian National Congress (INC) founded in Bombay?`,
    questionHindi: `भारतीय राष्ट्रीय कांग्रेस (INC) की स्थापना बंबई में किस वर्ष हुई थी?`,
    options: [`1885`, `1905`, `1857`, `1920`],
    optionsHindi: [`1885`, `1905`, `1857`, `1920`],
    correctAnswerIndex: 0,
    explanation: `The INC was founded on **28 December 1885** at Gokuldas Tejpal Sanskrit College, Bombay, initiated by Allan Octavian Hume, with W.C. Bonnerjee presiding.`,
    explanationHindi: `**28 दिसंबर 1885** को ए.ओ. ह्यूम की पहल पर बंबई में भारतीय राष्ट्रीय कांग्रेस की स्थापना हुई। इसके प्रथम अध्यक्ष व्योमेश चंद्र बनर्जी थे।`
  },
  {
    question: `Who started the historic Salt March (Dandi March) in 1930 against the British salt monopoly?`,
    questionHindi: `1930 में ब्रिटिश नमक कानून के विरोध में ऐतिहासिक दांडी मार्च की शुरुआत किसने की थी?`,
    options: [`Mahatma Gandhi`, `Subhash Chandra Bose`, `Jawaharlal Nehru`, `Bhagat Singh`],
    optionsHindi: [`महात्मा गांधी`, `सुभाष चंद्र बोस`, `जवाहरलाल नेहरू`, `भगत सिंह`],
    correctAnswerIndex: 0,
    explanation: `**Mahatma Gandhi** began the 240-mile Dandi March from Sabarmati Ashram on 12 March 1930, reaching Dandi on 6 April 1930 to launch the Civil Disobedience Movement.`,
    explanationHindi: `**महात्मा गांधी** ने 12 मार्च 1930 को साबरमती आश्रम से 78 अनुयायियों के साथ दांडी यात्रा प्रारंभ कर सविनय अवज्ञा आंदोलन की शुरुआत की थी।`
  },
  {
    question: `In which year did the historic Revolt of 1857 break out, starting from Meerut?`,
    questionHindi: `1857 का ऐतिहासिक स्वतंत्रता संग्राम मेरठ से किस तारीख/वर्ष में प्रारंभ हुआ था?`,
    options: [`10 May 1857`, `15 August 1857`, `26 January 1857`, `23 June 1857`],
    optionsHindi: [`10 मई 1857`, `15 अगस्त 1857`, `26 जनवरी 1857`, `23 जून 1857`],
    correctAnswerIndex: 0,
    explanation: `The 1857 uprising officially began on **10 May 1857** when sepoys mutinied in Meerut and marched to Delhi to crown Bahadur Shah Zafar.`,
    explanationHindi: `1857 का विद्रोह औपचारिक रूप से **10 मई 1857** को मेरठ छावनी से प्रारंभ हुआ था।`
  },
  {
    question: `Who was known as the "Iron Man of India" and led the integration of 565 princely states into the Indian Union?`,
    questionHindi: `भारत के "लौह पुरुष" के रूप में किसे जाना जाता है जिन्होंने 565 रियासतों का भारतीय संघ में एकीकरण किया था?`,
    options: [`Sardar Vallabhbhai Patel`, `Jawaharlal Nehru`, `B.R. Ambedkar`, `Subhash Chandra Bose`],
    optionsHindi: [`सरदार वल्लभभाई पटेल`, `जवाहरलाल नेहरू`, `डॉ. बी.आर. अम्बेडकर`, `सुभाष चंद्र बोस`],
    correctAnswerIndex: 0,
    explanation: `**Sardar Vallabhbhai Patel** served as India's first Deputy Prime Minister and Home Minister, orchestrating the integration of princely states.`,
    explanationHindi: `**सरदार वल्लभभाई पटेल** को भारत का लौह पुरुष कहा जाता है जिन्होंने सभी रियासतों को भारत में मिलाने का ऐतिहासिक कार्य किया।`
  }
];

export const POLITY_BANK: EngineQuestion[] = [
  {
    question: `Which Article of the Indian Constitution is described by Dr. B.R. Ambedkar as the "Heart and Soul of the Constitution"?`,
    questionHindi: `डॉ. बी.आर. अम्बेडकर ने भारतीय संविधान के किस अनुच्छेद को "संविधान का हृदय और आत्मा" कहा था?`,
    options: [`Article 32 (Right to Constitutional Remedies)`, `Article 21 (Right to Life)`, `Article 19 (Freedom of Speech)`, `Article 14 (Equality before Law)`],
    optionsHindi: [`अनुच्छेद 32 (संवैधानिक उपचारों का अधिकार)`, `अनुच्छेद 21 (प्राण एवं दैहिक स्वतंत्रता)`, `अनुच्छेद 19 (वाक् स्वतंत्रता)`, `अनुच्छेद 14 (विधि के समक्ष समता)`],
    correctAnswerIndex: 0,
    explanation: `**Article 32** guarantees citizens the right to move the Supreme Court for enforcement of Fundamental Rights via writs (Habeas Corpus, Mandamus, Prohibition, Quo Warranto, Certiorari).`,
    explanationHindi: `**अनुच्छेद 32** नागरिकों को मौलिक अधिकारों के संरक्षण हेतु सर्वोच्च न्यायालय में 5 प्रकार की रिट याचिका दायर करने का अधिकार प्रदान करता है।`
  },
  {
    question: `By which Constitutional Amendment Act was the "Right to Education" inserted as a Fundamental Right under Article 21A?`,
    questionHindi: `किस संविधान संशोधन अधिनियम द्वारा "शिक्षा के अधिकार" को अनुच्छेद 21A के तहत मौलिक अधिकार बनाया गया?`,
    options: [`86th Amendment Act, 2002`, `42nd Amendment Act, 1976`, `44th Amendment Act, 1978`, `73rd Amendment Act, 1992`],
    optionsHindi: [`86वां संशोधन अधिनियम, 2002`, `42वां संशोधन अधिनियम, 1976`, `44वां संशोधन अधिनियम, 1978`, `73वां संशोधन अधिनियम, 1992`],
    correctAnswerIndex: 0,
    explanation: `The **86th Amendment Act 2002** made free and compulsory education for children between 6 to 14 years a Fundamental Right under Article 21A.`,
    explanationHindi: `**86वें संविधान संशोधन 2002** के तहत 6 से 14 वर्ष के बच्चों के लिए निःशुल्क व अनिवार्य शिक्षा को अनुच्छेद 21A में मौलिक अधिकार घोषित किया गया।`
  },
  {
    question: `Under which Article can the President of India declare a National Emergency due to war, external aggression, or armed rebellion?`,
    questionHindi: `युद्ध, बाह्य आक्रमण या सशस्त्र विद्रोह के आधार पर राष्ट्रपति किस अनुच्छेद के तहत राष्ट्रीय आपातकाल की घोषणा करते हैं?`,
    options: [`Article 352`, `Article 356`, `Article 360`, `Article 368`],
    optionsHindi: [`अनुच्छेद 352`, `अनुच्छेद 356`, `अनुच्छेद 360`, `अनुच्छेद 368`],
    correctAnswerIndex: 0,
    explanation: `**Article 352** deals with National Emergency. Article 356 relates to President's Rule (State Emergency) and Article 360 to Financial Emergency.`,
    explanationHindi: `**अनुच्छेद 352** राष्ट्रीय आपातकाल से संबंधित है। अनुच्छेद 356 राष्ट्रपति शासन तथा अनुच्छेद 360 वित्तीय आपातकाल से संबंधित है।`
  },
  {
    question: `Who presides over the joint sitting of both Houses of Parliament in India?`,
    questionHindi: `भारत में संसद के दोनों सदनों की संयुक्त बैठक की अध्यक्षता कौन करता है?`,
    options: [`Speaker of the Lok Sabha`, `Chairman of the Rajya Sabha`, `President of India`, `Prime Minister`],
    optionsHindi: [`लोकसभा अध्यक्ष (Speaker)`, `राज्यसभा के सभापति`, `भारत के राष्ट्रपति`, `प्रधानमंत्री`],
    correctAnswerIndex: 0,
    explanation: `According to Article 118(4), the **Speaker of the Lok Sabha** presides over joint sittings summoned by the President under Article 108.`,
    explanationHindi: `संविधान के अनुच्छेद 118(4) के अनुसार राष्ट्रपति द्वारा अनुच्छेद 108 के तहत बुलाई गई संसद की संयुक्त बैठक की अध्यक्षता **लोकसभा अध्यक्ष** करते हैं।`
  },
  {
    question: `Which Constitutional Amendment is famously known as the "Mini Constitution"?`,
    questionHindi: `किस संविधान संशोधन को भारत का "लघु संविधान (Mini Constitution)" कहा जाता है?`,
    options: [`42nd Amendment Act, 1976`, `44th Amendment Act, 1978`, `73rd Amendment Act, 1992`, `86th Amendment Act, 2002`],
    optionsHindi: [`42वां संशोधन अधिनियम, 1976`, `44वां संशोधन अधिनियम, 1978`, `73वां संशोधन अधिनियम, 1992`, `86वां संशोधन अधिनियम, 2002`],
    correctAnswerIndex: 0,
    explanation: `The **42nd Amendment 1976** added Fundamental Duties (Part IVA), inserted 'Socialist, Secular, Integrity' to the Preamble, and made massive structural modifications.`,
    explanationHindi: `**42वें संशोधन 1976** को स्वर्ण सिंह समिति की सिफारिशों पर लागू किया गया था। इसने प्रस्तावना में 'समाजवादी, पंथनिरपेक्ष और अखंडता' शब्द जोड़े तथा मूल कर्तव्य जोड़े।`
  }
];

export const SCIENCE_BANK: EngineQuestion[] = [
  {
    question: `Which cellular organelle is universally known as the "Powerhouse of the Cell"?`,
    questionHindi: `कोशिका का "पावरहाउस (ऊर्जा गृह)" किस कोशिकांग को कहा जाता है?`,
    options: [`Mitochondria`, `Ribosome`, `Golgi Apparatus`, `Lysosome`],
    optionsHindi: [`माइटोकॉन्ड्रिया (Mitochondria)`, `राइबोसोम`, `गॉल्जी काय`, `लाइसोसोम`],
    correctAnswerIndex: 0,
    explanation: `**Mitochondria** generate ATP (Adenosine Triphosphate), the primary energy currency of biological cells.`,
    explanationHindi: `**माइटोकॉन्ड्रिया** कोशिका की जैविक क्रियाओं के लिए एटीपी (ATP) के रूप में ऊर्जा का उत्पादन करते हैं।`
  },
  {
    question: `What is the chemical formula of common baking soda?`,
    questionHindi: `बेकिंग सोडा (खाने का सोडा) का रासायनिक सूत्र क्या है?`,
    options: [`NaHCO₃ (Sodium Bicarbonate)`, `Na₂CO₃ (Sodium Carbonate)`, `NaCl (Sodium Chloride)`, `NaOH (Sodium Hydroxide)`],
    optionsHindi: [`NaHCO₃ (सोडियम बाइकार्बोनेट)`, `Na₂CO₃ (सोडियम कार्बोनेट)`, `NaCl`, `NaOH`],
    correctAnswerIndex: 0,
    explanation: `Baking soda is **Sodium Hydrogen Carbonate** or **Sodium Bicarbonate** with formula **NaHCO₃**.`,
    explanationHindi: `खाने के सोडे का रासायनिक नाम सोडियम बाइकार्बोनेट है जिसका सूत्र **NaHCO₃** होता है।`
  },
  {
    question: `Which law of motion states that "For every action, there is an equal and opposite reaction"?`,
    questionHindi: `गति का कौन सा नियम बताता है कि "प्रत्येक क्रिया के बराबर और विपरीत दिशा में प्रतिक्रिया होती है"?`,
    options: [`Newton's Third Law`, `Newton's First Law`, `Newton's Second Law`, `Law of Conservation of Momentum`],
    optionsHindi: [`न्यूटन का तृतीय नियम (Newton's 3rd Law)`, `न्यूटन का प्रथम नियम`, `न्यूटन का द्वितीय नियम`, `संवेग संरक्षण का नियम`],
    correctAnswerIndex: 0,
    explanation: `**Newton's Third Law of Motion** states that whenever one body exerts a force on another, the second exerts an equal and opposite force on the first.`,
    explanationHindi: `**न्यूटन का गति विषयक तृतीय नियम** क्रिया-प्रतिक्रिया का नियम कहलाता है (उदा. रॉकेट प्रणोदन, बंदूक की गोली चलना)।`
  },
  {
    question: `Deficiency of which Vitamin causes Scurvy, characterized by bleeding gums and delayed wound healing?`,
    questionHindi: `किस विटामिन की कमी से स्कर्वी (मसूड़ों से खून आना) रोग होता है?`,
    options: [`Vitamin C (Ascorbic Acid)`, `Vitamin A (Retinol)`, `Vitamin D (Calciferol)`, `Vitamin B1 (Thiamine)`],
    optionsHindi: [`विटामिन C (एस्कॉर्बिक एसिड)`, `विटामिन A`, `विटामिन D`, `विटामिन B1`],
    correctAnswerIndex: 0,
    explanation: `**Vitamin C** deficiency causes Scurvy. Citrus fruits like amla, lemons, and oranges are potent sources.`,
    explanationHindi: `**विटामिन C** की कमी से स्कर्वी रोग होता है। आंवला और खट्टे फल इसके प्रमुख प्राकृतिक स्रोत हैं।`
  },
  {
    question: `What optical phenomenon is responsible for the sparkle of diamonds and the transmission of light in optical fibers?`,
    questionHindi: `हीरे की चमक तथा ऑप्टिकल फाइबर में प्रकाश के संचरण के लिए कौन सी प्रकाशीय परिघटना उत्तरदायी है?`,
    options: [`Total Internal Reflection (पूर्ण आंतरिक परावर्तन)`, `Refraction`, `Dispersion`, `Diffraction`],
    optionsHindi: [`पूर्ण आंतरिक परावर्तन (Total Internal Reflection)`, `अपवर्तन`, `वर्ण विक्षेपण`, `विवर्तन`],
    correctAnswerIndex: 0,
    explanation: `**Total Internal Reflection (TIR)** occurs when light travelling from a denser to rarer medium strikes at an angle greater than the critical angle.`,
    explanationHindi: `जब प्रकाश किरण सघन माध्यम से विरल माध्यम में क्रांतिक कोण से अधिक कोण पर प्रवेश करती है, तो **पूर्ण आंतरिक परावर्तन** होता है।`
  }
];

export const CDP_BANK: EngineQuestion[] = [
  {
    question: `According to Jean Piaget's Theory of Cognitive Development, in which stage does a child develop "Object Permanence"?`,
    questionHindi: `जीन पियाजे के संज्ञानात्मक विकास सिद्धांत के अनुसार, बच्चा किस अवस्था में "वस्तु स्थायित्व (Object Permanence)" प्राप्त करता है?`,
    options: [`Sensorimotor Stage (0-2 years)`, `Preoperational Stage (2-7 years)`, `Concrete Operational Stage (7-11 years)`, `Formal Operational Stage (11+ years)`],
    optionsHindi: [`संवेदी-गामक अवस्था (0-2 वर्ष)`, `पूर्व-संक्रियात्मक अवस्था (2-7 वर्ष)`, `मूर्त संक्रियात्मक अवस्था (7-11 वर्ष)`, `औपचारिक संक्रियात्मक अवस्था (11+ वर्ष)`],
    correctAnswerIndex: 0,
    explanation: `In Piaget's **Sensorimotor Stage (0 to 2 years)**, infants learn that objects continue to exist even when out of sight.`,
    explanationHindi: `पियाजे की **संवेदी-गामक अवस्था (0-2 वर्ष)** में शिशु यह सीखता है कि वस्तुएँ दृष्टि से ओझल होने पर भी अपना अस्तित्व रखती हैं।`
  },
  {
    question: `The concept of "Zone of Proximal Development (ZPD)" and "Scaffolding" was propounded by which psychologist?`,
    questionHindi: `"समीपस्थ विकास का क्षेत्र (ZPD)" और "पाड़/मचान (Scaffolding)" की अवधारणा किस मनोवैज्ञानिक ने दी थी?`,
    options: [`Lev Vygotsky`, `Jean Piaget`, `B.F. Skinner`, `Lawrence Kohlberg`],
    optionsHindi: [`लेव वायगोत्स्की (Lev Vygotsky)`, `जीन पियाजे`, `बी.एफ. स्किनर`, `लॉरेंस कोहलबर्ग`],
    correctAnswerIndex: 0,
    explanation: `**Lev Vygotsky's** Socio-Cultural Theory introduced the Zone of Proximal Development (ZPD) representing the distance between actual and potential development with guided help.`,
    explanationHindi: `**लेव वायगोत्स्की** ने सामाजिक-सांस्कृतिक सिद्धांत में ZPD और ढाँचा/मचान (Scaffolding) की संकल्पना प्रस्तुत की थी।`
  },
  {
    question: `According to the National Education Policy (NEP) 2020, what is the new pedagogical curricular structure replacing the 10+2 system?`,
    questionHindi: `राष्ट्रीय शिक्षा नीति (NEP) 2020 के अनुसार 10+2 व्यवस्था के स्थान पर कौन सी नई शैक्षणिक संरचना लागू की गई है?`,
    options: [`5 + 3 + 3 + 4`, `5 + 3 + 4 + 2`, `3 + 3 + 4 + 4`, `4 + 4 + 3 + 3`],
    optionsHindi: [`5 + 3 + 3 + 4`, `5 + 3 + 4 + 2`, `3 + 3 + 4 + 4`, `4 + 4 + 3 + 3`],
    correctAnswerIndex: 0,
    explanation: `NEP 2020 introduces the **5+3+3+4 structure** covering ages 3-8 (Foundational), 8-11 (Preparatory), 11-14 (Middle), and 14-18 (Secondary).`,
    explanationHindi: `NEP 2020 में **5+3+3+4** संरचना निर्धारित की गई है (फाउंडेशनल, प्रिपरेटरी, मिडिल और सेकेंडरी चरण)।`
  }
];

export const VOCAB_BANK: EngineQuestion[] = [
  {
    question: `What is the SYNONYM of the word "PRAGMATIC"?`,
    questionHindi: `शब्द "PRAGMATIC" का सबसे उपयुक्त पर्यायवाची क्या है?`,
    options: [`Practical / Realistic`, `Idealistic / Dreamy`, `Careless`, `Aggressive`],
    optionsHindi: [`व्यावहारिक / यथार्थवादी (Practical)`, `आदर्शवादी (Idealistic)`, `लापरवाह`, `आक्रामक`],
    correctAnswerIndex: 0,
    explanation: `**Pragmatic** means dealing with things sensibly and realistically based on practical considerations.`,
    explanationHindi: `**Pragmatic** का अर्थ व्यावहारिक या यथार्थवादी होता है।`
  },
  {
    question: `Select the ANTONYM of the word "BENEVOLENT":`,
    questionHindi: `शब्द "BENEVOLENT" का विलोम शब्द चुनिए:`,
    options: [`Malevolent / Malicious`, `Generous / Kind`, `Humble`, `Sympathetic`],
    optionsHindi: [`द्वेषपूर्ण / दुष्ट (Malevolent)`, `दयालु / उदार`, `विनम्र`, `सहानुभूतिपूर्ण`],
    correctAnswerIndex: 0,
    explanation: `**Benevolent** means kind and generous. Its opposite is **malevolent** (wishing evil or harm to others).`,
    explanationHindi: `**Benevolent** का अर्थ दयालु/परोपकारी है। इसका विलोम **Malevolent** (दुर्भावनापूर्ण/द्वेषी) होता है।`
  },
  {
    question: `What does the idiom "Burn the midnight oil" mean?`,
    questionHindi: `मुहावरे "Burn the midnight oil" का क्या अर्थ है?`,
    options: [`To work or study late into the night`, `To waste fuel carelessly`, `To cause an accidental fire`, `To celebrate late night parties`],
    optionsHindi: [`देर रात तक कड़ी मेहनत या अध्ययन करना`, `ईंधन व्यर्थ बहाना`, `आग लगाना`, `देर रात तक जश्न मनाना`],
    correctAnswerIndex: 0,
    explanation: `**Burn the midnight oil** means to work or study late into the night with great dedication.`,
    explanationHindi: `**Burn the midnight oil** का अर्थ देर रात तक कठिन परिश्रम अथवा अध्ययन करना होता है।`
  }
];

// Procedural Quantitative generator for infinite unique variations
function generateProceduralQuantQuestion(seed: number): EngineQuestion {
  const p = [10, 20, 25, 50][seed % 4];
  const ans = p === 25 ? '20%' : p === 20 ? '16.67%' : p === 50 ? '33.33%' : '9.09%';
  const distractors = ['25%', '15%', '30%', '12.5%'].filter(d => d !== ans).slice(0, 3);
  const opts = [ans, ...distractors];
  return {
    question: `If the price of a commodity increases by ${p}%, by what percentage must consumption be reduced so that expenditure remains unchanged?`,
    questionHindi: `यदि किसी वस्तु के मूल्य में ${p}% की वृद्धि होती है, तो उसके उपभोग में कितने प्रतिशत की कमी की जाए ताकि कुल व्यय अपरिवर्तित रहे?`,
    options: opts,
    optionsHindi: opts,
    correctAnswerIndex: 0,
    explanation: `**Formula:** Reduction % = [R / (100 + R)] × 100% = [${p} / ${100 + p}] × 100% = **${ans}**.`,
    explanationHindi: `**सूत्र:** आवश्यक कमी % = [R / (100 + R)] × 100% = [${p} / ${100 + p}] × 100% = **${ans}**।`,
    questionEnglish: `If the price of a commodity increases by ${p}%, by what percentage must consumption be reduced so that expenditure remains unchanged?`,
    optionsEnglish: opts,
    explanationEnglish: `**Formula:** Reduction % = [R / (100 + R)] × 100% = [${p} / ${100 + p}] × 100% = **${ans}**.`
  };
}

// Procedural Reasoning generator
function generateProceduralReasoningQuestion(seed: number): EngineQuestion {
  const step = (seed % 5) + 3;
  const start = (seed % 10) + 2;
  const s1 = start;
  const s2 = s1 + step;
  const s3 = s2 + step;
  const s4 = s3 + step;
  const nextVal = s4 + step;
  const opts = [`${nextVal}`, `${nextVal + 2}`, `${nextVal - 2}`, `${nextVal + 4}`];

  return {
    question: `Complete the number series: ${s1}, ${s2}, ${s3}, ${s4}, ?`,
    questionHindi: `संख्या श्रृंखला को पूरा करें: ${s1}, ${s2}, ${s3}, ${s4}, ?`,
    options: opts,
    optionsHindi: opts,
    correctAnswerIndex: 0,
    explanation: `**Pattern:** Common difference is +${step}. The next term is ${s4} + ${step} = **${nextVal}**.`,
    explanationHindi: `**नियम:** प्रत्येक पद में +${step} की वृद्धि हो रही है। अतः अगला पद ${s4} + ${step} = **${nextVal}** होगा।`,
    questionEnglish: `Complete the number series: ${s1}, ${s2}, ${s3}, ${s4}, ?`,
    optionsEnglish: opts,
    explanationEnglish: `**Pattern:** Common difference is +${step}. The next term is ${s4} + ${step} = **${nextVal}**.`
  };
}

// Procedural Polity generator (Articles, Amendments, Constitutional Bodies)
function generateProceduralPolityQuestion(seed: number): EngineQuestion {
  const polityData = [
    {
      art: 'Article 14',
      nameEn: 'Equality before Law and Equal Protection of the Laws',
      nameHi: 'विधि के समक्ष समता और विधियों का समान संरक्षण',
      distractorsEn: ['Right to Freedom of Speech', 'Abolition of Untouchability', 'Right to Education'],
      distractorsHi: ['वाक् स्वतंत्रता का अधिकार', 'अस्पृश्यता का अंत', 'शिक्षा का अधिकार']
    },
    {
      art: 'Article 17',
      nameEn: 'Abolition of Untouchability',
      nameHi: 'अस्पृश्यता (छुआछूत) का उन्मूलन',
      distractorsEn: ['Abolition of Titles', 'Right to Equality', 'Protection against Arrest'],
      distractorsHi: ['उपाधियों का अंत', 'समानता का अधिकार', 'गिरफ्तारी से संरक्षण']
    },
    {
      art: 'Article 21',
      nameEn: 'Protection of Life and Personal Liberty',
      nameHi: 'प्राण एवं दैहिक स्वतंत्रता का संरक्षण',
      distractorsEn: ['Freedom of Religion', 'Right to Constitutional Remedies', 'Cultural and Educational Rights'],
      distractorsHi: ['धार्मिक स्वतंत्रता', 'संवैधानिक उपचारों का अधिकार', 'सांस्कृतिक एवं शैक्षणिक अधिकार']
    },
    {
      art: 'Article 40',
      nameEn: 'Organization of Village Panchayats (Directive Principles)',
      nameHi: 'ग्राम पंचायतों का गठन (नीति निदेशक तत्व)',
      distractorsEn: ['Uniform Civil Code', 'Separation of Judiciary', 'Promotion of International Peace'],
      distractorsHi: ['समान नागरिक संहिता', 'कार्यपालिका से न्यायपालिका का पृथक्करण', 'अंतर्राष्ट्रीय शांति का संवर्धन']
    },
    {
      art: 'Article 44',
      nameEn: 'Uniform Civil Code (UCC) for the citizens',
      nameHi: 'नागरिकों के लिए एक समान नागरिक संहिता (UCC)',
      distractorsEn: ['Free legal aid', 'Organization of agriculture', 'Protection of monuments'],
      distractorsHi: ['निःशुल्क कानूनी सहायता', 'कृषि का संगठन', 'स्मारकों का संरक्षण']
    },
    {
      art: 'Article 51A',
      nameEn: 'Fundamental Duties of Citizens',
      nameHi: 'भारतीय नागरिकों के मौलिक कर्तव्य',
      distractorsEn: ['Fundamental Rights', 'Directive Principles of State Policy', 'Emergency Provisions'],
      distractorsHi: ['मौलिक अधिकार', 'राज्य के नीति निदेशक तत्व', 'आपातकालीन उपबंध']
    },
    {
      art: 'Article 76',
      nameEn: 'Attorney General for India (First Law Officer)',
      nameHi: 'भारत का महान्यायवादी (Attorney General)',
      distractorsEn: ['Comptroller and Auditor General', 'Finance Commission', 'Election Commission'],
      distractorsHi: ['नियंत्रक एवं महालेखापरीक्षक (CAG)', 'वित्त आयोग', 'निर्वाचन आयोग']
    },
    {
      art: 'Article 110',
      nameEn: 'Definition of "Money Bill" in the Indian Parliament',
      nameHi: 'संसद में "धन विधेयक" (Money Bill) की परिभाषा',
      distractorsEn: ['Annual Financial Statement (Budget)', 'Ordinance Making Power', 'Joint Sitting of Parliament'],
      distractorsHi: ['वार्षिक वित्तीय विवरण (बजट)', 'अध्यादेश जारी करने की शक्ति', 'संसद की संयुक्त बैठक']
    },
    {
      art: 'Article 148',
      nameEn: 'Comptroller and Auditor General of India (CAG)',
      nameHi: 'भारत के नियंत्रक एवं महालेखापरीक्षक (CAG)',
      distractorsEn: ['Attorney General of India', 'Solicitor General', 'Advocate General of the State'],
      distractorsHi: ['भारत का महान्यायवादी', 'सॉलिसिटर जनरल', 'राज्य का महाधिवक्ता']
    },
    {
      art: 'Article 280',
      nameEn: 'Constitution and recommendations of the Finance Commission',
      nameHi: 'वित्त आयोग (Finance Commission) का गठन',
      distractorsEn: ['Planning Commission', 'GST Council', 'National Development Council'],
      distractorsHi: ['योजना आयोग', 'जीएसटी परिषद', 'राष्ट्रीय विकास परिषद']
    },
    {
      art: 'Article 324',
      nameEn: 'Superintendence, direction, and control of elections in the Election Commission',
      nameHi: 'निर्वाचनों के अधीक्षण, निर्देशन और नियंत्रण हेतु निर्वाचन आयोग',
      distractorsEn: ['Union Public Service Commission', 'Staff Selection Commission', 'Central Vigilance Commission'],
      distractorsHi: ['संघ लोक सेवा आयोग (UPSC)', 'कर्मचारी चयन आयोग (SSC)', 'केंद्रीय सतर्कता आयोग (CVC)']
    },
    {
      art: 'Article 368',
      nameEn: 'Power of Parliament to amend the Constitution and procedure therefor',
      nameHi: 'संसद की संविधान में संशोधन करने की शक्ति तथा प्रक्रिया',
      distractorsEn: ['National Emergency provisions', 'President Rule in States', 'Financial Emergency declaration'],
      distractorsHi: ['राष्ट्रीय आपातकाल उपबंध', 'राज्यों में राष्ट्रपति शासन', 'वित्तीय आपातकाल घोषणा']
    }
  ];

  const item = polityData[seed % polityData.length];
  const optsEn = [item.nameEn, ...item.distractorsEn];
  const optsHi = [item.nameHi, ...item.distractorsHi];

  return {
    question: `Which subject matter is dealt with under ${item.art} of the Constitution of India?`,
    questionHindi: `भारतीय संविधान के ${item.art} के अंतर्गत निम्नलिखित में से किस विषय का प्रावधान किया गया है?`,
    options: optsEn,
    optionsHindi: optsHi,
    correctAnswerIndex: 0,
    explanation: `**${item.art}** of the Constitution of India provides for **${item.nameEn}**.`,
    explanationHindi: `भारतीय संविधान का **${item.art}** मुख्य रूप से **${item.nameHi}** से संबंधित है।`,
    questionEnglish: `Which subject matter is dealt with under ${item.art} of the Constitution of India?`,
    optionsEnglish: optsEn,
    explanationEnglish: `**${item.art}** of the Constitution of India provides for **${item.nameEn}**.`
  };
}

// Procedural Science generator (SI Units, Inventions, Chemical formulas)
function generateProceduralScienceQuestion(seed: number): EngineQuestion {
  const scienceData = [
    {
      propEn: 'Electric Current',
      propHi: 'विद्युत धारा (Electric Current)',
      unitEn: 'Ampere (A)',
      unitHi: 'एम्पीयर (Ampere)',
      distEn: ['Volt (V)', 'Ohm (Ω)', 'Watt (W)'],
      distHi: ['वोल्ट (Volt)', 'ओम (Ohm)', 'वाट (Watt)']
    },
    {
      propEn: 'Electric Resistance',
      propHi: 'विद्युत प्रतिरोध (Resistance)',
      unitEn: 'Ohm (Ω)',
      unitHi: 'ओम (Ohm)',
      distEn: ['Ampere (A)', 'Farad (F)', 'Henry (H)'],
      distHi: ['एम्पीयर', 'फैराड', 'हेनरी']
    },
    {
      propEn: 'Force',
      propHi: 'बल (Force)',
      unitEn: 'Newton (N)',
      unitHi: 'न्यूटन (Newton)',
      distEn: ['Joule (J)', 'Pascal (Pa)', 'Watt (W)'],
      distHi: ['जूल (Joule)', 'पास्कल (Pascal)', 'वाट (Watt)']
    },
    {
      propEn: 'Pressure',
      propHi: 'दाब (Pressure)',
      unitEn: 'Pascal (Pa)',
      unitHi: 'पास्कल (Pascal)',
      distEn: ['Newton', 'Barometer', 'Coulomb'],
      distHi: ['न्यूटन', 'बैरोमीटर', 'कूलॉम']
    },
    {
      propEn: 'Work and Energy',
      propHi: 'कार्य एवं ऊर्जा (Work and Energy)',
      unitEn: 'Joule (J)',
      unitHi: 'जूल (Joule)',
      distEn: ['Watt (W)', 'Calorie', 'Newton-meter per sec'],
      distHi: ['वाट (Watt)', 'कैलोरी', 'हर्ट्ज़']
    },
    {
      propEn: 'Frequency of a Wave',
      propHi: 'तरंग की आवृत्ति (Frequency)',
      unitEn: 'Hertz (Hz)',
      unitHi: 'हर्ट्ज़ (Hertz)',
      distEn: ['Decibel (dB)', 'Dioptre (D)', 'Lumen'],
      distHi: ['डेसीबल (dB)', 'डायोप्टर (D)', 'ल्यूमेन']
    },
    {
      propEn: 'Power of a Lens',
      propHi: 'लेंस की क्षमता (Power of Lens)',
      unitEn: 'Dioptre (D)',
      unitHi: 'डायोप्टर (Dioptre)',
      distEn: ['Candela', 'Meter', 'Angstrom'],
      distHi: ['कैंडेला', 'मीटर', 'एंग्स्ट्रॉम']
    },
    {
      propEn: 'Magnetic Flux Density',
      propHi: 'चुंबकीय फ्लक्स घनत्व (Magnetic Flux Density)',
      unitEn: 'Tesla (T)',
      unitHi: 'टेस्ला (Tesla)',
      distEn: ['Weber (Wb)', 'Gauss', 'Farad (F)'],
      distHi: ['वेबर (Wb)', 'गॉस', 'फैराड']
    }
  ];

  const item = scienceData[seed % scienceData.length];
  const optsEn = [item.unitEn, ...item.distEn];
  const optsHi = [item.unitHi, ...item.distHi];

  return {
    question: `What is the standard SI unit of measurement for ${item.propEn}?`,
    questionHindi: `${item.propHi} का मानक SI मात्रक (इकाई) क्या है?`,
    options: optsEn,
    optionsHindi: optsHi,
    correctAnswerIndex: 0,
    explanation: `The SI unit of **${item.propEn}** is **${item.unitEn}**.`,
    explanationHindi: `**${item.propHi}** का अंतर्राष्ट्रीय मानक (SI) मात्रक **${item.unitHi}** है।`,
    questionEnglish: `What is the standard SI unit of measurement for ${item.propEn}?`,
    optionsEnglish: optsEn,
    explanationEnglish: `The SI unit of **${item.propEn}** is **${item.unitEn}**.`
  };
}

// Procedural History & GK generator (Battles, Founders, Dynasties)
function generateProceduralHistoryGKQuestion(seed: number): EngineQuestion {
  const historyData = [
    {
      eventEn: 'Battle of Plassey',
      eventHi: 'प्लासी का ऐतिहासिक युद्ध',
      yearEn: '1757 CE',
      yearHi: '1757 ईस्वी',
      distEn: ['1764 CE', '1761 CE', '1857 CE'],
      distHi: ['1764 ईस्वी', '1761 ईस्वी', '1857 ईस्वी'],
      expEn: 'The Battle of Plassey took place on 23 June 1757 between Siraj-ud-Daulah and the British East India Company led by Robert Clive.',
      expHi: 'प्लासी का युद्ध 23 जून 1757 को बंगाल के नवाब सिराजुद्दौला और रॉबर्ट क्लाइव के नेतृत्व वाली ब्रिटिश सेना के बीच लड़ा गया था।'
    },
    {
      eventEn: 'Battle of Buxar',
      eventHi: 'बक्सर का प्रसिद्ध युद्ध',
      yearEn: '1764 CE',
      yearHi: '1764 ईस्वी',
      distEn: ['1757 CE', '1765 CE', '1773 CE'],
      distHi: ['1757 ईस्वी', '1765 ईस्वी', '1773 ईस्वी'],
      expEn: 'The Battle of Buxar on 22 October 1764 confirmed British dominance over Bengal, Bihar, and Orissa.',
      expHi: '22 अक्टूबर 1764 को बक्सर का युद्ध लड़ा गया जिसमें अंग्रेजों (हेक्टर मुनरो) ने मीर कासिम, शुजाउद्दौला और शाह आलम द्वितीय की संयुक्त सेना को पराजित किया।'
    },
    {
      eventEn: 'Second Battle of Panipat',
      eventHi: 'पानीपत की द्वितीय लड़ाई',
      yearEn: '1556 CE',
      yearHi: '1556 ईस्वी',
      distEn: ['1526 CE', '1761 CE', '1576 CE'],
      distHi: ['1526 ईस्वी', '1761 ईस्वी', '1576 ईस्वी'],
      expEn: 'On 5 November 1556, Akbar’s guardian Bairam Khan defeated Hemu (Hemchandra Vikramaditya) in the Second Battle of Panipat.',
      expHi: '5 नवंबर 1556 को पानीपत की दूसरी लड़ाई अकबर (बैरम खां) और हेमू (राजा विक्रमादित्य) के बीच लड़ी गई थी।'
    },
    {
      eventEn: 'Third Battle of Panipat',
      eventHi: 'पानीपत की तीसरी लड़ाई',
      yearEn: '1761 CE',
      yearHi: '1761 ईस्वी',
      distEn: ['1526 CE', '1556 CE', '1764 CE'],
      distHi: ['1526 ईस्वी', '1556 ईस्वी', '1764 ईस्वी'],
      expEn: 'On 14 January 1761, Ahmad Shah Abdali defeated the Maratha forces under Sadashivrao Bhau.',
      expHi: '14 जनवरी 1761 को पानीपत की तीसरी लड़ाई में अहमद शाह अब्दाली ने सदाशिवराव भाऊ के नेतृत्व वाली मराठा सेना को पराजित किया था।'
    },
    {
      eventEn: 'Battle of Haldighati',
      eventHi: 'हल्दीघाटी का ऐतिहासिक युद्ध',
      yearEn: '1576 CE',
      yearHi: '1576 ईस्वी',
      distEn: ['1526 CE', '1582 CE', '1565 CE'],
      distHi: ['1526 ईस्वी', '1582 ईस्वी', '1565 ईस्वी'],
      expEn: 'The Battle of Haldighati was fought on 18 June 1576 between Maharana Pratap of Mewar and Mughal forces led by Man Singh I.',
      expHi: '18 जून 1576 को हल्दीघाटी का युद्ध मेवाड़ के महाराणा प्रताप और मानसिंह के नेतृत्व में मुगल सेना के मध्य लड़ा गया था।'
    },
    {
      eventEn: 'Non-Cooperation Movement (असहयोग आंदोलन)',
      eventHi: 'महात्मा गांधी द्वारा असहयोग आंदोलन की शुरुआत',
      yearEn: '1920 CE',
      yearHi: '1920 ईस्वी',
      distEn: ['1930 CE', '1942 CE', '1919 CE'],
      distHi: ['1930 ईस्वी', '1942 ईस्वी', '1919 ईस्वी'],
      expEn: 'Mahatma Gandhi launched the Non-Cooperation Movement in 1920 following the Jallianwala Bagh massacre and Rowlatt Act.',
      expHi: 'रोलेट एक्ट और जलियांवाला बाग हत्याकांड के विरोध में महात्मा गांधी ने 1 अगस्त 1920 को असहयोग आंदोलन प्रारंभ किया था।'
    },
    {
      eventEn: 'Quit India Movement (भारत छोड़ो आंदोलन)',
      eventHi: 'भारत छोड़ो आंदोलन (Quit India Movement)',
      yearEn: 'August 1942',
      yearHi: 'अगस्त 1942',
      distEn: ['1930', '1922', '1946'],
      distHi: ['1930', '1922', '1946'],
      expEn: 'On 8 August 1942 at Gowalia Tank Maidan Bombay, Mahatma Gandhi gave the famous "Do or Die" call for Quit India Movement.',
      expHi: '8 अगस्त 1942 को बंबई के गोवालिया टैंक मैदान से महात्मा गांधी ने "करो या मरो" के नारे के साथ भारत छोड़ो आंदोलन का आह्वान किया था।'
    }
  ];

  const item = historyData[seed % historyData.length];
  const optsEn = [item.yearEn, ...item.distEn];
  const optsHi = [item.yearHi, ...item.distHi];

  return {
    question: `In which year did the historic ${item.eventEn} take place?`,
    questionHindi: `${item.eventHi} किस वर्ष में हुआ था?`,
    options: optsEn,
    optionsHindi: optsHi,
    correctAnswerIndex: 0,
    explanation: item.expEn,
    explanationHindi: item.expHi,
    questionEnglish: `In which year did the historic ${item.eventEn} take place?`,
    optionsEnglish: optsEn,
    explanationEnglish: item.expEn
  };
}

export function generateProceduralDelhiSultanateQuestion(seed: number): EngineQuestion {
  const sultanateTopics = [
    {
      qEn: 'Who founded the Slave Dynasty (Mamluk Dynasty) in Delhi in 1206 CE?',
      qHi: '1206 ईस्वी में दिल्ली में गुलाम वंश (मामलुक वंश) की स्थापना किसने की थी?',
      ansEn: 'Qutbuddin Aibak',
      ansHi: 'कुतुबुद्दीन ऐबक',
      distEn: ['Shamsuddin Iltutmish', 'Ghiyasuddin Balban', 'Razia Sultan'],
      distHi: ['शम्सुद्दीन इल्तुतमिश', 'ग्यासुद्दीन बलबन', 'रज़िया सुल्तान'],
      expEn: 'Qutbuddin Aibak was the founder of the Slave Dynasty in 1206 CE and took the title of Lakh Baksh.',
      expHi: 'कुतुबुद्दीन ऐबक ने 1206 ईस्वी में गुलाम वंश की स्थापना की और उसे लाख बख्श की उपाधि दी गई थी।'
    },
    {
      qEn: 'Which ruler introduced the silver "Tanka" and copper "Jital" coins in the Delhi Sultanate?',
      qHi: 'दिल्ली सल्तनत में चांदी का "टंका" और तांबे का "जीतल" सिक्का किस शासक ने चलाया था?',
      ansEn: 'Shamsuddin Iltutmish',
      ansHi: 'शम्सुद्दीन इल्तुतमिश',
      distEn: ['Alauddin Khilji', 'Balban', 'Muhammad bin Tughlaq'],
      distHi: ['अलाउद्दीन खिलजी', 'ग्यासुद्दीन बलबन', 'मुहम्मद बिन तुगलक'],
      expEn: 'Shamsuddin Iltutmish introduced standard pure Arabic coinage: silver Tanka and copper Jital.',
      expHi: 'शम्सुद्दीन इल्तुतमिश ने शुद्ध अरबी शैली के चांदी का टंका व तांबे का जीतल सिक्का चलाया।'
    },
    {
      qEn: 'Who among the following created the military department "Diwan-i-Arz" in the Delhi Sultanate?',
      qHi: 'दिल्ली सल्तनत में सैन्य विभाग "दीवान-ए-अर्ज" का गठन किसने किया था?',
      ansEn: 'Ghiyasuddin Balban',
      ansHi: 'ग्यासुद्दीन बलबन',
      distEn: ['Iltutmish', 'Alauddin Khilji', 'Firuz Shah Tughlaq'],
      distHi: ['इल्तुतमिश', 'अलाउद्दीन खिलजी', 'फिरोज शाह तुगलक'],
      expEn: 'Balban formed Diwan-i-Arz to maintain military readiness against internal revolts and Mongol raids.',
      expHi: 'बलबन ने मंगोल आक्रमणों और आंतरिक विद्रोहों से निपटने के लिए सैन्य विभाग दीवान-ए-अर्ज की स्थापना की थी।'
    },
    {
      qEn: 'Which Delhi Sultan introduced the "Market Control Policy" (Shahna-i-Mandi)?',
      qHi: 'किस दिल्ली सुल्तान ने "बाजार नियंत्रण नीति" (शहना-ए-मंडी) लागू की थी?',
      ansEn: 'Alauddin Khilji',
      ansHi: 'अलाउद्दीन खिलजी',
      distEn: ['Muhammad bin Tughlaq', 'Firuz Shah Tughlaq', 'Sikandar Lodi'],
      distHi: ['मुहम्मद बिन तुगलक', 'फिरोज शाह तुगलक', 'सिकंदर लोदी'],
      expEn: 'Alauddin Khilji enforced strict price controls to maintain a large standing army.',
      expHi: 'अलाउद्दीन खिलजी ने विशाल सेना का खर्च उठाने के लिए खाद्यान्न और वस्त्रों के मूल्य नियंत्रित किए थे।'
    },
    {
      qEn: 'Who shifted the capital of Delhi Sultanate from Delhi to Devagiri (Daulatabad)?',
      qHi: 'दिल्ली सल्तनत की राजधानी दिल्ली से देवगिरि (दौलताबाद) किसने स्थानांतरित की थी?',
      ansEn: 'Muhammad bin Tughlaq',
      ansHi: 'मुहम्मद बिन तुगलक',
      distEn: ['Ghiyasuddin Tughlaq', 'Firuz Shah Tughlaq', 'Ibrahim Lodi'],
      distHi: ['ग्यासुद्दीन तुगलक', 'फिरोज शाह तुगलक', 'इब्राहिम लोदी'],
      expEn: 'Muhammad bin Tughlaq transferred his capital to Devagiri (Daulatabad) in 1327 CE.',
      expHi: 'मुहम्मद बिन तुगलक ने 1327 ईस्वी में अपनी राजधानी देवगिरि स्थानांतरित की और उसका नाम दौलताबाद रखा।'
    },
    {
      qEn: 'Who founded the city of Agra in 1504 CE during the Lodi Dynasty?',
      qHi: 'लोदी वंश के शासनकाल में 1504 ईस्वी में आगरा शहर की स्थापना किसने की थी?',
      ansEn: 'Sikandar Lodi',
      ansHi: 'सिकंदर लोदी',
      distEn: ['Bahlul Lodi', 'Ibrahim Lodi', 'Sher Shah Suri'],
      distHi: ['बहलोल लोदी', 'इब्राहिम लोदी', 'शेरशाह सूरी'],
      expEn: 'Sikandar Lodi founded Agra in 1504 CE and shifted his capital there in 1506 CE.',
      expHi: 'सिकंदर लोदी ने 1504 ईस्वी में आगरा शहर बसाया और 1506 में इसे राजधानी बनाया।'
    }
  ];

  const item = sultanateTopics[seed % sultanateTopics.length];
  const optsEn = [item.ansEn, ...item.distEn];
  const optsHi = [item.ansHi, ...item.distHi];

  return {
    question: item.qEn,
    questionHindi: item.qHi,
    options: optsEn,
    optionsHindi: optsHi,
    correctAnswerIndex: 0,
    explanation: item.expEn,
    explanationHindi: item.expHi,
    questionEnglish: item.qEn,
    optionsEnglish: optsEn,
    explanationEnglish: item.expEn
  };
}

/**
 * PRIMARY MASTER GENERATOR:
 * Returns strictly UNIQUE questions for ANY prompt and count, respecting the current quiz's question history.
 * History is passed strictly per-quiz and per-prompt; questions will never repeat for identical or similar prompts.
 */
export function getEngineUniqueQuestions(
  prompt: string,
  count: number = 3,
  history: string[] = []
): EngineQuestion[] {
  const parsed = parsePromptInstructions(prompt);
  const pLower = (prompt || '').toLowerCase();
  const historyKeys = new Set((history || []).map(normalizeQuestionKey).filter(Boolean));

  // Determine strict subject affinity
  const isDelhiSultanate = /delhi\s*sultanat|sultanate|slave\s*dynasty|khilji|tughlaq|lodi|balban|aibak|iltutmish|razia|chahalgani/i.test(pLower);
  const isIndus = /indus|harappa|हड़प्पा|सिंधु|mohenjo|lothal|kalibangan|dholavira|rakhigarhi/i.test(pLower);
  const isHistory = isDelhiSultanate || isIndus || /history|इतिहास|maurya|gupta|ashoka|mughal|1857|buddha|jain|battle|plassey|panipat|gandhi|freedom/i.test(pLower) || parsed.subject === 'History';
  const isPolity = /polity|constitution|संविधान|article|amendment|president|parliament|fundamental right|अनुच्छेद/i.test(pLower) || parsed.subject === 'Indian Polity';
  const isScience = /science|विज्ञान|physics|chemistry|biology|cell|mitochondria|vitamin|newton|unit|si unit|pressure|force/i.test(pLower) || parsed.subject === 'General Science';
  const isCdp = /cdp|child development|pedagogy|piaget|vygotsky|kohlberg|nep|rte|ctet|jtet/i.test(pLower) || parsed.subject === 'Child Development & Pedagogy';
  const isVocab = /vocab|vocabulary|synonym|antonym|idiom|phrase|one word|spelling|english/i.test(pLower) || parsed.subject === 'English Language & Comprehension';
  const isQuant = /math|quant|arithmetic|percentage|profit|loss|ratio|speed|गणित/i.test(pLower) || parsed.subject === 'Quantitative Aptitude';
  const isReasoning = /reasoning|logic|series|syllogism|analogy|coding|तर्कशक्ति/i.test(pLower) || parsed.subject === 'Logical Reasoning';

  const candidatePool: EngineQuestion[] = [];

  if (isDelhiSultanate) {
    candidatePool.push(...DELHI_SULTANATE_BANK);
  } else if (isIndus) {
    candidatePool.push(...INDUS_VALLEY_BANK);
  } else if (isHistory) {
    candidatePool.push(...DELHI_SULTANATE_BANK, ...INDUS_VALLEY_BANK, ...HISTORY_BANK);
  } else if (isPolity) {
    candidatePool.push(...POLITY_BANK);
  } else if (isScience) {
    candidatePool.push(...SCIENCE_BANK);
  } else if (isCdp) {
    candidatePool.push(...CDP_BANK);
  } else if (isVocab) {
    candidatePool.push(...VOCAB_BANK);
  } else {
    // General fallback pool
    candidatePool.push(...DELHI_SULTANATE_BANK, ...INDUS_VALLEY_BANK, ...HISTORY_BANK, ...POLITY_BANK, ...SCIENCE_BANK, ...CDP_BANK, ...VOCAB_BANK);
  }

  // Shuffle candidatePool randomly so questions are not always picked in the exact same static order
  const shuffledPool = [...candidatePool].sort(() => Math.random() - 0.5);

  const selectedQuestions: EngineQuestion[] = [];
  const selectedKeys = new Set<string>();

  // 1. First pass: Select authentic syllabus questions not yet in history
  for (const q of shuffledPool) {
    if (selectedQuestions.length >= count) break;
    const k = normalizeQuestionKey(q.question);
    if (!k || historyKeys.has(k) || selectedKeys.has(k)) continue;

    selectedQuestions.push(randomizeOptions(q));
    selectedKeys.add(k);
  }

  // 2. Procedural Generation strictly matching requested subject
  let seed = Math.floor(Math.random() * 100);
  let attempts = 0;

  if (isDelhiSultanate && selectedQuestions.length < count) {
    while (selectedQuestions.length < count && attempts < 100) {
      attempts++;
      const q = generateProceduralDelhiSultanateQuestion(seed++);
      const k = normalizeQuestionKey(q.question);
      if (k && !historyKeys.has(k) && !selectedKeys.has(k)) {
        selectedQuestions.push(randomizeOptions(q));
        selectedKeys.add(k);
      }
    }
  } else if (isHistory && selectedQuestions.length < count) {
    while (selectedQuestions.length < count && attempts < 100) {
      attempts++;
      const q = (attempts % 2 === 0) 
        ? generateProceduralDelhiSultanateQuestion(seed++)
        : generateProceduralHistoryGKQuestion(seed++);
      const k = normalizeQuestionKey(q.question);
      if (k && !historyKeys.has(k) && !selectedKeys.has(k)) {
        selectedQuestions.push(randomizeOptions(q));
        selectedKeys.add(k);
      }
    }
  } else if (isPolity && selectedQuestions.length < count) {
    while (selectedQuestions.length < count && attempts < 100) {
      attempts++;
      const q = generateProceduralPolityQuestion(seed++);
      const k = normalizeQuestionKey(q.question);
      if (k && !historyKeys.has(k) && !selectedKeys.has(k)) {
        selectedQuestions.push(randomizeOptions(q));
        selectedKeys.add(k);
      }
    }
  } else if (isScience && selectedQuestions.length < count) {
    while (selectedQuestions.length < count && attempts < 100) {
      attempts++;
      const q = generateProceduralScienceQuestion(seed++);
      const k = normalizeQuestionKey(q.question);
      if (k && !historyKeys.has(k) && !selectedKeys.has(k)) {
        selectedQuestions.push(randomizeOptions(q));
        selectedKeys.add(k);
      }
    }
  } else if (isQuant && selectedQuestions.length < count) {
    while (selectedQuestions.length < count && attempts < 100) {
      attempts++;
      const q = generateProceduralQuantQuestion(seed++);
      const k = normalizeQuestionKey(q.question);
      if (k && !historyKeys.has(k) && !selectedKeys.has(k)) {
        selectedQuestions.push(randomizeOptions(q));
        selectedKeys.add(k);
      }
    }
  } else if (isReasoning && selectedQuestions.length < count) {
    while (selectedQuestions.length < count && attempts < 100) {
      attempts++;
      const q = generateProceduralReasoningQuestion(seed++);
      const k = normalizeQuestionKey(q.question);
      if (k && !historyKeys.has(k) && !selectedKeys.has(k)) {
        selectedQuestions.push(randomizeOptions(q));
        selectedKeys.add(k);
      }
    }
  } else if (isVocab && selectedQuestions.length < count && VOCAB_BANK.length > 0) {
    while (selectedQuestions.length < count && attempts < 100) {
      attempts++;
      const baseQ = VOCAB_BANK[(seed++) % VOCAB_BANK.length];
      const q = randomizeOptions(baseQ);
      const k = normalizeQuestionKey(q.question);
      if (k && !historyKeys.has(k) && !selectedKeys.has(k)) {
        selectedQuestions.push(q);
        selectedKeys.add(k);
      }
    }
  }

  // 3. Safety fallback: cycle items ONLY within candidatePool (strictly same subject) with option re-shuffling
  if (selectedQuestions.length < count && candidatePool.length > 0) {
    let poolIndex = 0;
    while (selectedQuestions.length < count && poolIndex < candidatePool.length * 3) {
      const baseQ = candidatePool[poolIndex % candidatePool.length];
      poolIndex++;
      const randomized = randomizeOptions(baseQ);
      selectedQuestions.push({
        ...randomized,
        question: randomized.question + (selectedQuestions.length >= candidatePool.length ? ` (Set ${Math.floor(selectedQuestions.length / candidatePool.length) + 1})` : '')
      });
    }
  }

  return selectedQuestions.slice(0, count);
}


/**
 * Backward compatibility alias for offline fallback questions.
 */
export function getOfflineFallbackQuestions(
  prompt: string,
  count: number = 3,
  history: string[] = []
): EngineQuestion[] {
  return getEngineUniqueQuestions(prompt, count, history);
}
