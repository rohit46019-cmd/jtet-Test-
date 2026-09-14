import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';

export const PRIMARY_MODEL = 'gemini-3.8-flash';
export const FALLBACK_MODELS = [
  'gemini-flash-latest',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash'
];

export interface QuestionData {
  id: string;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  questionHindi?: string;
  optionsHindi?: string[];
  explanationHindi?: string;
  questionEnglish?: string;
  optionsEnglish?: string[];
  explanationEnglish?: string;
}

export interface QuizData {
  id: string;
  title: string;
  questions: QuestionData[];
  createdAt: number;
  isInfinite?: boolean;
  originalPrompt?: string;
  language?: string;
}

export interface AuditFixResult {
  questions: QuestionData[];
  fixedCount: number;
  auditNotes: Array<{
    questionIndex: number;
    questionText: string;
    oldCorrectIndex: number;
    oldOption: string;
    newCorrectIndex: number;
    newOption: string;
    reason: string;
  }>;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function randomizeQuestionOptions(question: QuestionData): QuestionData {
  const originalOptions = [...(question.options || [])];
  if (originalOptions.length <= 1) return question;

  const originalCorrectIndex = typeof question.correctAnswerIndex === 'number' && question.correctAnswerIndex >= 0 && question.correctAnswerIndex < originalOptions.length
    ? question.correctAnswerIndex
    : 0;

  const indices = originalOptions.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  const shuffledOptions = indices.map(i => originalOptions[i]);
  const newCorrectIndex = indices.indexOf(originalCorrectIndex);

  const shuffledOptionsHindi = Array.isArray(question.optionsHindi) && question.optionsHindi.length === originalOptions.length
    ? indices.map(i => question.optionsHindi![i])
    : question.optionsHindi;

  const shuffledOptionsEnglish = Array.isArray(question.optionsEnglish) && question.optionsEnglish.length === originalOptions.length
    ? indices.map(i => question.optionsEnglish![i])
    : question.optionsEnglish;

  return {
    ...question,
    options: shuffledOptions,
    optionsHindi: shuffledOptionsHindi,
    optionsEnglish: shuffledOptionsEnglish,
    correctAnswerIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0
  };
}

function parseGeminiError(error: any): { message: string; code?: number } {
  const rawMessage = error?.message || String(error);
  try {
    const jsonStart = rawMessage.indexOf('{');
    if (jsonStart !== -1) {
      const errorObj = JSON.parse(rawMessage.substring(jsonStart));
      const code = errorObj?.error?.code;
      const msg = errorObj?.error?.message;
      if (code === 403) return { message: 'Permission Denied: Provided API key is invalid.', code: 403 };
      if (code === 429) return { message: 'Quota Exhausted: Please wait a moment.', code: 429 };
      if (code === 503) return { message: 'Service Unavailable: Model is overloaded.', code: 503 };
      if (msg) return { message: msg, code };
    }
  } catch (_) {}

  if (rawMessage.includes('permission') || rawMessage.includes('key not valid') || rawMessage.includes('invalid key')) {
    return { message: 'API Permission Error: Provided API key is invalid.', code: 403 };
  }
  if (rawMessage.includes('quota') || rawMessage.includes('limit')) return { message: 'API Quota reached.', code: 429 };
  if (rawMessage.includes('overloaded') || rawMessage.includes('high demand')) return { message: 'Service Overloaded.', code: 503 };
  return { message: rawMessage };
}

function getAvailableKeys(customKeys?: string[]): string[] {
  const userKeys = (customKeys || [])
    .flatMap(k => k.split(','))
    .map(k => k.replace(/["']/g, '').trim())
    .filter(Boolean);

  const envCandidates = [
    process.env.GEMINI_API_KEY,
    process.env.VITE_GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.VITE_GOOGLE_API_KEY,
    process.env.API_KEY,
    process.env.VITE_API_KEY,
    process.env.GOOGLE_GENAI_API_KEY,
    process.env.GEMINI_KEY,
    process.env.GEMINI_API_KEYS
  ];

  const envKeys = envCandidates
    .filter((k): k is string => Boolean(k))
    .flatMap(k => k.split(','))
    .map(k => k.replace(/["']/g, '').trim())
    .filter(Boolean);

  const combined = [...userKeys, ...envKeys];
  return Array.from(new Set(combined));
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: Parameters<typeof ai.models.generateContent>[0]
) {
  const modelsToTry = Array.from(new Set([PRIMARY_MODEL, ...FALLBACK_MODELS]));
  let lastErr: any = null;

  for (const model of modelsToTry) {
    try {
      return await ai.models.generateContent({
        ...params,
        model
      });
    } catch (err: any) {
      lastErr = err;
      const errMsg = String(err?.message || err);
      // Suppressed noisy fallback logs
      if (
        errMsg.includes('not found') ||
        errMsg.includes('no longer available') ||
        errMsg.includes('not supported') ||
        errMsg.includes('deprecated') ||
        errMsg.includes('404') ||
        errMsg.includes('429') ||
        errMsg.includes('quota') ||
        errMsg.includes('Quota') ||
        errMsg.includes('limit') ||
        errMsg.includes('503') ||
        errMsg.includes('overloaded') ||
        errMsg.includes('RESOURCE_EXHAUSTED') ||
        errMsg.includes('ResourceExhausted')
      ) {
        continue;
      }
      // For permission errors or fundamental bad requests, still attempt other fallback models before escalating
      continue;
    }
  }
  throw lastErr;
}

async function executeWithRetry<T>(
  operation: (ai: GoogleGenAI) => Promise<T>,
  customKeys?: string[]
): Promise<T> {
  const keys = getAvailableKeys(customKeys);
  if (keys.length === 0) {
    throw new Error('No API Key configured on server or in request. Please configure GEMINI_API_KEY in Settings.');
  }

  const MAX_RETRIES_PER_KEY = 3;
  let lastErrorMessage = '';

  for (const key of keys) {
    for (let attempt = 0; attempt < MAX_RETRIES_PER_KEY; attempt++) {
      try {
        const ai = new GoogleGenAI({
          apiKey: key,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build'
            }
          }
        });
        return await operation(ai);
      } catch (error: any) {
        const { message, code } = parseGeminiError(error);
        lastErrorMessage = message;

        if (code === 429 || code === 503) {
          if (attempt < MAX_RETRIES_PER_KEY - 1) {
            const delay = Math.pow(2, attempt) * 600 + Math.random() * 400;
            // Suppress noisy retry logs
            await sleep(delay);
            continue;
          }
        }

        // On 403 or exhausted retries, try next key
        break;
      }
    }
  }

  throw new Error(`AI generation failed: ${lastErrorMessage}. Please check API key in Settings.`);
}

function getOfflineFallbackQuestions(prompt: string, count: number = 6): QuestionData[] {
  const pLower = (prompt || '').toLowerCase();
  
  // Topic-aware offline fallback questions (Vocab, Grammar, Quant, Reasoning, History, Science, Polity, General)
  let domainBank: Array<{ qEn: string; qHi: string; optsEn: string[]; optsHi: string[]; correct: number; expEn: string; expHi: string }> = [];

  const isVocab = /vocab|vocabulary|synonym|antonym|idiom|phrase|one word|spelling|shabdawali|word power|eng vocab|english vocab/i.test(pLower);
  const isGrammar = /grammar|tense|preposition|verb|voice|narration|error/i.test(pLower);
  const isQuant = /math|quant|arithmetic|percentage|profit|ratio|algebra|geometry|speed|time|number/i.test(pLower);
  const isReasoning = /reasoning|logic|series|syllogism|coding|analogy|puzzle/i.test(pLower);

  if (isVocab) {
    domainBank = [
      {
        qEn: `What is the most appropriate SYNONYM of the word "DILIGENT"?`,
        qHi: `शब्द "DILIGENT" का सबसे उपयुक्त समानार्थी (Synonym) शब्द क्या है?`,
        optsEn: [`Hardworking / Industrious`, `Lethargic / Lazy`, `Hostile`, `Proud / Arrogant`],
        optsHi: [`मेहनती / परिश्रमी (Hardworking)`, `आलसी / सुस्त (Lazy)`, `शत्रुतापूर्ण (Hostile)`, `घमंडी (Arrogant)`],
        correct: 0,
        expEn: `**Diligent** means showing steady, earnest, and energetic effort in completing tasks. Synonyms include industrious, assiduous, and hardworking.`,
        expHi: `**Diligent** का अर्थ परिश्रमी या मेहनती होता है। इसका समानार्थी शब्द Industrious या Hardworking है।`
      },
      {
        qEn: `Select the most appropriate ANTONYM of the word "EPHEMERAL":`,
        qHi: `शब्द "EPHEMERAL" का सबसे उपयुक्त विलोम शब्द (Antonym) चुनिए:`,
        optsEn: [`Eternal / Permanent`, `Transient`, `Fleeting`, `Momentary`],
        optsHi: [`शाश्वत / स्थायी (Eternal)`, `अस्थायी (Transient)`, `क्षणिक (Fleeting)`, `क्षणभंगुर (Momentary)`],
        correct: 0,
        expEn: `**Ephemeral** refers to something that lasts for a very short duration. Its antonym is eternal, perpetual, or permanent.`,
        expHi: `**Ephemeral** का अर्थ क्षणिक या अल्पकालिक होता है। इसका विलोम Eternal (शाश्वत/स्थायी) है।`
      },
      {
        qEn: `What is the meaning of the idiom: "To break the ice"?`,
        qHi: `मुहावरे "To break the ice" का सही अर्थ क्या है?`,
        optsEn: [
          `To initiate conversation and relieve social awkwardness`,
          `To physically crush winter ice blocks`,
          `To start a heated conflict among friends`,
          `To cancel an existing agreement abruptly`
        ],
        optsHi: [
          `बातचीत शुरू कर झिझक या संकोच को समाप्त करना`,
          `बर्फ की सिल्लियों को तोड़ना`,
          `मित्रों के बीच विवाद शुरू करना`,
          `किसी समझौते को अचानक रद्द करना`
        ],
        correct: 0,
        expEn: `**To break the ice** means to do or say something that relieves tension and makes people feel comfortable in an unfamiliar setting.`,
        expHi: `**To break the ice** का अर्थ पहली बार बातचीत शुरू करके झिझक या चुप्पी को तोड़ना होता है।`
      },
      {
        qEn: `Choose the correct ONE-WORD substitution for: "A person who looks at the bright and positive side of things":`,
        qHi: `दिए गए वाक्यांश के लिए एक शब्द चुनें: "वह व्यक्ति जो हर स्थिति में आशावादी व सकारात्मक दृष्टिकोण रखता है":`,
        optsEn: [`Optimist`, `Pessimist`, `Altruist`, `Philanthropist`],
        optsHi: [`आशावादी (Optimist)`, `निराशावादी (Pessimist)`, `परोपकारी (Altruist)`, `मानव प्रेमी (Philanthropist)`],
        correct: 0,
        expEn: `An **Optimist** is a person who always expects positive results. A pessimist looks at the negative side.`,
        expHi: `सकारात्मक व उज्ज्वल पक्ष देखने वाले को **Optimist (आशावादी)** कहा जाता है।`
      },
      {
        qEn: `Select the INCORRECTLY spelled word from the following:`,
        qHi: `निम्नलिखित में से अशुद्ध वर्तनी (Incorrect spelling) वाला शब्द चुनिए:`,
        optsEn: [`Accomodation`, `Embarrassment`, `Meticulous`, `Conscientious`],
        optsHi: [`Accomodation (अशुद्ध: सही Accommodation)`, `Embarrassment`, `Meticulous`, `Conscientious`],
        correct: 0,
        expEn: `The correct spelling is **Accommodation** (double 'c' and double 'm').`,
        expHi: `शुद्ध वर्तनी **Accommodation** होती है (दो 'c' और दो 'm')।`
      },
      {
        qEn: `What is the most appropriate SYNONYM of the word "BENEVOLENT"?`,
        qHi: `शब्द "BENEVOLENT" का सबसे उपयुक्त समानार्थी शब्द (Synonym) क्या है?`,
        optsEn: [`Generous and Kind-hearted`, `Cruel and Tyrannical`, `Avaricious / Greedy`, `Insensitive`],
        optsHi: [`दयालु और उदार (Generous)`, `निर्दयी और अत्याचारी`, `लालची / लोभी`, `संवेदनहीन`],
        correct: 0,
        expEn: `**Benevolent** describes a person who is well-meaning, generous, and charitable.`,
        expHi: `**Benevolent** का अर्थ उदार, दयालु और परोपकारी होता है।`
      },
      {
        qEn: `Select the most appropriate ANTONYM of the word "CANDID":`,
        qHi: `शब्द "CANDID" का सबसे उपयुक्त विलोम शब्द (Antonym) चुनिए:`,
        optsEn: [`Deceitful / Secretive`, `Frank`, `Outspoken`, `Straightforward`],
        optsHi: [`कपटी / धूर्त / गुप्त (Deceitful)`, `स्पष्टवादी (Frank)`, `मुखर (Outspoken)`, `सीधा-सादा (Straightforward)`],
        correct: 0,
        expEn: `**Candid** means completely truthful, straightforward, and frank. Its antonym is deceptive, secretive, or guarded.`,
        expHi: `**Candid** का अर्थ निष्कपट और स्पष्टवादी होता है। इसका विलोम Deceitful (कपटी/गुप्त) है।`
      },
      {
        qEn: `What is the meaning of the idiom: "Burn the midnight oil"?`,
        qHi: `मुहावरे "Burn the midnight oil" का सही अर्थ क्या है?`,
        optsEn: [
          `To work or study late into the night with diligence`,
          `To waste kerosene or electricity unnecessarily`,
          `To suffer financial losses through carelessness`,
          `To sleep excessively during the day`
        ],
        optsHi: [
          `देर रात तक कड़ी मेहनत या पढ़ाई करना (दिन-रात एक करना)`,
          `तेल या बिजली की फिजूलखर्ची करना`,
          `लापरवाही से वित्तीय नुकसान उठाना`,
          `दिन में अत्यधिक सोना`
        ],
        correct: 0,
        expEn: `**Burn the midnight oil** refers to working, writing, or studying till late night.`,
        expHi: `**Burn the midnight oil** का अर्थ देर रात तक कठिन परिश्रम अथवा अध्ययन करना होता है।`
      },
      {
        qEn: `Choose the correct ONE-WORD substitution for: "Something that cannot be heard":`,
        qHi: `दिए गए वाक्यांश के लिए एक शब्द चुनें: "वह ध्वनि जिसे सुना न जा सके":`,
        optsEn: [`Inaudible`, `Audible`, `Invisible`, `Imperceptible`],
        optsHi: [`अश्रव्य (Inaudible)`, `श्रव्य (Audible)`, `अदृश्य (Invisible)`, `अगोचर (Imperceptible)`],
        correct: 0,
        expEn: `Sound that is impossible to hear is termed **inaudible**. Its opposite is audible.`,
        expHi: `जो ध्वनि सुनाई न दे, उसे **Inaudible (अश्रव्य)** कहते हैं।`
      },
      {
        qEn: `Select the most appropriate SYNONYM of the word "PRAGMATIC":`,
        qHi: `शब्द "PRAGMATIC" का सबसे उपयुक्त समानार्थी शब्द (Synonym) क्या है?`,
        optsEn: [`Practical and Realistic`, `Visionary and Idealistic`, `Superstitious`, `Theoretical`],
        optsHi: [`व्यावहारिक और यथार्थवादी (Practical)`, `काल्पनिक / आदर्शवादी`, `अंधविश्वासी`, `सैद्धांतिक`],
        correct: 0,
        expEn: `**Pragmatic** means solving problems in a realistic, sensible way based on practical conditions rather than theoretical ideas.`,
        expHi: `**Pragmatic** का अर्थ व्यावहारिक या यथार्थवादी दृष्टिकोण रखना होता है।`
      },
      {
        qEn: `Select the most appropriate ANTONYM of the word "METICULOUS":`,
        qHi: `शब्द "METICULOUS" का सबसे उपयुक्त विलोम शब्द (Antonym) चुनिए:`,
        optsEn: [`Careless / Sloppy`, `Thorough / Precise`, `Painstaking`, `Fastidious`],
        optsHi: [`लापरवाह / असावधान (Careless)`, `सटीक व गहन (Precise)`, `श्रमसाध्य (Painstaking)`, `अतिसावधान (Fastidious)`],
        correct: 0,
        expEn: `**Meticulous** means showing extreme attention to details. Its opposite is careless or negligent.`,
        expHi: `**Meticulous** का अर्थ अत्यंत सूक्ष्म व सावधान होना होता है। इसका विलोम Careless (लापरवाह) है।`
      },
      {
        qEn: `What is the meaning of the idiom: "Bite the bullet"?`,
        qHi: `मुहावरे "Bite the bullet" का सही अर्थ क्या है?`,
        optsEn: [
          `To face a difficult, inevitable situation with courage`,
          `To attack someone with firearms`,
          `To show cowardice under pressure`,
          `To waste time on trivial arguments`
        ],
        optsHi: [
          `कठिन या अप्रिय परिस्थिति का साहसपूर्वक सामना करना`,
          `किसी पर गोली चलाना`,
          `दबाव में कायरता दिखाना`,
          `व्यर्थ के विवादों में समय नष्ट करना`
        ],
        correct: 0,
        expEn: `**Bite the bullet** means to endure an unavoidable painful or difficult situation with determination.`,
        expHi: `**Bite the bullet** का अर्थ किसी अपरिहार्य कठिन परिस्थिति को हिम्मत से स्वीकार करना होता है।`
      }
    ];
  } else if (isGrammar) {
    domainBank = [
      {
        qEn: `Identify the correct preposition: "He is senior _____ me in service."`,
        qHi: `रिक्त स्थान के लिए सही Preposition चुनिए: "He is senior _____ me in service."`,
        optsEn: [`to`, `than`, `from`, `over`],
        optsHi: [`to`, `than`, `from`, `over`],
        correct: 0,
        expEn: `Adjectives ending in '-ior' (senior, junior, prior, superior, inferior) are always followed by the preposition **to**, not 'than'.`,
        expHi: `Senior, Junior, Superior, Inferior जैसे शब्दों के बाद Preposition 'to' आता है, 'than' नहीं।`
      },
      {
        qEn: `Choose the grammatically correct sentence:`,
        qHi: `व्याकरण की दृष्टि से शुद्ध वाक्य चुनिए:`,
        optsEn: [
          `Neither of the two candidates is qualified for the post.`,
          `Neither of the two candidates are qualified for the post.`,
          `Neither of the two candidates have qualified for the post.`,
          `Neither candidate were qualified for the post.`
        ],
        optsHi: [
          `Neither of the two candidates is qualified for the post.`,
          `Neither of the two candidates are qualified for the post.`,
          `Neither of the two candidates have qualified for the post.`,
          `Neither candidate were qualified for the post.`
        ],
        correct: 0,
        expEn: `'Neither of' takes a singular verb ('is'), because it refers to not one and not the other individually.`,
        expHi: `'Neither of' के साथ हमेशा Singular Verb (is/was) का प्रयोग किया जाता है।`
      },
      {
        qEn: `Fill in the blank with the correct tense: "If he _____ hard, he will crack the examination."`,
        qHi: `सही काल (Tense) से रिक्त स्थान भरिए: "If he _____ hard, he will crack the examination."`,
        optsEn: [`works`, `worked`, `will work`, `would work`],
        optsHi: [`works`, `worked`, `will work`, `would work`],
        correct: 0,
        expEn: `In First Conditional sentences: If + Simple Present (works), Subject + will + Base Verb (will crack).`,
        expHi: `First Conditional वाक्य में If क्लॉज में Simple Present Tense (works) आता है।`
      },
      {
        qEn: `Spot the error: "One of the student (A) / was absent (B) / from the lecture (C) / No error (D)"`,
        qHi: `त्रुटि पहचानिए: "One of the student (A) / was absent (B) / from the lecture (C) / No error (D)"`,
        optsEn: [`Part A (should be 'students')`, `Part B`, `Part C`, `Part D (No error)`],
        optsHi: [`Part A (student की जगह students होना चाहिए)`, `Part B`, `Part C`, `Part D`],
        correct: 0,
        expEn: `'One of the' is always followed by a PLURAL noun (students) and a SINGULAR verb (was).`,
        expHi: `'One of the' के बाद हमेशा Plural Noun (students) आता है।`
      }
    ];
  } else if (isQuant) {
    domainBank = [
      {
        qEn: `If the price of sugar increases by 25%, by what percentage must consumption be reduced to keep expenditure constant?`,
        qHi: `यदि चीनी के मूल्य में 25% की वृद्धि होती है, तो खर्च समान रखने के लिए खपत में कितने प्रतिशत की कमी करनी होगी?`,
        optsEn: [`20%`, `25%`, `16.67%`, `15%`],
        optsHi: [`20%`, `25%`, `16.67%`, `15%`],
        correct: 0,
        expEn: `Reduction = [r / (100 + r)] × 100 = [25 / 125] × 100 = 20%.`,
        expHi: `खपत में कमी = [R / (100 + R)] × 100 = [25 / 125] × 100 = 20%.`
      },
      {
        qEn: `A train traveling at 72 km/h crosses a 200 m long platform in 25 seconds. What is the length of the train?`,
        qHi: `72 किमी/घंटा की गति से चल रही एक ट्रेन 200 मीटर लंबे प्लेटफॉर्म को 25 सेकंड में पार करती है। ट्रेन की लंबाई क्या है?`,
        optsEn: [`300 m`, `250 m`, `200 m`, `350 m`],
        optsHi: [`300 मीटर`, `250 मीटर`, `200 मीटर`, `350 मीटर`],
        correct: 0,
        expEn: `Speed = 72 × (5/18) = 20 m/s. Total distance = Speed × Time = 20 × 25 = 500 m. Train length = 500 - 200 = 300 m.`,
        expHi: `गति = 72 × 5/18 = 20 मी/से। कुल दूरी = 20 × 25 = 500 मीटर। ट्रेन की लंबाई = 500 - 200 = 300 मीटर।`
      },
      {
        qEn: `If A : B = 3 : 4 and B : C = 8 : 9, what is the ratio A : C?`,
        qHi: `यदि A : B = 3 : 4 तथा B : C = 8 : 9 है, तो A : C का अनुपात क्या होगा?`,
        optsEn: [`2 : 3`, `3 : 2`, `1 : 2`, `4 : 3`],
        optsHi: [`2 : 3`, `3 : 2`, `1 : 2`, `4 : 3`],
        correct: 0,
        expEn: `A / C = (A / B) × (B / C) = (3 / 4) × (8 / 9) = 2 / 3, so A : C = 2 : 3.`,
        expHi: `A / C = (3/4) × (8/9) = 24/36 = 2/3 यानी 2 : 3।`
      }
    ];
  } else if (isReasoning) {
    domainBank = [
      {
        qEn: `Find the next number in the series: 3, 7, 15, 31, 63, ?`,
        qHi: `श्रृंखला में अगली संख्या ज्ञात कीजिए: 3, 7, 15, 31, 63, ?`,
        optsEn: [`127`, `126`, `124`, `129`],
        optsHi: [`127`, `126`, `124`, `129`],
        correct: 0,
        expEn: `Pattern: (3×2)+1=7, (7×2)+1=15, (15×2)+1=31, (31×2)+1=63, (63×2)+1=127.`,
        expHi: `पैटर्न: (संख्या × 2) + 1. अतः (63 × 2) + 1 = 127.`
      },
      {
        qEn: `In a certain code, TEACHER is written as VGCEJGT. How will CHILDREN be written in that code?`,
        qHi: `एक कूट भाषा में TEACHER को VGCEJGT लिखा जाता है। उसी भाषा में CHILDREN को कैसे लिखा जाएगा?`,
        optsEn: [`EJKNFTGP`, `EJKNFUHO`, `EJLNFTGP`, `DIKMGTEP`],
        optsHi: [`EJKNFTGP`, `EJKNFUHO`, `EJLNFTGP`, `DIKMGTEP`],
        correct: 0,
        expEn: `Each letter is shifted forward by +2 positions in alphabetical order: C(+2)->E, H(+2)->J, I(+2)->K, L(+2)->N, D(+2)->F, R(+2)->T, E(+2)->G, N(+2)->P = EJKNFTGP.`,
        expHi: `प्रत्येक वर्ण में +2 का विस्थापन हो रहा है: C->E, H->J, I->K, L->N, D->F, R->T, E->G, N->P.`
      }
    ];
  } else if (pLower.includes('history') || pLower.includes('इतिहास') || pLower.includes('mughal') || pLower.includes('gupta') || pLower.includes('maurya') || pLower.includes('1857')) {
    domainBank = [
      {
        qEn: `Which Indus Valley Civilization site is renowned for possessing a massive tidal dockyard?`,
        qHi: `सिंधु घाटी सभ्यता का कौन सा स्थल विशाल गोदीबाड़ा (डॉकयार्ड) के लिए प्रसिद्ध है?`,
        optsEn: [`Lothal`, `Harappa`, `Mohenjo-daro`, `Kalibangan`],
        optsHi: [`लोथल (Lothal)`, `हड़प्पा (Harappa)`, `मोहनजोदड़ो (Mohenjo-daro)`, `कालीबंगन (Kalibangan)`],
        correct: 0,
        expEn: `Lothal in Gujarat served as a prominent port town of the Harappan civilization featuring an engineered tidal dockyard.`,
        expHi: `गुजरात का लोथल स्थल सिंधु सभ्यता का प्रमुख बंदरगाह था जहाँ विशाल गोदीबाड़ा मिला है।`
      },
      {
        qEn: `Who founded the Maurya Empire after overthrowing the Nanda dynasty in 322 BCE?`,
        qHi: `322 ईसा पूर्व में नंद वंश को समाप्त कर मौर्य साम्राज्य की स्थापना किसने की थी?`,
        optsEn: [`Chandragupta Maurya`, `Ashoka the Great`, `Bindusara`, `Pushyamitra Shunga`],
        optsHi: [`चंद्रगुप्त मौर्य`, `सम्राट अशोक`, `बिन्दुसार`, `पुष्यमित्र शुंग`],
        correct: 0,
        expEn: `Chandragupta Maurya, guided by his mentor Chanakya (Kautilya), established the Maurya Empire.`,
        expHi: `चाणक्य की सहायता से चंद्रगुप्त मौर्य ने नंद वंश के धनानंद को पराजित कर मौर्य साम्राज्य स्थापित किया था।`
      }
    ];
  } else if (pLower.includes('physics') || pLower.includes('chemistry') || pLower.includes('biology') || pLower.includes('science') || pLower.includes('विज्ञान')) {
    domainBank = [
      {
        qEn: `Which cellular organelle is universally termed the "Powerhouse of the Cell"?`,
        qHi: `कोशिका का "पावरहाउस (ऊर्जा गृह)" किस कोशिकांग को कहा जाता है?`,
        optsEn: [`Mitochondria`, `Ribosome`, `Golgi Apparatus`, `Lysosome`],
        optsHi: [`माइटोकॉन्ड्रिया (Mitochondria)`, `राइबोसोम (Ribosome)`, `गॉल्जी काय`, `लाइसोसोम`],
        correct: 0,
        expEn: `Mitochondria generate ATP (adenosine triphosphate) through cellular respiration, providing cellular energy.`,
        expHi: `माइटोकॉन्ड्रिया कोशिकीय श्वसन द्वारा ATP के रूप में ऊर्जा उत्पन्न करता है, इसलिए इसे पावरहाउस कहते हैं।`
      },
      {
        qEn: `What is the acceleration due to gravity (g) at standard sea level on Earth?`,
        qHi: `पृथ्वी की सतह पर समुद्र तल पर मानक गुरुत्वीय त्वरण (g) का मान कितना होता है?`,
        optsEn: [`9.8 m/s²`, `8.9 m/s²`, `10.8 m/s²`, `6.67 m/s²`],
        optsHi: [`9.8 मी/से²`, `8.9 मी/से²`, `10.8 मी/से²`, `6.67 मी/से²`],
        correct: 0,
        expEn: `Standard gravity on Earth is approximately 9.80665 m/s² (commonly taken as 9.8 m/s²).`,
        expHi: `पृथ्वी की सतह पर मानक गुरुत्वीय त्वरण 9.8 मी/से² होता है।`
      }
    ];
  } else if (pLower.includes('polity') || pLower.includes('constitution') || pLower.includes('संविधान') || pLower.includes('article')) {
    domainBank = [
      {
        qEn: `Which Article of the Indian Constitution guarantees the "Right to Protection of Life and Personal Liberty"?`,
        qHi: `भारतीय संविधान का कौन सा अनुच्छेद "प्राण एवं दैहिक स्वतंत्रता का अधिकार" प्रदान करता है?`,
        optsEn: [`Article 21`, `Article 19`, `Article 14`, `Article 32`],
        optsHi: [`अनुच्छेद 21`, `अनुच्छेद 19`, `अनुच्छेद 14`, `अनुच्छेद 32`],
        correct: 0,
        expEn: `Article 21 guarantees that no person shall be deprived of life or personal liberty except according to procedure established by law.`,
        expHi: `अनुच्छेद 21 जीवन और व्यक्तिगत स्वतंत्रता का मौलिक अधिकार प्रदान करता है।`
      },
      {
        qEn: `Who acts as the ex-officio Chairman of the Rajya Sabha in India?`,
        qHi: `भारत में राज्य सभा का पदेन सभापति (Ex-officio Chairman) कौन होता है?`,
        optsEn: [`The Vice-President of India`, `The President of India`, `The Prime Minister`, `The Speaker of Lok Sabha`],
        optsHi: [`भारत का उपराष्ट्रपति`, `भारत का राष्ट्रपति`, `प्रधानमंत्री`, `लोकसभा अध्यक्ष`],
        correct: 0,
        expEn: `Under Article 64, the Vice-President of India is the ex-officio Chairman of the Council of States (Rajya Sabha).`,
        expHi: `अनुच्छेद 64 के अनुसार भारत का उपराष्ट्रपति राज्य सभा का पदेन सभापति होता है।`
      }
    ];
  }

  // Universal fallback: 10 distinct, non-repetitive conceptual questions without Q1/Q2 numbering
  if (domainBank.length === 0) {
    domainBank = [
      {
        qEn: `What is the fundamental conceptual objective when examining "${prompt}"?`,
        qHi: `"${prompt}" के अध्ययन में मुख्य वैचारिक उद्देश्य क्या है?`,
        optsEn: [
          `To master foundational definitions, core principles, and verified facts`,
          `To encourage ambiguous and unverified assumptions`,
          `To eliminate structured analytical frameworks`,
          `To focus solely on outdated anecdotal impressions`
        ],
        optsHi: [
          `मूलभूत परिभाषाओं, सिद्धांतों और प्रमाणित तथ्यों पर पकड़ बनाना`,
          `अस्पष्ट और अप्रमाणित धारणाओं को बढ़ावा देना`,
          `संरचित विश्लेषणात्मक ढांचे को समाप्त करना`,
          `केवल पुरानी अप्रमाणित बातों पर ध्यान देना`
        ],
        correct: 0,
        expEn: `Mastery of ${prompt} begins with foundational conceptual principles and systematic examination analysis.`,
        expHi: `"${prompt}" की ठोस तैयारी के लिए मूल अवधारणाओं और प्रमाणित सिद्धांतों का अध्ययन आवश्यक है।`
      },
      {
        qEn: `Which standard analytical method provides the most reliable evaluation of "${prompt}"?`,
        qHi: `"${prompt}" के सटीक मूल्यांकन हेतु कौन सी मानक पद्धति सबसे उपयुक्त है?`,
        optsEn: [
          `Objective milestone testing and systematic structured assessment`,
          `Arbitrary subjective guessing without criteria`,
          `Omitting periodic review and performance tracking`,
          `Relying on uncontrolled anecdotal observations`
        ],
        optsHi: [
          `उद्देश्यपूर्ण मील का पत्थर परीक्षण और व्यवस्थित संरचित मूल्यांकन`,
          `बिना किसी मानक के मनमाना अनुमान लगाना`,
          `आवधिक समीक्षा और प्रगति विश्लेषण से बचना`,
          `अनियंत्रित अनौपचारिक टिप्पणियों पर निर्भर रहना`
        ],
        correct: 0,
        expEn: `Systematic structured assessments ensure measurable, repeatable, and verifiable progress in ${prompt}.`,
        expHi: `व्यवस्थित संरचित परीक्षण से "${prompt}" में स्पष्ट और मापने योग्य प्रगति सुनिश्चित होती है।`
      },
      {
        qEn: `In professional or competitive applications of "${prompt}", which factor is paramount for success?`,
        qHi: `"${prompt}" के प्रतियोगी व व्यावहारिक अनुप्रयोग में सफलता के लिए कौन सा कारक सर्वाधिक महत्वपूर्ण है?`,
        optsEn: [
          `Consistent problem-solving and rigorous syllabus-aligned practice`,
          `Superficial memorization without conceptual clarity`,
          `Ignoring standard error patterns and recurring pitfalls`,
          `Infrequent and unstructured revision cycles`
        ],
        optsHi: [
          `निरंतर अभ्यास, संकल्पना की स्पष्टता और पाठ्यक्रम-आधारित तैयारी`,
          `बिना समझे केवल रट लेना`,
          `बार-बार होने वाली त्रुटियों और कमियों को नजरअंदाज करना`,
          `अनियमित और असंगठित दोहराव`
        ],
        correct: 0,
        expEn: `Consistent problem-solving paired with deep conceptual clarity drives superior performance in ${prompt}.`,
        expHi: `निरंतर समस्या-समाधान और स्पष्ट अवधारणाएं "${prompt}" में उत्कृष्टता दिलाती हैं।`
      },
      {
        qEn: `When resolving complex challenges related to "${prompt}", what is the recommended diagnostic approach?`,
        qHi: `"${prompt}" से जुड़ी जटिल चुनौतियों का समाधान करते समय अनुशंसित दृष्टिकोण क्या है?`,
        optsEn: [
          `Break down the problem into fundamental components and verify each rule`,
          `Make hasty intuitive decisions without verifying the premise`,
          `Disregard standard terminology and established benchmarks`,
          `Apply unrelated formulas randomly`
        ],
        optsHi: [
          `समस्या को मूल घटकों में विभाजित कर प्रत्येक नियम की पुष्टि करना`,
          `बिना सत्यापन जल्दबाजी में निर्णय लेना`,
          `मानक शब्दावली और स्थापित बेंचमार्क की अनदेखी करना`,
          `बिना संबंध के यादृच्छिक सूत्र लगाना`
        ],
        correct: 0,
        expEn: `Component-level decomposition ensures every variable in ${prompt} is evaluated systematically.`,
        expHi: `समस्या को छोटे भागों में बांटकर नियमवार हल करने से "${prompt}" में सटीक परिणाम प्राप्त होते हैं।`
      },
      {
        qEn: `What distinguishes high-yield examination preparation in "${prompt}" from generic study?`,
        qHi: `"${prompt}" में परीक्षा-केंद्रित उच्च-प्राथमिकता तैयारी को सामान्य अध्ययन से क्या अलग करता है?`,
        optsEn: [
          `Targeting recurring high-frequency patterns and trap avoidance`,
          `Reading without practicing any application or questions`,
          `Avoiding timed mock evaluations entirely`,
          `Focusing exclusively on non-tested trivia`
        ],
        optsHi: [
          `बार-बार पूछे जाने वाले प्रमुख पैटर्न और संभावित भ्रमों (Traps) पर महारत हासिल करना`,
          `बिना किसी प्रश्न अभ्यास के केवल पाठ पढ़ना`,
          `समयबद्ध मॉक टेस्ट से पूरी तरह बचना`,
          `केवल अप्रासंगिक गैर-पाठ्यक्रम बातों पर ध्यान देना`
        ],
        correct: 0,
        expEn: `High-yield preparation focuses directly on patterns that recurrently produce distinctions and competitive advantages in ${prompt}.`,
        expHi: `परीक्षा-केंद्रित तैयारी में उच्च-प्राथमिकता वाले मुख्य विषयों और भ्रम पैदा करने वाले विकल्पों पर विशेष ध्यान दिया जाता है।`
      }
    ];
  }

  const questions: QuestionData[] = [];
  const totalAvailable = domainBank.length;
  for (let i = 0; i < count; i++) {
    const item = domainBank[i % totalAvailable];
    questions.push({
      id: crypto.randomUUID(),
      question: item.qEn,
      options: [...item.optsEn],
      correctAnswerIndex: item.correct,
      explanation: `**🎯 Core Concept:** ${item.expEn}\n\n**✅ Why Correct:** Option ${String.fromCharCode(65 + item.correct)} directly aligns with syllabus standards for ${prompt}.\n\n**📌 Exam Tip:** Consistently review foundational definitions and core rules.`,
      questionHindi: item.qHi,
      optionsHindi: [...item.optsHi],
      explanationHindi: `**🎯 मुख्य अवधारणा:** ${item.expHi}\n\n**✅ सही उत्तर क्यों है:** विकल्प ${String.fromCharCode(65 + item.correct)} सीधे परीक्षा पाठ्यक्रम और सही नियमों के अनुरूप है।\n\n**📌 परीक्षा उपयोगी टिप्स:** "${prompt}" के मुख्य तथ्यों और नियमों का नियमित अभ्यास करें।`,
      questionEnglish: item.qEn,
      optionsEnglish: [...item.optsEn],
      explanationEnglish: item.expEn
    });
  }
  return questions.map(randomizeQuestionOptions);
}

function getOfflineFallbackExplanation(question: QuestionData, userSelectedOption?: number | null): string {
  const correctOpt = question.options[question.correctAnswerIndex] || 'Option ' + String.fromCharCode(65 + question.correctAnswerIndex);
  const selectedText = (userSelectedOption !== null && userSelectedOption !== undefined && question.options[userSelectedOption])
    ? question.options[userSelectedOption]
    : 'None / Skipped';

  return `**🎯 Verified Correct Answer:** Option ${String.fromCharCode(65 + question.correctAnswerIndex)}: "${correctOpt}"

**💡 Core Concept & Explanation:**
${question.explanation || 'This question evaluates the primary conceptual framework and key principles associated with the topic.'}

${userSelectedOption !== null && userSelectedOption !== undefined && userSelectedOption !== question.correctAnswerIndex ? `**⚠️ Mistake Analysis:**\nYour selection (${selectedText}) is incorrect because it misinterprets the primary condition or distractor pattern in this question.` : ''}

**📌 Exam Tip:** Always read all four choices carefully to spot subtle distractors before finalizing your answer.

**⚡ Quick Concept Check:** Can you recall the fundamental definition underlying this topic?`;
}

/**
 * Generates an instant pedagogical explanation.
 */
export async function generateServerDeepExplanation(
  question: QuestionData,
  userSelectedOption?: number | null,
  language: string = 'Hindi & English',
  customKeys?: string[]
): Promise<string> {
  const optionsText = question.options
    .map((opt, idx) => `${String.fromCharCode(65 + idx)}) ${opt}${idx === question.correctAnswerIndex ? ' (MARKED CORRECT)' : ''}`)
    .join('\n');

  const selectedText = (userSelectedOption !== null && userSelectedOption !== undefined && question.options[userSelectedOption])
    ? `${String.fromCharCode(65 + userSelectedOption)}) ${question.options[userSelectedOption]}`
    : 'None / Skipped';

  try {
    return await executeWithRetry(async (ai) => {
      const response = await generateWithFallback(ai, {
        model: PRIMARY_MODEL,
        contents: `You are an elite competitive exam instructor and subject matter expert. Provide an instant, crisp, and crystal-clear AI explanation for the following multiple choice question in ${language}.

QUESTION:
"${question.question}"

OPTIONS:
${optionsText}

MARKED CORRECT ANSWER:
Option ${String.fromCharCode(65 + question.correctAnswerIndex)}: "${question.options[question.correctAnswerIndex]}"

STUDENT'S SELECTION:
${selectedText}

EXISTING EXPLANATION (IF ANY):
"${question.explanation || 'None provided'}"

FORMATTING REQUIREMENTS:
1. Verify if the marked answer is 100% factually correct. If it was wrongly marked, explicitly state the correct answer and reason.
2. Structure the explanation with neat Markdown headings, bullet points, and bold keywords:
- **🎯 Sahi Uttar (Correct Answer):** State the correct option clearly.
- **💡 Core Concept & Explanation (विस्तृत व्याख्या):** Explain why this answer is correct in simple, high-impact language.
- **🚫 Option Breakdown (अन्य विकल्प क्यों गलत हैं):** Briefly point out why other options are distractors/incorrect.
${userSelectedOption !== null && userSelectedOption !== undefined && userSelectedOption !== question.correctAnswerIndex ? `- **⚠️ Mistake Analysis:** Why student's pick (${selectedText}) was wrong and how to avoid this confusion.` : ''}
- **📌 Memory Trick / Exam Tip (याद रखने की ट्रिक):** A handy shortcut, formula, mnemonic, or high-yield exam point.
- **⚡ Quick Concept Check:** One quick 1-line follow-up quiz question.

Keep tone positive, encouraging, and focused on deep understanding.`,
      });

      return response.text || getOfflineFallbackExplanation(question, userSelectedOption);
    }, customKeys);
  } catch (err) {
    console.warn('[AI Backend] Explanation API limit/quota exceeded or key error. Using resilient offline explanation fallback.');
    return getOfflineFallbackExplanation(question, userSelectedOption);
  }
}

/**
 * Audits and fixes quiz questions.
 */
export async function auditAndFixServerQuizQuestions(
  questions: QuestionData[],
  language: string = 'Hindi/English',
  customKeys?: string[]
): Promise<AuditFixResult> {
  if (!questions || questions.length === 0) {
    return { questions: [], fixedCount: 0, auditNotes: [] };
  }

  const BATCH_SIZE = 8;
  const fixedQuestions: QuestionData[] = [];
  const auditNotes: AuditFixResult['auditNotes'] = [];

  for (let i = 0; i < questions.length; i += BATCH_SIZE) {
    const batch = questions.slice(i, i + BATCH_SIZE);
    const questionsPayload = batch.map((q, idx) => ({
      index: i + idx,
      id: q.id,
      question: q.question,
      options: q.options,
      currentCorrectIndex: q.correctAnswerIndex,
      currentCorrectOption: q.options[q.correctAnswerIndex] || '',
      currentExplanation: q.explanation || ''
    }));

    try {
      const auditResponse = await executeWithRetry(async (ai) => {
        const response = await generateWithFallback(ai, {
          model: PRIMARY_MODEL,
          contents: `You are an expert exam auditor and academic proofreader.
Your task is to AUDIT and VERIFY the answer keys of the following multiple choice questions.

Audit Rules:
1. Carefully analyze each question and its 4 options.
2. Verify if "currentCorrectIndex" points to the factually correct option.
3. If "currentCorrectIndex" is WRONG, identify the actual correct option index (0 to 3) and provide a concise reason for why it was changed.
4. If "currentCorrectIndex" is ALREADY CORRECT, keep it and provide a verified, high quality structured explanation.
5. If the explanation is empty or weak, write a clear structured explanation in ${language}.

QUESTIONS TO AUDIT:
${JSON.stringify(questionsPayload, null, 2)}

Return strict JSON adhering to the schema.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                auditedQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      index: { type: Type.INTEGER },
                      id: { type: Type.STRING },
                      isCorrectKeyValid: { type: Type.BOOLEAN },
                      correctedAnswerIndex: { type: Type.INTEGER },
                      explanation: { type: Type.STRING },
                      auditReason: { type: Type.STRING }
                    },
                    required: ['index', 'isCorrectKeyValid', 'correctedAnswerIndex', 'explanation']
                  }
                }
              },
              required: ['auditedQuestions']
            }
          }
        });

        return JSON.parse(response.text || '{}');
      }, customKeys);

      const auditedList = auditResponse.auditedQuestions || [];

      batch.forEach((origQ, bIdx) => {
        const globalIdx = i + bIdx;
        const auditInfo = auditedList.find((a: any) => a.index === globalIdx || a.id === origQ.id);

        if (auditInfo) {
          const newIdx = (typeof auditInfo.correctedAnswerIndex === 'number' && auditInfo.correctedAnswerIndex >= 0 && auditInfo.correctedAnswerIndex < origQ.options.length)
            ? auditInfo.correctedAnswerIndex
            : origQ.correctAnswerIndex;

          const wasChanged = newIdx !== origQ.correctAnswerIndex;

          if (wasChanged) {
            auditNotes.push({
              questionIndex: globalIdx + 1,
              questionText: origQ.question,
              oldCorrectIndex: origQ.correctAnswerIndex,
              oldOption: origQ.options[origQ.correctAnswerIndex] || `Option ${origQ.correctAnswerIndex}`,
              newCorrectIndex: newIdx,
              newOption: origQ.options[newIdx] || `Option ${newIdx}`,
              reason: auditInfo.auditReason || 'AI fact-check verified that this option is the correct answer.'
            });
          }

          fixedQuestions.push({
            ...origQ,
            correctAnswerIndex: newIdx,
            explanation: auditInfo.explanation || origQ.explanation
          });
        } else {
          fixedQuestions.push(origQ);
        }
      });
    } catch (err) {
      console.warn(`[AI Backend] Audit batch failed at index ${i}:`, err);
      batch.forEach(q => fixedQuestions.push(q));
    }
  }

  return {
    questions: fixedQuestions,
    fixedCount: auditNotes.length,
    auditNotes
  };
}

/**
 * Generates batch questions with specialized domain expertise and non-repetition.
 */
export async function generateServerBatchQuestions(
  prompt: string,
  history: string[],
  count: number = 6,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium',
  customKeys?: string[]
): Promise<QuestionData[]> {
  const pLower = (prompt || '').toLowerCase();
  const hasHindiChars = /[\u0900-\u097F]/.test(prompt);
  const isHindiMode = /hindi|हिंदी|हिन्दी/i.test(language) || /in hindi|हिंदी में|हिन्दी में/i.test(prompt) || hasHindiChars;
  const isBilingualMode = /bilingual|द्विभाषी|both|mixed|hinglish/i.test(language);

  const isVocab = /vocab|vocabulary|synonym|antonym|idiom|phrase|one word|spelling|shabdawali|word power|eng vocab|english vocab/i.test(pLower);
  const isGrammar = /grammar|tense|preposition|verb|voice|narration|error/i.test(pLower);
  const isQuant = /math|quant|arithmetic|percentage|profit|ratio|algebra|geometry|speed|time|number/i.test(pLower);
  const isReasoning = /reasoning|logic|series|syllogism|coding|analogy|puzzle/i.test(pLower);

  let specializedRules = '';
  if (isVocab) {
    specializedRules = `
CRITICAL VOCABULARY EXAMINATION SPECIFICATION:
The user explicitly requested English Vocabulary ("${prompt}").
You MUST create authentic competitive exam vocabulary questions (like SSC CGL Tier 1/2, Bank PO, NDA, CDS, CAT):
- NEVER generate generic meta questions about how to learn words.
- ALWAYS test real, high-yield English words across distinct question categories in this batch:
  1. SYNONYMS (समानार्थी शब्द): "What is the most appropriate SYNONYM of the word '[TARGET_WORD]'?"
  2. ANTONYMS (विलोम शब्द): "Select the most appropriate ANTONYM of the word '[TARGET_WORD]'?"
  3. IDIOMS & PHRASES (मुहावरे): "What is the correct meaning of the idiom: '[IDIOM_PHRASE]'?"
  4. ONE-WORD SUBSTITUTION: "Select the correct one-word substitution for: '[DEFINITION]'?"
  5. SPELLING RECOGNITION: "Select the INCORRECTLY spelled word / correctly spelled word among the options."
- DIVERSIFY: Test completely different target words for each question (e.g. Diligent, Ephemeral, Pragmatic, Candid, Benevolent, Lethargic, Meticulous, Ostentatious, Resilient, Ambiguous, etc.).
- ALWAYS provide 'questionHindi' with clear Hindi translation of the question and the target word.
- In 'optionsHindi', provide the Hindi meanings of all 4 options so Hindi medium students can learn the vocabulary effectively.
- In 'explanationHindi', explain the Hindi meaning and give a practical example in Hindi.`;
  } else if (isGrammar) {
    specializedRules = `
CRITICAL ENGLISH GRAMMAR EXAMINATION SPECIFICATION:
- Create authentic questions testing: Spotting the Error in sentence parts, Fill in the blanks with Prepositions/Tenses, Subject-Verb Agreement, Direct-Indirect Speech, or Active-Passive voice.
- Ensure all questions test distinct rules and provide Hindi explanations in 'explanationHindi'.`;
  } else if (isQuant) {
    specializedRules = `
CRITICAL QUANTITATIVE APTITUDE SPECIFICATION:
- Formulate real mathematical word problems with practical numbers, clear formulas, and step-by-step mathematical solutions in the explanation.`;
  } else if (isReasoning) {
    specializedRules = `
CRITICAL LOGICAL REASONING SPECIFICATION:
- Formulate real logical puzzles, number/letter series, analogies, syllogisms, or coding-decoding questions.`;
  }

  const difficultyPrompt =
    difficulty === 'easy' ? 'DIFFICULTY: EASY (Direct factual recall, basic terminology, standard definitions, clear unambiguous options).' :
    difficulty === 'hard' ? 'DIFFICULTY: HARD (Advanced competitive level e.g. UPSC/GATE/JEE/SSC Tier-2. Multi-step reasoning, analytical edge cases, deep conceptual synthesis).' :
    'DIFFICULTY: MEDIUM (Standard competitive exam level e.g. SSC CGL/CHSL, RRB NTPC, State PSC, Banking. Core conceptual understanding and moderate application).';

  const historyList = history && history.length > 0 ? history.slice(-150) : [];
  const historyPrompt = historyList.length > 0
    ? `CRITICAL UNIQUE RULE: You MUST NOT repeat any of the following previously asked questions or concepts:\n${historyList.map(h => `- ${h}`).join('\n')}`
    : '';

  const languageDirective = isHindiMode && !isBilingualMode
    ? `CRITICAL LANGUAGE MANDATE: THE USER REQUESTED HINDI.
The primary 'question', 'options', and 'explanation' MUST BE IN PURE, AUTHENTIC HINDI (देवनागरी लिपि में).
DO NOT answer in English. Use proper Hindi terminology (e.g., 'सिंधु घाटी सभ्यता', 'मौलिक अधिकार', 'गति के नियम').
In addition, provide 'questionEnglish', 'optionsEnglish', and 'explanationEnglish' fields for bilingual reference.`
    : isBilingualMode
    ? `CRITICAL LANGUAGE MANDATE: BILINGUAL MODE (HINDI + ENGLISH).
Students will take this quiz and switch between English and Hindi in real time.
You MUST provide BOTH:
- 'questionEnglish', 'optionsEnglish' (4 items), 'explanationEnglish' in clear academic English.
- 'questionHindi', 'optionsHindi' (4 items), 'explanationHindi' in authentic Devanagari Hindi.
- The primary 'question' should be clear and accessible (you may format it with English and [हिंदी] Devanagari).`
    : `LANGUAGE: Primary language is ${language}. Also provide 'questionHindi', 'optionsHindi', 'explanationHindi' in Devanagari Hindi alongside 'questionEnglish', 'optionsEnglish', 'explanationEnglish' so students can switch languages seamlessly.`;

  const entropySeed = `${Date.now()}-${Math.floor(Math.random() * 1000000)}`;

  try {
    const data = await executeWithRetry(async (ai) => {
      const response = await generateWithFallback(ai, {
        model: PRIMARY_MODEL,
        contents: `You are an elite competitive examination paper setter (UPSC, SSC CGL/CHSL, Railway RRB, Banking IBPS, State PSC, CBSE, Defence).

PRIMARY TOPIC DIRECTIVE:
Generate exactly ${count} highly relevant, authentic, syllabus-accurate multiple choice questions strictly on the topic: "${prompt}".

STRICT RELEVANCE & DIVERSITY RULES:
1. Every question MUST be 100% focused on "${prompt}". NO generic questions, NO filler templates.
2. ${specializedRules}
3. Each question must test a different facet or concept. NEVER repeat the same word, formula, or question structure.
4. Each question must have EXACTLY 4 plausible options, with only ONE unambiguously correct answer.
5. ${difficultyPrompt}
6. ${historyPrompt}
7. ${languageDirective}
8. Session Entropy Seed: ${entropySeed} (Produce fresh, non-duplicate questions).

STRUCTURED EXPLANATION REQUIREMENTS:
Explanations must be systematic, concise, and structured with clean markdown:
- **🎯 Core Concept:** [Direct concept definition]
- **✅ Why Correct:** [Step-by-step reason why the correct option is right]
- **🚫 Distractor Analysis:** [Why key traps or common misconceptions are wrong]
- **📌 Exam Tip:** [High-yield memory point or shortcut]

Return strict JSON adhering to the schema.`,
        config: {
          temperature: 0.75,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      minItems: 4,
                      maxItems: 4
                    },
                    correctAnswerIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                    questionHindi: { type: Type.STRING },
                    optionsHindi: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      minItems: 4,
                      maxItems: 4
                    },
                    explanationHindi: { type: Type.STRING },
                    questionEnglish: { type: Type.STRING },
                    optionsEnglish: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      minItems: 4,
                      maxItems: 4
                    },
                    explanationEnglish: { type: Type.STRING }
                  },
                  required: ['question', 'options', 'correctAnswerIndex', 'explanation']
                }
              }
            },
            required: ['questions']
          }
        }
      });
      return JSON.parse(response.text || '{}');
    }, customKeys);

    const rawQuestions = data.questions || [];
    if (rawQuestions.length === 0) {
      return getOfflineFallbackQuestions(prompt, count);
    }
    return rawQuestions
      .map((q: any) => ({ ...q, id: crypto.randomUUID() }))
      .map(randomizeQuestionOptions);
  } catch (err) {
    console.warn('[AI Backend] Batch question generation quota/key limit reached. Using resilient offline fallback questions.');
    return getOfflineFallbackQuestions(prompt, count);
  }
}

/**
 * Generates single question.
 */
export async function generateServerSingleQuestion(
  prompt: string,
  history: string[],
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium',
  customKeys?: string[]
): Promise<QuestionData> {
  const batch = await generateServerBatchQuestions(prompt, history, 1, language, difficulty, customKeys);
  if (batch && batch.length > 0) return batch[0];
  throw new Error('Could not generate question.');
}

/**
 * Generates quiz from text chunk (PDF/document analysis).
 */
export async function generateServerQuizFromText(
  text: string,
  totalCount: number = 10,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium',
  customKeys?: string[]
): Promise<QuizData> {
  const batchSize = 10;
  const numBatches = Math.ceil(totalCount / batchSize);
  const cleanText = text.slice(0, 500000);
  const chunkSize = Math.floor(cleanText.length / numBatches);

  const difficultyPrompt =
    difficulty === 'easy' ? 'DIFFICULTY: Easy (Focus on basic recall, definitions, and direct facts).' :
    difficulty === 'hard' ? 'DIFFICULTY: Hard (Focus on deep analysis, critical thinking, complex application, and reasoning).' :
    'DIFFICULTY: Medium (Focus on comprehension, core concepts, and logical connections).';

  const chunks = Array.from({ length: numBatches }).map((_, i) => {
    const start = i * chunkSize;
    const end = (i === numBatches - 1) ? cleanText.length : (i + 1) * chunkSize;
    return cleanText.slice(start, end);
  });

  let quizTitle = 'Document Analysis Quiz';

  const batchPromises = chunks.map(async (textChunk, i) => {
    const questionsToGenerate = (i === numBatches - 1) ? (totalCount % batchSize || batchSize) : batchSize;

    try {
      const data = await executeWithRetry(async (ai) => {
        const response = await generateWithFallback(ai, {
          model: PRIMARY_MODEL,
          contents: `Extract exactly ${questionsToGenerate} diverse MCQs from this document segment. 
        LANGUAGE: Use ${language} for everything (questions, options, and explanations).
        ${difficultyPrompt}
        
        CRITICAL HIGHLIGHTING & SYSTEMATIC EXPLANATION INSTRUCTIONS:
        1. QUESTION TEXT HIGHLIGHTING: You MUST wrap the 1-2 most critical keywords in the question text with **bold** (e.g. "What is the **capital** of...").
        2. EXPLANATION MUST BE SYSTEMATIC (NO STORY/ESSAY PARAGRAPHS): Never write a continuous story-like paragraph. The explanation MUST be broken down systematically into logical sections separated by EMPTY LINES (\n\n) with bullet points and bold highlights.
        3. HIGHLIGHT KEY TERMS ONLY IN EXPLANATION: Wrap 1-3 key technical concepts or crucial rules in the explanation with **bold** Markdown.
        4. FOLLOW THIS EXACT SYSTEMATIC STRUCTURE WITH LINE BREAKS (translate headings to ${language}):

**🎯 Core Concept:** [Direct, crisp concept definition with **key terms** bolded]

**✅ Why Correct:**
• [Point 1 explaining correct option]
• [Point 2 with logic]

**🚫 Distractor & Trap Analysis:**
• [Why other choices are incorrect]

**📌 Key Highlights & Exam Tip:**
• [High-yield memory point with **bold terms**]

        Return valid JSON.
        
        SEGMENT:
        ${textChunk}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      question: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                        minItems: 4,
                        maxItems: 4
                      },
                      correctAnswerIndex: { type: Type.INTEGER },
                      explanation: { type: Type.STRING }
                    },
                    required: ['id', 'question', 'options', 'correctAnswerIndex', 'explanation']
                  }
                }
              },
              required: ['questions']
            }
          }
        });
        return JSON.parse(response.text || '{}');
      }, customKeys);

      if (data.title && i === 0) quizTitle = data.title;
      return data.questions || [];
    } catch (err) {
      console.warn('[AI Backend] Text chunk generation failed. Using offline fallback.');
      return getOfflineFallbackQuestions('Document segment', questionsToGenerate);
    }
  });

  const results = await Promise.all(batchPromises);
  const allQuestions = results.flat()
    .map(q => ({ ...q, id: crypto.randomUUID() }))
    .map(randomizeQuestionOptions);

  return {
    id: crypto.randomUUID(),
    title: quizTitle,
    questions: shuffleArray(allQuestions).slice(0, totalCount),
    createdAt: Date.now(),
    language
  };
}

/**
 * Generates quiz from a prompt.
 */
export async function generateServerQuizFromPrompt(
  prompt: string,
  count: number = 6,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium',
  customKeys?: string[]
): Promise<QuizData> {
  const initialQuestions = await generateServerBatchQuestions(
    prompt,
    [],
    Math.max(count, 6),
    language,
    difficulty,
    customKeys
  );

  return {
    id: crypto.randomUUID(),
    title: `Quiz on ${prompt}`,
    questions: initialQuestions.map(q => ({ ...q, id: crypto.randomUUID() })),
    createdAt: Date.now(),
    isInfinite: true,
    originalPrompt: prompt,
    language
  };
}

/**
 * Translates a single question to Hindi/English bilingual format.
 */
export async function translateServerQuestion(
  question: QuestionData,
  targetLang: string = 'Hindi',
  customKeys?: string[]
): Promise<QuestionData> {
  try {
    const isTargetHindi = /hindi|हिंदी|हिन्दी/i.test(targetLang) || targetLang === 'hi';
    const data = await executeWithRetry(async (ai) => {
      const response = await generateWithFallback(ai, {
        model: PRIMARY_MODEL,
        contents: `You are an expert bilingual competitive examination translator (English <-> Hindi Devanagari).
Translate the following multiple choice question accurately.

ORIGINAL QUESTION:
Question: ${question.question}
Options:
A) ${question.options[0] || ''}
B) ${question.options[1] || ''}
C) ${question.options[2] || ''}
D) ${question.options[3] || ''}
Explanation: ${question.explanation || ''}
Correct Answer Index: ${question.correctAnswerIndex}

TRANSLATION MANDATES:
1. Provide accurate translation into ${isTargetHindi ? 'Hindi (Devanagari script)' : 'English'}.
2. For options, preserve the EXACT order of options A, B, C, D so the correct answer index (${question.correctAnswerIndex}) remains 100% identical and correct.
3. If translating English vocabulary, include the Hindi meaning of the words in the options so students can learn.
4. Provide structured explanation in ${isTargetHindi ? 'Hindi' : 'English'}.

Return JSON adhering to schema.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questionHindi: { type: Type.STRING },
              optionsHindi: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                minItems: 4,
                maxItems: 4
              },
              explanationHindi: { type: Type.STRING },
              questionEnglish: { type: Type.STRING },
              optionsEnglish: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                minItems: 4,
                maxItems: 4
              },
              explanationEnglish: { type: Type.STRING }
            },
            required: ['questionHindi', 'optionsHindi', 'explanationHindi']
          }
        }
      });
      return JSON.parse(response.text || '{}');
    }, customKeys);

    return {
      ...question,
      questionHindi: data.questionHindi || question.questionHindi || question.question,
      optionsHindi: Array.isArray(data.optionsHindi) && data.optionsHindi.length === 4 ? data.optionsHindi : (question.optionsHindi || question.options),
      explanationHindi: data.explanationHindi || question.explanationHindi || question.explanation,
      questionEnglish: data.questionEnglish || question.questionEnglish || question.question,
      optionsEnglish: Array.isArray(data.optionsEnglish) && data.optionsEnglish.length === 4 ? data.optionsEnglish : (question.optionsEnglish || question.options),
      explanationEnglish: data.explanationEnglish || question.explanationEnglish || question.explanation
    };
  } catch (err) {
    console.warn('[AI Backend] Question translation fallback applied:', err);
    return {
      ...question,
      questionHindi: question.questionHindi || question.question,
      optionsHindi: question.optionsHindi || question.options,
      explanationHindi: question.explanationHindi || question.explanation,
      questionEnglish: question.questionEnglish || question.question,
      optionsEnglish: question.optionsEnglish || question.options,
      explanationEnglish: question.explanationEnglish || question.explanation
    };
  }
}

/**
 * Translates an entire batch of quiz questions (e.g. from an imported test) into bilingual format.
 */
export async function translateServerQuizQuestions(
  questions: QuestionData[],
  targetLang: string = 'Hindi',
  customKeys?: string[]
): Promise<QuestionData[]> {
  if (!questions || questions.length === 0) return [];
  
  // Process in chunks of 5 for optimal token throughput and response stability
  const CHUNK_SIZE = 5;
  const chunks: QuestionData[][] = [];
  for (let i = 0; i < questions.length; i += CHUNK_SIZE) {
    chunks.push(questions.slice(i, i + CHUNK_SIZE));
  }

  const translatedChunks: QuestionData[][] = await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const payload = chunk.map((q, idx) => ({
          idx,
          id: q.id,
          question: q.question,
          options: q.options,
          correctAnswerIndex: q.correctAnswerIndex,
          explanation: q.explanation
        }));

        const isTargetHindi = /hindi|हिंदी|हिन्दी/i.test(targetLang) || targetLang === 'hi';

        const data = await executeWithRetry(async (ai) => {
          const response = await generateWithFallback(ai, {
            model: PRIMARY_MODEL,
            contents: `You are an elite bilingual competitive exam translator (English <-> Hindi Devanagari).
Translate the following array of questions into ${isTargetHindi ? 'Hindi (Devanagari script)' : 'English'} for a bilingual examination portal.

QUESTIONS TO TRANSLATE:
${JSON.stringify(payload, null, 2)}

TRANSLATION MANDATES:
1. Translate every question accurately into Devanagari Hindi for 'questionHindi'.
2. For 'optionsHindi', preserve the exact order of options so the correct answer index remains completely intact.
3. For vocabulary questions, provide Hindi meanings in the options so Hindi medium students can comprehend.
4. Provide structured, clear explanation in Devanagari Hindi for 'explanationHindi'.
5. Also ensure 'questionEnglish', 'optionsEnglish', and 'explanationEnglish' are populated with the English text.

Return strict JSON adhering to schema.`,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  translatedQuestions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        idx: { type: Type.INTEGER },
                        questionHindi: { type: Type.STRING },
                        optionsHindi: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          minItems: 4,
                          maxItems: 4
                        },
                        explanationHindi: { type: Type.STRING },
                        questionEnglish: { type: Type.STRING },
                        optionsEnglish: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          minItems: 4,
                          maxItems: 4
                        },
                        explanationEnglish: { type: Type.STRING }
                      },
                      required: ['idx', 'questionHindi', 'optionsHindi', 'explanationHindi']
                    }
                  }
                },
                required: ['translatedQuestions']
              }
            }
          });
          return JSON.parse(response.text || '{}');
        }, customKeys);

        const transList = data.translatedQuestions || [];
        return chunk.map((origQ, idx) => {
          const trans = transList.find((t: any) => t.idx === idx) || transList[idx];
          if (!trans) {
            return {
              ...origQ,
              questionHindi: origQ.questionHindi || origQ.question,
              optionsHindi: origQ.optionsHindi || origQ.options,
              explanationHindi: origQ.explanationHindi || origQ.explanation,
              questionEnglish: origQ.questionEnglish || origQ.question,
              optionsEnglish: origQ.optionsEnglish || origQ.options,
              explanationEnglish: origQ.explanationEnglish || origQ.explanation
            };
          }
          return {
            ...origQ,
            questionHindi: trans.questionHindi || origQ.questionHindi || origQ.question,
            optionsHindi: Array.isArray(trans.optionsHindi) && trans.optionsHindi.length === 4 ? trans.optionsHindi : (origQ.optionsHindi || origQ.options),
            explanationHindi: trans.explanationHindi || origQ.explanationHindi || origQ.explanation,
            questionEnglish: trans.questionEnglish || origQ.questionEnglish || origQ.question,
            optionsEnglish: Array.isArray(trans.optionsEnglish) && trans.optionsEnglish.length === 4 ? trans.optionsEnglish : (origQ.optionsEnglish || origQ.options),
            explanationEnglish: trans.explanationEnglish || origQ.explanationEnglish || origQ.explanation
          };
        });
      } catch (err) {
        console.warn('[AI Backend] Chunk translation fallback:', err);
        return chunk.map(origQ => ({
          ...origQ,
          questionHindi: origQ.questionHindi || origQ.question,
          optionsHindi: origQ.optionsHindi || origQ.options,
          explanationHindi: origQ.explanationHindi || origQ.explanation,
          questionEnglish: origQ.questionEnglish || origQ.question,
          optionsEnglish: origQ.optionsEnglish || origQ.options,
          explanationEnglish: origQ.explanationEnglish || origQ.explanation
        }));
      }
    })
  );

  return translatedChunks.flat();
}
