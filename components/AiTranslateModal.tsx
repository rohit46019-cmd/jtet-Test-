import React, { useState } from 'react';
import { Languages, Sparkles, CheckCircle2, AlertCircle, Loader2, Globe, RefreshCw, X, ArrowRight } from 'lucide-react';
import { Quiz, Question, StoredQuiz } from '../types';
import { translateQuestionWithAi } from '../services/geminiService';

interface AiTranslateModalProps {
  isOpen: boolean;
  onClose: () => void;
  quiz: Quiz | StoredQuiz | null;
  onQuizTranslated: (updatedQuiz: any, isComplete?: boolean) => void;
  isDarkMode: boolean;
}

export const AiTranslateModal: React.FC<AiTranslateModalProps> = ({
  isOpen,
  onClose,
  quiz,
  onQuizTranslated,
  isDarkMode
}) => {
  const [targetLang, setTargetLang] = useState<'Hindi' | 'English'>('Hindi');
  const [isTranslating, setIsTranslating] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const cancelRef = React.useRef(false);

  if (!isOpen || !quiz) return null;

  const handleClose = () => {
    cancelRef.current = true;
    onClose();
  };

  const totalQuestions = quiz.questions?.length || 0;
  const questionsAlreadyWithHindi = quiz.questions?.filter(q => Boolean(q.questionHindi)).length || 0;

  const handleStartTranslation = async () => {
    try {
      cancelRef.current = false;
      setIsTranslating(true);
      setError(null);
      setSuccess(false);
      setProgress({ current: 0, total: totalQuestions });

      let currentQuizState = { ...quiz };

      for (let i = 0; i < quiz.questions.length; i++) {
        if (cancelRef.current) break;
        const q = quiz.questions[i];
        
        // Skip if already translated
        if (targetLang === 'Hindi' && q.questionHindi && q.questionHindi !== q.question) {
           setProgress({ current: i + 1, total: totalQuestions });
           continue; 
        }

        const translatedQ = await translateQuestionWithAi(q, targetLang);
        
        currentQuizState = {
          ...currentQuizState,
          questions: currentQuizState.questions.map((existingQ, idx) => 
            idx === i ? translatedQ : existingQ
          ),
          language: 'Bilingual (Hindi/English)',
          lastTranslatedAt: Date.now()
        };
        
        // Save progress to backend after every question
        onQuizTranslated(currentQuizState, false);
        setProgress({ current: i + 1, total: totalQuestions });
      }

      onQuizTranslated(currentQuizState, true);
      setSuccess(true);
      setTimeout(() => {
        onClose();
        setSuccess(false);
        setProgress(null);
      }, 1400);
    } catch (err: any) {
      console.error('Translation error:', err);
      setError(err?.message || 'Translation failed. Please verify network or API keys in Settings.');
    } finally {
      setIsTranslating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className={`w-full max-w-lg rounded-3xl border p-6 shadow-2xl transition-all relative overflow-hidden ${
          isDarkMode 
            ? 'bg-slate-900 border-slate-800 text-white' 
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Glow ambient background */}
        <div className="absolute top-0 right-0 w-44 h-44 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-44 h-44 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Modal Header */}
        <div className="flex items-start justify-between relative z-10 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25">
              <Languages size={22} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight flex items-center gap-1.5">
                AI Test Translator <Sparkles size={15} className="text-amber-400" />
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                Imported tests ko Hindi aur Bilingual format me translate karein
              </p>
            </div>
          </div>
          <button 
            onClick={handleClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
          >
            <X size={18} />
          </button>
        </div>

        {/* Quiz Info Banner */}
        <div className={`p-3.5 rounded-2xl border mb-5 relative z-10 ${
          isDarkMode ? 'bg-slate-800 border-slate-800' : 'bg-slate-50 border-slate-200/80'
        }`}>
          <div className="flex items-center justify-between text-xs font-bold mb-1">
            <span className="text-slate-400">Selected Test:</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20">
              {totalQuestions} Questions
            </span>
          </div>
          <h4 className="text-sm font-black truncate">{quiz.title}</h4>
          
          <div className="flex items-center gap-2 mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            <Globe size={13} className="text-indigo-400" />
            <span>
              {questionsAlreadyWithHindi > 0 
                ? `${questionsAlreadyWithHindi} of ${totalQuestions} questions already have Hindi translation`
                : 'English only (No Hindi translation yet)'}
            </span>
          </div>
        </div>

        {/* Translation Target Selector */}
        <div className="space-y-3 mb-5 relative z-10">
          <label className="text-xs font-black uppercase tracking-wider text-slate-400">
            Select Translation Mode:
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setTargetLang('Hindi')}
              disabled={isTranslating}
              className={`p-3 rounded-2xl border text-left transition-all ${
                targetLang === 'Hindi'
                  ? 'bg-blue-600/10 border-blue-500 text-blue-600 dark:text-blue-400 ring-2 ring-blue-500/30'
                  : isDarkMode
                  ? 'bg-slate-800/60 border-slate-700/60 hover:border-slate-600 text-slate-300'
                  : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="font-black text-xs sm:text-sm flex items-center justify-between mb-1">
                <span>Hindi (हिंदी)</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-blue-500/20 rounded font-bold">Recommended</span>
              </div>
              <p className="text-[10.5px] opacity-75 leading-tight font-medium">
                Devanagari Hindi for questions, options & structured explanations.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTargetLang('English')}
              disabled={isTranslating}
              className={`p-3 rounded-2xl border text-left transition-all ${
                targetLang === 'English'
                  ? 'bg-blue-600/10 border-blue-500 text-blue-600 dark:text-blue-400 ring-2 ring-blue-500/30'
                  : isDarkMode
                  ? 'bg-slate-800/60 border-slate-700/60 hover:border-slate-600 text-slate-300'
                  : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="font-black text-xs sm:text-sm mb-1">English</div>
              <p className="text-[10.5px] opacity-75 leading-tight font-medium">
                Convert Hindi or mixed questions to standard English.
              </p>
            </button>
          </div>
        </div>

        {/* Progress Bar when translating */}
        {isTranslating && progress && (
          <div className={`p-4 rounded-2xl border mb-5 relative z-10 ${
            isDarkMode ? 'bg-indigo-950/30 border-indigo-900/50' : 'bg-indigo-50/70 border-indigo-100'
          }`}>
            <div className="flex items-center justify-between text-xs font-black text-indigo-600 dark:text-indigo-400 mb-2">
              <span className="flex items-center gap-1.5">
                <Loader2 size={13} className="animate-spin" /> Translating with Gemini AI...
              </span>
              <span>{Math.round((progress.current / Math.max(progress.total, 1)) * 100)}%</span>
            </div>

            <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
              <div 
                className="bg-gradient-to-r from-blue-500 to-indigo-600 h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(5, (progress.current / Math.max(progress.total, 1)) * 100))}%` }}
              />
            </div>

            <p className="text-[10.5px] text-slate-400 mt-2 text-center">
              Processing Question {progress.current} of {progress.total}
            </p>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-start gap-2 mb-4 relative z-10">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Success Alert */}
        {success && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2 mb-4 relative z-10">
            <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
            <span>Test successfully translated to Bilingual! Reloading...</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 relative z-10">
          <button
            type="button"
            onClick={handleClose}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
              isDarkMode 
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' 
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleStartTranslation}
            disabled={isTranslating}
            className="px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-indigo-500/25 active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {isTranslating ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Translating...
              </>
            ) : (
              <>
                <Sparkles size={14} className="text-amber-300" /> Start AI Translation
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
