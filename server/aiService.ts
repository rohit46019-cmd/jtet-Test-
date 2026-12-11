import { getEngineUniqueQuestions, normalizeQuestionKey } from '../services/uniqueQuestionEngine';
import { parsePromptInstructions } from '../services/promptParser';
import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';


const QUIZ_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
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
        required: ["question", "options", "correctAnswerIndex", "explanation"]
      }
    }
  },
  required: ["title", "questions"]
};


export const PRIMARY_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];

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
          // Immediately rotate to the next key if multiple keys are available
          if (keys.length > 1) {
            break; // Break the attempt loop to move to the next key in the outer loop
          }
          
          if (attempt < MAX_RETRIES_PER_KEY - 1) {
            const delay = Math.pow(2, attempt) * 600 + Math.random() * 400;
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

function getOfflineFallbackQuestions(prompt: string, count: number = 6, history: string[] = []): QuestionData[] {
  const generated = getEngineUniqueQuestions(prompt, count, history);
  const questions: QuestionData[] = generated.map(q => ({
    id: q.id || crypto.randomUUID(),
    question: q.question,
    options: [...q.options],
    correctAnswerIndex: q.correctAnswerIndex,
    explanation: q.explanation,
    questionHindi: q.questionHindi,
    optionsHindi: q.optionsHindi ? [...q.optionsHindi] : undefined,
    explanationHindi: q.explanationHindi,
    questionEnglish: q.questionEnglish,
    optionsEnglish: q.optionsEnglish ? [...q.optionsEnglish] : undefined,
    explanationEnglish: q.explanationEnglish
  }));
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
  const keys = getAvailableKeys(customKeys);
  if (keys.length === 0) {
    return getOfflineFallbackExplanation(question, userSelectedOption);
  }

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
2. Structure the explanation with neat bullet points and bold headers:
- **🎯 Sahi Uttar (Correct Answer):** State the correct option clearly.
- **💡 Core Concept & Explanation (विस्तृत व्याख्या):** Explain why this answer is correct in simple, high-impact language.
- **🚫 Option Breakdown (अन्य विकल्प क्यों गलत हैं):** Briefly point out why other options are distractors/incorrect.
${userSelectedOption !== null && userSelectedOption !== undefined && userSelectedOption !== question.correctAnswerIndex ? `- **⚠️ Mistake Analysis:** Why student's pick (${selectedText}) was wrong and how to avoid this confusion.` : ''}
- **📌 Memory Trick / Exam Tip (याद रखने की ट्रिक):** A handy shortcut, formula, mnemonic, or high-yield exam point.
- **⚡ Quick Concept Check:** One quick 1-line follow-up quiz question.

STRICT FORMAT RULES:
- NEVER use raw '#' or markdown hashtags (like '#', '##', '###').
- Do NOT use harsh highlighters or excessive markdown symbols. Keep formatting crystal-clear and clean.
- Keep tone positive, encouraging, and focused on deep understanding.`,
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

  const keys = getAvailableKeys(customKeys);
  if (keys.length === 0) {
    return { questions, fixedCount: 0, auditNotes: [] };
  }

  const BATCH_SIZE = 8;
  const fixedQuestions: QuestionData[] = [];
  const auditNotes: AuditFixResult['auditNotes'] = [];

  for (let i = 0; i < questions.length; i += BATCH_SIZE) {
    const batch = questions.slice(i, i + BATCH_SIZE);
    const questionsPayload = batch.map((q, idx) => {
      const qText = (q.questionHindi && q.question && q.questionHindi !== q.question)
        ? `${q.question}\n(हिंदी: ${q.questionHindi})`
        : (q.question || q.questionHindi || '');

      const opts = (Array.isArray(q.optionsHindi) && q.optionsHindi.length === q.options.length)
        ? q.options.map((opt, oIdx) => {
            const hOpt = q.optionsHindi![oIdx];
            return (hOpt && hOpt !== opt) ? `${opt} / ${hOpt}` : opt;
          })
        : q.options;

      return {
        index: i + idx,
        id: q.id,
        question: qText,
        options: opts,
        currentCorrectIndex: q.correctAnswerIndex,
        currentCorrectOption: opts[q.correctAnswerIndex] || q.options[q.correctAnswerIndex] || '',
        currentExplanation: q.explanation || q.explanationHindi || ''
      };
    });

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
            const oldOptText = (origQ.optionsHindi?.[origQ.correctAnswerIndex] && origQ.optionsHindi[origQ.correctAnswerIndex] !== origQ.options[origQ.correctAnswerIndex])
              ? `${origQ.options[origQ.correctAnswerIndex]} / ${origQ.optionsHindi[origQ.correctAnswerIndex]}`
              : (origQ.options[origQ.correctAnswerIndex] || `Option ${origQ.correctAnswerIndex + 1}`);

            const newOptText = (origQ.optionsHindi?.[newIdx] && origQ.optionsHindi[newIdx] !== origQ.options[newIdx])
              ? `${origQ.options[newIdx]} / ${origQ.optionsHindi[newIdx]}`
              : (origQ.options[newIdx] || `Option ${newIdx + 1}`);

            auditNotes.push({
              questionIndex: globalIdx + 1,
              questionText: origQ.questionHindi || origQ.question,
              oldCorrectIndex: origQ.correctAnswerIndex,
              oldOption: oldOptText,
              newCorrectIndex: newIdx,
              newOption: newOptText,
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
  history: string[] = [],
  count: number = 6,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium',
  customKeys?: string[]
): Promise<QuestionData[]> {
  const keys = getAvailableKeys(customKeys);
  if (keys.length === 0) {
    return getOfflineFallbackQuestions(prompt, count, history);
  }

  const pLower = (prompt || '').toLowerCase();
  const hasHindiChars = /[\u0900-\u097F]/.test(prompt);
  const isHindiMode = /hindi|हिंदी|हिन्दी/i.test(language) || /in hindi|हिंदी में|हिन्दी में/i.test(prompt) || hasHindiChars;
  const isBilingualMode = /bilingual|द्विभाषी|both|mixed|hinglish/i.test(language);

  const isVocab = /vocab|vocabulary|synonym|antonym|idiom|phrase|one word|spelling|shabdawali|word power|eng vocab|english vocab/i.test(pLower);
  const isGrammar = /grammar|tense|preposition|verb|voice|narration|error/i.test(pLower);
  const isQuant = /math|quant|arithmetic|percentage|profit|ratio|algebra|geometry|speed|time|number/i.test(pLower);
  const isReasoning = /reasoning|logic|series|syllogism|coding|analogy|puzzle/i.test(pLower);

  let specializedRules = `
CRITICAL INPUT INSTRUCTION: 
The user prompt may be in English, Hindi (Devanagari), or Hinglish (Hindi written in English alphabet). You MUST seamlessly understand and interpret the user's intent across all three language forms. Generate the content exactly matching their desired topic, whether it is Math, Reasoning, Science, English, or General Knowledge.
`;
  if (isVocab) {
    specializedRules += `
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
    specializedRules += `
CRITICAL ENGLISH GRAMMAR EXAMINATION SPECIFICATION:
- Create authentic questions testing: Spotting the Error in sentence parts, Fill in the blanks with Prepositions/Tenses, Subject-Verb Agreement, Direct-Indirect Speech, or Active-Passive voice.
- Ensure all questions test distinct rules and provide Hindi explanations in 'explanationHindi'.`;
  } else if (isQuant) {
    specializedRules += `
CRITICAL QUANTITATIVE APTITUDE SPECIFICATION:
- Formulate real mathematical word problems with practical numbers, clear formulas, and step-by-step mathematical solutions in the explanation.`;
  } else if (isReasoning) {
    specializedRules += `
CRITICAL LOGICAL REASONING SPECIFICATION:
- Formulate real logical puzzles, number/letter series, analogies, syllogisms, or coding-decoding questions.`;
  }

  const difficultyPrompt =
    difficulty === 'easy' ? 'DIFFICULTY: EASY (Direct factual recall, basic terminology, standard definitions, clear unambiguous options).' :
    difficulty === 'hard' ? 'DIFFICULTY: HARD (Advanced competitive level e.g. UPSC/GATE/JEE/SSC Tier-2. Multi-step reasoning, analytical edge cases, deep conceptual synthesis).' :
    'DIFFICULTY: MEDIUM (Standard competitive exam level e.g. SSC CGL/CHSL, RRB NTPC, State PSC, Banking. Core conceptual understanding and moderate application).';

  const historyList = history && history.length > 0 ? history.slice(-150) : [];
  const historyPrompt = historyList.length > 0
    ? `CRITICAL MANDATORY UNIQUE RULE: You MUST NOT repeat any of the following previously asked questions or concepts:\n${historyList.map(h => `- ${h}`).join('\n')}\nEVERY question generated in this batch MUST be 100% new and unique.`
    : 'CRITICAL MANDATORY UNIQUE RULE: Every question generated in this batch MUST be 100% unique and distinct from each other.';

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

  const parsedInstruction = parsePromptInstructions(prompt);
  const entropySeed = `${Date.now()}-${Math.floor(Math.random() * 1000000)}`;

  try {
    const data = await executeWithRetry(async (ai) => {
      const response = await generateWithFallback(ai, {
        model: PRIMARY_MODEL,
        contents: `You are an elite competitive examination paper setter (UPSC, SSC CGL/CHSL, Railway RRB, Banking IBPS, State PSC, Teaching CTET/JTET).

EXAM SPECIFICATIONS & INSTRUCTIONS:
- User Instruction Prompt: "${prompt}"
- Core Academic Subject: "${parsedInstruction.subject}"
- Pure Academic Topic: "${parsedInstruction.cleanTopic}"
- Target Exam Standard: "${parsedInstruction.targetExams.join(', ') || 'Competitive Exams (SSC CGL / Teaching / State PSC)'}"
- Question Style: "${parsedInstruction.isPyq ? 'Authentic Previous Year Questions (PYQ) pattern' : 'Standard exam syllabus questions'}"

CRITICAL STRICT SUBJECT & TOPIC BOUNDARY MANDATE (NO OUT-OF-SUBJECT MIXING):
1. User requested Subject: "${parsedInstruction.subject}" and Topic: "${parsedInstruction.cleanTopic}".
2. EVERY SINGLE QUESTION generated in this batch MUST be 100% strictly about "${parsedInstruction.cleanTopic}" / "${parsedInstruction.subject}".
3. YOU ARE STERNLY FORBIDDEN from including questions from any other unrelated subjects (e.g., if the user asked for History, DO NOT include Polity, Physics, Chemistry, Biology, Math, or Reasoning questions). 
4. EVEN IF the user mentioned multiple subjects in a conversational way (e.g. "History ka do, Polity mat dena"), prioritize the primary requested subject: "${parsedInstruction.subject}".
5. This is a TOPIC-WISE practice session, NOT a general mixed mock test. Maintain 100% purity of the subject.
6. Formulate authentic Previous Year Questions (PYQ) patterns that have appeared in competitive exams (SSC CGL/CHSL, UPSC, State PSC, BPSC, RRB NTPC, CTET).
5. Vary PYQ question types across the batch (e.g., administrative terms, rulers & dynasties, battles, monuments, books & travellers, chronological order).
6. DO NOT repeat the user's instructions or phrases like "Subject history", "for SSC CGL", "cover all the types" in the question stem or options!
7. DO NOT ask meta-questions about the prompt string or its phrasing.
8. Generate exactly ${count} completely distinct, high-yield MCQs.
9. ${specializedRules}
10. Each question must test a different facet or concept. NEVER repeat the same word, formula, or question structure.
11. Each question must have EXACTLY 4 plausible options, with only ONE unambiguously correct answer.
12. ${difficultyPrompt}
13. ${historyPrompt}
14. ${languageDirective}
15. Session Entropy Seed: ${entropySeed} (Produce fresh, non-duplicate questions).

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
    const historyKeys = new Set(history.map(normalizeQuestionKey).filter(Boolean));
    const seen = new Set<string>();
    const uniqueQuestions: QuestionData[] = [];

    for (const q of rawQuestions) {
      const k = normalizeQuestionKey(q.question);
      if (!k || historyKeys.has(k) || seen.has(k)) continue;
      seen.add(k);
      uniqueQuestions.push({ ...q, id: crypto.randomUUID() });
    }

    // If Gemini returned fewer unique questions than requested, fill with unique questions
    if (uniqueQuestions.length < count) {
      const needed = count - uniqueQuestions.length;
      const combinedHist = [...history, ...uniqueQuestions.map(q => q.question)];
      const extra = getOfflineFallbackQuestions(prompt, needed, combinedHist);
      uniqueQuestions.push(...extra);
    }

    return uniqueQuestions.slice(0, count).map(randomizeQuestionOptions);
  } catch (err) {
    console.warn('[AI Backend] Batch question generation quota/key limit reached. Using resilient offline fallback questions.');
    return getOfflineFallbackQuestions(prompt, count, history);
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
  count: number = 3,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium',
  customKeys?: string[],
  history: string[] = []
): Promise<QuizData> {
  const targetCount = count && count > 0 ? count : 3;
  const parsed = parsePromptInstructions(prompt);
  const initialQuestions = await generateServerBatchQuestions(
    prompt,
    history,
    targetCount,
    language,
    difficulty,
    customKeys
  );

  return {
    id: crypto.randomUUID(),
    title: parsed.cleanTopic || `Quiz on ${prompt}`,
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
  if (!question) return question;

  const keys = getAvailableKeys(customKeys);
  if (keys.length === 0) {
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

  const keys = getAvailableKeys(customKeys);
  if (keys.length === 0) {
    return questions.map(origQ => ({
      ...origQ,
      questionHindi: origQ.questionHindi || origQ.question,
      optionsHindi: origQ.optionsHindi || origQ.options,
      explanationHindi: origQ.explanationHindi || origQ.explanation,
      questionEnglish: origQ.questionEnglish || origQ.question,
      optionsEnglish: origQ.optionsEnglish || origQ.options,
      explanationEnglish: origQ.explanationEnglish || origQ.explanation
    }));
  }
  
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


export async function generateServerQuizFromImage(
  base64Image: string,
  mimeType: string,
  prompt: string,
  count: number = 3,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium',
  customKeys?: string[]
): Promise<QuizData> {
  const keys = getAvailableKeys(customKeys);
  const langInstruction = language.includes('Hindi') && language.includes('English')
    ? 'Return BOTH Hindi and English fields. The primary question/options/explanation should be in English, and you MUST populate questionHindi, optionsHindi, explanationHindi with pure Hindi translations, and questionEnglish, optionsEnglish, explanationEnglish with pure English.'
    : `Generate the quiz primarily in ${language}.`;

  const diffInstruction = difficulty === 'easy' ? 'Use simple concepts.' : difficulty === 'hard' ? 'Use complex, advanced concepts.' : 'Use standard concepts.';

  const finalPrompt = `You are an expert examiner. A user has uploaded an image (such as a chart, diagram, or text).
Generate a ${count}-question multiple choice quiz based entirely on the contents of the attached image.
Additional context from user: ${prompt}

Requirements:
- EXACTLY ${count} questions.
- ${langInstruction}
- ${diffInstruction}
- Each question must have 4 options.
- Thorough explanations for the correct answer.
- Focus purely on what is visible or implied by the image.`;

  const text = await executeWithRetry(async (ai) => {
    const params = {
      model: PRIMARY_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { data: base64Image, mimeType: mimeType } },
            { text: finalPrompt }
          ]
        }
      ],
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: QUIZ_RESPONSE_SCHEMA
      }
    };
    const response = await generateWithFallback(ai, params as any);
    return response.text;
  });

  if (!text) throw new Error("Empty AI response.");
  const data = JSON.parse(text) as { questions: QuestionData[] };
  
  return {
    id: crypto.randomUUID(),
    title: `Quiz from Image`,
    questions: data.questions.map(q => ({ ...q, id: crypto.randomUUID() })),
    createdAt: Date.now(),
    isInfinite: true,
    language
  };
}

export async function askAiTutor(
  questionData: any,
  userDoubt: string,
  customKeys?: string[]
): Promise<string> {
  const keys = getAvailableKeys(customKeys);
  
  const prompt = `You are a friendly, concise, and expert AI Tutor.
The student is taking a quiz and got stuck or has a specific doubt about a question.
Question: ${questionData.question}
Options: ${questionData.options.join(', ')}
Correct Answer: ${questionData.options[questionData.correctAnswerIndex]}
Official Explanation: ${questionData.explanation}
Student's Doubt: "${userDoubt}"
Provide a clear, brief, and helpful response addressing the student's doubt directly. Keep it under 3-4 sentences. Use a supportive tone.`;

  const text = await executeWithRetry(async (ai) => {
    const params = {
      model: PRIMARY_MODEL,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: { temperature: 0.3 }
    };
    const response = await generateWithFallback(ai, params as any);
    return response.text;
  }, customKeys);

  return text || "I'm sorry, I couldn't generate a response.";
}

export type ServerSlideDesignVariant =
  | 'classic_frame'
  | 'diagonal_hero'
  | 'editorial_magazine'
  | 'bento_modern'
  | 'chalkboard_sketch'
  | 'blueprint_tech';

const ALL_DESIGN_VARIANTS: ServerSlideDesignVariant[] = [
  'classic_frame',
  'diagonal_hero',
  'editorial_magazine',
  'bento_modern',
  'chalkboard_sketch',
  'blueprint_tech',
];

export interface PresentationGenerationRequest {
  topicOrPrompt: string;
  sourceText?: string;
  seriesBadge?: string;
  subject?: string;
  lectureLabel?: string;
  examTag?: string;
  watermarkText?: string;
  language?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  generationMode?: 'theory_only' | 'theory_and_mcq' | 'mcq_only';
  focusSubject?: 'gs' | 'english' | 'general';
  conceptSlideCount?: number;
  mcqSlideCount?: number;
  includeFlowcharts?: boolean;
  includeTimeline?: boolean;
  includeComparison?: boolean;
  includeAnswerKey?: boolean;
  // Batched 500-slide + Design Variant parameters
  batchIndex?: number;
  totalBatches?: number;
  coveredTitles?: string[];
  questionOffset?: number;
  includeCover?: boolean;
  includeOutro?: boolean;
  designVariantMode?: 'auto_mix' | ServerSlideDesignVariant;
  elaborationLevel?: 'deep' | 'standard';
}

function resolveSlideVariant(
  mode: 'auto_mix' | ServerSlideDesignVariant | undefined,
  aiHint: string | undefined,
  slideOrdinal: number
): ServerSlideDesignVariant {
  if (mode && mode !== 'auto_mix' && ALL_DESIGN_VARIANTS.includes(mode)) {
    return mode;
  }
  if (aiHint && ALL_DESIGN_VARIANTS.includes(aiHint as ServerSlideDesignVariant)) {
    return aiHint as ServerSlideDesignVariant;
  }
  return ALL_DESIGN_VARIANTS[slideOrdinal % ALL_DESIGN_VARIANTS.length];
}

function buildFallbackPresentationDeck(req: PresentationGenerationRequest): {
  id: string;
  seriesBadge: string;
  subject: string;
  lectureLabel: string;
  chapterTitle: string;
  chapterTitleHindi?: string;
  watermarkText: string;
  pyqBannerSubject: string;
  language: string;
  generationMode: 'theory_only' | 'theory_and_mcq' | 'mcq_only';
  focusSubject: 'gs' | 'english' | 'general';
  slides: any[];
  questions: QuestionData[];
  createdAt: number;
} {
  const topic = (req.topicOrPrompt || 'General Knowledge').trim();
  const parsed = parsePromptInstructions(topic);
  const focusSubject: 'gs' | 'english' | 'general' =
    req.focusSubject ||
    (/english|grammar|tense|voice|narration|vocab|idiom|synonym|antonym|preposition|article/i.test(topic)
      ? 'english'
      : 'gs');
  const generationMode: 'theory_only' | 'theory_and_mcq' | 'mcq_only' =
    req.generationMode ||
    (req.mcqSlideCount === 0 ? 'theory_only' : 'theory_and_mcq');

  const subject = (
    req.subject ||
    (focusSubject === 'english' ? 'ENGLISH GRAMMAR & VOCAB' : parsed.subject || 'GENERAL STUDIES')
  ).toUpperCase();
  const chapter = (parsed.cleanTopic || topic).toUpperCase().slice(0, 64);
  const seriesBadge = (req.seriesBadge || 'YOUTUBE LIVE BATCH').trim();
  const lectureLabel = (req.lectureLabel || 'LECTURE - 1').trim();
  const watermarkText = (req.watermarkText || 'QUIZ FLASH').trim();
  const language = req.language || 'Bilingual (English + Hindi)';

  const batchIndex = Math.max(0, Number(req.batchIndex) || 0);
  const questionOffset = Math.max(0, Number(req.questionOffset) || 0);
  const includeCover = req.includeCover !== false && batchIndex === 0;
  const includeOutro = req.includeOutro !== false;

  const targetConceptCount =
    generationMode === 'mcq_only'
      ? (batchIndex === 0 ? 1 : 0)
      : Math.min(Math.max(Number(req.conceptSlideCount) || 4, 0), 15);

  const rawMcqCount =
    generationMode === 'theory_only'
      ? 0
      : Math.min(Math.max(Number(req.mcqSlideCount ?? 5), 0), 20);

  const fallbackMcqs =
    rawMcqCount > 0 ? getOfflineFallbackQuestions(topic, rawMcqCount, req.coveredTitles || []) : [];

  const slides: any[] = [];
  if (includeCover) {
    slides.push({
      id: crypto.randomUUID(),
      layout: 'cover',
      designVariant: resolveSlideVariant(req.designVariantMode, undefined, 0),
      title: chapter,
      titleHindi: '',
      subtitle: `${subject} • ${lectureLabel} • ${
        generationMode === 'theory_only'
          ? 'Deep Concept & Elaborated Theory Class'
          : 'Complete Elaborated Theory + PYQ Lecture'
      }`,
      ribbonTag: seriesBadge,
      speakerScript: `Welcome everyone to ${lectureLabel} on ${parsed.cleanTopic || topic}. Today we will break down every concept step by step with simple real-life examples so nothing feels confusing.`
    });
  }

  const conceptBlueprints = [
    () => ({
      layout: 'theory_deep',
      title: `${parsed.cleanTopic || topic} — Deep Intuition & Core Theory (Part ${batchIndex + 1})`,
      titleHindi: 'विस्तृत अवधारणा एवं आसान व्याख्या',
      ribbonTag: 'DEEP THEORY',
      speakerScript: `Let's understand WHY this topic works the way it does before memorizing dates or formulas. Pay special attention to the real-life example below.`,
      theoryBox: {
        definitionEn: `${parsed.cleanTopic || topic} explained from scratch: understand both what happens and why examiners test the cause-and-effect link.`,
        definitionHi: `${parsed.cleanTopic || topic} की जड़ से समझ — केवल रटना नहीं, बल्कि 'क्यों और कैसे' को समझना ज़रूरी है।`,
        formulaOrRule:
          focusSubject === 'english'
            ? 'Golden Rule: Real Subject + Time Marker + Correct Helper Verb + Context Meaning'
            : 'Master Lens: Origin / Context ➔ Core Mechanism ➔ Key Exceptions ➔ Exam Impact',
        keyPointsEn: [
          `Step 1 (Foundation): Identify the primary definition and boundary conditions of ${parsed.cleanTopic || topic}.`,
          'Step 2 (Mechanism): Notice how each sub-element connects logically rather than as isolated trivia.',
          'Step 3 (Trap Alert): Most students lose marks by confusing similar-sounding terms — check the contrast carefully.'
        ],
        keyPointsHi: [
          `चरण 1 (आधार): ${parsed.cleanTopic || topic} की मूल परिभाषा और सीमाएँ स्पष्ट समझें।`,
          'चरण 2 (कार्यप्रणाली): रटने के बजाय हर बिंदु के पीछे का कारण और क्रम समझें।',
          'चरण 3 (सावधानी): समान दिखने वाले शब्दों और अपवादों में अक्सर गलती होती है।'
        ],
        realWorldExampleEn: `Analogy: Think of ${parsed.cleanTopic || topic} like a relay race — each phase hands over key changes to the next stage.`,
        realWorldExampleHi: `सरल उदाहरण: इसे एक रिले रेस की तरह समझें जहाँ हर चरण अगले बदलाव की नींव रखता है।`,
        examTipEn: 'Exam Shortcut: Eliminate extreme choices first and verify the exact trigger keyword.',
        examTipHi: 'परीक्षा ट्रिक: सबसे पहले गलत या अतिरंजित विकल्प हटाएँ और मुख्य कीवर्ड देखें।'
      }
    }),
    () => ({
      layout: 'concept_mindmap',
      title: `${parsed.cleanTopic || topic} — Visual Concept Map`,
      titleHindi: 'संपूर्ण अवधारणा माइंड-मैप',
      ribbonTag: 'MIND MAP',
      speakerScript: `Look at this 4-branch mind map. If you visualize this hub in the exam hall, you can derive almost any factual question automatically.`,
      mindmapCenter: (parsed.cleanTopic || topic).slice(0, 42),
      mindmapCenterHi: 'मुख्य केंद्र बिंदु',
      mindmapNodes: [
        {
          label: '1. Root Origin & Why',
          labelHindi: 'उत्पत्ति एवं कारण',
          detailEn: 'Why it emerged and the historical/scientific need behind its formation.',
          detailHi: 'इसकी शुरुआत क्यों हुई और इसके पीछे की मुख्य आवश्यकता क्या थी।'
        },
        {
          label: '2. Core Pillars',
          labelHindi: 'मुख्य स्तंभ',
          detailEn: 'The 3–4 structural rules, features, or discoveries defining this topic.',
          detailHi: 'वे प्रमुख नियम, खोजें या तत्व जो इस विषय की पहचान हैं।'
        },
        {
          label: '3. Real Applications',
          labelHindi: 'व्यावहारिक उपयोग',
          detailEn: 'How this concept shows up in everyday life, governance, or modern sentences.',
          detailHi: 'दैनिक जीवन या परीक्षा के प्रश्नों में इसका सीधा प्रयोग कैसे होता है।'
        },
        {
          label: '4. High-Yield Traps',
          labelHindi: 'अक्सर पूछे जाने वाले अपवाद',
          detailEn: 'Specific exceptions and dates examiners twist to create tricky options.',
          detailHi: 'वे विशेष अपवाद और तिथियाँ जहाँ छात्र अक्सर भ्रमित होते हैं।'
        }
      ]
    }),
    () => ({
      layout: 'cause_effect_chain',
      title: `${parsed.cleanTopic || topic} — Step-by-Step Mechanism Chain`,
      titleHindi: 'कारण, प्रक्रिया और परिणाम श्रृंखला',
      ribbonTag: 'CAUSE ➔ EFFECT',
      speakerScript: `Instead of cramming isolated lines, trace how Stage 1 triggers Stage 2 and creates the final outcome in Stage 3.`,
      chainSteps: [
        {
          stage: 'STAGE 1 · TRIGGER',
          title: 'Initial Cause / Condition',
          titleHindi: 'प्रारंभिक कारण',
          detailEn: `Specific conditions or rules that initiate ${parsed.cleanTopic || topic} and set the context.`,
          detailHi: `वे प्रारंभिक परिस्थितियाँ या नियम जिनसे ${parsed.cleanTopic || topic} की प्रक्रिया शुरू होती है।`
        },
        {
          stage: 'STAGE 2 · PROCESS',
          title: 'Core Mechanism & Shift',
          titleHindi: 'मुख्य प्रक्रिया एवं बदलाव',
          detailEn: 'Step-by-step transformation showing how rules interact or events unfold logically.',
          detailHi: 'चरणबद्ध परिवर्तन जो दर्शाता है कि नियम या घटनाएँ आपस में कैसे जुड़ती हैं।'
        },
        {
          stage: 'STAGE 3 · OUTCOME',
          title: 'Result & Exam Takeaway',
          titleHindi: 'अंतिम परिणाम एवं परीक्षा महत्व',
          detailEn: 'Final measurable impact and the exact fact pattern tested in competitive exams.',
          detailHi: 'अंतिम प्रभाव और वह सटीक तथ्य जो प्रतियोगी परीक्षाओं में पूछा जाता है।'
        }
      ]
    }),
    () => ({
      layout: 'infographic_stats',
      title: `${parsed.cleanTopic || topic} — Key Figures & Anchors`,
      titleHindi: 'प्रमुख आंकड़े, तिथियाँ एवं स्मरणीय तथ्य',
      ribbonTag: 'FACT ANCHORS',
      speakerScript: `Here are the high-impact numbers and anchors you should highlight in your notebook for last-minute revision.`,
      statTiles: [
        { value: '3 Core', label: 'Primary Divisions', labelHindi: 'मुख्य भाग', subtextEn: 'Always break the chapter into 3 logical layers first.', subtextHi: 'अध्याय को हमेशा 3 मुख्य भागों में बाँटकर पढ़ें।' },
        { value: '80/20', label: 'PYQ Weightage Rule', labelHindi: 'परीक्षा वेटेज', subtextEn: 'Core definitions & exceptions cover most exam questions.', subtextHi: 'मूल सिद्धांत व अपवादों से ही अधिकतर प्रश्न बनते हैं।' },
        { value: 'Step-by-Step', label: 'Zero-Confusion Flow', labelHindi: 'क्रमबद्ध समझ', subtextEn: 'Link cause before memorizing dates or sub-clauses.', subtextHi: 'तिथियों से पहले कारण और परिणाम को जोड़ें।' },
        { value: '2x Speed', label: 'Revision Recall', labelHindi: 'त्वरित रिवीजन', subtextEn: 'Use mind maps + contrast tables before mocks.', subtextHi: 'मॉक टेस्ट से पहले तुलना तालिका से दोहराएँ।' }
      ],
      statTakeawayEn: 'Bottom Line: Understanding the logic cuts memorization load by 70%.',
      statTakeawayHi: 'निष्कर्ष: अवधारणा समझने से रटने की आवश्यकता 70% कम हो जाती है।'
    }),
    () => ({
      layout: 'case_study_story',
      title: `${parsed.cleanTopic || topic} — Real-World Scenario Breakdown`,
      titleHindi: 'व्यावहारिक उदाहरण से गहरी समझ',
      ribbonTag: 'EXAMPLE & LOGIC',
      speakerScript: `Let's connect this to a relatable real-life scenario so the concept sticks permanently in your memory.`,
      caseStudy: {
        scenarioTitle: `Seeing ${parsed.cleanTopic || topic} in Action`,
        scenarioTitleHi: 'व्यावहारिक परिदृश्य विश्लेषण',
        storyEn: `Imagine encountering a real problem on ${parsed.cleanTopic || topic}: by tracing the first principle instead of guessing, every link in the solution becomes obvious.`,
        storyHi: `कल्पना कीजिए परीक्षा में इस विषय का कठिन प्रश्न आता है — यदि आप मूल सिद्धांत से शुरुआत करें तो सही उत्तर अपने आप स्पष्ट हो जाता है।`,
        whyItMattersEn: 'Examiners now test conceptual application and assertion-reasoning rather than single-word cramming.',
        whyItMattersHi: 'अब परीक्षाओं में सीधे तथ्यों के साथ-साथ कथन-कारण (Assertion-Reason) वाले प्रश्न अधिक पूछे जाते हैं।',
        takeawaysEn: [
          'Always verify the underlying condition before applying a shortcut.',
          'Compare opposite cases side-by-side to lock clarity.'
        ],
        takeawaysHi: [
          'शॉर्टकट लगाने से पहले मूल शर्त की जांच अवश्य करें।',
          'विपरीत उदाहरणों की तुलना करके भ्रम दूर करें।'
        ]
      }
    }),
    () => (
      focusSubject === 'english'
        ? {
            layout: 'english_grammar',
            title: `${parsed.cleanTopic || topic} — Deep Rules & Error Traps`,
            titleHindi: 'व्याकरण के गहन नियम एवं सामान्य त्रुटियाँ',
            ribbonTag: 'ENGLISH DEEP RULE',
            speakerScript: `Notice the difference between the wrong sentence and the right sentence — examiners set traps right at the verb-subject link.`,
            theoryBox: {
              definitionEn: `Detailed grammar walkthrough: understand WHY a structure sounds right in casual speech yet fails formal SSC/Banking grammar checks.`,
              definitionHi: `बोलचाल में सही लगने वाले वाक्य परीक्षा में क्यों गलत होते हैं, इसका सटीक कारण समझें।`,
              formulaOrRule: 'Rule Pattern: Identify True Subject + Check Time Marker + Verify Fixed Preposition',
              keyPointsEn: [
                'Words after "with, along with, as well as" do NOT change the singular/plural verb.',
                'Fixed prepositions (senior to, prefer to, abide by) override literal Hindi translation.'
              ],
              keyPointsHi: [
                '"with, along with, as well as" के बाद वाले शब्द क्रिया का वचन नहीं बदलते।',
                'फिक्स्ड प्रीपोज़िशन (जैसे senior to, prefer to) को ज्यों का त्यों याद रखें।'
              ],
              examplesCorrect: [
                '✓ The captain, along with the players, was praised for discipline.',
                '✓ She prefers classical music to loud pop songs.'
              ],
              examplesError: [
                '✗ The captain, along with the players, were praised... → Use "was"!',
                '✗ She prefers classical music than pop. → Use "to"!'
              ],
              vocabItems: [
                { word: 'Pragmatic', meaning: 'Practical & realistic (व्यावहारिक)', synonym: 'Sensible' },
                { word: 'Ephemeral', meaning: 'Short-lived, temporary (क्षणभंगुर)', synonym: 'Transient' }
              ]
            }
          }
        : {
            layout: 'flowchart_cards',
            title: `${parsed.cleanTopic || topic} — Detailed Classification (Set ${batchIndex + 1})`,
            titleHindi: 'विस्तृत वर्गीकरण एवं प्रमुख भाग',
            subtitle: 'Structured Classification & Deep Notes',
            ribbonTag: 'CLASSIFICATION',
            speakerScript: `Let's examine each division carefully—notice how each card builds logically upon the previous stage.`,
            cards: [
              {
                number: '1.',
                heading: 'Foundational Layer',
                headingHindi: 'प्रारंभिक आधार',
                bodyEn: `Core origin, timeline context, and essential defining traits of ${parsed.cleanTopic || topic}.`,
                bodyHi: `${parsed.cleanTopic || topic} की उत्पत्ति, कालक्रम और मुख्य विशेषताएँ।`
              },
              {
                number: '2.',
                heading: 'Key Mechanisms & Facts',
                headingHindi: 'प्रमुख प्रक्रिया व तथ्य',
                bodyEn: 'Important landmarks, articles, mechanisms, and cause-effect transitions.',
                bodyHi: 'महत्वपूर्ण खोजें, अनुच्छेद, कारण और परीक्षा उपयोगी बदलाव।'
              },
              {
                number: '3.',
                heading: 'Exam Exceptions & Tricks',
                headingHindi: 'अपवाद एवं परीक्षा सार',
                bodyEn: 'Common traps tested in SSC, UPSC, Railway & State PCS questions.',
                bodyHi: 'प्रतियोगी परीक्षाओं में पूछे जाने वाले अपवाद और स्मरणीय बिंदु।'
              }
            ]
          }
    )
  ];

  for (let i = 0; i < targetConceptCount; i++) {
    const templateFn = conceptBlueprints[(batchIndex * 3 + i) % conceptBlueprints.length];
    const builtSlide = templateFn();
    slides.push({
      id: crypto.randomUUID(),
      designVariant: resolveSlideVariant(req.designVariantMode, undefined, batchIndex * 7 + i + 1),
      ...builtSlide
    });
  }

  const answerRows: Array<{ qNo: number; optionLetter: string; answerText?: string }> = [];

  fallbackMcqs.forEach((q, idx) => {
    const qNo = questionOffset + idx + 1;
    const correctLetter = String.fromCharCode(65 + (q.correctAnswerIndex || 0));
    answerRows.push({
      qNo,
      optionLetter: correctLetter,
      answerText: q.options[q.correctAnswerIndex] || ''
    });

    slides.push({
      id: crypto.randomUUID(),
      layout: 'pyq_mcq',
      designVariant: resolveSlideVariant(req.designVariantMode, undefined, batchIndex * 7 + targetConceptCount + idx + 1),
      title: `Question ${qNo}`,
      ribbonTag: req.examTag || 'PYQ PRACTICE',
      speakerScript: `Let's solve Question ${qNo} carefully. Pause for 5 seconds, check every option, and understand why ${correctLetter} is the exact answer.`,
      mcq: {
        qNumber: qNo,
        questionEn: q.questionEnglish || q.question,
        questionHi: q.questionHindi || q.question,
        examTag: req.examTag || 'SSC CGL / Competitive PYQ',
        optionsEn: q.optionsEnglish || q.options,
        optionsHi: q.optionsHindi || q.options,
        correctIndex: q.correctAnswerIndex || 0,
        explanationEn: q.explanationEnglish || q.explanation,
        explanationHi: q.explanationHindi || q.explanation
      }
    });
  });

  if (includeOutro && req.includeAnswerKey !== false && answerRows.length > 0) {
    slides.push({
      id: crypto.randomUUID(),
      layout: 'answer_key',
      designVariant: resolveSlideVariant(req.designVariantMode, undefined, slides.length),
      title: 'Answer Key Summary',
      titleHindi: 'उत्तर कुंजी (Answer Key)',
      answerRows
    });
  }

  if (includeOutro) {
    slides.push({
      id: crypto.randomUUID(),
      layout: 'thank_you',
      designVariant: resolveSlideVariant(req.designVariantMode, undefined, slides.length + 1),
      title: 'Thank You!',
      titleHindi: 'धन्यवाद!',
      subtitle: 'Like, Share & Subscribe • Keep Revising Consistently!'
    });
  }

  return {
    id: crypto.randomUUID(),
    seriesBadge,
    subject,
    lectureLabel,
    chapterTitle: chapter,
    watermarkText,
    pyqBannerSubject: subject,
    language,
    generationMode,
    focusSubject,
    slides,
    questions: fallbackMcqs,
    createdAt: Date.now()
  };
}

/**
 * Generates a full or batched bilingual coaching-lecture presentation deck.
 * Supports deep student-friendly elaboration, 11 teaching layouts, 6 structural design variants,
 * and fast Vercel-safe batched generation (orchestrated up to 500 slides on the client).
 */
export async function generateServerPresentationDeck(
  req: PresentationGenerationRequest,
  customKeys?: string[]
) {
  const keys = getAvailableKeys(customKeys);
  if (keys.length === 0) {
    return buildFallbackPresentationDeck(req);
  }

  const topic = (req.topicOrPrompt || 'General Studies').trim();
  const sourceSnippet = (req.sourceText || '').trim().slice(0, 45000);
  const focusSubject: 'gs' | 'english' | 'general' =
    req.focusSubject ||
    (/english|grammar|tense|voice|narration|vocab|idiom|synonym|antonym|preposition|article/i.test(topic)
      ? 'english'
      : 'gs');
  const generationMode: 'theory_only' | 'theory_and_mcq' | 'mcq_only' =
    req.generationMode ||
    (req.mcqSlideCount === 0 ? 'theory_only' : 'theory_and_mcq');

  const batchIndex = Math.max(0, Number(req.batchIndex) || 0);
  const totalBatches = Math.max(1, Number(req.totalBatches) || 1);
  const questionOffset = Math.max(0, Number(req.questionOffset) || 0);
  const includeCover = req.includeCover !== false && batchIndex === 0;
  const includeOutro = req.includeOutro !== false;
  const coveredTitles = Array.isArray(req.coveredTitles) ? req.coveredTitles.slice(-60) : [];

  const conceptCount =
    generationMode === 'mcq_only'
      ? (batchIndex === 0 ? 1 : 0)
      : Math.min(Math.max(Number(req.conceptSlideCount) || 5, 0), 14);
  const mcqCount =
    generationMode === 'theory_only'
      ? 0
      : Math.min(Math.max(Number(req.mcqSlideCount ?? 6), 0), 16);

  const language = req.language || 'Bilingual (English + Hindi)';
  const isBilingual = /bilingual|both|hindi.*english|english.*hindi/i.test(language);
  const isHindiOnly = /^hindi$/i.test(language.trim());

  const parsed = parsePromptInstructions(topic);
  const subjectLabel = (
    req.subject ||
    (focusSubject === 'english' ? 'ENGLISH GRAMMAR & VOCAB' : parsed.subject || 'GENERAL STUDIES')
  ).trim().toUpperCase();
  const seriesBadge = (req.seriesBadge || 'MASTER BATCH 5.0').trim();
  const lectureLabel = (req.lectureLabel || 'LECTURE - 1').trim();
  const examTag = (req.examTag || parsed.targetExams.join(' / ') || 'SSC CGL / UPSC / State PCS').trim();

  const langRule = isBilingual
    ? `STRICT BILINGUAL MANDATE (matching top Indian YouTube coaching slides):
- Provide detailed, crystal-clear English in En fields AND warm, natural Devanagari Hindi in Hi fields (so students truly grasp every idea!).`
    : isHindiOnly
      ? `STRICT HINDI MANDATE:
- Populate primary text AND Hindi fields in clear, easy-to-understand Devanagari Hindi.`
      : `STRICT ENGLISH MANDATE:
- Populate all text cleanly in easy, student-friendly English (keep Hindi fields empty strings "").`;

  const batchContextRule = totalBatches > 1
    ? `\nMULTI-PART MASTER DECK CONTEXT (BATCH ${batchIndex + 1} of ${totalBatches}):
- You are generating Part ${batchIndex + 1} of a comprehensive ${totalBatches}-part mega-lecture on "${topic}".
- Progress deeply into NEW sub-topics, micro-concepts, advanced rules, regional/chronological layers, edge cases, and distinct PYQs not covered before.
${coveredTitles.length > 0 ? `- CRITICAL NON-REPETITION LIST (DO NOT repeat these already-covered slide headings/questions):\n${coveredTitles.map((t) => `  · ${t}`).join('\n')}` : ''}`
    : '';

  const elaborationMandate = `
DEEP TEACHING & ELABORATION MANDATE (CRITICAL FOR STUDENT UNDERSTANDING):
1. NEVER write cryptic 3-word bullet points or dry dictionary fragments. ALWAYS ELABORATE clearly so even an absolute beginner understands *WHAT it means*, *WHY it happens*, and *HOW to apply it*.
2. Use relatable analogies, concrete examples ('realWorldExampleEn' / 'realWorldExampleHi'), step-by-step cause-and-effect reasoning, and clear memory tricks ('examTipEn' / 'examTipHi').
3. For EVERY concept slide AND MCQ slide, include a warm 2–3 sentence 'speakerScript' (spoken teacher voice for YouTube teleprompter & student audio read-aloud) explaining the intuition naturally.
4. Keep text crisp enough to fit inside a 16:9 slide cleanly without truncation (keyPoints: 3 well-crafted explanatory sentences of ~100-145 chars each; card bodies ~95-130 chars each; MCQ explanations ~150-220 chars explaining BOTH why the right option works and why traps are wrong).`;

  const subjectGuide =
    focusSubject === 'english'
      ? `SUBJECT SPECIALIZATION — ENGLISH TEACHER YOUTUBE CLASS:
- Teach Grammar & Vocab deeply: explain WHY a rule applies in sentence context, contrast common Hinglish translation mistakes vs standard English, and include 'english_grammar' slides with 'formulaOrRule', 'examplesCorrect', 'examplesError', and 'vocabItems'.`
      : `SUBJECT SPECIALIZATION — GS / GK TEACHER YOUTUBE CLASS:
- Teach concepts causally and narratively: explain historical/constitutional/scientific WHY behind facts, include accurate dates/articles/sites/discoverers, and use memorable Hindi/English tricks.`;

  const modeInstruction =
    generationMode === 'theory_only'
      ? `GENERATION MODE: THEORY ONLY!
- Do NOT generate any MCQs: return 'mcqSlides': [] (empty array).
- Dedicate ALL ${conceptCount} slides purely to richly elaborated teaching theory, mind maps, causal chains, infographic facts, case studies, tricks & comparisons.`
      : generationMode === 'mcq_only'
        ? `GENERATION MODE: QUESTIONS / PYQ DRILL!
- Generate ${conceptCount} brief context/strategy slide(s) and ${mcqCount} thoroughly explained 'pyq_mcq' slides.`
        : `GENERATION MODE: ELABORATED THEORY + PRACTICE QUESTIONS!
- Generate ${conceptCount} deeply elaborated teaching slides FIRST, followed by ${mcqCount} exam-grade 'pyq_mcq' slides with deep explanations.`;

  const enabledLayouts: string[] = [
    'theory_deep',
    'concept_mindmap',
    'cause_effect_chain',
    'infographic_stats',
    'case_study_story',
    'mnemonic_tricks',
    'bullet_sites',
  ];
  if (focusSubject === 'english') enabledLayouts.push('english_grammar');
  if (req.includeFlowcharts !== false) enabledLayouts.push('flowchart_cards');
  if (req.includeTimeline !== false) enabledLayouts.push('timeline');
  if (req.includeComparison !== false) enabledLayouts.push('comparison_two_col');

  const designModeNote =
    req.designVariantMode && req.designVariantMode !== 'auto_mix'
      ? `Use designVariant "${req.designVariantMode}" across slides.`
      : `VARY 'designVariant' across slides using a creative mix of: 'classic_frame', 'diagonal_hero', 'editorial_magazine', 'bento_modern', 'chalkboard_sketch', 'blueprint_tech' so slides look structurally unique!`;

  const promptContent = `You are an elite Indian YouTube educator & curriculum designer creating deeply elaborated, visually diverse 16:9 classroom slides for teaching ${
    focusSubject === 'english' ? 'English Grammar & Vocabulary' : 'General Studies (GS/GK)'
  }.

REQUEST PARAMETERS:
- Topic / Prompt: "${topic}"
- Subject Banner Name: "${subjectLabel}"
- Series / Channel Batch Pill: "${seriesBadge}"
- Lecture Tag: "${lectureLabel}"
- Target Exam Standard: "${examTag}"
- Difficulty: "${req.difficulty || 'medium'}"
- Concept / Theory Slides Requested in This Call: EXACTLY ${conceptCount}
- PYQ / MCQ Slides Requested in This Call: EXACTLY ${mcqCount}
${sourceSnippet ? `\nREFERENCE NOTES / PDF CONTENT TO EXTRACT FROM:\n"""\n${sourceSnippet}\n"""\n` : ''}
${batchContextRule}
${elaborationMandate}

${modeInstruction}

${subjectGuide}

STRUCTURAL VARIETY & LAYOUT MANDATES:
- Mix layouts dynamically across the batch using: ${enabledLayouts.map((l) => `'${l}'`).join(', ')}. Avoid repeating the exact same layout twice in a row!
- Layout field rules:
  · 'theory_deep' / 'english_grammar': MUST populate 'theoryBox' (with 'definitionEn', 'definitionHi', 'formulaOrRule', 'keyPointsEn', 'keyPointsHi', 'realWorldExampleEn', 'realWorldExampleHi', 'examTipEn', 'examTipHi').
  · 'concept_mindmap': MUST populate 'mindmapCenter', 'mindmapCenterHi', and 4 'mindmapNodes' (each with 'label', 'labelHindi', 'detailEn', 'detailHi').
  · 'cause_effect_chain': MUST populate 3 'chainSteps' (Cause ➔ Mechanism ➔ Result, each with 'stage', 'title', 'titleHindi', 'detailEn', 'detailHi').
  · 'infographic_stats': MUST populate 4 'statTiles' (bold 'value', 'label', 'labelHindi', 'subtextEn', 'subtextHi') + 'statTakeawayEn' / 'statTakeawayHi'.
  · 'case_study_story': MUST populate 'caseStudy' ('scenarioTitle', 'scenarioTitleHi', 'storyEn', 'storyHi', 'whyItMattersEn', 'whyItMattersHi', 'takeawaysEn', 'takeawaysHi').
  · 'flowchart_cards' / 'timeline': MUST populate 3–4 'cards'.
  · 'comparison_two_col': MUST populate 2 'columns'.
  · 'mnemonic_tricks' / 'bullet_sites': MUST populate 3–4 'bullets'.
- ${designModeNote}
- If mcqCount > 0: every 'pyq_mcq' slide must have 'examTag', 4 options in 'optionsEn' (and 'optionsHi' if bilingual), 0-indexed 'correctIndex' (0-3), elaborated 'explanationEn'/'explanationHi', and 'speakerScript'.

${langRule}

Return valid JSON strictly matching the responseSchema.`;

  try {
    const modelsToTry = Array.from(new Set(['gemini-4-hydrogen', 'gemini-3.5-flash-lite', PRIMARY_MODEL, ...FALLBACK_MODELS]));
    const rawResult = await executeWithRetry(async (ai) => {
      let lastErr: any = null;
      for (const model of modelsToTry) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: promptContent,
            config: {
              temperature: 0.72,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  chapterTitle: { type: Type.STRING },
                  chapterTitleHindi: { type: Type.STRING },
                  coverSubtitle: { type: Type.STRING },
                  pyqBannerSubject: { type: Type.STRING },
                  conceptSlides: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        layout: { type: Type.STRING },
                        designVariant: { type: Type.STRING },
                        title: { type: Type.STRING },
                        titleHindi: { type: Type.STRING },
                        subtitle: { type: Type.STRING },
                        ribbonTag: { type: Type.STRING },
                        speakerScript: { type: Type.STRING },
                        cards: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              number: { type: Type.STRING },
                              heading: { type: Type.STRING },
                              headingHindi: { type: Type.STRING },
                              bodyEn: { type: Type.STRING },
                              bodyHi: { type: Type.STRING }
                            },
                            required: ['heading', 'bodyEn']
                          }
                        },
                        bullets: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              textEn: { type: Type.STRING },
                              textHi: { type: Type.STRING },
                              highlight: { type: Type.BOOLEAN }
                            },
                            required: ['textEn']
                          }
                        },
                        columns: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              header: { type: Type.STRING },
                              headerHindi: { type: Type.STRING },
                              items: {
                                type: Type.ARRAY,
                                items: {
                                  type: Type.OBJECT,
                                  properties: {
                                    en: { type: Type.STRING },
                                    hi: { type: Type.STRING }
                                  },
                                  required: ['en']
                                }
                              }
                            },
                            required: ['header', 'items']
                          }
                        },
                        theoryBox: {
                          type: Type.OBJECT,
                          properties: {
                            definitionEn: { type: Type.STRING },
                            definitionHi: { type: Type.STRING },
                            formulaOrRule: { type: Type.STRING },
                            keyPointsEn: { type: Type.ARRAY, items: { type: Type.STRING } },
                            keyPointsHi: { type: Type.ARRAY, items: { type: Type.STRING } },
                            realWorldExampleEn: { type: Type.STRING },
                            realWorldExampleHi: { type: Type.STRING },
                            examTipEn: { type: Type.STRING },
                            examTipHi: { type: Type.STRING },
                            examplesCorrect: { type: Type.ARRAY, items: { type: Type.STRING } },
                            examplesError: { type: Type.ARRAY, items: { type: Type.STRING } },
                            vocabItems: {
                              type: Type.ARRAY,
                              items: {
                                type: Type.OBJECT,
                                properties: {
                                  word: { type: Type.STRING },
                                  meaning: { type: Type.STRING },
                                  synonym: { type: Type.STRING }
                                },
                                required: ['word', 'meaning']
                              }
                            }
                          },
                          required: ['definitionEn', 'keyPointsEn']
                        },
                        mindmapCenter: { type: Type.STRING },
                        mindmapCenterHi: { type: Type.STRING },
                        mindmapNodes: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              label: { type: Type.STRING },
                              labelHindi: { type: Type.STRING },
                              detailEn: { type: Type.STRING },
                              detailHi: { type: Type.STRING }
                            },
                            required: ['label', 'detailEn']
                          }
                        },
                        chainSteps: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              stage: { type: Type.STRING },
                              title: { type: Type.STRING },
                              titleHindi: { type: Type.STRING },
                              detailEn: { type: Type.STRING },
                              detailHi: { type: Type.STRING }
                            },
                            required: ['stage', 'title', 'detailEn']
                          }
                        },
                        statTiles: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              value: { type: Type.STRING },
                              label: { type: Type.STRING },
                              labelHindi: { type: Type.STRING },
                              subtextEn: { type: Type.STRING },
                              subtextHi: { type: Type.STRING }
                            },
                            required: ['value', 'label', 'subtextEn']
                          }
                        },
                        statTakeawayEn: { type: Type.STRING },
                        statTakeawayHi: { type: Type.STRING },
                        caseStudy: {
                          type: Type.OBJECT,
                          properties: {
                            scenarioTitle: { type: Type.STRING },
                            scenarioTitleHi: { type: Type.STRING },
                            storyEn: { type: Type.STRING },
                            storyHi: { type: Type.STRING },
                            whyItMattersEn: { type: Type.STRING },
                            whyItMattersHi: { type: Type.STRING },
                            takeawaysEn: { type: Type.ARRAY, items: { type: Type.STRING } },
                            takeawaysHi: { type: Type.ARRAY, items: { type: Type.STRING } }
                          },
                          required: ['scenarioTitle', 'storyEn', 'whyItMattersEn', 'takeawaysEn']
                        }
                      },
                      required: ['layout', 'title']
                    }
                  },
                  mcqSlides: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        questionEn: { type: Type.STRING },
                        questionHi: { type: Type.STRING },
                        examTag: { type: Type.STRING },
                        speakerScript: { type: Type.STRING },
                        optionsEn: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          minItems: 4,
                          maxItems: 4
                        },
                        optionsHi: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                          minItems: 4,
                          maxItems: 4
                        },
                        correctIndex: { type: Type.INTEGER },
                        explanationEn: { type: Type.STRING },
                        explanationHi: { type: Type.STRING }
                      },
                      required: ['questionEn', 'optionsEn', 'correctIndex']
                    }
                  }
                },
                required: ['chapterTitle', 'conceptSlides', 'mcqSlides']
              }
            }
          });
          if (response.text) {
            return JSON.parse(response.text);
          }
        } catch (err) {
          lastErr = err;
          continue;
        }
      }
      throw lastErr || new Error('Presentation generation returned empty response');
    }, customKeys);

    const chapterTitle = (rawResult.chapterTitle || parsed.cleanTopic || topic).toUpperCase();
    const slides: any[] = [];

    if (includeCover) {
      slides.push({
        id: crypto.randomUUID(),
        layout: 'cover',
        designVariant: resolveSlideVariant(req.designVariantMode, undefined, 0),
        title: chapterTitle,
        titleHindi: rawResult.chapterTitleHindi || '',
        subtitle:
          rawResult.coverSubtitle ||
          `${subjectLabel} • ${lectureLabel} • ${
            generationMode === 'theory_only' ? 'Complete Elaborated Theory Class' : 'Complete Theory + PYQ Deck'
          }`,
        ribbonTag: seriesBadge,
        speakerScript: `Welcome to ${lectureLabel} on ${chapterTitle}. Let's explore every concept thoroughly with real-life examples and high-yield exam insights.`
      });
    }

    const allowedLayouts = new Set([
      'flowchart_cards',
      'bullet_sites',
      'timeline',
      'comparison_two_col',
      'theory_deep',
      'mnemonic_tricks',
      'english_grammar',
      'concept_mindmap',
      'cause_effect_chain',
      'infographic_stats',
      'case_study_story',
    ]);

    const conceptSlides = Array.isArray(rawResult.conceptSlides) ? rawResult.conceptSlides : [];
    conceptSlides.forEach((cs: any, idx: number) => {
      let layout = allowedLayouts.has(cs.layout) ? cs.layout : 'theory_deep';

      // Graceful structural fallback if a layout is missing its primary payload
      if ((layout === 'flowchart_cards' || layout === 'timeline') && (!Array.isArray(cs.cards) || cs.cards.length === 0)) {
        layout = cs.theoryBox ? 'theory_deep' : Array.isArray(cs.bullets) && cs.bullets.length > 0 ? 'bullet_sites' : 'flowchart_cards';
      }
      if (layout === 'comparison_two_col' && (!Array.isArray(cs.columns) || cs.columns.length < 2)) {
        layout = cs.theoryBox ? 'theory_deep' : Array.isArray(cs.bullets) && cs.bullets.length > 0 ? 'bullet_sites' : 'flowchart_cards';
      }
      if ((layout === 'theory_deep' || layout === 'english_grammar') && !cs.theoryBox) {
        layout = Array.isArray(cs.mindmapNodes) && cs.mindmapNodes.length > 0
          ? 'concept_mindmap'
          : Array.isArray(cs.bullets) && cs.bullets.length > 0
            ? 'bullet_sites'
            : 'flowchart_cards';
      }
      if (layout === 'concept_mindmap' && (!Array.isArray(cs.mindmapNodes) || cs.mindmapNodes.length === 0)) {
        layout = cs.theoryBox ? 'theory_deep' : 'flowchart_cards';
      }
      if (layout === 'cause_effect_chain' && (!Array.isArray(cs.chainSteps) || cs.chainSteps.length === 0)) {
        layout = cs.theoryBox ? 'theory_deep' : 'flowchart_cards';
      }
      if (layout === 'infographic_stats' && (!Array.isArray(cs.statTiles) || cs.statTiles.length === 0)) {
        layout = cs.theoryBox ? 'theory_deep' : 'bullet_sites';
      }
      if (layout === 'case_study_story' && !cs.caseStudy) {
        layout = cs.theoryBox ? 'theory_deep' : 'bullet_sites';
      }

      const defaultRibbon =
        layout === 'theory_deep'
          ? 'DEEP THEORY'
          : layout === 'english_grammar'
            ? 'GRAMMAR RULE'
            : layout === 'mnemonic_tricks'
              ? 'MEMORY TRICK'
              : layout === 'concept_mindmap'
                ? 'MIND MAP'
                : layout === 'cause_effect_chain'
                  ? 'CAUSE ➔ EFFECT'
                  : layout === 'infographic_stats'
                    ? 'FACT ANCHORS'
                    : layout === 'case_study_story'
                      ? 'CASE EXAMPLE'
                      : layout === 'bullet_sites'
                        ? 'KEY FACTS'
                        : '';

      slides.push({
        id: crypto.randomUUID(),
        layout,
        designVariant: resolveSlideVariant(req.designVariantMode, cs.designVariant, batchIndex * 11 + idx + 1),
        title: cs.title || chapterTitle,
        titleHindi: cs.titleHindi || '',
        subtitle: cs.subtitle || '',
        ribbonTag: cs.ribbonTag || defaultRibbon,
        speakerScript: cs.speakerScript || '',
        cards: Array.isArray(cs.cards) ? cs.cards.slice(0, 4) : undefined,
        bullets: Array.isArray(cs.bullets) ? cs.bullets.slice(0, 4) : undefined,
        columns: Array.isArray(cs.columns) ? cs.columns.slice(0, 2) : undefined,
        theoryBox: cs.theoryBox || undefined,
        mindmapCenter: cs.mindmapCenter || undefined,
        mindmapCenterHi: cs.mindmapCenterHi || undefined,
        mindmapNodes: Array.isArray(cs.mindmapNodes) ? cs.mindmapNodes.slice(0, 4) : undefined,
        chainSteps: Array.isArray(cs.chainSteps) ? cs.chainSteps.slice(0, 3) : undefined,
        statTiles: Array.isArray(cs.statTiles) ? cs.statTiles.slice(0, 4) : undefined,
        statTakeawayEn: cs.statTakeawayEn || undefined,
        statTakeawayHi: cs.statTakeawayHi || undefined,
        caseStudy: cs.caseStudy || undefined,
      });
    });

    const mcqList =
      generationMode === 'theory_only' || mcqCount === 0
        ? []
        : Array.isArray(rawResult.mcqSlides)
          ? rawResult.mcqSlides.slice(0, mcqCount)
          : [];
    const answerRows: Array<{ qNo: number; optionLetter: string; answerText?: string }> = [];
    const quizQuestions: QuestionData[] = [];

    mcqList.forEach((m: any, idx: number) => {
      const qNo = questionOffset + idx + 1;
      const optionsEn = Array.isArray(m.optionsEn) && m.optionsEn.length === 4 ? m.optionsEn : ['Option A', 'Option B', 'Option C', 'Option D'];
      const optionsHi = Array.isArray(m.optionsHi) && m.optionsHi.length === 4 ? m.optionsHi : undefined;
      const safeIdx = typeof m.correctIndex === 'number' && m.correctIndex >= 0 && m.correctIndex < 4 ? m.correctIndex : 0;
      const letter = String.fromCharCode(65 + safeIdx);

      answerRows.push({
        qNo,
        optionLetter: letter,
        answerText: optionsEn[safeIdx]
      });

      const qObj: QuestionData = {
        id: crypto.randomUUID(),
        question: m.questionEn || '',
        options: optionsEn,
        correctAnswerIndex: safeIdx,
        explanation: m.explanationEn || '',
        questionEnglish: m.questionEn || '',
        optionsEnglish: optionsEn,
        explanationEnglish: m.explanationEn || '',
        questionHindi: m.questionHi || undefined,
        optionsHindi: optionsHi,
        explanationHindi: m.explanationHi || undefined
      };
      quizQuestions.push(qObj);

      slides.push({
        id: crypto.randomUUID(),
        layout: 'pyq_mcq',
        designVariant: resolveSlideVariant(req.designVariantMode, undefined, batchIndex * 11 + conceptSlides.length + idx + 1),
        title: `Question ${qNo}`,
        ribbonTag: m.examTag || examTag,
        speakerScript: m.speakerScript || '',
        mcq: {
          qNumber: qNo,
          questionEn: m.questionEn || '',
          questionHi: m.questionHi || '',
          examTag: m.examTag || examTag,
          optionsEn,
          optionsHi,
          correctIndex: safeIdx,
          explanationEn: m.explanationEn || '',
          explanationHi: m.explanationHi || ''
        }
      });
    });

    if (includeOutro && req.includeAnswerKey !== false && answerRows.length > 0) {
      slides.push({
        id: crypto.randomUUID(),
        layout: 'answer_key',
        designVariant: resolveSlideVariant(req.designVariantMode, undefined, slides.length),
        title: 'Answer Key Summary',
        titleHindi: 'उत्तर कुंजी (Answer Key)',
        answerRows
      });
    }

    if (includeOutro) {
      slides.push({
        id: crypto.randomUUID(),
        layout: 'thank_you',
        designVariant: resolveSlideVariant(req.designVariantMode, undefined, slides.length + 1),
        title: 'Thank You!',
        titleHindi: 'धन्यवाद!',
        subtitle: `${seriesBadge} • ${subjectLabel} • Like, Share & Subscribe!`
      });
    }

    return {
      id: crypto.randomUUID(),
      seriesBadge,
      subject: subjectLabel,
      lectureLabel,
      chapterTitle,
      chapterTitleHindi: rawResult.chapterTitleHindi || '',
      watermarkText: (req.watermarkText || 'QUIZ FLASH').trim(),
      pyqBannerSubject: rawResult.pyqBannerSubject || subjectLabel,
      language,
      generationMode,
      focusSubject,
      slides,
      questions: quizQuestions,
      createdAt: Date.now()
    };
  } catch (err) {
    console.warn('[AI Backend] Presentation generation fallback triggered:', err);
    return buildFallbackPresentationDeck(req);
  }
}

