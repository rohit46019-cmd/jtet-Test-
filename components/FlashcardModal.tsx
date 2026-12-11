import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, RotateCw, ChevronLeft, ChevronRight, CheckCircle2, 
  XCircle, Sparkles, Volume2, VolumeX, Shuffle, Bookmark, 
  Layers, Check, Trophy, RotateCcw, HelpCircle, ArrowRight
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Question } from '../types';
import { GamificationService } from '../services/gamificationService';

interface FlashcardModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  questions: Question[];
  savedIds?: Set<string>;
  onBookmark?: (question: Question) => void;
  onAiExplain?: (question: Question) => void;
  isDarkMode?: boolean;
}

export const FlashcardModal: React.FC<FlashcardModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  questions,
  savedIds = new Set(),
  onBookmark,
  onAiExplain,
  isDarkMode = true
}) => {
  const [deck, setDeck] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [direction, setDirection] = useState<'left' | 'right'>('right');
  const [masteredIds, setMasteredIds] = useState<Set<string>>(new Set());
  const [learningIds, setLearningIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<'ALL' | 'LEARNING' | 'MASTERED'>('ALL');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [displayLang, setDisplayLang] = useState<'en' | 'hi' | 'both'>('both');
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);

  // Initialize deck on open or questions change
  useEffect(() => {
    if (isOpen && questions && questions.length > 0) {
      setDeck([...questions]);
      setCurrentIndex(0);
      setIsFlipped(false);
      setMasteredIds(new Set());
      setLearningIds(new Set());
      setFilter('ALL');
      setIsCompleted(false);
    }
  }, [isOpen, questions]);

  // Keyboard navigation support
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setIsFlipped(prev => !prev);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentIndex, deck.length]);

  if (!isOpen || deck.length === 0) return null;

  // Filtered deck calculation
  const activeDeck = deck.filter(q => {
    if (filter === 'MASTERED') return masteredIds.has(q.id);
    if (filter === 'LEARNING') return learningIds.has(q.id);
    return true;
  });

  const currentCard = activeDeck[currentIndex] || activeDeck[0];

  const handleNext = () => {
    if (currentIndex < activeDeck.length - 1) {
      setDirection('right');
      setIsFlipped(false);
      setCurrentIndex(prev => prev + 1);
    } else {
      setIsCompleted(true);
      try {
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
      } catch {}
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setDirection('left');
      setIsFlipped(false);
      setCurrentIndex(prev => prev - 1);
    }
  };

  const handleFlip = () => {
    setIsFlipped(prev => !prev);
  };

  const handleMarkMastered = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!currentCard) return;
    setMasteredIds(prev => new Set(prev).add(currentCard.id));
    setLearningIds(prev => {
      const next = new Set(prev);
      next.delete(currentCard.id);
      return next;
    });
    try {
      GamificationService.recordFlashcardReviewed();
    } catch (err) {}
    handleNext();
  };

  const handleMarkLearning = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!currentCard) return;
    setLearningIds(prev => new Set(prev).add(currentCard.id));
    setMasteredIds(prev => {
      const next = new Set(prev);
      next.delete(currentCard.id);
      return next;
    });
    try {
      GamificationService.recordFlashcardReviewed();
    } catch (err) {}
    handleNext();
  };

  const handleShuffle = () => {
    const shuffled = [...deck].sort(() => Math.random() - 0.5);
    setDeck(shuffled);
    setCurrentIndex(0);
    setIsFlipped(false);
    setIsCompleted(false);
  };

  const handleRestart = (onlyTricky = false) => {
    if (onlyTricky && learningIds.size > 0) {
      const trickyQuestions = deck.filter(q => learningIds.has(q.id));
      setDeck(trickyQuestions);
      setFilter('ALL');
    } else {
      setDeck([...questions]);
      setFilter('ALL');
      setMasteredIds(new Set());
      setLearningIds(new Set());
    }
    setCurrentIndex(0);
    setIsFlipped(false);
    setIsCompleted(false);
  };

  // Touch Swipe handlers
  const onTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.touches[0].clientX);
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartX - touchEndX;

    if (Math.abs(diff) > 50) {
      if (diff > 0) {
        // Swiped Left -> Go Next
        handleNext();
      } else {
        // Swiped Right -> Go Previous
        handlePrev();
      }
    }
    setTouchStartX(null);
  };

  // Text to Speech Read Aloud
  const handleSpeak = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!('speechSynthesis' in window)) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    if (!currentCard) return;

    let textToSpeak = currentCard.question;
    if (displayLang === 'hi' && currentCard.questionHindi) {
      textToSpeak = currentCard.questionHindi;
    } else if (displayLang === 'both' && currentCard.questionHindi) {
      textToSpeak = `${currentCard.question}. ${currentCard.questionHindi}`;
    }

    if (isFlipped) {
      const correctOpt = currentCard.options[currentCard.correctAnswerIndex] || '';
      textToSpeak += `. Correct answer: ${correctOpt}. ${currentCard.explanation || ''}`;
    }

    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = displayLang === 'hi' ? 'hi-IN' : 'en-US';
    utterance.rate = 0.95;

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const progressPct = activeDeck.length > 0 
    ? Math.round(((currentIndex + (isCompleted ? 1 : 0)) / activeDeck.length) * 100)
    : 0;

  const isSaved = currentCard ? savedIds.has(currentCard.id) : false;

  return (
    <div className="fixed inset-0 z-[200] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl h-[92vh] sm:h-[86vh] flex flex-col shadow-2xl overflow-hidden relative">
        
        {/* Top Header Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-50/80 dark:bg-slate-950/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/25 shrink-0">
              <Layers size={16} />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white truncate">
                {title}
              </h3>
              <p className="text-[9.5px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider truncate">
                {subtitle || 'Interactive Swipe Revision Mode'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Language Switcher */}
            {(currentCard?.questionHindi || currentCard?.explanationHindi) && (
              <div className="flex items-center gap-0.5 bg-slate-200/80 dark:bg-slate-800 p-0.5 rounded-lg text-[9px] font-black uppercase">
                <button
                  onClick={() => setDisplayLang('en')}
                  className={`px-1.5 py-0.5 rounded ${displayLang === 'en' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  EN
                </button>
                <button
                  onClick={() => setDisplayLang('hi')}
                  className={`px-1.5 py-0.5 rounded ${displayLang === 'hi' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  HI
                </button>
                <button
                  onClick={() => setDisplayLang('both')}
                  className={`px-1.5 py-0.5 rounded ${displayLang === 'both' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'}`}
                >
                  Both
                </button>
              </div>
            )}

            {/* Shuffle Button */}
            <button
              onClick={handleShuffle}
              className="p-1.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition-all active:scale-95"
              title="Shuffle Flashcard Deck"
            >
              <Shuffle size={14} />
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-slate-500 hover:text-rose-500 transition-colors cursor-pointer"
              title="Close Flashcards"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Deck Progress & Status Counter */}
        <div className="px-4 sm:px-6 py-2 border-b border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900/90 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs font-black">
            <span className="text-indigo-600 dark:text-indigo-400">
              Card {activeDeck.length > 0 ? currentIndex + 1 : 0} of {activeDeck.length}
            </span>
            <span className="text-slate-400 text-[10px]">•</span>
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
              {progressPct}% Reviewed
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800/50">
              <CheckCircle2 size={11} /> <span>{masteredIds.size} Mastered</span>
            </div>
            {learningIds.size > 0 && (
              <div className="flex items-center gap-1 text-[10px] font-extrabold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded-lg border border-rose-200 dark:border-rose-800/50">
                <RotateCcw size={11} /> <span>{learningIds.size} Review</span>
              </div>
            )}
          </div>
        </div>

        {/* Horizontal Linear Progress Bar */}
        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1 shrink-0 overflow-hidden">
          <div 
            className="bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 h-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Flashcard Body */}
        <div 
          className="flex-1 p-3 sm:p-6 overflow-y-auto custom-scrollbar flex flex-col justify-center relative touch-pan-y"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {isCompleted ? (
            /* Deck Completed View */
            <div className="text-center py-6 px-4 space-y-5 animate-in zoom-in-95 duration-300">
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-emerald-500 to-teal-500 text-white flex items-center justify-center mx-auto shadow-xl shadow-emerald-500/30">
                <Trophy size={36} />
              </div>
              <div>
                <h4 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
                  Deck Completed!
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto font-medium">
                  You've reviewed all <strong className="text-indigo-600 dark:text-indigo-400">{deck.length} flashcards</strong> in this session.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 max-w-xs mx-auto">
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-center">
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{masteredIds.size}</div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Mastered</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-center">
                  <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{learningIds.size}</div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">To Review</div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-3 max-w-sm mx-auto">
                {learningIds.size > 0 && (
                  <button
                    onClick={() => handleRestart(true)}
                    className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-amber-500/25 active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    <RotateCcw size={14} /> Review Tricky Cards ({learningIds.size})
                  </button>
                )}
                <button
                  onClick={() => handleRestart(false)}
                  className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-indigo-500/25 active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                  <RotateCw size={14} /> Restart All
                </button>
              </div>
            </div>
          ) : currentCard ? (
            /* Interactive Flip Flashcard */
            <div className="w-full max-w-lg mx-auto flex flex-col justify-center min-h-[340px] sm:min-h-[400px]">
              <div 
                onClick={handleFlip}
                className={`w-full min-h-[320px] sm:min-h-[380px] rounded-3xl p-5 sm:p-7 border-2 transition-all duration-300 cursor-pointer select-none flex flex-col justify-between relative shadow-xl hover:shadow-2xl ${
                  isFlipped 
                    ? 'bg-gradient-to-br from-indigo-950/90 via-slate-900 to-purple-950/90 border-indigo-500/40 text-white' 
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white'
                }`}
              >
                {/* Card Top Pill & Action Tools */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                      isFlipped 
                        ? 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/30' 
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}>
                      {isFlipped ? 'Answer & Explanation' : `Question ${currentIndex + 1}`}
                    </span>
                    <span className="text-[9px] font-bold text-slate-400 hidden xs:inline">
                      {isFlipped ? 'Tap to see Question' : 'Tap to Flip'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                    {/* Audio Read-Aloud */}
                    <button
                      onClick={handleSpeak}
                      className={`p-1.5 rounded-lg border transition-all ${
                        isSpeaking 
                          ? 'bg-amber-500 text-white border-amber-400 animate-pulse' 
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-indigo-500 border-slate-200 dark:border-slate-700'
                      }`}
                      title={isSpeaking ? "Stop Speaking" : "Read Aloud"}
                    >
                      {isSpeaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
                    </button>

                    {/* Bookmark Question */}
                    {onBookmark && (
                      <button
                        onClick={() => onBookmark(currentCard)}
                        className={`p-1.5 rounded-lg border transition-all ${
                          isSaved 
                            ? 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 border-cyan-300 dark:border-cyan-700' 
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-cyan-500 border-slate-200 dark:border-slate-700'
                        }`}
                        title={isSaved ? "Saved in Vault" : "Save for Revision"}
                      >
                        <Bookmark size={13} fill={isSaved ? "currentColor" : "none"} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Card Main Content */}
                <div className="my-auto py-2">
                  {!isFlipped ? (
                    /* Front: Question & Options Preview */
                    <div className="space-y-4">
                      <div className="text-sm sm:text-base font-extrabold leading-snug">
                        {displayLang === 'hi' && currentCard.questionHindi
                          ? currentCard.questionHindi
                          : displayLang === 'both' && currentCard.questionHindi
                          ? (
                            <div className="space-y-1.5">
                              <div>{currentCard.question}</div>
                              <div className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm font-semibold">{currentCard.questionHindi}</div>
                            </div>
                          )
                          : currentCard.question}
                      </div>

                      {/* Options Preview */}
                      {currentCard.options && currentCard.options.length > 0 && (
                        <div className="grid grid-cols-1 gap-2 pt-2">
                          {currentCard.options.map((opt, oIdx) => (
                            <div 
                              key={oIdx}
                              className="px-3 py-2 rounded-xl text-xs font-medium border bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/60 flex items-center gap-2.5 text-slate-700 dark:text-slate-200"
                            >
                              <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center text-[10px] font-black shrink-0">
                                {String.fromCharCode(65 + oIdx)}
                              </span>
                              <span className="truncate">{opt}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Back: Answer & Explanation */
                    <div className="space-y-3.5">
                      <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300">
                        <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400 mb-1 flex items-center gap-1.5">
                          <Check size={12} className="stroke-[3]" /> Correct Answer
                        </div>
                        <div className="text-sm font-black text-white">
                          Option {String.fromCharCode(65 + currentCard.correctAnswerIndex)}: {currentCard.options[currentCard.correctAnswerIndex]}
                        </div>
                      </div>

                      {/* Explanation */}
                      {currentCard.explanation && (
                        <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs leading-relaxed text-slate-200 max-h-48 overflow-y-auto custom-scrollbar">
                          <div className="text-[10px] font-black uppercase tracking-wider text-indigo-300 mb-1">
                            Explanation & Concept
                          </div>
                          <p className="font-medium whitespace-pre-wrap">
                            {displayLang === 'hi' && currentCard.explanationHindi
                              ? currentCard.explanationHindi
                              : currentCard.explanation}
                          </p>
                        </div>
                      )}

                      {/* AI Explain Helper */}
                      {onAiExplain && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onAiExplain(currentCard);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md shadow-indigo-500/20 active:scale-95 transition-all"
                        >
                          <Sparkles size={12} className="text-amber-300" /> Deep AI Concept Breakdown
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Card Footer Cue */}
                <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-[10px] text-slate-400">
                  <span className="flex items-center gap-1 font-bold">
                    <RotateCw size={11} className="text-indigo-400" /> Tap card to flip
                  </span>
                  <span className="font-medium hidden sm:inline">
                    Spacebar to flip • Arrows to navigate
                  </span>
                </div>
              </div>

              {/* Recall Rating Controls (when flipped) */}
              {isFlipped ? (
                <div className="flex items-center justify-center gap-3 mt-4 animate-in slide-in-from-bottom-2 duration-200">
                  <button
                    onClick={handleMarkLearning}
                    className="flex-1 py-2.5 px-3 rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition-all"
                  >
                    <RotateCcw size={14} /> Still Learning
                  </button>
                  <button
                    onClick={handleMarkMastered}
                    className="flex-1 py-2.5 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/25 active:scale-95 transition-all"
                  >
                    <CheckCircle2 size={14} /> Mastered
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center mt-3">
                  <button
                    onClick={handleFlip}
                    className="py-2 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all active:scale-95"
                  >
                    <RotateCw size={13} /> Reveal Answer
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Bottom Navigation Toolbar */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-center justify-between gap-3 shrink-0">
          <button
            onClick={handlePrev}
            disabled={currentIndex === 0 || isCompleted}
            className="px-3.5 py-2 rounded-xl bg-slate-200/80 dark:bg-slate-800 disabled:opacity-40 text-slate-700 dark:text-slate-300 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 active:scale-95 transition-all"
          >
            <ChevronLeft size={16} /> <span className="hidden sm:inline">Previous</span>
          </button>

          <div className="flex items-center gap-1">
            <span className="text-[11px] font-black text-slate-400">
              {activeDeck.length > 0 ? currentIndex + 1 : 0} / {activeDeck.length}
            </span>
          </div>

          <button
            onClick={handleNext}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md shadow-indigo-600/25 active:scale-95 transition-all"
          >
            <span>{currentIndex === activeDeck.length - 1 ? 'Finish' : 'Next'}</span> <ChevronRight size={16} />
          </button>
        </div>

      </div>
    </div>
  );
};
