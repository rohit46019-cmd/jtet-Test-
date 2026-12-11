import { SavedQuizSession, Quiz, UserAnswer, QuizConfig } from '../types';

const getDeviceId = (): string => {
  try {
    return localStorage.getItem('qf_device_id') || 'default';
  } catch (e) {
    return 'default';
  }
};

const getStorageKeyMap = (): string => `qf_saved_quiz_sessions_map_${getDeviceId()}_v1`;
const getStorageKeyActive = (): string => `qf_paused_session_${getDeviceId()}_v1`;

export const quizSessionService = {
  // Save a paused/in-progress test session
  saveSession(session: SavedQuizSession): void {
    try {
      const enriched: SavedQuizSession = {
        ...session,
        savedAt: Date.now()
      };

      // 1. Save as latest active session
      localStorage.setItem(getStorageKeyActive(), JSON.stringify(enriched));

      // 2. Save into per-quiz lookup map
      const mapRaw = localStorage.getItem(getStorageKeyMap());
      const map: Record<string, SavedQuizSession> = mapRaw ? JSON.parse(mapRaw) : {};
      
      const key = session.quiz.id || session.quiz.title;
      if (key) {
        map[key] = enriched;
        localStorage.setItem(getStorageKeyMap(), JSON.stringify(map));
      }
    } catch (e) {
      console.warn('Error saving quiz session:', e);
    }
  },

  // Get saved session for a specific quiz (by id or optionally title)
  getSessionForQuiz(quiz: Quiz, matchTitle: boolean = true): SavedQuizSession | null {
    try {
      const mapRaw = localStorage.getItem(getStorageKeyMap());
      if (mapRaw) {
        const map: Record<string, SavedQuizSession> = JSON.parse(mapRaw);
        if (quiz.id && map[quiz.id]) return map[quiz.id];
        // Only fallback to title if explicitly allowed and not an AI-generated quiz
        if (matchTitle && !quiz.isAiGenerated && quiz.title && map[quiz.title]) {
          return map[quiz.title];
        }
      }

      // Fallback check against latest active session
      const activeRaw = localStorage.getItem(getStorageKeyActive());
      if (activeRaw) {
        const active: SavedQuizSession = JSON.parse(activeRaw);
        if (active?.quiz?.id === quiz.id) {
          return active;
        }
        if (matchTitle && !quiz.isAiGenerated && active?.quiz?.title === quiz.title) {
          return active;
        }
      }
    } catch (e) {
      console.warn('Error reading quiz session:', e);
    }
    return null;
  },

  // Get active session if available
  getActiveSession(): SavedQuizSession | null {
    try {
      const activeRaw = localStorage.getItem(getStorageKeyActive());
      if (activeRaw) {
        return JSON.parse(activeRaw);
      }
    } catch (e) {
      console.warn('Error reading active quiz session:', e);
    }
    return null;
  },

  // Remove saved session when finished or restarted fresh
  clearSessionForQuiz(quizIdOrTitle: string): void {
    try {
      const mapRaw = localStorage.getItem(getStorageKeyMap());
      if (mapRaw) {
        const map: Record<string, SavedQuizSession> = JSON.parse(mapRaw);
        delete map[quizIdOrTitle];
        localStorage.setItem(getStorageKeyMap(), JSON.stringify(map));
      }

      const activeRaw = localStorage.getItem(getStorageKeyActive());
      if (activeRaw) {
        const active: SavedQuizSession = JSON.parse(activeRaw);
        if (active?.quiz?.id === quizIdOrTitle || active?.quiz?.title === quizIdOrTitle) {
          localStorage.removeItem(getStorageKeyActive());
        }
      }
    } catch (e) {
      console.warn('Error clearing quiz session:', e);
    }
  },

  // Clear all saved sessions
  clearAllSessions(): void {
    try {
      localStorage.removeItem(getStorageKeyMap());
      localStorage.removeItem(getStorageKeyActive());
    } catch (e) {
      console.warn('Error clearing all sessions:', e);
    }
  }
};
