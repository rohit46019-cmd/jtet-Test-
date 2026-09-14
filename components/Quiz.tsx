import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { Quiz as QuizType, UserAnswer, BookmarkedQuestion, QuizConfig, Question, formatDuration } from '../types';
import { quizSessionService } from '../services/quizSessionService';
import { phoneStorageService } from '../services/phoneStorageService';
import { auditAndFixQuizQuestions, translateQuestionWithAi, translateQuizWithAi } from '../services/geminiService';
import { AiExplainModal } from './AiExplainModal';
import { 
  CheckCircle2, XCircle, Info, Bookmark, LogOut, Timer, ChevronLeft, 
  ChevronRight, Send, AlertCircle, X, Check, Maximize2, Loader2, Sparkles, MoveHorizontal,
  Flame, HelpCircle, CheckSquare, Play, Brain, AlertTriangle, ShieldCheck, ArrowRight,
  Star, User as UserIcon, Filter, Clock, RotateCcw, FileText, Flag, Smile, Frown, ArrowLeft,
  ChevronDown, CheckSquare2, Plus, Minus, Type, Languages, Globe, LayoutGrid
} from 'lucide-react';

interface QuizProps {
  quiz: QuizType;
  quizConfig?: QuizConfig;
  onFinish: (answers: UserAnswer[]) => void;
  onAbort: (answers?: UserAnswer[]) => void;
  onSaveAndExit?: (session: { quiz: QuizType; quizConfig: QuizConfig; currentQuestionIndex: number; userAnswers: UserAnswer[]; timer: number }) => void;
  onSaveQuestion: (q: BookmarkedQuestion) => void;
  onUpdateQuiz?: (updatedQuiz: QuizType) => void;
  onFetchNext?: () => Promise<void>;
  savedIds: Set<string>;
  timePerQuestion?: number;
  initialQuestionIndex?: number;
  initialAnswers?: UserAnswer[];
  initialTimer?: number;
  userName?: string;
}

const normalizeExplanationText = (text: string): string => {
  if (!text) return '';
  return text
    // Replace escaped newlines (e.g. "\\n" literal) with real newlines
    .replace(/\\n/g, '\n')
    // Replace literal "/n" or "/N" separators (e.g. "fact /n fact") with newlines
    .replace(/(?:\s*\/n\s*|\s*\/N\s*)+/g, '\n\n')
    // Replace HTML break tags with newlines
    .replace(/<br\s*\/?>/gi, '\n')
    // Normalize carriage returns
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
};

const highlightQuestionText = (text: string) => {
  if (!text) return null;
  // Return plain text without any highlight styling
  const cleanText = text.replace(/\*\*/g, '').replace(/\*/g, '');
  return <span>{cleanText}</span>;
};

const renderFormattedText = (text: string) => {
  if (!text) return null;
  const cleaned = text
    .replace(/\\n/g, ' ')
    .replace(/(?:\s*\/n\s*|\s*\/N\s*)/g, ' ');

  const parts = cleaned.split(/(\*\*.*?\*\*|\*.*?\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const inner = part.slice(2, -2);
      return (
        <strong key={idx} className="font-extrabold text-amber-950 dark:text-amber-100 bg-amber-200/80 dark:bg-amber-900/50 px-1.5 py-0.5 mx-0.5 rounded-md border border-amber-400/50 dark:border-amber-700/50 inline-block shadow-2xs">
          {inner}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-emerald-700 dark:text-emerald-300 font-extrabold bg-emerald-50 dark:bg-emerald-950/40 px-1 py-0.5 rounded-md">
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
};

const DecoratedExplanation: React.FC<{ 
  explanation: string; 
  onAskAi?: () => void;
  fontSize?: number;
}> = ({ explanation, onAskAi, fontSize = 14 }) => {
  if (!explanation && !onAskAi) return null;

  const normalizedText = normalizeExplanationText(explanation || '');
  const paragraphs = normalizedText
    .split(/\n+/)
    .map(p => p.trim())
    .filter(p => p.length > 0);

  return (
    <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 text-left select-text animate-in duration-200">
      {/* Header */}
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-blue-600/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 rounded-lg">
            <Brain size={16} />
          </div>
          <span className="font-extrabold text-xs uppercase tracking-wider text-slate-900 dark:text-white">
            Explanation & Solution
          </span>
        </div>
        
        <div className="flex items-center gap-2">
          {onAskAi && (
            <button
              onClick={onAskAi}
              className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] uppercase tracking-wider shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              <Sparkles size={11} />
              <span>Ask AI</span>
            </button>
          )}
        </div>
      </div>

      {/* Content paragraphs - clean, structured, no heavy boxes */}
      <div 
        className="space-y-2.5 text-slate-700 dark:text-slate-300 font-medium leading-relaxed"
        style={{ fontSize: `${Math.max(10, fontSize - 1)}px` }}
      >
        {paragraphs.length > 0 ? (
          paragraphs.map((para, idx) => {
            const isBullet = para.startsWith('•') || para.startsWith('-') || para.startsWith('*') || /^\d+[\.\)]\s+/.test(para);
            const cleanPara = isBullet ? para.replace(/^[•\-\*\d\.\)]\s*/, '') : para;

            const lower = cleanPara.toLowerCase();
            let labelType: 'correct' | 'incorrect' | 'note' | 'none' = 'none';
            let contentText = cleanPara;

            if (lower.startsWith('correct') || lower.startsWith('right answer') || lower.startsWith('सही')) {
              labelType = 'correct';
            } else if (lower.startsWith('incorrect') || lower.startsWith('wrong') || lower.startsWith('गलत') || lower.startsWith('ग़लत')) {
              labelType = 'incorrect';
            } else if (lower.startsWith('note') || lower.startsWith('important') || lower.startsWith('tip')) {
              labelType = 'note';
            }

            return (
              <div 
                key={idx} 
                className={`flex items-start gap-2.5 p-3 rounded-xl transition-all ${
                  labelType === 'correct' 
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200' 
                    : labelType === 'incorrect'
                    ? 'bg-rose-50/70 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200'
                    : labelType === 'note'
                    ? 'bg-amber-50/70 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200'
                    : 'bg-slate-50/80 dark:bg-slate-900/40'
                }`}
              >
                {labelType === 'correct' ? (
                  <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                ) : labelType === 'incorrect' ? (
                  <XCircle size={16} className="text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
                ) : labelType === 'note' ? (
                  <Info size={16} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 shrink-0" />
                )}
                <div className="flex-1 break-words">
                  {renderFormattedText(contentText)}
                </div>
              </div>
            );
          })
        ) : (
          <p className="text-slate-500 italic">No static explanation available. Click "Ask AI" for a detailed breakdown!</p>
        )}
      </div>
    </div>
  );
};

const Quiz: React.FC<QuizProps> = ({ 
  quiz, 
  quizConfig = { mode: 'PRACTICE' as any, positiveMarks: 1, negativeMarks: 0.25, timePerQuestion: 0, testDurationMinutes: 0 }, 
  onFinish, 
  onAbort, 
  onSaveAndExit,
  onSaveQuestion,
  onUpdateQuiz, 
  onFetchNext, 
  savedIds, 
  timePerQuestion = 0,
  initialQuestionIndex = 0,
  initialAnswers = [],
  initialTimer = 0,
  userName = 'Rohit'
}) => {
  const mode = quizConfig?.mode || 'PRACTICE';
  const effectiveTimePerQ = quizConfig?.timePerQuestion || timePerQuestion || 0;
  const testDurationMinutes = quizConfig?.testDurationMinutes || 0;

  const [currentQuiz, setCurrentQuiz] = useState<QuizType>(quiz);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(initialQuestionIndex);
  const [visitedIndices, setVisitedIndices] = useState<Set<number>>(() => new Set([initialQuestionIndex]));
  const [userAnswers, setUserAnswers] = useState<UserAnswer[]>(initialAnswers);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [timer, setTimer] = useState(initialTimer); // seconds elapsed
  const [questionTimer, setQuestionTimer] = useState<number>(effectiveTimePerQ > 0 ? effectiveTimePerQ : 0);
  const [questionTimes, setQuestionTimes] = useState<Record<number, number>>({});
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [isFetchingNext, setIsFetchingNext] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState<string>('Wrong Answer Key');
  const [reportToast, setReportToast] = useState<string | null>(null);

  // Desktop specific states matching Testbook interface
  const [testRating, setTestRating] = useState<number>(0);
  const [testLanguage, setTestLanguage] = useState<'English' | 'Hindi'>('English');
  const [isPaletteCollapsed, setIsPaletteCollapsed] = useState<boolean>(false);
  const [showQuestionPaperModal, setShowQuestionPaperModal] = useState<boolean>(false);
  const [paletteFilter, setPaletteFilter] = useState<'ALL' | 'CORRECT' | 'INCORRECT' | 'UNATTEMPTED' | 'MARKED'>('ALL');
  const [markedForReviewIndices, setMarkedForReviewIndices] = useState<Set<number>>(new Set());


  // Dynamic font size in pixels with +/- stepper: min 9px, max 32px, default 14px
  const [quizFontSize, setQuizFontSize] = useState<number>(() => {
    try {
      const savedPx = localStorage.getItem('quiz_font_size_px');
      if (savedPx) {
        const parsed = parseInt(savedPx, 10);
        if (!isNaN(parsed) && parsed >= 9 && parsed <= 32) return parsed;
      }
      const legacy = localStorage.getItem('quiz_font_size');
      if (legacy === 'small') return 12;
      if (legacy === 'large') return 18;
    } catch {}
    return 14; // Default clean, compact size
  });

  const changeFontSize = (delta: number) => {
    setQuizFontSize(prev => {
      const next = Math.max(9, Math.min(32, prev + delta));
      try {
        localStorage.setItem('quiz_font_size_px', String(next));
      } catch {}
      return next;
    });
  };

  const resetFontSize = () => {
    setQuizFontSize(14);
    try {
      localStorage.setItem('quiz_font_size_px', '14');
    } catch {}
  };

  const handleSetFontSize = (size: 'small' | 'normal' | 'large') => {
    let px = 14;
    if (size === 'small') px = 12;
    else if (size === 'normal') px = 14;
    else if (size === 'large') px = 18;
    setQuizFontSize(px);
    try {
      localStorage.setItem('quiz_font_size_px', String(px));
    } catch {}
  };

  // Practice mode answer feedback animation state
  const [lastAnswerStatus, setLastAnswerStatus] = useState<'correct' | 'incorrect' | null>(null);

  const getQuestionTextClass = () => 'font-serif font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-relaxed';
  const getOptionTextClass = () => 'font-medium';
  const getOptionBadgeClass = () => 'w-7 h-7 sm:w-8 sm:h-8 rounded-full text-xs font-bold shrink-0';

  // In-Quiz Realtime Language Selection (Bilingual / English / Hindi)
  const [quizDisplayLang, setQuizDisplayLang] = useState<'en' | 'hi' | 'both'>(() => {
    if (quizConfig?.defaultLanguage) return quizConfig.defaultLanguage;
    try {
      const saved = localStorage.getItem('quiz_display_lang');
      if (saved === 'en' || saved === 'hi' || saved === 'both') return saved;
    } catch {}
    if (quiz.language === 'Hindi' || /[\u0900-\u097F]/.test(quiz.title || '')) return 'hi';
    if (quiz.language?.includes('Bilingual') || quiz.language?.includes('Hinglish')) return 'both';
    return 'both';
  });

  // AI Translation states for imported and on-the-fly tests
  const [isTranslatingQuiz, setIsTranslatingQuiz] = useState(false);
  const [isTranslatingCurrentQuestion, setIsTranslatingCurrentQuestion] = useState(false);
  const [translateProgress, setTranslateProgress] = useState<{ current: number; total: number } | null>(null);

  const handleTranslateCurrentQuestion = async () => {
    if (!currentQuestion || isTranslatingCurrentQuestion) return;
    try {
      setIsTranslatingCurrentQuestion(true);
      const translated = await translateQuestionWithAi(currentQuestion, 'Hindi');
      const updatedQuestions = currentQuiz.questions.map((q, idx) => 
        idx === currentQuestionIndex ? translated : q
      );
      const updatedQuiz = { ...currentQuiz, questions: updatedQuestions };
      setCurrentQuiz(updatedQuiz);
      setQuizDisplayLang('both');
      try {
        localStorage.setItem('quiz_display_lang', 'both');
      } catch {}
      if (onUpdateQuiz) {
        onUpdateQuiz(updatedQuiz);
      }
    } catch (err) {
      console.error('Failed to translate question:', err);
    } finally {
      setIsTranslatingCurrentQuestion(false);
    }
  };

  const handleTranslateFullQuiz = async () => {
    if (isTranslatingQuiz || !currentQuiz.questions.length) return;
    try {
      setIsTranslatingQuiz(true);
      setTranslateProgress({ current: 0, total: currentQuiz.questions.length });
      const translated = await translateQuizWithAi(
        currentQuiz.questions, 
        'Hindi', 
        (current, total) => {
          setTranslateProgress({ current, total });
        }
      );
      const updatedQuiz = { 
        ...currentQuiz, 
        questions: translated, 
        language: 'Bilingual (Hindi/English)' 
      };
      setCurrentQuiz(updatedQuiz);
      setQuizDisplayLang('both');
      try {
        localStorage.setItem('quiz_display_lang', 'both');
      } catch {}
      if (onUpdateQuiz) {
        onUpdateQuiz(updatedQuiz);
      }
    } catch (err) {
      console.error('Failed to translate quiz:', err);
    } finally {
      setIsTranslatingQuiz(false);
      setTranslateProgress(null);
    }
  };

  const handleSetDisplayLang = (lang: 'en' | 'hi' | 'both') => {
    setQuizDisplayLang(lang);
    setTestLanguage(lang === 'hi' ? 'Hindi' : 'English');
    try {
      localStorage.setItem('quiz_display_lang', lang);
    } catch {}
    if ((lang === 'hi' || lang === 'both') && currentQuiz.questions.some(q => !q.questionHindi)) {
      handleTranslateFullQuiz();
    }
  };

  const renderQuestionStatement = (className: string = '', inlineStyle?: React.CSSProperties) => {
    if (!currentQuestion) return null;
    const hasHindi = Boolean(currentQuestion.questionHindi);
    const hasEnglish = Boolean(currentQuestion.questionEnglish);

    if (quizDisplayLang === 'hi') {
      return (
        <div className={className} style={inlineStyle}>
          {highlightQuestionText(currentQuestion.questionHindi || currentQuestion.question)}
        </div>
      );
    }
    if (quizDisplayLang === 'en') {
      return (
        <div className={className} style={inlineStyle}>
          {highlightQuestionText(currentQuestion.questionEnglish || currentQuestion.question)}
        </div>
      );
    }
    // 'both' (Bilingual mode)
    if (hasHindi && hasEnglish && currentQuestion.questionHindi !== currentQuestion.questionEnglish) {
      return (
        <div className={`space-y-2 ${className}`} style={inlineStyle}>
          <div>{highlightQuestionText(currentQuestion.questionEnglish!)}</div>
          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 font-sans text-[0.96em] text-indigo-950 dark:text-indigo-200">
            <span className="inline-block px-1.5 py-0.5 mr-2 rounded text-[9px] font-black uppercase tracking-wider bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 align-middle">
              हिंदी
            </span>
            {highlightQuestionText(currentQuestion.questionHindi!)}
          </div>
        </div>
      );
    }
    return (
      <div className={className} style={inlineStyle}>
        {highlightQuestionText(currentQuestion.question)}
      </div>
    );
  };

  const renderOptionLabel = (idx: number, rawOption: string) => {
    if (!currentQuestion) return <span>{rawOption}</span>;
    const optHi = currentQuestion.optionsHindi?.[idx];
    const optEn = currentQuestion.optionsEnglish?.[idx];

    if (quizDisplayLang === 'hi') {
      return <span>{optHi || rawOption}</span>;
    }
    if (quizDisplayLang === 'en') {
      return <span>{optEn || rawOption}</span>;
    }
    // 'both'
    if (optHi && optEn && optHi !== optEn) {
      return (
        <div className="flex flex-col text-left py-0.5">
          <span>{optEn}</span>
          <span className="text-[11.5px] opacity-90 text-indigo-700 dark:text-indigo-300 font-sans mt-0.5 font-normal">
            {optHi}
          </span>
        </div>
      );
    }
    return <span>{rawOption}</span>;
  };

  const getActiveExplanation = () => {
    if (!currentQuestion) return '';
    if (quizDisplayLang === 'hi') {
      return currentQuestion.explanationHindi || currentQuestion.explanation;
    }
    if (quizDisplayLang === 'en') {
      return currentQuestion.explanationEnglish || currentQuestion.explanation;
    }
    // 'both'
    if (currentQuestion.explanationHindi && currentQuestion.explanationEnglish && currentQuestion.explanationHindi !== currentQuestion.explanationEnglish) {
      return `${currentQuestion.explanationEnglish}\n\n---\n\n**🇮🇳 हिंदी व्याख्या:**\n\n${currentQuestion.explanationHindi}`;
    }
    return currentQuestion.explanation;
  };

  // Report AI Auditing State
  const [isAuditingReport, setIsAuditingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportAuditResult, setReportAuditResult] = useState<{
    wasChanged: boolean;
    oldCorrectIndex: number;
    newCorrectIndex: number;
    oldOption: string;
    newOption: string;
    reason: string;
  } | null>(null);

  useEffect(() => {
    setCurrentQuiz(quiz);
  }, [quiz]);

  const currentQuestion = currentQuiz.questions[currentQuestionIndex];

  // Track visited questions indices
  useEffect(() => {
    setVisitedIndices(prev => {
      if (prev.has(currentQuestionIndex)) return prev;
      const next = new Set(prev);
      next.add(currentQuestionIndex);
      return next;
    });
  }, [currentQuestionIndex]);

  // Centering active question navigator circle on swipe
  useEffect(() => {
    const timerId = setTimeout(() => {
      const activeCircle = document.getElementById(`circle-nav-${currentQuestionIndex}`);
      if (activeCircle) {
        activeCircle.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center'
        });
      }
    }, 80);
    return () => clearTimeout(timerId);
  }, [currentQuestionIndex]);

  // Auto-save ongoing test session to localStorage on progress changes so closing app never loses progress
  useEffect(() => {
    if (currentQuiz && userAnswers.length >= 0) {
      const sessionData = {
        quiz: currentQuiz,
        quizConfig: quizConfig || { mode: 'PRACTICE' as any, positiveMarks: 1, negativeMarks: 0.25, timePerQuestion: 0, testDurationMinutes: 0 },
        currentQuestionIndex,
        userAnswers,
        timer
      };
      quizSessionService.saveSession(sessionData);
    }
  }, [currentQuiz, quizConfig, currentQuestionIndex, userAnswers, timer]);

  const handleReportAndAudit = async () => {
    if (!currentQuestion) return;
    try {
      setIsAuditingReport(true);
      setReportError(null);
      setReportAuditResult(null);

      // Log report to MongoDB/local server database first
      const reportPayload = {
        id: crypto.randomUUID(),
        quizId: currentQuiz.id,
        quizTitle: currentQuiz.title || 'Untitled Quiz',
        questionId: currentQuestion.id,
        questionText: currentQuestion.question,
        options: currentQuestion.options,
        correctAnswerIndex: currentQuestion.correctAnswerIndex,
        explanation: currentQuestion.explanation,
        reason: reportReason,
        timestamp: Date.now(),
        status: 'pending'
      };

      fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reportPayload)
      }).catch(err => console.warn('Failed to log report:', err));

      // Trigger Gemini AI audit on reported question
      const auditRes = await auditAndFixQuizQuestions([currentQuestion], currentQuiz.language || 'Hindi/English');

      if (auditRes && auditRes.questions && auditRes.questions.length > 0) {
        const auditedQuestion = auditRes.questions[0];
        const oldIndex = currentQuestion.correctAnswerIndex;
        const newIndex = auditedQuestion.correctAnswerIndex;
        const wasChanged = oldIndex !== newIndex || auditedQuestion.explanation !== currentQuestion.explanation;

        const updatedQuestions = [...currentQuiz.questions];
        updatedQuestions[currentQuestionIndex] = auditedQuestion;

        const updatedQuiz = {
          ...currentQuiz,
          questions: updatedQuestions
        };

        setCurrentQuiz(updatedQuiz);
        if (onUpdateQuiz) {
          onUpdateQuiz(updatedQuiz);
        }

        // Save updated session & phone storage
        quizSessionService.saveSession({
          quiz: updatedQuiz,
          quizConfig: quizConfig || { mode: 'PRACTICE' as any, positiveMarks: 1, negativeMarks: 0.25, timePerQuestion: 0, testDurationMinutes: 0 },
          currentQuestionIndex,
          userAnswers,
          timer
        });

        try {
          const savedLib = phoneStorageService.getItem<any[]>('qf_lib_v4', []);
          if (Array.isArray(savedLib)) {
            const updatedLib = savedLib.map((q: any) => {
              if (q.id === updatedQuiz.id) {
                return { ...q, questions: updatedQuestions };
              }
              return q;
            });
            phoneStorageService.saveItem('qf_lib_v4', updatedLib);
          }
        } catch (_) {}

        const oldOpt = currentQuestion.options[oldIndex] || '';
        const newOpt = auditedQuestion.options[newIndex] || '';

        const note = auditRes.auditNotes && auditRes.auditNotes.length > 0
          ? auditRes.auditNotes[0].reason
          : (wasChanged
              ? `AI updated answer key from Option ${String.fromCharCode(65 + oldIndex)} to Option ${String.fromCharCode(65 + newIndex)} based on fact verification.`
              : `AI verified that Option ${String.fromCharCode(65 + newIndex)} is 100% correct.`);

        setReportAuditResult({
          wasChanged,
          oldCorrectIndex: oldIndex,
          newCorrectIndex: newIndex,
          oldOption: oldOpt,
          newOption: newOpt,
          reason: note
        });

        if (wasChanged) {
          setReportToast(`✓ AI Verified & Fixed Q#${currentQuestionIndex + 1}: Answer key corrected!`);
        } else {
          setReportToast(`✓ AI Verified Q#${currentQuestionIndex + 1}: Answer key is 100% accurate.`);
        }
        setTimeout(() => setReportToast(null), 5000);
      }
    } catch (err: any) {
      setReportError(err?.message || 'Failed to complete AI report audit. Please try again.');
    } finally {
      setIsAuditingReport(false);
    }
  };

  // Window beforeunload & pagehide safety handlers for mobile browsers
  useEffect(() => {
    const handleSaveOnClose = () => {
      if (quiz) {
        quizSessionService.saveSession({
          quiz,
          quizConfig: quizConfig || { mode: 'PRACTICE' as any, positiveMarks: 1, negativeMarks: 0.25, timePerQuestion: 0, testDurationMinutes: 0 },
          currentQuestionIndex,
          userAnswers,
          timer
        });
      }
    };
    window.addEventListener('beforeunload', handleSaveOnClose);
    window.addEventListener('pagehide', handleSaveOnClose);
    return () => {
      window.removeEventListener('beforeunload', handleSaveOnClose);
      window.removeEventListener('pagehide', handleSaveOnClose);
    };
  }, [quiz, quizConfig, currentQuestionIndex, userAnswers, timer]);

  // System Back button interception inside active quiz
  useEffect(() => {
    window.history.pushState({ screen: 'quiz_active' }, '');

    const handleQuizPopState = () => {
      // 1. If any modal/drawer is open inside the quiz, close it first and keep user in quiz
      if (showAiModal) {
        setShowAiModal(false);
        window.history.pushState({ screen: 'quiz_active' }, '');
        return;
      }
      if (showReportModal) {
        setShowReportModal(false);
        window.history.pushState({ screen: 'quiz_active' }, '');
        return;
      }
      if (showPalette) {
        setShowPalette(false);
        window.history.pushState({ screen: 'quiz_active' }, '');
        return;
      }
      if (showSubmitConfirm) {
        setShowSubmitConfirm(false);
        window.history.pushState({ screen: 'quiz_active' }, '');
        return;
      }
      if (showExitConfirm) {
        setShowExitConfirm(false);
        window.history.pushState({ screen: 'quiz_active' }, '');
        return;
      }

      // 2. If no modal is open, show the Pause / Save & Exit confirmation modal
      setShowExitConfirm(true);
      window.history.pushState({ screen: 'quiz_active' }, '');
    };

    window.addEventListener('popstate', handleQuizPopState);
    return () => {
      window.removeEventListener('popstate', handleQuizPopState);
    };
  }, [showAiModal, showReportModal, showPalette, showSubmitConfirm, showExitConfirm]);

  // Touch Swipe Gesture & Slide Transition State
  const [slideDirection, setSlideDirection] = useState<number>(1);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);
  const [touchEndX, setTouchEndX] = useState<number | null>(null);
  const [touchEndY, setTouchEndY] = useState<number | null>(null);

  const progressPercent = currentQuiz.isInfinite 
    ? (userAnswers.length / (userAnswers.length + 1)) * 100 
    : ((currentQuestionIndex + 1) / currentQuiz.questions.length) * 100;

  // Total test countdown if testDurationMinutes > 0
  const totalSecondsAllowed = testDurationMinutes * 60;
  const remainingSeconds = totalSecondsAllowed > 0 ? Math.max(0, totalSecondsAllowed - timer) : 0;

  // Timer Effect
  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setTimer(t => {
        const nextTime = t + 1;
        // Auto submit if overall test duration expired in TEST mode
        if (totalSecondsAllowed > 0 && nextTime >= totalSecondsAllowed) {
          clearInterval(interval);
          onFinish(userAnswers);
        }
        return nextTime;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [totalSecondsAllowed, userAnswers, onFinish, isPaused]);

  // Per-Question Countdown Timer Reset
  useEffect(() => {
    if (effectiveTimePerQ > 0) {
      setQuestionTimer(effectiveTimePerQ);
    }
  }, [currentQuestionIndex, effectiveTimePerQ]);

  // Per-Question Countdown Timer Interval
  useEffect(() => {
    if (effectiveTimePerQ <= 0 || isPaused) return;
    const qInterval = setInterval(() => {
      setQuestionTimer(prev => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(qInterval);
  }, [isPaused, effectiveTimePerQ]);

  // Track time spent per question
  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setQuestionTimes(prev => ({
        ...prev,
        [currentQuestionIndex]: (prev[currentQuestionIndex] || 0) + 1
      }));
    }, 1000);
    return () => clearInterval(interval);
  }, [currentQuestionIndex, isPaused]);

  // When per-question time expires, auto-show feedback / lock attempt
  useEffect(() => {
    if (effectiveTimePerQ > 0 && questionTimer === 0) {
      if (mode === 'PRACTICE' && !showFeedback) {
        setShowFeedback(true);
      }
    }
  }, [questionTimer, effectiveTimePerQ, mode, showFeedback]);

  // Sync current question's state on question change
  useEffect(() => {
    setLastAnswerStatus(null);
    if (!currentQuestion) {
      setSelectedOption(null);
      setShowFeedback(false);
      return;
    }
    // Strict match: questionIndex matches currentQuestionIndex OR both valid matching questionIds exist
    const existing = userAnswers.find(a => 
      a.questionIndex !== undefined 
        ? a.questionIndex === currentQuestionIndex 
        : (!!a.questionId && !!currentQuestion.id && a.questionId === currentQuestion.id)
    );
    if (existing && existing.selectedOptionIndex !== null && existing.selectedOptionIndex !== undefined) {
      setSelectedOption(existing.selectedOptionIndex);
      if (mode === 'PRACTICE') {
        setShowFeedback(true);
        setLastAnswerStatus(existing.isCorrect ? 'correct' : 'incorrect');
      } else {
        setShowFeedback(false);
      }
    } else {
      setSelectedOption(null);
      setShowFeedback(false);
    }
  }, [currentQuestionIndex, userAnswers, currentQuestion?.id, mode]);

  // Proactive Pre-fetching for Infinite Mode
  useEffect(() => {
    if (quiz.isInfinite && onFetchNext && !isFetchingNext) {
      const remainingQuestions = quiz.questions.length - (currentQuestionIndex + 1);
      if (remainingQuestions <= 4) {
        setIsFetchingNext(true);
        onFetchNext().finally(() => setIsFetchingNext(false));
      }
    }
  }, [currentQuestionIndex, quiz.questions.length, quiz.isInfinite, onFetchNext, isFetchingNext]);

  // Option selection logic
  const handleOptionClick = (optionIdx: number) => {
    if (!currentQuestion) return;
    if (effectiveTimePerQ > 0 && questionTimer === 0) return; // Cannot attempt if time expired
    const isCorrect = optionIdx === currentQuestion.correctAnswerIndex;
    const newAnswer: UserAnswer = {
      questionId: currentQuestion.id,
      questionIndex: currentQuestionIndex,
      selectedOptionIndex: optionIdx,
      isCorrect,
      timeSpent: questionTimes[currentQuestionIndex] || 0
    };

    if (mode === 'PRACTICE') {
      // In PRACTICE mode: Tapping an option immediately validates & reveals feedback + explanation!
      if (showFeedback) return; // already locked for practice
      setSelectedOption(optionIdx);
      setUserAnswers(prev => {
        const filtered = prev.filter(a => 
          a.questionIndex !== undefined 
            ? a.questionIndex !== currentQuestionIndex 
            : a.questionId !== currentQuestion.id
        );
        return [...filtered, newAnswer];
      });
      setShowFeedback(true);

      if (isCorrect) {
        setLastAnswerStatus('correct');
        confetti({
          particleCount: 120,
          spread: 95,
          origin: { y: 0.55 },
          colors: ['#10b981', '#3b82f6', '#6366f1', '#f59e0b', '#ec4899']
        });
      } else {
        setLastAnswerStatus('incorrect');
        if ('vibrate' in navigator) {
          try { navigator.vibrate([80, 40, 80]); } catch {}
        }
      }
    } else {
      // In TEST mode: Tapping an option selects choice, NO immediate correct answer/explanation revealed!
      setSelectedOption(optionIdx);
      setUserAnswers(prev => {
        const filtered = prev.filter(a => 
          a.questionIndex !== undefined 
            ? a.questionIndex !== currentQuestionIndex 
            : a.questionId !== currentQuestion.id
        );
        return [...filtered, newAnswer];
      });
    }
  };

  const handleNext = async () => {
    setSlideDirection(1);
    if (currentQuestionIndex < quiz.questions.length - 1) {
      setSelectedOption(null);
      setShowFeedback(false);
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    } else if (quiz.isInfinite && onFetchNext) {
      setIsFetchingNext(true);
      try {
        await onFetchNext();
        setSelectedOption(null);
        setShowFeedback(false);
        setCurrentQuestionIndex(prev => prev + 1);
      } catch (e) {
        console.error("Failed to fetch next question", e);
      } finally {
        setIsFetchingNext(false);
      }
    } else {
      setShowSubmitConfirm(true);
    }
  };

  const handlePrevious = () => {
    setSlideDirection(-1);
    if (currentQuestionIndex > 0) {
      setSelectedOption(null);
      setShowFeedback(false);
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  // Check if the current question has been answered
  const isCurrentQuestionAnswered = selectedOption !== null || userAnswers.some(a => 
    a.questionIndex !== undefined 
      ? a.questionIndex === currentQuestionIndex 
      : (!!a.questionId && !!currentQuestion?.id && a.questionId === currentQuestion.id && a.selectedOptionIndex !== null && a.selectedOptionIndex !== undefined)
  );

  // Enhanced Re-attempt Question handler:
  // 1. Clears current question selection
  // 2. Removes recorded answer from userAnswers state
  // 3. Hides feedback and solution so student can re-attempt cleanly
  // 4. Resets per-question timer if applicable
  const handleReAttemptQuestion = () => {
    if (!currentQuestion) return;

    setSelectedOption(null);
    setShowFeedback(false);
    setLastAnswerStatus(null);

    setUserAnswers(prev => prev.filter(a => 
      a.questionIndex !== undefined 
        ? a.questionIndex !== currentQuestionIndex 
        : (!!a.questionId && !!currentQuestion.id ? a.questionId !== currentQuestion.id : true)
    ));

    if (effectiveTimePerQ > 0) {
      setQuestionTimer(effectiveTimePerQ);
    }

    setReportToast(`↺ Question ${currentQuestionIndex + 1} reset! You can select and re-attempt now.`);
    setTimeout(() => setReportToast(null), 3000);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.targetTouches[0].clientX);
    setTouchStartY(e.targetTouches[0].clientY);
    setTouchEndX(null);
    setTouchEndY(null);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEndX(e.targetTouches[0].clientX);
    setTouchEndY(e.targetTouches[0].clientY);
  };

  const handleTouchEnd = () => {
    if (touchStartX === null || touchEndX === null) return;
    const diffX = touchStartX - touchEndX;
    const diffY = (touchStartY !== null && touchEndY !== null) ? Math.abs(touchStartY - touchEndY) : 0;
    const minSwipeDistance = 45;

    // Only trigger horizontal slide if horizontal delta is larger than vertical movement
    if (Math.abs(diffX) > minSwipeDistance && Math.abs(diffX) > diffY * 1.1) {
      if (diffX > 0) {
        // Swiped Left -> Move forward to next question (Slide Left)
        handleNext();
      } else if (diffX < 0) {
        // Swiped Right -> Move back to previous question (Slide Right)
        if (currentQuestionIndex > 0) {
          handlePrevious();
        }
      }
    }
    setTouchStartX(null);
    setTouchStartY(null);
    setTouchEndX(null);
    setTouchEndY(null);
  };

  const getQuestionStatus = (index: number) => {
    const targetQ = quiz.questions[index];
    if (!targetQ) return 'unvisited';
    const answer = userAnswers.find(a => 
      a.questionIndex !== undefined ? a.questionIndex === index : a.questionId === targetQ.id
    );
    const hasAnswer = answer && answer.selectedOptionIndex !== null && answer.selectedOptionIndex !== undefined;
    
    if (hasAnswer) {
      if (mode === 'PRACTICE') {
        return answer.isCorrect ? 'correct' : 'incorrect';
      } else {
        return 'answered';
      }
    }
    
    if (visitedIndices.has(index)) {
      return 'skipped';
    }
    
    return 'unvisited';
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const formatTime = (secs: number) => {
    return formatDuration(secs);
  };

  const correctCount = userAnswers.filter(a => a.isCorrect).length;
  const incorrectCount = userAnswers.filter(a => a.selectedOptionIndex !== null && a.selectedOptionIndex !== undefined && !a.isCorrect).length;
  const answeredCount = userAnswers.filter(a => a.selectedOptionIndex !== null && a.selectedOptionIndex !== undefined).length;
  const unattemptedCount = Math.max(0, quiz.questions.length - answeredCount);
  const markedCount = markedForReviewIndices.size;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-[#fcfdfe] dark:bg-slate-950 text-xs select-text">
      {/* ========================================================================= */}
      {/* DESKTOP TESTBOOK EXAM & SOLUTIONS INTERFACE (>= lg screens)               */}
      {/* ========================================================================= */}
      <div className="hidden lg:flex flex-col h-full w-full select-text bg-white dark:bg-slate-950">
        {/* Top Header Bar (Premium Deep Slate & Indigo Gradient) */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white border-b border-slate-800/80 px-6 py-2 shadow-md flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setShowExitConfirm(true)}
              className="p-1.5 rounded-full hover:bg-white/10 transition-colors text-white shrink-0"
              title="Exit Test"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="h-5 w-px bg-white/10 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-black tracking-tight leading-tight">Exam Portal</div>
              <div className="text-[10px] text-slate-300 font-medium truncate max-w-xl">
                {quiz.title || 'Latest PYP Quant Subject Test 1'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Rate the Test */}
            <div className="flex items-center gap-2 bg-slate-800/60 border border-white/10 px-3 py-1 rounded-full shadow-xs">
              <span className="text-xs font-semibold text-white">Rate the Test</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setTestRating(star)}
                    className="transition-transform hover:scale-125 focus:outline-none"
                    title={`Rate ${star} star${star > 1 ? 's' : ''}`}
                  >
                    <Star
                      size={15}
                      className={star <= testRating ? "text-amber-300 fill-amber-300" : "text-white/70 hover:text-white"}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* ANALYTICS Button */}
            <button
              onClick={() => setShowSubmitConfirm(true)}
              className="px-5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/30 text-white font-black text-xs uppercase tracking-wider transition-all active:scale-95 shadow-xs"
            >
              ANALYTICS
            </button>

            {/* Test Timer (Click to Pause) - Compact with Reverse Circular Countdown Ring */}
            <button
              onClick={() => setIsPaused(!isPaused)}
              className="px-2.5 py-1 rounded-md bg-slate-950/80 text-emerald-400 font-mono font-bold text-[10px] flex items-center gap-1.5 border border-slate-700/80 transition-all active:scale-95 shadow-xs"
              title={isPaused ? "Resume Test" : "Pause Test"}
            >
              {/* Reverse Time Lapse Round Circular Progress Ring */}
              <div className="relative w-4 h-4 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4 transform -rotate-90">
                  <circle
                    cx="8"
                    cy="8"
                    r="6"
                    className="stroke-slate-800"
                    strokeWidth="2"
                    fill="transparent"
                  />
                  <circle
                    cx="8"
                    cy="8"
                    r="6"
                    className={isPaused ? "stroke-amber-300 transition-all duration-300" : "stroke-emerald-400 transition-all duration-300"}
                    strokeWidth="2"
                    strokeDasharray={37.7}
                    strokeDashoffset={
                      totalSecondsAllowed > 0
                        ? 37.7 * (remainingSeconds / totalSecondsAllowed)
                        : 37.7 * ((timer % 60) / 60)
                    }
                    strokeLinecap="round"
                    fill="transparent"
                  />
                </svg>
                <div className={`w-1 h-1 rounded-full ${isPaused ? 'bg-amber-200 animate-ping' : 'bg-emerald-400 animate-pulse'}`} />
              </div>
              <span>{isPaused ? "PAUSED" : totalSecondsAllowed > 0 ? formatTime(remainingSeconds) : formatTime(timer)}</span>
            </button>

            {/* Fullscreen Toggle */}
            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-all shrink-0"
              title="Fullscreen"
            >
              <Maximize2 size={14} />
            </button>
          </div>
        </div>

        {/* Sub-Header: SECTIONS & Language & Text Size */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-2.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              SECTIONS
            </span>
            <button className="px-5 py-1.5 rounded-lg bg-[#0b7b99] text-white font-bold text-xs shadow-xs">
              Test
            </button>
          </div>

          <div className="flex items-center gap-3">
            {/* Font Size Selector / Filter Picker */}
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700/70">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Size:</span>
              <select
                value={quizFontSize}
                onChange={(e) => {
                  const px = parseInt(e.target.value, 10);
                  setQuizFontSize(px);
                  try {
                    localStorage.setItem('quiz_font_size_px', String(px));
                  } catch {}
                }}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-xs font-bold text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
                title="Select font size filter"
              >
                <option value={12}>12px (Small)</option>
                <option value={14}>14px (Normal)</option>
                <option value={16}>16px (Medium)</option>
                <option value={18}>18px (Large)</option>
                <option value={20}>20px (XL)</option>
                <option value={24}>24px (Huge)</option>
              </select>
              <div className="flex items-center gap-0.5 border-l border-slate-300 dark:border-slate-700 pl-1">
                <button
                  type="button"
                  onClick={() => changeFontSize(-2)}
                  className="px-1 py-0.5 rounded text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  title="Small text (A-)"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={resetFontSize}
                  className={`px-1 py-0.5 rounded text-xs font-bold ${quizFontSize === 14 ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'}`}
                  title="Default size (14px)"
                >
                  A
                </button>
                <button
                  type="button"
                  onClick={() => changeFontSize(2)}
                  className="px-1 py-0.5 rounded text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  title="Large text (A+)"
                >
                  A+
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-[11px]">View in:</span>
              <select
                value={quizDisplayLang === 'hi' ? 'Hindi' : quizDisplayLang === 'both' ? 'Both' : 'English'}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'Hindi') handleSetDisplayLang('hi');
                  else if (val === 'Both') handleSetDisplayLang('both');
                  else handleSetDisplayLang('en');
                }}
                className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer"
              >
                <option value="English">English</option>
                <option value="Hindi">हिंदी (Hindi)</option>
                <option value="Both">Bilingual (Both)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Main 2-Column Split Workspace */}
        <div className="flex-1 flex overflow-hidden min-h-0 relative">
          {/* Left Column: Question & Solution Pane */}
          <div className="flex-1 flex flex-col h-full bg-white dark:bg-slate-950 overflow-hidden min-w-0">
            {/* Question Header Strip */}
            <div className="px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white dark:bg-slate-950">
              <div className="flex items-center gap-3">
                <span className="text-sm font-black text-slate-900 dark:text-white">
                  Question No.{currentQuestionIndex + 1}
                </span>

                <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                  selectedOption !== null
                    ? 'bg-slate-800 text-white dark:bg-slate-700'
                    : visitedIndices.has(currentQuestionIndex)
                    ? 'bg-slate-500 text-white'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}>
                  {selectedOption !== null ? 'Attempted' : 'Skipped'}
                </span>

                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <Clock size={13} className="text-amber-500" />
                  <span>You: <strong className="font-mono text-slate-900 dark:text-slate-100">{formatTime(questionTimes[currentQuestionIndex] || 0)}</strong></span>
                  <span className="text-slate-300 dark:text-slate-700 mx-0.5">|</span>
                  <span>Avg: <strong className="font-mono text-slate-500">00:46</strong></span>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Marks <span className="inline-block px-2 py-0.5 bg-slate-700 text-white rounded text-[11px] font-bold">+{quizConfig?.positiveMarks || 1}</span>
                </div>
              </div>

              {/* Right Action Tools: Bookmark, Report, Mark */}
              <div className="flex items-center gap-3">
                <button
                  onClick={() => onSaveQuestion({ quizTitle: quiz.title, question: currentQuestion })}
                  className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded transition-colors ${
                    savedIds.has(currentQuestion.id)
                      ? 'text-cyan-600 font-bold bg-cyan-50 dark:bg-cyan-950/40'
                      : 'text-slate-600 dark:text-slate-400 hover:text-cyan-600'
                  }`}
                  title="Bookmark Question"
                >
                  <Bookmark size={13} fill={savedIds.has(currentQuestion.id) ? "currentColor" : "none"} />
                  <span>{savedIds.has(currentQuestion.id) ? "Saved" : "Save"}</span>
                </button>

                <button
                  onClick={() => setShowReportModal(true)}
                  className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-rose-600 px-2.5 py-1 rounded transition-colors"
                  title="Report Issue / Fix Key"
                >
                  <AlertTriangle size={13} />
                  <span>Report</span>
                </button>

                <button
                  onClick={() => {
                    setMarkedForReviewIndices(prev => {
                      const next = new Set(prev);
                      if (next.has(currentQuestionIndex)) next.delete(currentQuestionIndex);
                      else next.add(currentQuestionIndex);
                      return next;
                    });
                  }}
                  className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded transition-colors ${
                    markedForReviewIndices.has(currentQuestionIndex)
                      ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-purple-600'
                  }`}
                  title="Mark for Review"
                >
                  <CheckSquare2 size={13} />
                  <span>{markedForReviewIndices.has(currentQuestionIndex) ? "Marked" : "Review Later"}</span>
                </button>

                {/* In-Quiz Language Switcher for Fullscreen */}
                <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  <span className="text-[9px] font-bold text-slate-400 pl-1">🌐</span>
                  {(['en', 'hi', 'both'] as const).map(lang => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => handleSetDisplayLang(lang)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase transition-all ${
                        quizDisplayLang === lang
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      {lang === 'both' ? 'Both' : lang === 'hi' ? 'हिंदी' : 'EN'}
                    </button>
                  ))}
                </div>

                {/* AI Translate Button for Fullscreen if any question lacks Hindi */}
                {currentQuiz.questions.some(q => !q.questionHindi) && (
                  <button
                    type="button"
                    onClick={handleTranslateFullQuiz}
                    disabled={isTranslatingQuiz}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-500/15 via-indigo-500/15 to-blue-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500/20 active:scale-95 transition-all shadow-xs disabled:opacity-50"
                    title="Translate test to Hindi using Gemini AI"
                  >
                    {isTranslatingQuiz ? (
                      <>
                        <Loader2 size={12} className="animate-spin text-indigo-500" />
                        <span>{translateProgress ? `${translateProgress.current}/${translateProgress.total}` : 'Translating...'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={12} className="text-amber-400" />
                        <span>Translate AI</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Question Body & Options Area */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 custom-scrollbar select-text">
              {/* Question Statement with user-adjustable font size */}
              <div 
                className={`text-slate-900 dark:text-white leading-relaxed select-text font-serif ${getQuestionTextClass()}`}
                style={{ fontSize: `${quizFontSize}px` }}
              >
                {renderQuestionStatement(getQuestionTextClass(), { fontSize: `${quizFontSize}px` })}
              </div>

              {/* Options */}
              <div className="space-y-2.5 pt-1">
                {currentQuestion.options.map((option, idx) => {
                  const isSelected = selectedOption === idx;
                  const isCorrect = idx === currentQuestion.correctAnswerIndex;
                  const showResult = mode === 'PRACTICE' && showFeedback;

                  let rowClasses = "w-full text-left px-4 py-2.5 sm:py-3 rounded-xl border transition-all flex items-center justify-between cursor-pointer min-h-[46px] sm:min-h-[48px] ";
                  let optionContent = null;

                  if (showResult) {
                    if (isCorrect) {
                      rowClasses += "bg-[#16a34a] border-[#16a34a] text-white shadow-sm animate-quiz-success ring-2 ring-emerald-400/40 font-bold ";
                      optionContent = (
                        <>
                          <div className="flex items-center gap-3">
                            <div className={`rounded-full bg-white text-[#16a34a] flex items-center justify-center font-bold shrink-0 ${getOptionBadgeClass()}`}>
                              <Check size={16} className="stroke-[3]" />
                            </div>
                            <span className={getOptionTextClass()} style={{ fontSize: `${quizFontSize}px` }}>{renderOptionLabel(idx, option)}</span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-md bg-white/25 text-white font-bold text-[11px] border border-white/40 flex items-center gap-1 shadow-xs">
                            <Check size={12} className="stroke-[3]" /> Correct
                          </span>
                        </>
                      );
                    } else if (isSelected) {
                      rowClasses += "bg-[#dc2626] border-[#dc2626] text-white shadow-sm animate-quiz-shake ring-2 ring-rose-400/40 font-bold ";
                      optionContent = (
                        <>
                          <div className="flex items-center gap-3">
                            <div className={`rounded-full bg-white text-[#dc2626] flex items-center justify-center font-bold shrink-0 ${getOptionBadgeClass()}`}>
                              <X size={16} className="stroke-[3]" />
                            </div>
                            <span className={getOptionTextClass()} style={{ fontSize: `${quizFontSize}px` }}>{renderOptionLabel(idx, option)}</span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-md bg-white/25 text-white font-bold text-[11px] border border-white/40 flex items-center gap-1 shadow-xs">
                            <X size={12} className="stroke-[3]" /> Wrong
                          </span>
                        </>
                      );
                    } else {
                      rowClasses += "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 opacity-60 ";
                      optionContent = (
                        <div className="flex items-center gap-3">
                          <div className={`rounded-full border border-slate-300 dark:border-slate-600 flex items-center justify-center font-bold text-slate-400 shrink-0 ${getOptionBadgeClass()}`}>
                            {String.fromCharCode(65 + idx)}
                          </div>
                          <span className={getOptionTextClass()} style={{ fontSize: `${quizFontSize}px` }}>{renderOptionLabel(idx, option)}</span>
                        </div>
                      );
                    }
                  } else {
                    if (isSelected) {
                      rowClasses += "bg-indigo-50 dark:bg-indigo-950/30 border-indigo-500 text-indigo-700 dark:text-indigo-300 ring-1.5 ring-indigo-500/30 font-bold shadow-xs ";
                      optionContent = (
                        <div className="flex items-center gap-3">
                          <div className={`rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold shrink-0 ${getOptionBadgeClass()}`}>
                            {String.fromCharCode(65 + idx)}
                          </div>
                          <span className={getOptionTextClass()} style={{ fontSize: `${quizFontSize}px` }}>{renderOptionLabel(idx, option)}</span>
                        </div>
                      );
                    } else {
                      rowClasses += "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-850 hover:border-slate-300 dark:hover:border-slate-700 ";
                      optionContent = (
                        <div className="flex items-center gap-3">
                          <div className={`rounded-full border border-slate-300 dark:border-slate-600 flex items-center justify-center font-bold text-slate-400 shrink-0 ${getOptionBadgeClass()}`}>
                            {String.fromCharCode(65 + idx)}
                          </div>
                          <span className={getOptionTextClass()} style={{ fontSize: `${quizFontSize}px` }}>{renderOptionLabel(idx, option)}</span>
                        </div>
                      );
                    }
                  }

                  return (
                    <button
                      key={idx}
                      disabled={(mode === 'PRACTICE' && showFeedback) || (effectiveTimePerQ > 0 && questionTimer === 0)}
                      onClick={() => handleOptionClick(idx)}
                      className={rowClasses}
                    >
                      {optionContent}
                    </button>
                  );
                })}
              </div>

              {/* Solution Section */}
              {((mode === 'PRACTICE' && showFeedback) || isCurrentQuestionAnswered) && (
                <div className="mt-8 pt-4 border-t border-slate-200 dark:border-slate-800 select-text">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 mb-4">
                    <div className="inline-block border-b-2 border-indigo-600 text-indigo-600 dark:text-indigo-400 font-black text-sm pb-1 px-1">
                      Solution
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setShowAiModal(true)}
                        className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider shadow-xs transition-all active:scale-95 cursor-pointer"
                      >
                        <Sparkles size={13} />
                        <span>Ask AI for Step-by-Step</span>
                      </button>
                    </div>
                  </div>

                  <div 
                    className="space-y-3 text-slate-800 dark:text-slate-200 font-medium leading-relaxed"
                    style={{ fontSize: `${quizFontSize}px` }}
                  >
                    <div className="font-bold text-slate-900 dark:text-white">Given:</div>
                    <div className="bg-slate-50/70 dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 whitespace-pre-wrap">
                      {normalizeExplanationText(currentQuestion.explanation) || "Step-by-step formula and solution derivation provided for this question."}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Controls Footer */}
            <div className="border-t border-slate-200 dark:border-slate-800 px-6 py-3 flex items-center justify-between bg-white dark:bg-slate-950 shrink-0">
              <button
                onClick={handlePrevious}
                disabled={currentQuestionIndex === 0}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200 transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none shadow-xs flex items-center gap-1.5"
              >
                <ChevronLeft size={15} /> Previous
              </button>

              <button
                type="button"
                onClick={handleReAttemptQuestion}
                disabled={!isCurrentQuestionAnswered}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wider transition-all border ${
                  isCurrentQuestionAnswered
                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-700/80 shadow-xs active:scale-95 cursor-pointer'
                    : 'opacity-40 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                }`}
                title={isCurrentQuestionAnswered ? "Reset this question to re-attempt" : "Answer this question first to re-attempt"}
              >
                <RotateCcw size={13} className={isCurrentQuestionAnswered ? "text-amber-600 dark:text-amber-400" : ""} />
                <span>Re-attempt</span>
              </button>

              <button
                onClick={handleNext}
                disabled={isFetchingNext}
                className="px-6 py-2.5 rounded-xl text-xs font-black bg-blue-600 hover:bg-blue-700 text-white shadow-md transition-all active:scale-95 flex items-center justify-center gap-1.5"
              >
                {currentQuestionIndex === quiz.questions.length - 1 && !quiz.isInfinite ? (mode === 'TEST' ? "Submit Test" : "Finish") : "Next"}
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {/* Right Column: Sidebar & Question Palette */}
          <div className={`border-l border-slate-200 dark:border-slate-800 flex flex-col h-full bg-[#f8fafc] dark:bg-slate-900/80 transition-all ${isPaletteCollapsed ? 'w-10' : 'w-72 2xl:w-80'} shrink-0 relative`}>
            {/* Collapse/Expand tab button */}
            <button
              onClick={() => setIsPaletteCollapsed(!isPaletteCollapsed)}
              className="absolute -left-3.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 shadow-md flex items-center justify-center cursor-pointer hover:bg-slate-50 text-slate-600 dark:text-slate-300"
              title={isPaletteCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isPaletteCollapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
            </button>

            {!isPaletteCollapsed && (
              <>
                {/* User Profile Header */}
                <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900/60">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-[#00a8cc] text-white flex items-center justify-center font-bold">
                      <UserIcon size={16} />
                    </div>
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      {userName || 'Rohit'}
                    </span>
                  </div>

                  <button
                    onClick={() => setPaletteFilter(prev => prev === 'ALL' ? 'UNATTEMPTED' : prev === 'UNATTEMPTED' ? 'CORRECT' : prev === 'CORRECT' ? 'INCORRECT' : 'ALL')}
                    className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors"
                    title="Filter Palette"
                  >
                    <Filter size={11} />
                    <span>{paletteFilter === 'ALL' ? 'Filter' : paletteFilter}</span>
                  </button>
                </div>

                {/* Status Counters Grid */}
                <div className="p-3 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs bg-white dark:bg-slate-900/40">
                  <div className="flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded bg-[#16a34a] text-white font-bold text-[10px] flex items-center justify-center">{correctCount}</span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">Correct</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-200 font-bold text-[10px] flex items-center justify-center bg-white dark:bg-slate-800">{unattemptedCount}</span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">Unattempted</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded bg-[#dc2626] text-white font-bold text-[10px] flex items-center justify-center">{incorrectCount}</span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">Incorrect</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded bg-amber-500 text-white font-bold text-[10px] flex items-center justify-center">{markedCount}</span>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">Partially Correct</span>
                  </div>
                </div>



                {/* SECTION Header */}
                <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs font-black uppercase text-slate-700 dark:text-slate-300 bg-slate-100/60 dark:bg-slate-800/40">
                  SECTION : Test
                </div>

                {/* 5-Column Question Palette Grid */}
                <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
                  <div className="grid grid-cols-5 gap-2">
                    {quiz.questions
                      .map((_, i) => i)
                      .filter(i => {
                        if (paletteFilter === 'ALL') return true;
                        const status = getQuestionStatus(i);
                        if (paletteFilter === 'CORRECT') return status === 'correct';
                        if (paletteFilter === 'INCORRECT') return status === 'incorrect';
                        if (paletteFilter === 'UNATTEMPTED') return status === 'unvisited' || status === 'skipped';
                        if (paletteFilter === 'MARKED') return markedForReviewIndices.has(i);
                        return true;
                      })
                      .map((i) => {
                        const status = getQuestionStatus(i);
                        const isCurrent = i === currentQuestionIndex;
                        const isMarked = markedForReviewIndices.has(i);

                        let boxClass = "aspect-square rounded-md text-xs font-bold transition-all flex items-center justify-center cursor-pointer ";

                        if (isMarked) {
                          boxClass += "bg-[#9333ea] text-white";
                        } else if (status === 'correct') {
                          boxClass += "bg-[#16a34a] text-white";
                        } else if (status === 'incorrect') {
                          boxClass += "bg-[#dc2626] text-white";
                        } else if (status === 'answered') {
                          boxClass += "bg-[#16a34a] text-white";
                        } else {
                          boxClass += "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:border-slate-400";
                        }

                        if (isCurrent) {
                          boxClass += " ring-2 ring-blue-500 ring-offset-1 font-black scale-105 shadow-sm";
                        }

                        return (
                          <button
                            key={i}
                            onClick={() => {
                              setSlideDirection(i >= currentQuestionIndex ? 1 : -1);
                              setSelectedOption(null);
                              setShowFeedback(false);
                              setCurrentQuestionIndex(i);
                            }}
                            className={boxClass}
                          >
                            {i + 1}
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* Bottom Palette Buttons */}
                <div className="p-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2 bg-white dark:bg-slate-900">
                  <button
                    onClick={() => setShowQuestionPaperModal(true)}
                    className="px-3 py-2 rounded-lg text-xs font-bold bg-[#bae6fd] hover:bg-[#7dd3fc] text-[#0369a1] dark:bg-slate-800 dark:text-slate-200 transition-all text-center shadow-2xs active:scale-95"
                  >
                    Question Paper
                  </button>
                  <button
                    onClick={() => setShowSubmitConfirm(true)}
                    className="px-3 py-2 rounded-lg text-xs font-bold bg-[#0284c7] hover:bg-[#0369a1] text-white transition-all text-center shadow-2xs active:scale-95"
                  >
                    Summary
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MOBILE EXAM INTERFACE (< lg screens)                                      */}
      {/* ========================================================================= */}
      <div className="flex lg:hidden flex-col h-full w-full select-text overflow-hidden relative">
        {/* Top Navigation Bar with premium dark focus styling */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white border-b border-slate-800 px-3 py-1.5 shadow-md shrink-0">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
            {/* Left: Back Arrow + Quiz Title in small font as requested */}
            <div className="flex items-center gap-1.5 min-w-0 shrink flex-1">
              <button 
                onClick={() => setShowExitConfirm(true)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors shrink-0"
                title="Exit Test"
              >
                <ArrowLeft size={14} />
              </button>

              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold text-slate-100 truncate leading-tight" title={quiz.title}>
                  {quiz.title}
                </div>
                <div className="flex items-center gap-1 text-[8px] text-slate-400 font-medium">
                  <span className="text-blue-400 font-extrabold">{mode === 'PRACTICE' ? 'Practice' : 'Exam'}</span>
                  <span>•</span>
                  <span>Q.{currentQuestionIndex + 1}/{quiz.questions.length}</span>
                </div>
              </div>
            </div>

            {/* Right Header Controls: Reverse Circular Timer & Submit */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Timer Display with Reverse Circular Time Lapse Ring Indicator */}
              <button 
                onClick={() => setIsPaused(!isPaused)}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md font-black text-[8px] font-mono border shrink-0 transition-all cursor-pointer active:scale-95 shadow-2xs ${
                  isPaused 
                    ? 'bg-amber-500 text-white border-amber-400 animate-bounce' 
                    : 'bg-slate-950/80 text-emerald-400 border-slate-700/80 hover:border-emerald-500/50'
                }`}
                title={isPaused ? "Resume Test" : "Pause Test"}
              >
                {/* Reverse Time Lapse Round Circular Progress Ring */}
                <div className="relative w-3.5 h-3.5 flex items-center justify-center shrink-0">
                  <svg className="w-3.5 h-3.5 transform -rotate-90">
                    <circle
                      cx="7"
                      cy="7"
                      r="5"
                      className="stroke-slate-800"
                      strokeWidth="1.5"
                      fill="transparent"
                    />
                    <circle
                      cx="7"
                      cy="7"
                      r="5"
                      className={isPaused ? "stroke-amber-300 transition-all duration-300" : "stroke-emerald-400 transition-all duration-300"}
                      strokeWidth="1.5"
                      strokeDasharray={31.4}
                      strokeDashoffset={
                        totalSecondsAllowed > 0
                          ? 31.4 * (remainingSeconds / totalSecondsAllowed)
                          : 31.4 * ((timer % 60) / 60)
                      }
                      strokeLinecap="round"
                      fill="transparent"
                    />
                  </svg>
                  <div className={`w-0.5 h-0.5 rounded-full ${isPaused ? 'bg-amber-200 animate-ping' : 'bg-emerald-400 animate-pulse'}`} />
                </div>

                <span>
                  {isPaused 
                    ? 'PAUSED' 
                    : totalSecondsAllowed > 0 
                      ? formatTime(remainingSeconds)
                      : formatTime(timer)}
                </span>
              </button>

              <button 
                onClick={() => setShowSubmitConfirm(true)}
                className="px-2.5 py-1 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-black text-[10px] uppercase tracking-wider rounded-lg shadow-xs hover:from-emerald-600 hover:to-teal-600 active:scale-95 transition-all shrink-0"
              >
                <span>Submit</span>
              </button>
            </div>
          </div>
        </div>

        {/* Floating Questions Navigation Button */}
        <button
          onClick={() => setShowPalette(true)}
          className="fixed bottom-20 right-4 z-40 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white px-3.5 py-2.5 rounded-full shadow-xl flex items-center gap-2 font-black text-xs border border-white/20 hover:scale-105 active:scale-95 transition-all cursor-pointer group"
          title="Open Question Navigation Palette"
        >
          <LayoutGrid size={15} className="group-hover:rotate-12 transition-transform text-amber-300" />
          <span>Q.{currentQuestionIndex + 1}/{quiz.questions.length}</span>
        </button>

        {/* Question Body with Touch Swipe & Sticky Circle Navigator */}
        <div 
          className={`flex-1 ${isPaused || showSubmitConfirm || showExitConfirm || showReportModal || showAiModal || showPalette ? 'overflow-hidden' : 'overflow-y-auto'} px-0 sm:px-4 pt-0 pb-6 relative touch-pan-y`}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {isPaused && (
            <div className="fixed inset-0 z-[200] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300">
              <div className="bg-white dark:bg-slate-900 w-full max-w-sm p-8 rounded-[2.5rem] shadow-2xl border border-amber-500/30 text-center animate-in zoom-in-95 duration-300">
                <div className="w-16 h-16 bg-amber-500/10 text-amber-500 rounded-3xl flex items-center justify-center mx-auto mb-5 shadow-inner">
                  <Timer size={32} className="animate-pulse" />
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight mb-2">Test Paused</h3>
                <p className="text-slate-500 dark:text-slate-400 text-xs mb-6">
                  Your timer and progress are safely frozen in <span className="font-bold text-amber-600 dark:text-amber-400">{mode === 'PRACTICE' ? 'Practice Mode' : 'Quiz Exam Mode'}</span>. Take your time!
                </p>
                
                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl mb-6 flex justify-around text-center">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Question</div>
                    <div className="text-sm font-black text-slate-900 dark:text-white">{currentQuestionIndex + 1} / {quiz.questions.length}</div>
                  </div>
                  <div className="w-px bg-slate-200 dark:bg-slate-700" />
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Time Elapsed</div>
                    <div className="text-sm font-black text-blue-600 dark:text-blue-400 font-mono">{formatTime(timer)}</div>
                  </div>
                </div>

                <div className="space-y-2">
                  <button 
                    onClick={() => setIsPaused(false)}
                    className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg shadow-amber-500/25 active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <Play size={16} fill="currentColor" /> Resume Test
                  </button>
                  {onSaveAndExit && (
                    <button 
                      onClick={() => onSaveAndExit({ quiz, quizConfig: quizConfig || {mode:'PRACTICE',positiveMarks:1,negativeMarks:0.25,timePerQuestion:0,testDurationMinutes:0}, currentQuestionIndex, userAnswers, timer })}
                      className="w-full py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-black text-[10px] uppercase tracking-wider rounded-xl hover:bg-slate-200 transition-all flex items-center justify-center gap-2"
                    >
                      <LogOut size={14} /> Save & Exit for Later
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STICKY TOP ROW: Circles on Left, Font (A- A A+) & Language (EN HI Both) on Right */}
          <div className="sticky top-0 z-30 bg-[#fcfdfe]/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 px-3 py-1.5 shadow-2xs mb-1">
            <div className="w-full max-w-2xl mx-auto flex items-center justify-between gap-1.5">
              {/* Question Circles Horizontal Row */}
              <div 
                className="flex items-center gap-1.5 overflow-x-auto py-0.5 flex-1 flex-nowrap scroll-smooth no-scrollbar"
                style={{
                  msOverflowStyle: 'none',
                  scrollbarWidth: 'none',
                  WebkitOverflowScrolling: 'touch'
                }}
              >
                {currentQuiz.questions.map((_, i) => {
                  const status = getQuestionStatus(i);
                  const isActive = i === currentQuestionIndex;
                  
                  let circleStyle = "";
                  if (isActive) {
                    if (status === 'correct') {
                      circleStyle = "bg-emerald-500 text-white ring-2 ring-emerald-500/40 font-black border border-emerald-600";
                    } else if (status === 'incorrect') {
                      circleStyle = "bg-rose-500 text-white ring-2 ring-rose-500/40 font-black border border-rose-600";
                    } else if (status === 'answered') {
                      circleStyle = "bg-emerald-600 text-white ring-2 ring-emerald-600/40 font-black border border-emerald-700";
                    } else if (status === 'skipped') {
                      circleStyle = "bg-amber-400/80 text-white ring-2 ring-amber-400/40 font-bold border border-amber-500 opacity-90 shadow-2xs";
                    } else {
                      circleStyle = "bg-blue-600 text-white ring-2 ring-blue-500/40 font-black border border-blue-700";
                    }
                  } else {
                    if (status === 'correct') {
                      circleStyle = "bg-emerald-500 text-white hover:bg-emerald-600";
                    } else if (status === 'incorrect') {
                      circleStyle = "bg-rose-500 text-white hover:bg-rose-600";
                    } else if (status === 'answered') {
                      circleStyle = "bg-emerald-600 text-white hover:bg-emerald-700";
                    } else if (status === 'skipped') {
                      circleStyle = "bg-amber-100/90 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-dashed border-amber-300 dark:border-amber-800 font-bold opacity-80 hover:opacity-100";
                    } else {
                      circleStyle = "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700/60";
                    }
                  }

                  return (
                    <button
                      key={i}
                      id={`circle-nav-${i}`}
                      onClick={() => {
                        setSlideDirection(i >= currentQuestionIndex ? 1 : -1);
                        setSelectedOption(null);
                        setShowFeedback(false);
                        setCurrentQuestionIndex(i);
                      }}
                      className={`w-7 h-7 text-[11px] rounded-full flex items-center justify-center font-extrabold transition-all active:scale-95 shrink-0 ${circleStyle}`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>

              {/* End of line controls: Font size (A- A A+) & Language (EN HI Both) */}
              <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-slate-200 dark:border-slate-800">
                {/* Font Size Pill: Only A-, A, A+ */}
                <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800/90 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => changeFontSize(-2)}
                    className="px-1 py-0.5 rounded text-[10px] font-black text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    title="Small Text (A-)"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={resetFontSize}
                    className={`px-1 py-0.5 rounded text-[10px] font-black cursor-pointer ${quizFontSize === 14 ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                    title="Reset Font Size (A)"
                  >
                    A
                  </button>
                  <button
                    type="button"
                    onClick={() => changeFontSize(2)}
                    className="px-1 py-0.5 rounded text-[10px] font-black text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    title="Large Text (A+)"
                  >
                    A+
                  </button>
                </div>

                {/* Language Selector: EN / HI / Both - Compact, fits inside screen */}
                <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800/90 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => handleSetDisplayLang('en')}
                    className={`px-1 py-0.5 rounded text-[9.5px] font-black uppercase transition-all ${
                      quizDisplayLang === 'en'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                    title="English"
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetDisplayLang('hi')}
                    className={`px-1 py-0.5 rounded text-[9.5px] font-black uppercase transition-all ${
                      quizDisplayLang === 'hi'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                    title="Hindi (हिंदी)"
                  >
                    HI
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetDisplayLang('both')}
                    className={`px-1 py-0.5 rounded text-[9.5px] font-black uppercase transition-all ${
                      quizDisplayLang === 'both'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                    title="Bilingual (Both)"
                  >
                    Both
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* NEW CONTROL ROW BELOW CIRCLE ROW: Save, Report, & Per-Question Time */}
          {currentQuestion && (
            <div className="w-full max-w-2xl mx-auto px-3 sm:px-0 py-1 flex items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
              <div className="flex items-center gap-1.5">
                <button 
                  type="button"
                  onClick={() => onSaveQuestion({ quizTitle: quiz.title, question: currentQuestion })} 
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-all text-[11px] font-extrabold cursor-pointer active:scale-95 ${
                    savedIds.has(currentQuestion.id) 
                      ? 'bg-blue-600 text-white border-blue-600 shadow-2xs' 
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-750'
                  }`}
                  title="Save / Bookmark Question"
                >
                  <Bookmark size={12} fill={savedIds.has(currentQuestion.id) ? "currentColor" : "none"} />
                  <span>{savedIds.has(currentQuestion.id) ? 'Saved' : 'Save Question'}</span>
                </button>

                <button 
                  type="button"
                  onClick={() => setShowReportModal(true)} 
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-all text-[11px] font-extrabold cursor-pointer active:scale-95"
                  title="Report Error or Wrong Answer Key"
                >
                  <AlertTriangle size={12} />
                  <span>Report Issue</span>
                </button>
              </div>

              {/* Per-Question Time Span Display */}
              <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 text-[9.5px] font-mono font-bold shrink-0">
                <Clock size={10.5} className="text-blue-500 animate-pulse" />
                <span className="text-blue-600 dark:text-blue-400">{formatTime(questionTimes[currentQuestionIndex] || 0)}</span>
              </div>
            </div>
          )}

          <AnimatePresence mode="popLayout" custom={slideDirection}>
            <motion.div
              key={currentQuestionIndex}
              custom={slideDirection}
              variants={{
                enter: (direction: number) => ({
                  x: direction > 0 ? "100%" : "-100%",
                  opacity: 0.8,
                }),
                center: {
                  x: "0%",
                  opacity: 1,
                },
                exit: (direction: number) => ({
                  x: direction > 0 ? "-100%" : "100%",
                  opacity: 0.8,
                }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                x: { type: "spring", stiffness: 280, damping: 28 },
                opacity: { duration: 0.2 },
              }}
              className="w-full max-w-2xl mx-auto px-4 sm:px-0 space-y-3"
            >
              {effectiveTimePerQ > 0 && questionTimer === 0 && (
                 <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-2xl text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2 animate-in fade-in">
                    <AlertCircle size={15} className="text-rose-600 shrink-0" />
                    <span>Per-question time limit finished! Question locked.</span>
                 </div>
              )}

              {/* Question Text with distinct background area and smart highlight */}
              <div className="bg-blue-50/50 dark:bg-slate-900 border border-blue-100/60 dark:border-slate-850 px-3.5 sm:px-4 py-3 sm:py-3.5 rounded-xl shadow-3xs whitespace-pre-wrap break-words">
                {renderQuestionStatement(getQuestionTextClass(), { fontSize: `${quizFontSize}px` })}
              </div>

              {/* Options list with 100% full round A, B, C, D circles */}
              <div className="space-y-2 pt-0.5">
                {currentQuestion.options.map((option, idx) => {
                  const isSelected = selectedOption === idx;
                  const isCorrect = idx === currentQuestion.correctAnswerIndex;
                  let btnStyle = "bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-750 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100";
                  let badgeStyle = "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 rounded-full";
                  let badgeContent: React.ReactNode = String.fromCharCode(65 + idx);
                  let trailingBadge = null;

                  if (mode === 'PRACTICE' && showFeedback) {
                    if (isCorrect) {
                      btnStyle = "bg-emerald-600 border-emerald-600 text-white shadow-sm animate-quiz-success ring-2 ring-emerald-500/30 font-bold";
                      badgeStyle = "bg-white text-emerald-600 border-white rounded-full";
                      badgeContent = <Check size={14} className="stroke-[3]" />;
                      trailingBadge = (
                        <span className="px-2 py-0.5 rounded-md bg-white/20 text-white font-bold text-[9px] uppercase tracking-wider border border-white/30 ml-2">
                          Correct
                        </span>
                      );
                    } else if (isSelected) {
                      btnStyle = "bg-rose-600 border-rose-600 text-white shadow-sm animate-quiz-shake ring-2 ring-rose-500/30 font-bold";
                      badgeStyle = "bg-white text-rose-600 border-white rounded-full";
                      badgeContent = <X size={14} className="stroke-[3]" />;
                      trailingBadge = (
                        <span className="px-2 py-0.5 rounded-md bg-white/20 text-white font-bold text-[9px] uppercase tracking-wider border border-white/30 ml-2">
                          Wrong
                        </span>
                      );
                    } else {
                      btnStyle = "opacity-45 grayscale-[0.4] bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800";
                    }
                  } else if (isSelected) {
                    btnStyle = "bg-blue-50 dark:bg-blue-900/30 border-blue-600 ring-1.5 ring-blue-500/30 text-blue-900 dark:text-blue-100 font-bold shadow-xs";
                    badgeStyle = "bg-blue-600 border-blue-600 text-white rounded-full";
                    trailingBadge = (
                      <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[8px] font-black uppercase tracking-wider ml-1.5">Selected</span>
                    );
                  }

                  return (
                    <button 
                      key={idx} 
                      disabled={(mode === 'PRACTICE' && showFeedback) || (effectiveTimePerQ > 0 && questionTimer === 0)} 
                      onClick={() => handleOptionClick(idx)} 
                      className={`w-full text-left px-3.5 py-2.5 sm:py-3 rounded-xl border transition-all flex items-center min-h-[44px] sm:min-h-[48px] ${btnStyle}`}
                    >
                      {/* Option Badge: 100% full round circle */}
                      <div className={`w-7 h-7 rounded-full border flex items-center justify-center mr-3 shrink-0 transition-all font-black text-xs ${badgeStyle}`}>
                        {badgeContent}
                      </div>
                      <span className={`flex-1 leading-snug ${getOptionTextClass()}`} style={{ fontSize: `${quizFontSize}px` }}>{renderOptionLabel(idx, option)}</span>
                      {trailingBadge}
                    </button>
                  );
                })}
              </div>

              {mode === 'PRACTICE' && showFeedback && (
                <DecoratedExplanation 
                  explanation={getActiveExplanation()} 
                  onAskAi={() => setShowAiModal(true)}
                  fontSize={quizFontSize}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>

      {/* Navigation Palette Drawer */}
      {showPalette && (
        <>
          <div 
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[110] animate-in fade-in duration-300" 
            onClick={() => setShowPalette(false)}
          />
          <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-900 rounded-t-[2.5rem] border-t border-slate-100 dark:border-slate-800 z-[120] animate-in slide-in-from-bottom duration-300 max-h-[60vh] flex flex-col shadow-2xl">
            <div className="w-12 h-1 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto my-3 shrink-0" />
            
            <div className="px-5 pb-8 flex-1 overflow-y-auto custom-scrollbar">
              <div className="max-w-2xl mx-auto">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div>
                    <h4 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">Question Navigator</h4>
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">
                      {mode === 'TEST' ? 'Green = Answered, Amber = Skipped, Gray = Not Visited' : 'Green = Correct, Red = Incorrect, Amber = Skipped, Gray = Not Visited'}
                    </p>
                  </div>
                  <button 
                    onClick={() => { setShowPalette(false); setShowSubmitConfirm(true); }} 
                    className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl text-[9px] font-black uppercase tracking-widest shadow-md active:scale-95 transition-all"
                  >
                    Submit Test
                  </button>
                </div>

                {/* Practice Mode Total Correct / Wrong / Skipped Summary Stats */}
                {mode === 'PRACTICE' && (() => {
                  const correctCount = userAnswers.filter(a => a.isCorrect).length;
                  const incorrectCount = userAnswers.filter(a => a.selectedOptionIndex !== null && a.selectedOptionIndex !== undefined && !a.isCorrect).length;
                  const answeredCount = userAnswers.filter(a => a.selectedOptionIndex !== null && a.selectedOptionIndex !== undefined).length;
                  const skippedCount = Math.max(0, quiz.questions.length - answeredCount);

                  return (
                    <div className="grid grid-cols-4 gap-2 mb-4">
                      <div className="p-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900/40 text-center">
                        <div className="text-[9px] font-extrabold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Correct</div>
                        <div className="text-base font-black text-emerald-700 dark:text-emerald-300 mt-0.5 flex items-center justify-center gap-1">
                          <CheckCircle2 size={12} />
                          {correctCount}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/40 text-center">
                        <div className="text-[9px] font-extrabold text-rose-600 dark:text-rose-400 uppercase tracking-wider">Wrong</div>
                        <div className="text-base font-black text-rose-700 dark:text-rose-300 mt-0.5 flex items-center justify-center gap-1">
                          <XCircle size={12} />
                          {incorrectCount}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/40 text-center">
                        <div className="text-[9px] font-extrabold text-amber-600 dark:text-amber-400 uppercase tracking-wider">Skipped</div>
                        <div className="text-base font-black text-amber-700 dark:text-amber-300 mt-0.5">{skippedCount}</div>
                      </div>
                      <div className="p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center">
                        <div className="text-[9px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total</div>
                        <div className="text-base font-black text-slate-800 dark:text-slate-200 mt-0.5">{quiz.questions.length}</div>
                      </div>
                    </div>
                  );
                })()}
                
                <div className="grid grid-cols-[repeat(auto-fill,minmax(42px,1fr))] gap-2">
                  {quiz.questions.map((_, i) => {
                    const status = getQuestionStatus(i);
                    return (
                      <button 
                        key={i}
                        onClick={() => { 
                          setSlideDirection(i >= currentQuestionIndex ? 1 : -1);
                          setSelectedOption(null); 
                          setShowFeedback(false); 
                          setCurrentQuestionIndex(i); 
                          setShowPalette(false); 
                        }}
                        className={`aspect-square rounded-xl text-[10px] font-black border transition-all flex items-center justify-center
                          ${currentQuestionIndex === i ? 'ring-2 ring-blue-500 scale-105 shadow-sm' : 'border-transparent'}
                          ${status === 'correct' ? 'bg-emerald-500 text-white' : 
                            status === 'incorrect' ? 'bg-rose-500 text-white' : 
                            status === 'answered' ? 'bg-emerald-600 text-white' :
                            status === 'skipped' ? 'bg-amber-500 text-white border border-amber-600/30' :
                            'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200/80 dark:border-slate-700/60'}
                        `}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Bottom Footer Action Controls */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 px-4 py-3 shadow-lg">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <button 
            onClick={handlePrevious} 
            disabled={currentQuestionIndex === 0 || isFetchingNext}
            className={`flex items-center gap-1.5 px-4 py-3 rounded-xl font-extrabold text-xs uppercase tracking-wider transition-all active:scale-95
              ${(currentQuestionIndex === 0 || isFetchingNext) ? 'opacity-0 pointer-events-none' : 'text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700'}
            `}
          >
            <ChevronLeft size={16} /> Prev
          </button>

          {isCurrentQuestionAnswered && (
            <button 
              type="button"
              onClick={handleReAttemptQuestion}
              className="flex items-center gap-1.5 px-3.5 py-3 rounded-xl font-bold text-xs bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60 active:scale-95 transition-all shrink-0 cursor-pointer shadow-2xs"
              title="Clear response and re-attempt question"
            >
              <RotateCcw size={13} />
              <span>Re-attempt</span>
            </button>
          )}

          <div className="flex gap-2 flex-1 justify-end">
             <button 
               onClick={handleNext}
               disabled={isFetchingNext}
               className="w-full sm:w-auto px-6 py-3 bg-blue-600 text-white rounded-xl font-black text-xs uppercase tracking-wider shadow-lg shadow-blue-500/25 hover:bg-blue-700 active:scale-95 transition-all flex items-center gap-1.5 min-w-[130px] justify-center"
             >
                {isFetchingNext ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <>
                   {currentQuestionIndex === quiz.questions.length - 1 && !quiz.isInfinite ? (mode === 'TEST' ? "Submit Test" : "Finish") : "Next Question"} <ChevronRight size={16} />
                  </>
                )}
             </button>
          </div>
        </div>
      </div>
      </div>

      {/* Final Submit Confirmation Modal */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-[200] bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300">
           <div className="bg-white dark:bg-slate-900 w-full max-w-xs p-6 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 text-center animate-in zoom-in-95 duration-300">
              <div className="w-12 h-12 bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
                 <AlertCircle size={24} />
              </div>
              <h4 className="text-sm font-black mb-1 text-slate-900 dark:text-white">Submit Test & View Results?</h4>
              <p className="text-slate-400 text-[10px] mb-5">Answered {userAnswers.filter(a => a.selectedOptionIndex !== null).length} of {quiz.questions.length} questions.</p>
              
              <div className="flex flex-col gap-2">
                 <button 
                    onClick={() => onFinish(userAnswers)}
                    className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl font-black text-[9px] uppercase tracking-widest shadow-md active:scale-95 transition-all"
                 >
                    Yes, Finalize & Submit
                 </button>
                 <button 
                    onClick={() => setShowSubmitConfirm(false)}
                    className="w-full py-3 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 rounded-xl font-black text-[9px] uppercase tracking-widest hover:text-slate-700 transition-all"
                 >
                    Continue Test
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* Exit Test Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-[200] bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300">
           <div className="bg-white dark:bg-slate-900 w-full max-w-xs p-6 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 text-center animate-in zoom-in-95 duration-300">
              <div className="w-12 h-12 bg-rose-50 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
                 <LogOut size={24} />
              </div>
              <h4 className="text-sm font-black mb-1 text-slate-900 dark:text-white">Exit Test Confirmation</h4>
              <p className="text-slate-400 text-[10px] mb-5">Are you sure you want to exit? Your progress will be saved in history.</p>
              
              <div className="flex flex-col gap-2">
                 <button 
                    onClick={() => onAbort(userAnswers)}
                    className="w-full py-3.5 bg-rose-600 text-white rounded-xl font-black text-[9px] uppercase tracking-widest shadow-md active:scale-95 transition-all"
                 >
                    Exit & Save Progress
                 </button>
                 <button 
                    onClick={() => setShowExitConfirm(false)}
                    className="w-full py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-black text-[9px] uppercase tracking-widest hover:bg-slate-200 transition-all"
                 >
                    Resume Test
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* AI Instant Explanation Modal */}
      {showAiModal && currentQuestion && (
        <AiExplainModal
          isOpen={showAiModal}
          onClose={() => setShowAiModal(false)}
          question={currentQuestion}
          userSelectedOption={selectedOption}
        />
      )}

      {/* Report Wrong Answer & AI Auto-Fix Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-[250] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border-2 border-black dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-black text-sm uppercase tracking-wider">
                <AlertTriangle size={18} /> Report & AI Auto-Fix
              </div>
              <button 
                onClick={() => {
                  setShowReportModal(false);
                  setReportAuditResult(null);
                  setReportError(null);
                }} 
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1"
              >
                <X size={18} />
              </button>
            </div>

            {isAuditingReport ? (
              <div className="py-8 flex flex-col items-center justify-center space-y-3 text-center">
                <div className="relative">
                  <div className="w-12 h-12 rounded-full border-4 border-indigo-200 dark:border-indigo-900 border-t-indigo-600 dark:border-t-indigo-400 animate-spin" />
                  <Sparkles size={20} className="absolute inset-0 m-auto text-indigo-600 dark:text-indigo-400 animate-pulse" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">AI Fact-Checking Question #{currentQuestionIndex + 1}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Verifying factual accuracy, options, and answer keys...</p>
                </div>
              </div>
            ) : reportAuditResult ? (
              <div className="space-y-4">
                {reportAuditResult.wasChanged ? (
                  <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-300 dark:border-amber-800 rounded-2xl space-y-3">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-black text-xs uppercase tracking-wider">
                      <Sparkles size={16} className="text-amber-600" /> AI Corrected Wrong Answer Key!
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400 line-through font-medium">
                        <span className="font-bold">Previous Key:</span> Option {String.fromCharCode(65 + reportAuditResult.oldCorrectIndex)} ({reportAuditResult.oldOption})
                      </div>
                      <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold">
                        <ArrowRight size={14} className="text-emerald-600" />
                        <span>Verified Correct:</span> Option {String.fromCharCode(65 + reportAuditResult.newCorrectIndex)} ({reportAuditResult.newOption})
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 bg-white/60 dark:bg-slate-900/60 p-2.5 rounded-xl border border-amber-200 dark:border-amber-900/50">
                      <span className="font-bold text-amber-900 dark:text-amber-200">AI Reason: </span>{reportAuditResult.reason}
                    </p>
                  </div>
                ) : (
                  <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-300 dark:border-emerald-800 rounded-2xl space-y-3">
                    <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-black text-xs uppercase tracking-wider">
                      <ShieldCheck size={18} className="text-emerald-600" /> Fact-Check Verified: Answer Key is 100% Correct!
                    </div>
                    <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                      Option {String.fromCharCode(65 + reportAuditResult.newCorrectIndex)} ("{reportAuditResult.newOption}") is factually correct.
                    </p>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 bg-white/60 dark:bg-slate-900/60 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/50">
                      <span className="font-bold text-emerald-900 dark:text-emerald-200">AI Explanation: </span>{reportAuditResult.reason}
                    </p>
                  </div>
                )}

                <button
                  onClick={() => {
                    setShowReportModal(false);
                    setReportAuditResult(null);
                  }}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all active:scale-95"
                >
                  Done & Continue Test
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                  Report an error or issue for <span className="font-bold text-slate-900 dark:text-white">Question #{currentQuestionIndex + 1}</span>. AI will verify facts and automatically correct mistakes across the app & JSON file:
                </p>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-[11px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 line-clamp-3">
                  "{currentQuestion?.question}"
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Select Issue Type</label>
                  <select 
                    value={reportReason} 
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none"
                  >
                    <option value="Wrong Answer Key">Wrong Answer Key</option>
                    <option value="Typo or Formatting Error">Typo or Formatting Error</option>
                    <option value="Incorrect Explanation">Incorrect Explanation</option>
                    <option value="Confusing Options">Confusing Options</option>
                    <option value="Other Issue">Other Issue</option>
                  </select>
                </div>

                {reportError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                    {reportError}
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button 
                    onClick={() => {
                      setShowReportModal(false);
                      setReportError(null);
                    }}
                    className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs rounded-xl hover:bg-slate-200 transition-all"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleReportAndAudit}
                    className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-1.5"
                  >
                    <Sparkles size={14} /> Submit & AI Fix
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Report Toast Alert */}
      {reportToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[300] bg-slate-900 text-white border-2 border-black px-4 py-2.5 rounded-2xl shadow-2xl text-xs font-bold flex items-center gap-2 animate-in slide-in-from-top duration-300">
          <CheckCircle2 size={16} className="text-emerald-400" />
          <span>{reportToast}</span>
        </div>
      )}

      {/* Question Paper Modal for Desktop/Mobile */}
      {showQuestionPaperModal && (
        <div className="fixed inset-0 z-[250] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-900 dark:bg-slate-950 text-white">
              <div>
                <h3 className="font-bold text-sm">Question Paper</h3>
                <p className="text-xs text-slate-300 truncate">{quiz.title}</p>
              </div>
              <button
                onClick={() => setShowQuestionPaperModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/20 text-white transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {quiz.questions.map((q, idx) => {
                const isCurrent = idx === currentQuestionIndex;
                const status = getQuestionStatus(idx);
                return (
                  <div
                    key={idx}
                    onClick={() => {
                      setCurrentQuestionIndex(idx);
                      setSelectedOption(null);
                      setShowFeedback(false);
                      setShowQuestionPaperModal(false);
                    }}
                    className={`p-4 rounded-xl border transition-all cursor-pointer hover:border-cyan-500 ${
                      isCurrent
                        ? 'border-cyan-500 bg-cyan-50/40 dark:bg-cyan-950/20 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-xs text-[#0369a1] dark:text-cyan-300">
                        Question No. {idx + 1}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        status === 'correct' ? 'bg-emerald-100 text-emerald-800' :
                        status === 'incorrect' ? 'bg-rose-100 text-rose-800' :
                        status === 'answered' ? 'bg-emerald-100 text-emerald-800' :
                        status === 'skipped' ? 'bg-amber-100 text-amber-800' :
                        'bg-slate-100 text-slate-600'
                      }`}>
                        {status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-900 dark:text-white font-medium mb-3">
                      {q.question}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {q.options.map((opt, oIdx) => (
                        <div
                          key={oIdx}
                          className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 flex items-center gap-2"
                        >
                          <span className="font-bold text-[10px] text-slate-400">
                            {String.fromCharCode(65 + oIdx)}.
                          </span>
                          <span>{opt}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end bg-slate-50 dark:bg-slate-900">
              <button
                onClick={() => setShowQuestionPaperModal(false)}
                className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  );
};

export default Quiz;
