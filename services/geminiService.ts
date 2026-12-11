import { Quiz, Question, LectureSlideDeck } from "../types";
import { GoogleGenAI, Type } from "@google/genai";
import { getEngineUniqueQuestions, normalizeQuestionKey } from "./uniqueQuestionEngine";
import { parsePromptInstructions } from "./promptParser";

export const PRIMARY_MODEL = 'gemini-3.8-flash';
export const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-flash-latest',
  'gemini-3.1-flash-lite',
  'gemini-3.1-pro-preview'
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

export function normalizeQuestionCorrectIndex(question: Partial<Question> & Record<string, any>): number {
  const opts = Array.isArray(question.options) ? question.options : [];
  const optsHi = Array.isArray(question.optionsHindi) ? question.optionsHindi : [];
  const optsEn = Array.isArray(question.optionsEnglish) ? question.optionsEnglish : [];
  const maxLen = Math.max(opts.length, optsHi.length, optsEn.length, 4);

  // 1. Direct number check
  if (typeof question.correctAnswerIndex === 'number' && !isNaN(question.correctAnswerIndex)) {
    if (question.correctAnswerIndex >= 0 && question.correctAnswerIndex < maxLen) {
      return question.correctAnswerIndex;
    }
    // Check if 1-indexed (e.g., 1..4 when maxLen is 4)
    if (question.correctAnswerIndex >= 1 && question.correctAnswerIndex <= maxLen) {
      return question.correctAnswerIndex - 1;
    }
  }

  // 2. String numeric check on correctAnswerIndex
  const rawIdxStr = String(question.correctAnswerIndex ?? '').trim();
  if (/^[0-3]$/.test(rawIdxStr)) {
    const parsed = parseInt(rawIdxStr, 10);
    if (parsed >= 0 && parsed < maxLen) return parsed;
  }
  if (/^[1-4]$/.test(rawIdxStr) && (rawIdxStr === String(maxLen) || rawIdxStr === '4')) {
    return parseInt(rawIdxStr, 10) - 1;
  }

  // 3. Check alternative fields: correctAnswer, answer, correct_answer, correctOption, correct_option
  const altKey = question.correctAnswer ?? question.answer ?? question.correct_answer ?? question.correctOption ?? question.correct_option;
  if (typeof altKey === 'number' && !isNaN(altKey)) {
    if (altKey >= 0 && altKey < maxLen) return altKey;
    if (altKey >= 1 && altKey <= maxLen) return altKey - 1;
  }

  if (typeof altKey === 'string') {
    const trimmed = altKey.trim();
    if (/^[0-3]$/.test(trimmed)) {
      return parseInt(trimmed, 10);
    }
    if (/^[1-4]$/.test(trimmed)) {
      return parseInt(trimmed, 10) - 1;
    }
    // Option A, Option B, etc.
    const letterMatch = trimmed.match(/^(?:option\s*)?([a-dA-D])(?:\b|\.|\))/i);
    if (letterMatch) {
      const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
      if (idx >= 0 && idx < maxLen) return idx;
    }
    // Check match against option strings
    const allOptLists = [opts, optsHi, optsEn];
    for (const optList of allOptLists) {
      if (Array.isArray(optList)) {
        const found = optList.findIndex(o => typeof o === 'string' && o.trim().toLowerCase() === trimmed.toLowerCase());
        if (found !== -1) return found;
      }
    }
  }

  return 0;
}

export function randomizeQuestionOptions(question: Question): Question {
  const originalOptions = [...(question.options || [])];
  if (originalOptions.length <= 1) return question;

  const originalCorrectIndex = normalizeQuestionCorrectIndex(question);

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

function getOfflineFallbackQuestions(prompt: string, count: number = 6, history: string[] = []): Question[] {
  const generated = getEngineUniqueQuestions(prompt, count, history);
  const questions: Question[] = generated.map(q => ({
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
export async function generateBatchQuestions(
  prompt: string,
  history: string[] = [],
  count: number = 6,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium'
): Promise<Question[]> {
  const historyKeys = new Set(history.map(normalizeQuestionKey).filter(Boolean));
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
          const seen = new Set<string>();
          const uniqueBatch: Question[] = [];
          for (const q of data.questions) {
            const k = normalizeQuestionKey(q.question);
            if (!k || historyKeys.has(k) || seen.has(k)) continue;
            seen.add(k);
            uniqueBatch.push(q);
          }
          if (uniqueBatch.length >= count) {
            return uniqueBatch.slice(0, count);
          }
          // If fewer unique questions, fill the rest with unique fallback questions
          const needed = count - uniqueBatch.length;
          const combinedHist = [...history, ...uniqueBatch.map(q => q.question)];
          const fill = getOfflineFallbackQuestions(prompt, needed, combinedHist);
          return [...uniqueBatch, ...fill];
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
            ? `Avoid repeating these previous questions:\n${history.slice(-30).map(h => `- ${h}`).join('\n')}`
            : '';

          const parsedInstruction = parsePromptInstructions(prompt);
          const response = await ai.models.generateContent({
            model,
            contents: `You are an elite competitive examination paper setter (UPSC, SSC CGL/CHSL, Railways, Teaching CTET/JTET, State PSC).

EXAM SPECIFICATIONS & INSTRUCTIONS:
- User Prompt Instructions: "${prompt}"
- Academic Subject: "${parsedInstruction.subject}"
- Pure Academic Topic: "${parsedInstruction.cleanTopic}"
- Target Exam: "${parsedInstruction.targetExams.join(', ') || 'Competitive Exams (SSC CGL / Teaching / State PSC)'}"
- Question Style: "${parsedInstruction.isPyq ? 'Authentic Previous Year Questions (PYQs) pattern' : 'Standard exam questions'}"
- Target Language: ${language}
- Difficulty Level: ${difficulty}

${historyNote}

CRITICAL STRICT SUBJECT & TOPIC BOUNDARY MANDATE (NO OUT-OF-SUBJECT MIXING):
1. User requested Subject: "${parsedInstruction.subject}" and Topic: "${parsedInstruction.cleanTopic}".
2. EVERY SINGLE QUESTION generated in this batch MUST be 100% strictly about "${parsedInstruction.cleanTopic}" / "${parsedInstruction.subject}".
3. YOU ARE STRICTLY FORBIDDEN from including questions from any other subject (e.g., DO NOT put Polity, Physics, Chemistry, Biology, Math, or Reasoning questions inside a History / Delhi Sultanate quiz)!
4. Formulate authentic Previous Year Questions (PYQ) patterns that have appeared in competitive exams (SSC CGL/CHSL, UPSC, State PSC, BPSC, RRB NTPC, CTET).
5. Vary PYQ question types across the batch (e.g., administrative terms, rulers & dynasties, battles, monuments, books & travellers, chronological order).
6. DO NOT repeat the user's instructions or phrases like "Subject history", "for SSC CGL", "cover all the types" in the question stem or options!
7. Generate exactly ${count} completely UNIQUE, distinct, high-quality MCQs.
8. Each question must have EXACTLY 4 plausible options, with 0-indexed 'correctAnswerIndex'.
6. SYSTEMATIC EXPLANATION (NO STORY/ESSAY): Never write a single long paragraph. Separate explanation into logical sections using EMPTY LINES (\n\n), bullet points (•), and bold keywords for highlighting.
7. HIGHLIGHTING IN EXPLANATION: Wrap 1-3 key terms/concepts in the explanation with **bold** Markdown.
8. Structure format:
**🎯 Core Concept:** [Definition with **bold terms**]

**✅ Why Correct:**
• [Direct reason]

**🚫 Trap Analysis:**
• [Why other choices are incorrect]

**📌 Key Takeaways:**
• [Point with **bold terms**]
9. Output strict JSON matching schema.`,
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
            const seen = new Set<string>();
            const uniqueClientBatch: Question[] = [];
            for (const q of parsed.questions) {
              const k = normalizeQuestionKey(q.question);
              if (!k || historyKeys.has(k) || seen.has(k)) continue;
              seen.add(k);
              uniqueClientBatch.push(randomizeQuestionOptions({ ...q, id: crypto.randomUUID() }));
            }
            if (uniqueClientBatch.length >= count) {
              return uniqueClientBatch.slice(0, count);
            }
            const needed = count - uniqueClientBatch.length;
            const combinedHist = [...history, ...uniqueClientBatch.map(q => q.question)];
            const fill = getOfflineFallbackQuestions(prompt, needed, combinedHist);
            return [...uniqueClientBatch, ...fill];
          }
        } catch (_) {
          continue;
        }
      }
    }
  }

  console.warn('AI generation reached quota limit or failed. Returning robust unique offline fallback quiz questions.');
  return getOfflineFallbackQuestions(prompt, count, history);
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
 * Infinite mode initializer: generates initial questions fast, sets up per-quiz infinite stream.
 */
export async function generateQuizFromPrompt(
  prompt: string,
  count: number = 3,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium',
  history: string[] = []
): Promise<Quiz> {
  const targetCount = count && count > 0 ? count : 3;
  const parsed = parsePromptInstructions(prompt);

  // First attempt backend generation with server-side keys
  try {
    const res = await fetch('/api/ai/generate-from-prompt', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ prompt, count: targetCount, language, difficulty, history })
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

  const initialQuestions = await generateBatchQuestions(prompt, history, targetCount, language, difficulty);
  return {
    id: crypto.randomUUID(),
    title: parsed.cleanTopic || `Quiz on ${prompt}`,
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
Use clean bullet points with emojis and bold labels:
- **🎯 Verified Correct Answer:** [Option & short direct summary]
- **💡 Core Concept Breakdown:** Deep, intuitive explanation of the concept in ${language}.
${userSelectedOption !== null && userSelectedOption !== undefined && userSelectedOption !== question.correctAnswerIndex ? `- **⚠️ Mistake Analysis:** Why student's pick (${selectedText}) was wrong.` : ''}
- **📌 Memory Trick / Exam Tip:** Handy shortcut, mnemonic, or high-yield exam point.
- **⚡ Quick Concept Check:** One quick 1-line follow-up quiz question.

STRICT RULES:
- NEVER use raw '#' or markdown hashtags (like '#', '##', '###').
- Do NOT use harsh highlighters or excessive markup. Keep text crisp and readable.`,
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
  language: string = 'English'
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

  throw new Error("Translation failed: Backend API error or rate limited, and no client API keys are configured.");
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



export async function generateQuizFromImage(
  base64Image: string,
  mimeType: string,
  prompt: string,
  count: number = 3,
  language: string = 'English',
  difficulty: 'easy' | 'medium' | 'hard' = 'medium'
): Promise<Quiz> {
  try {
    const res = await fetch('/api/ai/generate-from-image', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ base64Image, mimeType, prompt, count, language, difficulty })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to generate quiz from image');
    }
    return await res.json();
  } catch (err: any) {
    console.error('generateQuizFromImage error:', err);
    throw err;
  }
}

export async function askTutorDoubt(
  questionData: Question,
  userDoubt: string
): Promise<string> {
  try {
    const res = await fetch('/api/ai/ask-tutor', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ questionData, userDoubt })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to ask tutor');
    }
    const data = await res.json();
    return data.answer;
  } catch (err: any) {
    console.error('askTutorDoubt error:', err);
    throw err;
  }
}

export interface GeneratePresentationPayload {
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
  batchIndex?: number;
  totalBatches?: number;
  coveredTitles?: string[];
  questionOffset?: number;
  includeCover?: boolean;
  includeOutro?: boolean;
  designVariantMode?: 'auto_mix' | import('../types').SlideDesignVariant;
  elaborationLevel?: 'deep' | 'standard';
}

export async function generatePresentationDeck(
  payload: GeneratePresentationPayload,
  signal?: AbortSignal
): Promise<LectureSlideDeck> {
  const res = await fetch('/api/ai/generate-presentation', {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    await handleResponseError(res, 'Failed to generate AI presentation deck');
  }

  const data = await res.json();
  if (!data?.deck) {
    throw new Error('Server returned an empty presentation deck.');
  }
  return data.deck as LectureSlideDeck;
}

export interface LargePresentationProgress {
  partialDeck: LectureSlideDeck;
  completedSlides: number;
  targetSlides: number;
  currentBatch: number;
  totalBatches: number;
  statusText: string;
}

/**
 * Generates 1 to 500 slides reliably across sequential Vercel-safe batches (~10-14 slides per call).
 * Streams partial decks live via `onProgress` and gracefully keeps generated slides if aborted.
 */
export async function generateLargePresentationDeck(
  payload: GeneratePresentationPayload,
  onProgress?: (progress: LargePresentationProgress) => void,
  signal?: AbortSignal
): Promise<LectureSlideDeck> {
  const mode = payload.generationMode || 'theory_and_mcq';
  const requestedConcepts =
    mode === 'mcq_only'
      ? Math.min(Math.max(Number(payload.conceptSlideCount ?? 1), 1), 5)
      : Math.min(Math.max(Number(payload.conceptSlideCount ?? 6), 1), 500);
  const requestedMcqs =
    mode === 'theory_only'
      ? 0
      : Math.min(Math.max(Number(payload.mcqSlideCount ?? 5), 0), 500);

  // Clamp combined target content slides to 500 max
  const totalConceptTarget = Math.min(requestedConcepts, 500);
  const totalMcqTarget = Math.min(requestedMcqs, Math.max(0, 500 - totalConceptTarget));

  // Fast single-shot path when total slides fit cleanly inside one Vercel serverless execution
  if (totalConceptTarget <= 12 && totalMcqTarget <= 14) {
    const singleDeck = await generatePresentationDeck(
      {
        ...payload,
        conceptSlideCount: totalConceptTarget,
        mcqSlideCount: totalMcqTarget,
        batchIndex: 0,
        totalBatches: 1,
        includeCover: true,
        includeOutro: true,
      },
      signal
    );
    onProgress?.({
      partialDeck: singleDeck,
      completedSlides: singleDeck.slides.length,
      targetSlides: singleDeck.slides.length,
      currentBatch: 1,
      totalBatches: 1,
      statusText: `Completed ${singleDeck.slides.length} slides!`,
    });
    return singleDeck;
  }

  // Plan balanced sequential batches (<= 8 concepts + <= 10 MCQs per batch for ~8-15s responses)
  const MAX_CONCEPTS_PER_BATCH = 8;
  const MAX_MCQS_PER_BATCH = 10;

  interface BatchPlan {
    conceptCount: number;
    mcqCount: number;
  }

  const plans: BatchPlan[] = [];
  let remConcepts = totalConceptTarget;
  let remMcqs = totalMcqTarget;

  // First generate theory/concept batches (or combined batches if balanced), keeping flow logical
  while (remConcepts > 0 || remMcqs > 0) {
    const c = Math.min(remConcepts, MAX_CONCEPTS_PER_BATCH);
    // Reserve MCQ capacity if concept batch is already full (so total <= 12 slides/request)
    const mAllowance = c > 0 ? Math.min(MAX_MCQS_PER_BATCH, Math.max(2, 12 - c)) : MAX_MCQS_PER_BATCH;
    const m = remConcepts > MAX_CONCEPTS_PER_BATCH && remMcqs <= remConcepts
      ? 0
      : Math.min(remMcqs, mAllowance);

    plans.push({ conceptCount: c, mcqCount: m });
    remConcepts -= c;
    remMcqs -= m;
  }

  const totalBatches = Math.max(1, plans.length);
  const estimatedTargetSlides =
    1 + totalConceptTarget + totalMcqTarget + (totalMcqTarget > 0 && payload.includeAnswerKey !== false ? Math.ceil(totalMcqTarget / 36) : 0) + 1;

  let masterDeck: LectureSlideDeck | null = null;
  const allSlides: import('../types').LectureSlide[] = [];
  const allQuestions: import('../types').Question[] = [];
  const coveredTitles: string[] = [];

  for (let b = 0; b < plans.length; b++) {
    if (signal?.aborted) break;

    const plan = plans[b];
    const batchMode: 'theory_only' | 'theory_and_mcq' | 'mcq_only' =
      plan.mcqCount === 0
        ? 'theory_only'
        : plan.conceptCount === 0
          ? 'mcq_only'
          : 'theory_and_mcq';

    // Slice sourceText across batches if PDF notes were uploaded so all sections get covered
    let batchSource = payload.sourceText;
    if (batchSource && batchSource.length > 6000 && plans.length > 1) {
      const sliceLen = Math.max(6000, Math.ceil(batchSource.length / plans.length));
      const start = Math.floor((b * batchSource.length) / plans.length);
      batchSource = batchSource.slice(start, start + sliceLen);
    }

    onProgress?.({
      partialDeck: masterDeck || {
        id: 'pending',
        seriesBadge: payload.seriesBadge || 'MASTER BATCH 5.0',
        subject: (payload.subject || 'GENERAL STUDIES').toUpperCase(),
        lectureLabel: payload.lectureLabel || 'LECTURE - 1',
        chapterTitle: (payload.topicOrPrompt || 'LECTURE').toUpperCase().slice(0, 64),
        watermarkText: payload.watermarkText || 'QUIZ FLASH',
        language: payload.language || 'Bilingual (English + Hindi)',
        slides: allSlides,
        questions: allQuestions,
      },
      completedSlides: allSlides.length,
      targetSlides: estimatedTargetSlides,
      currentBatch: b + 1,
      totalBatches,
      statusText: `Generating Batch ${b + 1} of ${totalBatches} (${allSlides.length}/${estimatedTargetSlides} slides ready)...`,
    });

    try {
      const batchDeck = await generatePresentationDeck(
        {
          ...payload,
          sourceText: batchSource,
          generationMode: batchMode,
          conceptSlideCount: plan.conceptCount,
          mcqSlideCount: plan.mcqCount,
          batchIndex: b,
          totalBatches,
          coveredTitles: coveredTitles.slice(-60),
          questionOffset: allQuestions.length,
          includeCover: b === 0,
          includeOutro: false,
          includeAnswerKey: false,
        },
        signal
      );

      if (!masterDeck) {
        masterDeck = {
          ...batchDeck,
          generationMode: mode,
          slides: [],
          questions: [],
        };
      }

      for (const sl of batchDeck.slides) {
        if (allSlides.length >= 500) break;
        allSlides.push(sl);
        if (sl.layout !== 'cover' && sl.layout !== 'thank_you' && sl.layout !== 'answer_key') {
          const titleKey = sl.mcq?.questionEn
            ? `Q: ${sl.mcq.questionEn.slice(0, 90)}`
            : sl.title;
          if (titleKey) coveredTitles.push(titleKey);
        }
      }

      if (Array.isArray(batchDeck.questions)) {
        allQuestions.push(...batchDeck.questions);
      }

      masterDeck = {
        ...masterDeck,
        slides: [...allSlides],
        questions: [...allQuestions],
      };

      onProgress?.({
        partialDeck: masterDeck,
        completedSlides: allSlides.length,
        targetSlides: estimatedTargetSlides,
        currentBatch: b + 1,
        totalBatches,
        statusText: `Batch ${b + 1}/${totalBatches} ready · ${allSlides.length} slides generated`,
      });
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') {
        break;
      }
      // If we already generated at least one batch, keep partial progress cleanly instead of losing everything
      if (allSlides.length > 0) {
        console.warn(`Batch ${b + 1} interrupted (${err?.message}). Keeping ${allSlides.length} generated slides.`);
        break;
      }
      throw err;
    }
  }

  if (!masterDeck || allSlides.length === 0) {
    throw new Error('Generation cancelled before any slides were created.');
  }

  // Append paginated Answer Key summary slides (max 36 answers per slide so nothing overflows)
  if (payload.includeAnswerKey !== false && allQuestions.length > 0 && allSlides.length < 498) {
    const ANSWERS_PER_SLIDE = 36;
    for (let i = 0; i < allQuestions.length && allSlides.length < 499; i += ANSWERS_PER_SLIDE) {
      const slice = allQuestions.slice(i, i + ANSWERS_PER_SLIDE);
      const partLabel =
        allQuestions.length > ANSWERS_PER_SLIDE
          ? ` (${i + 1}–${i + slice.length})`
          : '';
      allSlides.push({
        id: crypto.randomUUID(),
        layout: 'answer_key',
        designVariant:
          payload.designVariantMode && payload.designVariantMode !== 'auto_mix'
            ? payload.designVariantMode
            : 'classic_frame',
        title: `Answer Key Summary${partLabel}`,
        titleHindi: `उत्तर कुंजी${partLabel}`,
        answerRows: slice.map((q, idx) => ({
          qNo: i + idx + 1,
          optionLetter: String.fromCharCode(65 + (q.correctAnswerIndex || 0)),
          answerText: q.options[q.correctAnswerIndex] || '',
        })),
      });
    }
  }

  if (allSlides.length < 500) {
    allSlides.push({
      id: crypto.randomUUID(),
      layout: 'thank_you',
      designVariant:
        payload.designVariantMode && payload.designVariantMode !== 'auto_mix'
          ? payload.designVariantMode
          : 'diagonal_hero',
      title: 'Thank You!',
      titleHindi: 'धन्यवाद!',
      subtitle: `${masterDeck.seriesBadge} • ${masterDeck.subject} • Like, Share & Subscribe!`,
    });
  }

  const finalDeck: LectureSlideDeck = {
    ...masterDeck,
    slides: allSlides.slice(0, 500),
    questions: allQuestions,
  };

  onProgress?.({
    partialDeck: finalDeck,
    completedSlides: finalDeck.slides.length,
    targetSlides: finalDeck.slides.length,
    currentBatch: totalBatches,
    totalBatches,
    statusText: `Completed ${finalDeck.slides.length} slides!`,
  });

  return finalDeck;
}

