import { Quiz, Question } from "../types";
import { GoogleGenAI, Type } from "@google/genai";

export const PRIMARY_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest'
];

export interface KeyVerificationResult {
  success: boolean;
  model?: string;
  keyPreview?: string;
  latencyMs?: number;
  message: string;
  error?: string;
}

/**
 * Tests and verifies a Gemini API key with Google AI API
 */
export async function verifyGeminiApiKey(apiKey: string): Promise<KeyVerificationResult> {
  const cleanKey = (apiKey || '').trim().replace(/^["']|["']$/g, '');
  if (!cleanKey) {
    return {
      success: false,
      message: 'API Key cannot be empty',
      error: 'Empty API key'
    };
  }

  const keyPreview = cleanKey.length > 8 
    ? `${cleanKey.substring(0, 6)}••••${cleanKey.substring(cleanKey.length - 4)}`
    : '••••••••';

  const startTime = Date.now();
  const modelsToTry = Array.from(new Set([PRIMARY_MODEL, ...GEMINI_MODELS]));
  let lastError = '';

  for (const model of modelsToTry) {
    try {
      const ai = new GoogleGenAI({ apiKey: cleanKey });
      const response = await ai.models.generateContent({
        model,
        contents: 'Reply with the single word "OK" to verify API key connectivity.'
      });

      const text = response.text || '';
      const latencyMs = Date.now() - startTime;

      if (text) {
        return {
          success: true,
          model,
          keyPreview,
          latencyMs,
          message: `API Key verified successfully with ${model} (${latencyMs}ms)`
        };
      }
    } catch (err: any) {
      lastError = err?.message || String(err);
      if (lastError.includes('API_KEY_INVALID') || lastError.includes('API key not valid') || lastError.includes('400')) {
        return {
          success: false,
          keyPreview,
          error: 'Invalid API Key. Please ensure you copied a valid key from Google AI Studio.',
          message: 'Verification failed: Invalid API key'
        };
      }
      if (lastError.includes('RESOURCE_EXHAUSTED') || lastError.includes('429')) {
        return {
          success: false,
          keyPreview,
          error: 'Quota exhausted (429). The key is authentic but has exceeded its current rate limit.',
          message: 'Verification failed: Quota limit reached'
        };
      }
    }
  }

  return {
    success: false,
    keyPreview,
    error: lastError || 'Could not connect to Gemini API. Please check your network and API key.',
    message: 'Verification failed'
  };
}

let userApiKeys: string[] = [];

/**
 * Sets user-provided API keys for rotation
 */
export const setUserApiKeys = (keys: string[]) => {
  userApiKeys = (keys || []).map(k => k.trim()).filter(Boolean);
};

/**
 * Returns user or environment keys available on client side
 */
export function getClientGenAIKeys(): string[] {
  let keys = [...userApiKeys];
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('qf_user_api_keys') || localStorage.getItem('gemini_api_key') || localStorage.getItem('api_key');
      if (stored) {
        if (stored.startsWith('[')) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) keys.push(...parsed.map(k => String(k).replace(/["']/g, '').trim()).filter(Boolean));
        } else {
          keys.push(...stored.split(',').map(k => k.replace(/["']/g, '').trim()).filter(Boolean));
        }
      }
    } catch (_) {}
  }
  if (typeof import.meta !== 'undefined' && (import.meta as any).env) {
    const env = (import.meta as any).env;
    const candidates = [
      env.VITE_GEMINI_API_KEY,
      env.VITE_GOOGLE_API_KEY,
      env.VITE_API_KEY,
      env.VITE_GEMINI_KEY,
      env.VITE_GOOGLE_GENAI_API_KEY,
      env.GEMINI_API_KEY,
      env.GOOGLE_API_KEY,
      env.API_KEY
    ];
    candidates.forEach(c => {
      if (typeof c === 'string') {
        keys.push(...c.split(',').map(k => k.replace(/["']/g, '').trim()).filter(Boolean));
      }
    });
  }
  return Array.from(new Set(keys)).filter(Boolean);
}

/**
 * Returns headers to send with AI requests, including custom keys if configured
 */
function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const keys = getClientGenAIKeys();
  if (keys.length > 0) {
    headers['x-gemini-api-key'] = keys.join(',');
  }
  return headers;
}

async function handleResponseError(res: Response, fallbackPrefix: string): Promise<never> {
  let errorMsg = `HTTP ${res.status}`;
  try {
    const text = await res.text();
    try {
      const errorData = JSON.parse(text);
      if (errorData.error) errorMsg = errorData.error;
    } catch (_) {
      if (text && text.length < 300 && !text.includes('<!DOCTYPE') && !text.includes('<html')) {
        errorMsg = text;
      }
    }
  } catch (_) {}

  if (res.status === 500 && errorMsg.includes('HTTP 500')) {
    errorMsg = 'Server error or missing GEMINI_API_KEY environment variable on Vercel. Please add GEMINI_API_KEY in Vercel settings or enter your API key in app Settings.';
  }

  throw new Error(`${fallbackPrefix}: ${errorMsg}`);
}

export interface AuditFixResult {
  questions: Question[];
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

export function randomizeQuestionOptions(question: Question): Question {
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

function getOfflineFallbackQuestions(prompt: string, count: number = 6): Question[] {
  const pLower = (prompt || '').toLowerCase();
  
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
      }
    ];
  }

  // Universal fallback for general topics: 6 non-repeating questions without (Q1/Q2) suffix
  if (domainBank.length === 0) {
    domainBank = [
      {
        qEn: `What is the foundational conceptual basis when evaluating "${prompt}"?`,
        qHi: `"${prompt}" के अध्ययन में मुख्य वैचारिक आधार क्या है?`,
        optsEn: [
          `Standard syllabus definitions and verified empirical principles`,
          `Unsubstantiated assumptions and random intuition`,
          `Complete elimination of structured criteria`,
          `Obsolete anecdotal references`
        ],
        optsHi: [
          `मानक पाठ्यक्रम परिभाषाएँ और प्रमाणित सिद्धांत`,
          `अस्पष्ट अनुमान और यादृच्छिक अंतर्ज्ञान`,
          `संरचित मानदंडों का पूर्ण उन्मूलन`,
          `अप्रमाणित पुरानी कहानियाँ`
        ],
        correct: 0,
        expEn: `Systematic preparation in ${prompt} requires mastering core factual definitions and verified laws.`,
        expHi: `"${prompt}" की ठोस तैयारी के लिए मूल अवधारणाओं और प्रमाणित सिद्धांतों का अध्ययन आवश्यक है।`
      },
      {
        qEn: `Which diagnostic method provides the most reliable evaluation of "${prompt}"?`,
        qHi: `"${prompt}" के सटीक मूल्यांकन हेतु कौन सी विधि सर्वाधिक उपयुक्त है?`,
        optsEn: [
          `Structured objective assessment and milestone tracking`,
          `Uncalibrated guessing without performance metrics`,
          `Avoiding periodic review completely`,
          `Relying on uncontrolled hearsay`
        ],
        optsHi: [
          `संरचित वस्तुनिष्ठ परीक्षण और मील का पत्थर ट्रैकिंग`,
          `बिना मानक के मनमाना अनुमान लगाना`,
          `समीक्षा और अभ्यास से पूरी तरह बचना`,
          `अफवाहों पर निर्भर रहना`
        ],
        correct: 0,
        expEn: `Objective testing ensures repeatable, accurate feedback on understanding ${prompt}.`,
        expHi: `वस्तुनिष्ठ परीक्षण से "${prompt}" की तैयारी का सटीक और निष्पक्ष आकलन होता है।`
      },
      {
        qEn: `In competitive applications of "${prompt}", which factor leads to consistent high scores?`,
        qHi: `"${prompt}" में प्रतियोगी परीक्षा में निरंतर उच्च अंक प्राप्त करने के लिए क्या आवश्यक है?`,
        optsEn: [
          `Rigorous question practice paired with analytical error correction`,
          `Rote memorization without understanding concepts`,
          `Ignoring recurring exam patterns and question traps`,
          `Infrequent study with long unstructured gaps`
        ],
        optsHi: [
          `सघन प्रश्न अभ्यास और त्रुटि विश्लेषण`,
          `बिना समझे केवल रटना`,
          `बार-बार पूछे जाने वाले पैटर्न को अनदेखा करना`,
          `अनियमित और बिखरी हुई पढ़ाई`
        ],
        correct: 0,
        expEn: `Regular problem practice combined with active error rectification builds competitive mastery in ${prompt}.`,
        expHi: `नियमित अभ्यास और गलतियों का सुधार "${prompt}" में सफलता दिलाता है।`
      }
    ];
  }

  const questions: Question[] = [];
  const totalAvailable = domainBank.length;
  for (let i = 0; i < count; i++) {
    const template = domainBank[i % totalAvailable];
    questions.push({
      id: crypto.randomUUID(),
      question: template.qEn,
      options: [...template.optsEn],
      correctAnswerIndex: template.correct,
      explanation: `**🎯 Core Concept:** ${template.expEn}\n\n**✅ Why Correct:** Option ${String.fromCharCode(65 + template.correct)} directly aligns with established standards for ${prompt}.\n\n**📌 Exam Tip:** Consistently revise key definitions and formula patterns.`,
      questionHindi: template.qHi,
      optionsHindi: [...template.optsHi],
      explanationHindi: `**🎯 मुख्य अवधारणा:** ${template.expHi}\n\n**✅ सही उत्तर क्यों है:** विकल्प ${String.fromCharCode(65 + template.correct)} पाठ्यक्रम के अनुसार सही है।\n\n**📌 परीक्षा उपयोगी टिप्स:** "${prompt}" के मुख्य नियमों का अभ्यास करें।`,
      questionEnglish: template.qEn,
      optionsEnglish: [...template.optsEn],
      explanationEnglish: template.expEn
    });
  }
  return questions.map(randomizeQuestionOptions);
}
export async function generateBatchQuestions(
  prompt: string,
  history: string[] = [],
  count: number = 6,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium'
): Promise<Question[]> {
  let backendError = '';

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch('/api/ai/generate-batch', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ prompt, history, count, language, difficulty })
      });

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.questions) && data.questions.length > 0) {
          return data.questions;
        }
      } else {
        try {
          const errorData = await res.json();
          if (errorData?.error) {
            backendError = errorData.error;
          }
        } catch (_) {}
      }
    } catch (err: any) {
      backendError = err?.message || String(err);
    }
    if (attempt === 0) {
      await new Promise(r => setTimeout(r, 600));
    }
  }

  // Client-side fallback if backend route fails or on Vercel
  const clientKeys = getClientGenAIKeys();
  if (clientKeys.length > 0) {
    for (const key of clientKeys) {
      const ai = new GoogleGenAI({ apiKey: key });
      for (const model of GEMINI_MODELS) {
        try {
          const historyNote = history.length > 0
            ? `Avoid repeating these previous questions:\n${history.slice(-20).map(h => `- ${h}`).join('\n')}`
            : '';

          const response = await ai.models.generateContent({
            model,
            contents: `You are an elite competitive examination paper setter.
Generate exactly ${count} distinct, high-quality, exam-grade Multiple Choice Questions (MCQs) for the topic: "${prompt}".
Target Language: ${language}
Difficulty Level: ${difficulty}

${historyNote}

CRITICAL RULES:
1. Each question must have EXACTLY 4 plausible options.
2. Provide a 0-indexed 'correctAnswerIndex' (0, 1, 2, or 3).
3. SYSTEMATIC EXPLANATION (NO STORY/ESSAY): Never write a single long paragraph. Separate explanation into logical sections using EMPTY LINES (\n\n), bullet points (•), and bold keywords for highlighting.
4. HIGHLIGHTING IN EXPLANATION: Wrap 1-3 key terms/concepts in the explanation with **bold** Markdown.
5. Structure format:
**🎯 Core Concept:** [Definition with **bold terms**]

**✅ Why Correct:**
• [Direct reason]

**🚫 Trap Analysis:**
• [Why other choices are incorrect]

**📌 Key Takeaways:**
• [Point with **bold terms**]
6. Output strict JSON matching schema.`,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  questions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        question: { type: Type.STRING },
                        options: { type: Type.ARRAY, items: { type: Type.STRING } },
                        correctAnswerIndex: { type: Type.INTEGER },
                        explanation: { type: Type.STRING }
                      },
                      required: ['question', 'options', 'correctAnswerIndex', 'explanation']
                    }
                  }
                },
                required: ['questions']
              }
            }
          });
          const parsed = JSON.parse(response.text || '{}');
          if (Array.isArray(parsed.questions) && parsed.questions.length > 0) {
            return parsed.questions.map((q: any) => randomizeQuestionOptions({ ...q, id: crypto.randomUUID() }));
          }
        } catch (_) {
          continue;
        }
      }
    }
  }

  console.warn('AI generation reached quota limit or failed. Returning robust offline fallback quiz questions.');
  return getOfflineFallbackQuestions(prompt, count);
}

/**
 * Generates a SINGLE unique question based on a prompt and previous history.
 */
export async function generateSingleQuestion(
  prompt: string,
  history: string[] = [],
  language: string = 'English'
): Promise<Question> {
  const batch = await generateBatchQuestions(prompt, history, 1, language, 'medium');
  if (batch && batch.length > 0) return batch[0];
  throw new Error('Could not generate single question.');
}

/**
 * Generates a quiz from text with chunking (e.g. from uploaded document/PDF).
 */
export async function generateQuizFromText(
  text: string,
  totalCount: number = 10,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium'
): Promise<Quiz> {
  try {
    const res = await fetch('/api/ai/generate-from-text', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ text, totalCount, language, difficulty })
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.quiz?.questions?.length) {
        return data.quiz;
      }
    }
  } catch (_) {}

  // Client-side fallback for PDF/Text if server route is not responding on Vercel
  const clientKeys = getClientGenAIKeys();
  if (clientKeys.length > 0) {
    for (const key of clientKeys) {
      const ai = new GoogleGenAI({ apiKey: key });
      for (const model of GEMINI_MODELS) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: `You are an elite competitive examination paper setter.
Extract and formulate exactly ${totalCount} high-yield Multiple Choice Questions (MCQs) directly based on the provided text.
Target Language: ${language}
Difficulty: ${difficulty}

TEXT CONTENT:
${text.slice(0, 15000)}

CRITICAL RULES:
1. Formulate conceptual questions strictly based on the text.
2. Each question MUST have exactly 4 options.
3. Provide a 0-indexed 'correctAnswerIndex' (0, 1, 2, or 3).
4. Include a detailed explanation.
5. HIGHLIGHTING: You MUST wrap the 1-2 most critical keywords in the question text with **bold** (e.g. "What is the **capital** of...").
6. Return valid JSON matching schema.`,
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
                        options: { type: Type.ARRAY, items: { type: Type.STRING } },
                        correctAnswerIndex: { type: Type.INTEGER },
                        explanation: { type: Type.STRING }
                      },
                      required: ['question', 'options', 'correctAnswerIndex', 'explanation']
                    }
                  }
                },
                required: ['title', 'questions']
              }
            }
          });
          const parsed = JSON.parse(response.text || '{}');
          if (Array.isArray(parsed.questions) && parsed.questions.length > 0) {
            return {
              id: crypto.randomUUID(),
              title: parsed.title || 'Extracted Document Quiz',
              questions: parsed.questions.map((q: any) => ({ ...q, id: crypto.randomUUID() })),
              createdAt: Date.now(),
              language
            };
          }
        } catch (_) {
          continue;
        }
      }
    }
  }

  console.warn('Document quiz generation limit reached. Returning robust offline fallback document quiz.');
  return {
    id: crypto.randomUUID(),
    title: 'Extracted Document Quiz (Offline Mode)',
    questions: getOfflineFallbackQuestions('Document Content', totalCount),
    createdAt: Date.now(),
    language
  };
}

/**
 * Infinite mode initializer: pre-generates backup questions right away.
 */
export async function generateQuizFromPrompt(
  prompt: string,
  count: number = 6,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium'
): Promise<Quiz> {
  // First attempt backend generation with server-side keys
  try {
    const res = await fetch('/api/ai/generate-from-prompt', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ prompt, count, language, difficulty })
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.quiz && Array.isArray(data.quiz.questions) && data.quiz.questions.length > 0) {
        return data.quiz;
      }
    }
  } catch (err) {
    console.warn('[AI Service] Backend generate-from-prompt failed, falling back to batch questions', err);
  }

  const initialQuestions = await generateBatchQuestions(prompt, [], Math.max(count, 6), language, difficulty);
  return {
    id: crypto.randomUUID(),
    title: `Quiz on ${prompt}`,
    questions: initialQuestions,
    createdAt: Date.now(),
    isInfinite: true,
    originalPrompt: prompt,
    language
  };
}

/**
 * Client-side direct generation of deep explanation using @google/genai
 */
export async function generateClientDeepExplanation(
  question: Question,
  userSelectedOption?: number | null,
  language: string = 'Hindi & English',
  customKeys?: string[]
): Promise<string> {
  const keys = customKeys && customKeys.length > 0 ? customKeys : getClientGenAIKeys();
  if (keys.length === 0) {
    if (question.explanation && question.explanation.trim().length > 0) {
      const correctOpt = question.options[question.correctAnswerIndex] || '';
      return `**🎯 Verified Correct Answer:** Option ${String.fromCharCode(65 + question.correctAnswerIndex)} - ${correctOpt}\n\n**💡 Solution Breakdown:**\n${question.explanation}\n\n*(Note: Add your Gemini API Key below for AI-generated deep conceptual analysis and memory tricks.)*`;
    }
    throw new Error('No Gemini API key configured. Please add GEMINI_API_KEY in Vercel settings or enter your API key below.');
  }

  const selectedText = (userSelectedOption !== null && userSelectedOption !== undefined && question.options[userSelectedOption])
    ? question.options[userSelectedOption]
    : 'None selected';
  const correctText = question.options[question.correctAnswerIndex] || 'Unknown';

  const models = GEMINI_MODELS;
  let lastErr: any = null;

  for (const key of keys) {
    const ai = new GoogleGenAI({ apiKey: key });
    for (const model of models) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: `You are an elite exam mentor specializing in high-yield competitive exam prep.
Analyze this MCQ and write a crystal-clear, deep pedagogical explanation.

QUESTION DETAILS:
- Question: "${question.question}"
- Options:
${question.options.map((opt, i) => `  ${String.fromCharCode(65 + i)}. ${opt}`).join('\n')}
- Factually Correct Answer: Option ${String.fromCharCode(65 + question.correctAnswerIndex)} ("${correctText}")
- Student's Choice: ${userSelectedOption !== null && userSelectedOption !== undefined ? `Option ${String.fromCharCode(65 + userSelectedOption)} ("${selectedText}")` : 'None'}

FORMAT REQUIREMENTS:
Use clean markdown with emojis and bold headers:
- **🎯 Verified Correct Answer:** [Option & short direct summary]
- **💡 Core Concept Breakdown:** Deep, intuitive explanation of the concept in ${language}.
${userSelectedOption !== null && userSelectedOption !== undefined && userSelectedOption !== question.correctAnswerIndex ? `- **⚠️ Mistake Analysis:** Why student's pick (${selectedText}) was wrong.` : ''}
- **📌 Memory Trick / Exam Tip:** Handy shortcut, mnemonic, or high-yield exam point.
- **⚡ Quick Concept Check:** One quick 1-line follow-up quiz question.`,
        });
        if (response.text) return response.text;
      } catch (err: any) {
        lastErr = err;
        continue;
      }
    }
  }
  
  if (question.explanation && question.explanation.trim().length > 0) {
    const correctOpt = question.options[question.correctAnswerIndex] || '';
    return `**🎯 Verified Correct Answer:** Option ${String.fromCharCode(65 + question.correctAnswerIndex)} - ${correctOpt}\n\n**💡 Solution Breakdown:**\n${question.explanation}`;
  }

  throw lastErr || new Error('Failed to generate explanation. Please check API key in Settings.');
}

/**
 * Generates an instant, highly detailed, pedagogical explanation using Gemini AI.
 */
export async function generateDeepExplanation(
  question: Question,
  userSelectedOption?: number | null,
  language: string = 'Hindi & English'
): Promise<string> {
  try {
    const res = await fetch('/api/ai/explain', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        question,
        userSelectedOption,
        language,
        customKeys: getClientGenAIKeys()
      })
    });

    if (res.ok) {
      const data = await res.json();
      if (data.explanation) return data.explanation;
    }
  } catch (_) {}

  // Seamless client fallback if server route is offline or returning Vercel error
  return generateClientDeepExplanation(question, userSelectedOption, language);
}

/**
 * Client-side direct audit of quiz questions using @google/genai
 */
export async function auditAndFixClientQuizQuestions(
  questions: Question[],
  language: string = 'Hindi/English',
  customKeys?: string[]
): Promise<AuditFixResult> {
  const keys = customKeys && customKeys.length > 0 ? customKeys : getClientGenAIKeys();
  if (keys.length === 0) {
    throw new Error('No Gemini API key configured. Please add GEMINI_API_KEY in Vercel settings or enter your API key in app Settings.');
  }

  const BATCH_SIZE = 8;
  const fixedQuestions: Question[] = [];
  const auditNotes: AuditFixResult['auditNotes'] = [];
  const models = GEMINI_MODELS;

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

    let batchSuccess = false;
    for (const key of keys) {
      if (batchSuccess) break;
      const ai = new GoogleGenAI({ apiKey: key });

      for (const model of models) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: `You are an expert exam auditor and academic proofreader.
Audit and verify the answer keys of the following multiple choice questions.

Audit Rules:
1. Carefully analyze each question and its 4 options.
2. Verify if "currentCorrectIndex" points to the factually correct option.
3. If "currentCorrectIndex" is WRONG, identify the actual correct option index (0 to 3) and provide a concise reason for why it was changed.
4. If "currentCorrectIndex" is ALREADY CORRECT, keep it and provide a verified explanation.
5. Write explanation in ${language}.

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

          const data = JSON.parse(response.text || '{}');
          const auditedList = data.auditedQuestions || [];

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
                  oldOption: origQ.options[origQ.correctAnswerIndex] || '',
                  newCorrectIndex: newIdx,
                  newOption: origQ.options[newIdx] || '',
                  reason: auditInfo.auditReason || 'Corrected wrongly marked answer key based on fact verification.'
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

          batchSuccess = true;
          break;
        } catch (err) {
          continue;
        }
      }
    }

    if (!batchSuccess) {
      fixedQuestions.push(...batch);
    }
  }

  return {
    questions: fixedQuestions,
    fixedCount: auditNotes.length,
    auditNotes
  };
}

/**
 * Audits a batch of quiz questions with AI to detect and fix wrongly marked answer keys and improve explanations.
 */
export async function auditAndFixQuizQuestions(
  questions: Question[],
  language: string = 'Hindi/English'
): Promise<AuditFixResult> {
  try {
    const res = await fetch('/api/ai/audit', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ questions, language })
    });

    if (res.ok) {
      const data = await res.json();
      return data;
    }
  } catch (_) {}

  // Seamless client fallback
  return auditAndFixClientQuizQuestions(questions, language);
}

/**
 * Translates a single question with AI (backend endpoint with client fallback)
 */
export async function translateQuestionWithAi(
  question: Question,
  targetLang: string = 'Hindi'
): Promise<Question> {
  try {
    const res = await fetch('/api/ai/translate-question', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ question, targetLang })
    });

    if (res.ok) {
      const data = await res.json();
      if (data.question) {
        return data.question;
      }
    }
  } catch (err) {
    console.warn('translateQuestionWithAi backend route error, falling back:', err);
  }

  // Client-side fallback with user API keys
  const clientKeys = getClientGenAIKeys();
  if (clientKeys.length > 0) {
    for (const key of clientKeys) {
      try {
        const ai = new GoogleGenAI({ apiKey: key });
        const isTargetHindi = /hindi|हिंदी|हिन्दी/i.test(targetLang) || targetLang === 'hi';
        const response = await ai.models.generateContent({
          model: PRIMARY_MODEL,
          contents: `Translate this exam question into ${isTargetHindi ? 'Hindi (Devanagari)' : 'English'}. Keep same options order.
Question: ${question.question}
Options: ${JSON.stringify(question.options)}
Explanation: ${question.explanation || ''}
Output JSON: { questionHindi: string, optionsHindi: string[], explanationHindi: string, questionEnglish?: string, optionsEnglish?: string[], explanationEnglish?: string }`,
          config: {
            responseMimeType: 'application/json'
          }
        });
        const parsed = JSON.parse(response.text || '{}');
        return {
          ...question,
          questionHindi: parsed.questionHindi || question.questionHindi || question.question,
          optionsHindi: Array.isArray(parsed.optionsHindi) && parsed.optionsHindi.length === 4 ? parsed.optionsHindi : (question.optionsHindi || question.options),
          explanationHindi: parsed.explanationHindi || question.explanationHindi || question.explanation,
          questionEnglish: parsed.questionEnglish || question.questionEnglish || question.question,
          optionsEnglish: Array.isArray(parsed.optionsEnglish) && parsed.optionsEnglish.length === 4 ? parsed.optionsEnglish : (question.optionsEnglish || question.options),
          explanationEnglish: parsed.explanationEnglish || question.explanationEnglish || question.explanation
        };
      } catch (_) {}
    }
  }

  return {
    ...question,
    questionHindi: question.questionHindi || question.question,
    optionsHindi: question.optionsHindi || question.options,
    explanationHindi: question.explanationHindi || question.explanation
  };
}

/**
 * Translates an entire quiz or imported test questions into Hindi / Bilingual format with AI
 */
export async function translateQuizWithAi(
  questions: Question[],
  targetLang: string = 'Hindi',
  onProgress?: (processed: number, total: number) => void
): Promise<Question[]> {
  if (!questions || questions.length === 0) return [];

  try {
    const res = await fetch('/api/ai/translate-quiz', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ questions, targetLang })
    });

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.questions) && data.questions.length === questions.length) {
        if (onProgress) onProgress(questions.length, questions.length);
        return data.questions;
      }
    }
  } catch (err) {
    console.warn('translateQuizWithAi backend route error, falling back to iterative translation:', err);
  }

  // Iterative fallback with progress updates
  const translated: Question[] = [];
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const transQ = await translateQuestionWithAi(q, targetLang);
    translated.push(transQ);
    if (onProgress) onProgress(i + 1, questions.length);
  }

  return translated;
}


