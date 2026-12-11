import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, CheckCircle2, XCircle, Bookmark, Sparkles, 
  ChevronLeft, ChevronRight, Check, X, Brain, Grid, RotateCcw, Clock, Search, Filter, Printer, Edit3, Layers, Presentation
} from 'lucide-react';
import { Quiz, UserAnswer, Question, formatDuration } from '../types';
import { FlashcardModal } from './FlashcardModal';

interface TestSolutionsPageProps {
  quiz: Quiz;
  results: UserAnswer[];
  score: {
    correct: number;
    incorrect: number;
    skipped: number;
    totalQuestions: number;
  };
  isDarkMode: boolean;
  isAdmin?: boolean;
  onEditQuestion?: (questionIndex: number, question: Question) => void;
  onBack: () => void;
  onRetake?: () => void;
  onBookmark: (q: Question) => void;
  savedIds: Set<string>;
  onExplain: (q: Question, userSelectedOpt: number | null) => void;
}

const highlightQuestionText = (text: string) => {
  if (!text) return null;
  const cleanText = text
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '');
  return <span>{cleanText}</span>;
};

const FormattedExplanationBox: React.FC<{ text?: string }> = ({ text }) => {
  if (!text || !text.trim()) {
    return (
      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 italic">
        No static explanation available. Click 'AI Deep Concept' for a complete breakdown!
      </p>
    );
  }

  const cleanedText = text
    .replace(/\\n/g, '\n')
    .replace(/(?:\s*\/n\s*|\s*\/N\s*)+/g, '\n\n')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/(?:^|\n)\s*#{1,6}\s*/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n');

  const blocks = cleanedText.split(/\n+/).map(b => b.trim()).filter(Boolean);

  return (
    <div className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
      {blocks.map((block, bIdx) => {
        const isBullet = block.startsWith('•') || block.startsWith('-') || block.startsWith('* ') || /^\d+[\.\)]\s+/.test(block);
        const cleanBlock = isBullet ? block.replace(/^[•\-\*\d\.\)]\s*/, '') : block;

        const lower = cleanBlock.toLowerCase();
        let cardType: 'correct' | 'trick' | 'trap' | 'note' | 'none' = 'none';

        if (lower.includes('sahi uttar') || lower.includes('correct answer') || lower.includes('🎯') || lower.startsWith('सही')) {
          cardType = 'correct';
        } else if (lower.includes('memory trick') || lower.includes('exam tip') || lower.includes('📌') || lower.includes('ट्रिक')) {
          cardType = 'trick';
        } else if (lower.includes('option breakdown') || lower.includes('mistake') || lower.includes('distractor') || lower.includes('🚫') || lower.includes('⚠️')) {
          cardType = 'trap';
        } else if (lower.includes('core concept') || lower.includes('💡') || lower.includes('व्याख्या') || lower.startsWith('note')) {
          cardType = 'note';
        }

        const parts = cleanBlock.split(/(\*\*.*?\*\*|\*.*?\*)/g);

        return (
          <div 
            key={bIdx} 
            className={`flex items-start gap-2 p-2.5 rounded-xl border transition-all ${
              cardType === 'correct'
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-950 dark:text-emerald-100'
                : cardType === 'trick'
                ? 'bg-amber-500/10 border-amber-500/20 text-amber-950 dark:text-amber-100'
                : cardType === 'trap'
                ? 'bg-rose-500/10 border-rose-500/20 text-rose-950 dark:text-rose-100'
                : cardType === 'note'
                ? 'bg-blue-500/10 border-blue-500/20 text-blue-950 dark:text-blue-100'
                : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800/80 text-slate-800 dark:text-slate-200'
            }`}
          >
            {isBullet && <span className="text-blue-500 dark:text-blue-400 font-black text-xs select-none shrink-0 mt-0.5">•</span>}
            <div className="flex-1 break-words">
              {parts.map((part, pIdx) => {
                if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
                  const inner = part.slice(2, -2);
                  return (
                    <strong
                      key={pIdx}
                      className="font-bold text-slate-900 dark:text-white"
                    >
                      {inner}
                    </strong>
                  );
                }
                if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
                  return (
                    <em key={pIdx} className="italic text-slate-800 dark:text-slate-200">
                      {part.slice(1, -1)}
                    </em>
                  );
                }
                return part;
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const TestSolutionsPage: React.FC<TestSolutionsPageProps> = ({
  quiz,
  results,
  score,
  isDarkMode,
  isAdmin = false,
  onEditQuestion,
  onBack,
  onRetake,
  onBookmark,
  savedIds,
  onExplain
}) => {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [showPalette, setShowPalette] = useState(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchEndX, setTouchEndX] = useState<number | null>(null);

  // Filter & Search inside Question Navigator
  const [navFilter, setNavFilter] = useState<'ALL' | 'CORRECT' | 'WRONG' | 'SKIPPED' | 'BOOKMARKED'>('ALL');
  const [navSearch, setNavSearch] = useState('');

  // Reattempt mode state inside Review page
  const [isReattemptMode, setIsReattemptMode] = useState(false);
  // Map of questionIndex -> user's reattempt chosen option index
  const [reattemptChoices, setReattemptChoices] = useState<Record<number, number>>({});

  // Flashcard Swipe Revision Modal State
  const [showFlashcardModal, setShowFlashcardModal] = useState(false);
  const [flashcardFilterMode, setFlashcardFilterMode] = useState<'ALL' | 'WRONG_ONLY'>('ALL');

  const wrongQuestions = quiz.questions.filter((_, idx) => {
    const ans = results[idx];
    return ans && ans.selectedOptionIndex !== null && ans.selectedOptionIndex !== undefined && !ans.isCorrect;
  });

  const handlePrint = () => {
    const esc = (str: string) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    let htmlContent = `
      <html>
        <head>
          <title>${esc(quiz.title)}</title>
          <style>
            body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; padding: 24px; color: #111; line-height: 1.5; }
            h1 { text-align: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 24px; font-size: 20px; }
            .question-box { margin-bottom: 18px; page-break-inside: avoid; border: 1px solid #cbd5e1; padding: 14px; border-radius: 8px; }
            .question-text { font-weight: 700; margin-bottom: 10px; font-size: 15px; }
            .options { margin-left: 10px; margin-bottom: 10px; }
            .option { margin-bottom: 5px; font-size: 13.5px; }
            .correct-answer { color: #059669; font-weight: 700; margin-bottom: 5px; font-size: 13.5px; }
            .explanation { background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px; border-radius: 6px; font-size: 13px; margin-top: 8px; }
            @media print {
              body { padding: 0; }
            }
          </style>
        </head>
        <body>
          <h1>${esc(quiz.title)}</h1>
    `;

    quiz.questions.forEach((q, idx) => {
      const isEnglish = Boolean(q.questionEnglish && q.questionHindi);
      htmlContent += `
        <div class="question-box">
          <div class="question-text">Q${idx + 1}. ${esc(q.question)}</div>
          ${isEnglish ? `<div class="question-text" style="font-weight:normal; font-style:italic;">Q${idx + 1} (En). ${esc(q.questionEnglish || '')}</div>` : ''}
          <div class="options">
            ${q.options.map((opt, i) => `<div class="option">${String.fromCharCode(65 + i)}) ${esc(opt)}</div>`).join('')}
          </div>
          <div class="correct-answer">Answer: ${String.fromCharCode(65 + q.correctAnswerIndex)}) ${esc(q.options[q.correctAnswerIndex] || '')}</div>
          ${q.explanation ? `<div class="explanation"><strong>Explanation:</strong> ${esc(q.explanation)}</div>` : ''}
        </div>
      `;
    });

    htmlContent += `
        </body>
      </html>
    `;

    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.setAttribute('aria-hidden', 'true');
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        iframe.remove();
        window.print();
        return;
      }

      doc.open();
      doc.write(htmlContent);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.print();
        }
        setTimeout(() => {
          iframe.remove();
        }, 60000);
      }, 200);
    } catch {
      window.print();
    }
  };

  const questionItems = quiz.questions.map((q, idx) => {
    const userAnswer = results.find(a => 
      a.questionIndex !== undefined ? a.questionIndex === idx : a.questionId === q.id
    );
    const selectedIdx = userAnswer ? userAnswer.selectedOptionIndex : null;
    const timeSpent = userAnswer?.timeSpent || 0;
    const isCorrect = selectedIdx === q.correctAnswerIndex;
    const isSkipped = selectedIdx === null;
    const isIncorrect = selectedIdx !== null && !isCorrect;
    const isBookmarked = savedIds.has(q.id);

    return {
      q,
      idx,
      selectedIdx,
      timeSpent,
      isCorrect,
      isSkipped,
      isIncorrect,
      isBookmarked
    };
  });

  const currentItem = questionItems[currentQuestionIndex];

  const handleNext = () => {
    if (currentQuestionIndex < quiz.questions.length - 1) {
      setSlideDirection(1);
      setCurrentQuestionIndex(prev => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentQuestionIndex > 0) {
      setSlideDirection(-1);
      setCurrentQuestionIndex(prev => prev - 1);
    }
  };

  // Keyboard navigation support (ArrowLeft / ArrowRight)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in an input field
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentQuestionIndex, quiz.questions.length]);

  if (!currentItem) return null;

  const { q: currentQuestion, selectedIdx, timeSpent, isCorrect, isSkipped, isIncorrect } = currentItem;
  const isSaved = savedIds.has(currentQuestion.id);

  // Reattempt choice for current question
  const reattemptChoice = reattemptChoices[currentQuestionIndex];
  const hasReattempted = reattemptChoice !== undefined;

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEndX(null);
    setTouchStartX(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEndX(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = () => {
    if (!touchStartX || !touchEndX) return;
    const distance = touchStartX - touchEndX;
    if (distance > 45) {
      handleNext();
    } else if (distance < -45) {
      handlePrev();
    }
  };

  // Toggle Reattempt mode
  const handleToggleReattempt = () => {
    setIsReattemptMode(prev => !prev);
  };

  // Handle reattempt option click
  const handleReattemptSelectOption = (optIdx: number) => {
    setReattemptChoices(prev => ({
      ...prev,
      [currentQuestionIndex]: optIdx
    }));
  };

  // Filter question items for Navigator
  const filteredNavItems = questionItems.filter(item => {
    // Filter condition
    if (navFilter === 'CORRECT' && !item.isCorrect) return false;
    if (navFilter === 'WRONG' && !item.isIncorrect) return false;
    if (navFilter === 'SKIPPED' && !item.isSkipped) return false;
    if (navFilter === 'BOOKMARKED' && !item.isBookmarked) return false;

    // Search condition
    if (navSearch.trim()) {
      const query = navSearch.toLowerCase();
      const qNum = (item.idx + 1).toString();
      const qText = item.q.question.toLowerCase();
      return qNum.includes(query) || qText.includes(query);
    }
    return true;
  });

  // Reusable Question Navigator Grid Component
  const renderNavigatorContent = (onClose?: () => void) => (
    <div className="space-y-3.5">
      {/* Header Info & Stats */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
            <Grid size={18} />
          </div>
          <div>
            <h3 className="font-black text-xs sm:text-sm uppercase tracking-wider text-slate-900 dark:text-white">Question Navigator</h3>
            <p className="text-[10px] font-bold text-slate-400">Total {quiz.questions.length} Questions</p>
          </div>
        </div>
        {onClose && (
          <button 
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition-all"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* Quick Search Bar */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input 
          type="text"
          value={navSearch}
          onChange={e => setNavSearch(e.target.value)}
          placeholder="Search Q# or text..."
          className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 rounded-xl text-xs font-semibold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        />
        {navSearch && (
          <button 
            onClick={() => setNavSearch('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
          >
            Clear
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar text-[10px] font-extrabold uppercase tracking-wider">
        <button
          onClick={() => setNavFilter('ALL')}
          className={`px-2.5 py-1 rounded-lg shrink-0 transition-all ${navFilter === 'ALL' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}
        >
          All ({quiz.questions.length})
        </button>
        <button
          onClick={() => setNavFilter('CORRECT')}
          className={`px-2.5 py-1 rounded-lg shrink-0 transition-all ${navFilter === 'CORRECT' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'}`}
        >
          Correct ({score.correct})
        </button>
        <button
          onClick={() => setNavFilter('WRONG')}
          className={`px-2.5 py-1 rounded-lg shrink-0 transition-all ${navFilter === 'WRONG' ? 'bg-rose-600 text-white' : 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400'}`}
        >
          Wrong ({score.incorrect})
        </button>
        <button
          onClick={() => setNavFilter('SKIPPED')}
          className={`px-2.5 py-1 rounded-lg shrink-0 transition-all ${navFilter === 'SKIPPED' ? 'bg-amber-600 text-white' : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'}`}
        >
          Skipped ({score.skipped})
        </button>
        <button
          onClick={() => setNavFilter('BOOKMARKED')}
          className={`px-2.5 py-1 rounded-lg shrink-0 transition-all ${navFilter === 'BOOKMARKED' ? 'bg-blue-600 text-white' : 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'}`}
        >
          Saved ({savedIds.size})
        </button>

        {wrongQuestions.length > 0 && (
          <button
            onClick={() => {
              setFlashcardFilterMode('WRONG_ONLY');
              setShowFlashcardModal(true);
            }}
            className="px-2.5 py-1 rounded-lg shrink-0 transition-all bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white font-extrabold flex items-center gap-1 shadow-xs active:scale-95 ml-auto"
            title="Revise incorrect questions as interactive flashcards"
          >
            <Layers size={11} className="text-amber-300" />
            <span>Revise Mistakes ({wrongQuestions.length})</span>
          </button>
        )}
      </div>

      {/* Question Grid */}
      {filteredNavItems.length === 0 ? (
        <div className="py-8 text-center text-slate-400 text-xs font-bold">
          No questions match your filter/search.
        </div>
      ) : (
        <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2 max-h-72 lg:max-h-80 overflow-y-auto p-1 scroll-smooth">
          {filteredNavItems.map((item) => {
            const i = item.idx;
            const isActive = i === currentQuestionIndex;
            let bgClass = "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700";

            if (isActive) {
              bgClass = "bg-blue-600 text-white font-black ring-4 ring-blue-500/30 scale-105 border-2 border-blue-700 shadow-md";
            } else if (item.isCorrect) {
              bgClass = "bg-emerald-500 text-white font-black";
            } else if (item.isIncorrect) {
              bgClass = "bg-rose-500 text-white font-black";
            } else if (item.isSkipped) {
              bgClass = "bg-amber-500 text-white font-black";
            }

            return (
              <button
                key={i}
                onClick={() => {
                  setSlideDirection(i >= currentQuestionIndex ? 1 : -1);
                  setCurrentQuestionIndex(i);
                  if (onClose) onClose();
                }}
                className={`relative h-11 rounded-xl flex items-center justify-center font-black text-xs transition-all active:scale-95 ${bgClass}`}
              >
                {i + 1}
                {item.isBookmarked && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400 ring-1 ring-white dark:ring-slate-900" title="Bookmarked" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {onClose && (
        <div className="pt-2">
          <button
            onClick={onClose}
            className="w-full py-2.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-xl font-black text-xs uppercase tracking-wider"
          >
            Close Navigator
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-[#fcfdfe] dark:bg-slate-950 text-slate-900 dark:text-white select-text">
      
      {/* Question Navigator Modal/Drawer */}
      <AnimatePresence>
        {showPalette && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 w-full max-w-lg shadow-2xl space-y-4"
            >
              {renderNavigatorContent(() => setShowPalette(false))}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Top Header Navigation */}
      <div className="bg-slate-900 text-white dark:bg-slate-950 border-b border-slate-800 px-3 sm:px-4 py-2.5 shadow-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button 
            onClick={onBack}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all shadow-xs active:scale-95 shrink-0"
            title="Back"
          >
            <ArrowLeft size={13} /> <span>Back</span>
          </button>

          {/* Question Navigator Trigger */}
          <button
            onClick={handlePrint}
            className="px-2.5 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all shadow-xs active:scale-95 shrink-0"
            title="Export to PDF"
          >
            <Printer size={13} /> <span className="hidden sm:inline">Export PDF</span>
          </button>
          <button
            onClick={() => {
              const event = new CustomEvent('open-ppt-export');
              window.dispatchEvent(event);
            }}
            className="px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 rounded-xl font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all border border-amber-500/30 shadow-xs active:scale-95 shrink-0"
            title="Export to PowerPoint Presentation (10 styles)"
          >
            <Presentation size={13} /> <span className="hidden sm:inline">Export PPT</span>
          </button>
          <button
            onClick={() => setShowPalette(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 rounded-xl font-extrabold text-[10px] uppercase tracking-wider transition-all border border-blue-500/30 shadow-xs active:scale-95 shrink-0"
            title="Open Question Navigator Grid"
          >
            <Grid size={13} />
            <span>Q {currentQuestionIndex + 1} / {quiz.questions.length}</span>
          </button>

          {/* Flashcard Revision Trigger */}
          <button
            onClick={() => {
              setFlashcardFilterMode('ALL');
              setShowFlashcardModal(true);
            }}
            className="px-2.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-sm active:scale-95 shrink-0"
            title="Revise questions in interactive Flashcard swipe mode"
          >
            <Layers size={13} className="text-amber-300" />
            <span className="hidden sm:inline">Flashcards</span>
          </button>
        </div>

        <div className="text-center hidden md:block flex-1 mx-2">
          <h2 className="text-[11px] font-extrabold tracking-tight text-white truncate max-w-xs mx-auto">
            {quiz.title}
          </h2>
          <span className="text-[9px] font-bold text-blue-400 uppercase tracking-widest">
            {isReattemptMode ? "Interactive Reattempt Mode" : "Solutions & Explanation Mode"}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Question Spent Time Badge */}
          <div 
            className="px-2.5 py-1.5 bg-slate-800 border border-slate-700/70 rounded-xl text-slate-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 shrink-0 shadow-xs"
            title="Time spent on this question during test"
          >
            <Clock size={12} className="text-amber-400" />
            <span>Spent: {formatDuration(timeSpent)}</span>
          </div>

          {/* Status Badge */}
          {!isReattemptMode && (
            <>
              {isCorrect && (
                <span className="hidden sm:flex px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[9px] font-black uppercase tracking-wider border border-emerald-500/30 items-center gap-1">
                  <CheckCircle2 size={11} /> Correct
                </span>
              )}
              {isIncorrect && (
                <span className="hidden sm:flex px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 text-[9px] font-black uppercase tracking-wider border border-rose-500/30 items-center gap-1">
                  <XCircle size={11} /> Incorrect
                </span>
              )}
              {isSkipped && (
                <span className="hidden sm:flex px-2 py-0.5 rounded-full bg-slate-700 text-slate-300 text-[9px] font-black uppercase tracking-wider items-center gap-1">
                  Skipped
                </span>
              )}
            </>
          )}

          {/* Admin Edit Question Button */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => onEditQuestion?.(currentQuestionIndex, currentQuestion)}
              className="px-2.5 py-1 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500/30 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all"
              title="Admin: Edit this question, options & explanation"
            >
              <Edit3 size={12} />
              <span>Edit Question</span>
            </button>
          )}

          {/* Bookmark Button */}
          <button
            onClick={() => onBookmark(currentQuestion)}
            className={`p-1.5 rounded-xl transition-all ${
              isSaved ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}
            title="Bookmark Question"
          >
            <Bookmark size={14} className={isSaved ? "fill-amber-400" : ""} />
          </button>
        </div>
      </div>

      {/* Main Question Card Area & Desktop Two-Column Layout */}
      <div 
        className="flex-1 overflow-y-auto overflow-x-hidden px-3 sm:px-6 py-4 relative"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Question Column */}
          <div className="lg:col-span-8 w-full min-w-0">
            <AnimatePresence mode="popLayout" custom={slideDirection}>
              <motion.div
                key={currentQuestionIndex}
                custom={slideDirection}
                variants={{
                  enter: (dir: number) => ({
                    x: dir > 0 ? "100%" : "-100%",
                    opacity: 0.8,
                  }),
                  center: {
                    x: "0%",
                    opacity: 1,
                  },
                  exit: (dir: number) => ({
                    x: dir > 0 ? "-100%" : "100%",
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
                className="w-full space-y-3.5"
              >
            {/* Question Text Box (Smaller, compact font sizes) */}
            <div className="bg-blue-50/40 dark:bg-slate-900 border border-blue-100 dark:border-slate-800 p-3.5 sm:p-4 rounded-xl shadow-xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[9px] font-extrabold uppercase tracking-widest text-blue-600 dark:text-blue-400">
                  Question #{currentQuestionIndex + 1} of {quiz.questions.length}
                </span>
              </div>
              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-relaxed break-words">
                {highlightQuestionText(currentQuestion.question)}
              </h3>
            </div>

            {/* Options List */}
            <div className="space-y-2">
              {currentQuestion.options.map((opt, optIdx) => {
                const isCorrectOption = optIdx === currentQuestion.correctAnswerIndex;
                const isFirstChoice = optIdx === selectedIdx;
                const isSecondChoice = optIdx === reattemptChoice;

                let optStyle = "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300";
                let letterBg = "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400";
                let badges: React.ReactNode[] = [];

                if (isReattemptMode && !hasReattempted) {
                  // In reattempt mode BEFORE selecting: hide answers, show interactive hover
                  optStyle = "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 cursor-pointer active:scale-[0.99]";
                } else if (isReattemptMode && hasReattempted) {
                  // Reattempt mode AFTER selecting:
                  // - Green box for Correct Answer
                  // - Gray box for 1st Attempt Answer
                  // - Red box for 2nd Attempt Answer if Wrong (or if same & wrong)
                  if (isSecondChoice) {
                    if (isCorrectOption) {
                      optStyle = "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-950 dark:text-emerald-100 font-bold ring-1 ring-emerald-500/30";
                      letterBg = "bg-emerald-600 text-white";
                      badges.push(
                        <span key="2nd-correct" className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[8px] font-black uppercase tracking-wider flex items-center gap-0.5 shrink-0">
                          <Check size={10} /> Correct
                        </span>
                      );
                    } else {
                      optStyle = "bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-950 dark:text-rose-100 font-bold ring-1 ring-rose-500/30";
                      letterBg = "bg-rose-600 text-white";
                      badges.push(
                        <span key="2nd-wrong" className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[8px] font-black uppercase tracking-wider flex items-center gap-0.5 shrink-0">
                          <X size={10} /> Wrong
                        </span>
                      );
                    }
                  } else if (isFirstChoice && !isCorrectOption) {
                    // 1st Attempt answer when wrong -> Gray box
                    optStyle = "bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold";
                    letterBg = "bg-slate-500 dark:bg-slate-700 text-white";
                    badges.push(
                      <span key="1st-ans" className="px-2 py-0.5 rounded-full bg-slate-500 dark:bg-slate-700 text-white text-[8px] font-black uppercase tracking-wider shrink-0">
                        1st Ans
                      </span>
                    );
                  } else if (isCorrectOption) {
                    // Correct Answer box (when user's 2nd choice wasn't this correct option)
                    optStyle = "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-950 dark:text-emerald-100 font-bold ring-1 ring-emerald-500/30";
                    letterBg = "bg-emerald-600 text-white";
                    badges.push(
                      <span key="right-ans" className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[8px] font-black uppercase tracking-wider flex items-center gap-0.5 shrink-0">
                        <Check size={10} /> Correct
                      </span>
                    );
                  }
                } else {
                  // Normal Review Mode (answers shown)
                  if (isCorrectOption) {
                    optStyle = "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-950 dark:text-emerald-100 font-bold ring-1 ring-emerald-500/30";
                    letterBg = "bg-emerald-600 text-white";
                    badges.push(
                      <span key="normal-right" className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[8px] font-black uppercase tracking-wider flex items-center gap-0.5 shrink-0">
                        <Check size={10} /> Correct
                      </span>
                    );
                  } else if (isFirstChoice && !isCorrectOption) {
                    optStyle = "bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-950 dark:text-rose-100 font-bold ring-1 ring-rose-500/30";
                    letterBg = "bg-rose-600 text-white";
                    badges.push(
                      <span key="normal-wrong" className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[8px] font-black uppercase tracking-wider flex items-center gap-0.5 shrink-0">
                        <X size={10} /> Your Choice
                      </span>
                    );
                  }
                }

                return (
                  <div 
                    key={optIdx}
                    onClick={() => {
                      if (isReattemptMode && !hasReattempted) {
                        handleReattemptSelectOption(optIdx);
                      }
                    }}
                    className={`py-2 px-3 sm:py-2.5 sm:px-3.5 rounded-xl border text-[11px] sm:text-xs flex items-center justify-between gap-2.5 transition-all ${optStyle}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-6 h-6 rounded-lg flex items-center justify-center font-extrabold text-[10px] shrink-0 ${letterBg}`}>
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span className="leading-snug break-words">{opt}</span>
                    </div>
                    <div className="flex items-center gap-1 flex-wrap justify-end shrink-0">
                      {badges}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Explanation & AI Concept Deep Dive (Hidden in Reattempt mode until question is answered) */}
            {(!isReattemptMode || hasReattempted) && (
              <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-blue-600 dark:text-blue-400 font-black text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                    <Brain size={14} className="text-amber-500" /> Explanation & Concept Insight
                  </span>
                  <button
                    onClick={() => onExplain(currentQuestion, reattemptChoice ?? selectedIdx)}
                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs active:scale-95 transition-all shrink-0"
                  >
                    <Sparkles size={11} className="text-amber-300" /> AI Deep Concept
                  </button>
                </div>
                <FormattedExplanationBox text={currentQuestion.explanation} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Desktop Persistent Navigator Sidebar */}
      <div className="hidden lg:block lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-3xl shadow-sm sticky top-4">
        {renderNavigatorContent()}
      </div>
    </div>
  </div>

      {/* Bottom Navigation Footer (Previous / Reattempt / Next) */}
      <div className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 shadow-lg z-20">
        <button
          onClick={handlePrev}
          disabled={currentQuestionIndex === 0}
          className={`px-3 sm:px-4 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider flex items-center gap-1 transition-all ${
            currentQuestionIndex === 0 
              ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 text-slate-400' 
              : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 active:scale-95'
          }`}
        >
          <ChevronLeft size={15} /> <span className="hidden sm:inline">Previous</span>
        </button>

        <div className="flex items-center gap-2">
          {/* Reattempt button in footer */}
          <button
            onClick={handleToggleReattempt}
            className={`px-3 py-2 rounded-xl font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-all shadow-xs active:scale-95 ${
              isReattemptMode
                ? 'bg-amber-500 text-white'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
            }`}
            title="Reattempt Test"
          >
            <RotateCcw size={13} /> {isReattemptMode ? "Show Answers" : "Reattempt"}
          </button>

          <span className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 hidden md:inline">
            Q {currentQuestionIndex + 1} of {quiz.questions.length}
          </span>
        </div>

        <button
          onClick={handleNext}
          disabled={currentQuestionIndex === quiz.questions.length - 1}
          className={`px-3 sm:px-4 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider flex items-center gap-1 transition-all ${
            currentQuestionIndex === quiz.questions.length - 1 
              ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 text-slate-400' 
              : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/25 active:scale-95'
          }`}
        >
          <span className="hidden sm:inline">Next</span> <ChevronRight size={15} />
        </button>
      </div>

      {/* Interactive Flashcard Swipe Revision Modal */}
      {showFlashcardModal && (
        <FlashcardModal
          isOpen={showFlashcardModal}
          onClose={() => setShowFlashcardModal(false)}
          title={flashcardFilterMode === 'WRONG_ONLY' ? "Revise Mistakes" : "Flashcard Revision"}
          subtitle={flashcardFilterMode === 'WRONG_ONLY' ? `${wrongQuestions.length} Incorrect Questions • ${quiz.title}` : quiz.title}
          questions={flashcardFilterMode === 'WRONG_ONLY' ? (wrongQuestions.length > 0 ? wrongQuestions : quiz.questions) : quiz.questions}
          savedIds={savedIds}
          onBookmark={(q) => onBookmark(q)}
          onAiExplain={(q) => onExplain(q, q.correctAnswerIndex)}
          isDarkMode={isDarkMode}
        />
      )}

    </div>
  );
};
