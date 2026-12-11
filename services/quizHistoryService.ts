import { normalizeQuestionKey } from './uniqueQuestionEngine';

const HISTORY_KEY_PREFIX = 'qf_quiz_hist_';
const MAX_HISTORY_PER_QUIZ = 200;

/**
 * Retrieves the question history strictly for a specific quiz (up to 200 entries).
 * Quiz 1's history is isolated and will NEVER leak into Quiz 2.
 */
export function getQuizHistory(quizId: string): string[] {
  if (!quizId) return [];
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const stored = localStorage.getItem(`${HISTORY_KEY_PREFIX}${quizId}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.slice(0, MAX_HISTORY_PER_QUIZ);
        }
      }
    }
  } catch (err) {
    console.warn(`[QuizHistory] Failed to load history for quiz ${quizId}:`, err);
  }
  return [];
}

/**
 * Appends newly generated or attempted questions to this specific quiz's history.
 * Keeps the most recent 200 questions to prevent repeating within this quiz session.
 */
export function appendQuizHistory(
  quizId: string,
  questions: Array<string | { question?: string; questionHindi?: string; questionEnglish?: string }>
): string[] {
  if (!quizId || !questions || questions.length === 0) {
    return getQuizHistory(quizId);
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const current = getQuizHistory(quizId);
      const currentKeys = new Set(current.map(normalizeQuestionKey).filter(Boolean));

      const newTexts: string[] = [];
      for (const item of questions) {
        if (typeof item === 'string') {
          const k = normalizeQuestionKey(item);
          if (k && !currentKeys.has(k)) {
            currentKeys.add(k);
            newTexts.push(item);
          }
        } else if (item && typeof item === 'object') {
          const qText = item.question || item.questionEnglish || item.questionHindi;
          if (qText) {
            const k = normalizeQuestionKey(qText);
            if (k && !currentKeys.has(k)) {
              currentKeys.add(k);
              newTexts.push(qText);
            }
          }
        }
      }

      const updated = [...current, ...newTexts].slice(-MAX_HISTORY_PER_QUIZ);
      localStorage.setItem(`${HISTORY_KEY_PREFIX}${quizId}`, JSON.stringify(updated));
      return updated;
    }
  } catch (err) {
    console.warn(`[QuizHistory] Failed to append history for quiz ${quizId}:`, err);
  }

  return [];
}

/**
 * Checks if a question key already exists in this specific quiz's history.
 */
export function isQuestionInQuizHistory(quizId: string, questionText: string): boolean {
  if (!quizId || !questionText) return false;
  const history = getQuizHistory(quizId);
  const targetKey = normalizeQuestionKey(questionText);
  if (!targetKey) return false;

  for (const h of history) {
    const hk = normalizeQuestionKey(h);
    if (hk === targetKey) return true;
  }
  return false;
}

/**
 * Clears the history for a specific quiz when reset or deleted.
 */
export function clearQuizHistory(quizId: string): void {
  if (!quizId) return;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.removeItem(`${HISTORY_KEY_PREFIX}${quizId}`);
    }
  } catch (_) {}
}

const PROMPT_HISTORY_KEY_PREFIX = 'qf_prompt_hist_';
const MAX_HISTORY_PER_PROMPT = 300;

/**
 * Retrieves the question history across sessions for a given prompt or topic.
 * Ensures that asking for the same prompt/topic repeatedly generates new unique questions.
 */
export function getPromptQuestionHistory(prompt: string): string[] {
  if (!prompt || !prompt.trim()) return [];
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const normalizedPrompt = normalizeQuestionKey(prompt) || prompt.trim().toLowerCase();
      const stored = localStorage.getItem(`${PROMPT_HISTORY_KEY_PREFIX}${normalizedPrompt}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.slice(0, MAX_HISTORY_PER_PROMPT);
        }
      }
    }
  } catch (err) {
    console.warn(`[QuizHistory] Failed to load prompt history:`, err);
  }
  return [];
}

/**
 * Appends newly generated questions to this prompt's historical registry.
 */
export function appendPromptQuestionHistory(
  prompt: string,
  questions: Array<string | { question?: string; questionHindi?: string; questionEnglish?: string }>
): string[] {
  if (!prompt || !prompt.trim() || !questions || questions.length === 0) {
    return getPromptQuestionHistory(prompt);
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const normalizedPrompt = normalizeQuestionKey(prompt) || prompt.trim().toLowerCase();
      const current = getPromptQuestionHistory(prompt);
      const currentKeys = new Set(current.map(normalizeQuestionKey).filter(Boolean));

      const newTexts: string[] = [];
      for (const item of questions) {
        if (typeof item === 'string') {
          const k = normalizeQuestionKey(item);
          if (k && !currentKeys.has(k)) {
            currentKeys.add(k);
            newTexts.push(item);
          }
        } else if (item && typeof item === 'object') {
          const qText = item.question || item.questionEnglish || item.questionHindi;
          if (qText) {
            const k = normalizeQuestionKey(qText);
            if (k && !currentKeys.has(k)) {
              currentKeys.add(k);
              newTexts.push(qText);
            }
          }
        }
      }

      const updated = [...current, ...newTexts].slice(-MAX_HISTORY_PER_PROMPT);
      localStorage.setItem(`${PROMPT_HISTORY_KEY_PREFIX}${normalizedPrompt}`, JSON.stringify(updated));
      return updated;
    }
  } catch (err) {
    console.warn(`[QuizHistory] Failed to append prompt history:`, err);
  }
  return [];
}

/**
 * Clears question history for a prompt.
 */
export function clearPromptQuestionHistory(prompt: string): void {
  if (!prompt) return;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const normalizedPrompt = normalizeQuestionKey(prompt) || prompt.trim().toLowerCase();
      localStorage.removeItem(`${PROMPT_HISTORY_KEY_PREFIX}${normalizedPrompt}`);
    }
  } catch (_) {}
}
