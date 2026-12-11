import React, { useState } from 'react';
import { 
  X, Check, Sparkles, Plus, Trash2, HelpCircle, Save, 
  RotateCcw, AlertCircle, CheckCircle2, Loader2, Type, BookOpen, Edit3
} from 'lucide-react';
import { Question } from '../types';
import { generateDeepExplanation } from '../services/geminiService';

interface QuestionEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  question: Question;
  questionIndex?: number;
  quizTitle?: string;
  quizId?: string;
  onSave: (updatedQuestion: Question) => void;
  isDarkMode?: boolean;
}

export const QuestionEditorModal: React.FC<QuestionEditorModalProps> = ({
  isOpen,
  onClose,
  question,
  questionIndex = 0,
  quizTitle = '',
  quizId,
  onSave,
  isDarkMode = false
}) => {
  const [qText, setQText] = useState(question.question || '');
  const [qTextHindi, setQTextHindi] = useState(question.questionHindi || '');
  const [options, setOptions] = useState<string[]>(
    question.options && question.options.length > 0 ? [...question.options] : ['', '', '', '']
  );
  const [optionsHindi, setOptionsHindi] = useState<string[]>(
    question.optionsHindi && question.optionsHindi.length > 0 ? [...question.optionsHindi] : []
  );
  const [correctIdx, setCorrectIdx] = useState<number>(
    typeof question.correctAnswerIndex === 'number' ? question.correctAnswerIndex : 0
  );
  const [explanation, setExplanation] = useState(question.explanation || '');
  const [explanationHindi, setExplanationHindi] = useState(question.explanationHindi || '');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiSuccessMsg, setAiSuccessMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeLangTab, setActiveLangTab] = useState<'EN' | 'HI'>('EN');

  if (!isOpen) return null;

  const handleOptionChange = (idx: number, val: string, lang: 'EN' | 'HI') => {
    if (lang === 'EN') {
      const next = [...options];
      next[idx] = val;
      setOptions(next);
    } else {
      const next = [...optionsHindi];
      while (next.length <= idx) next.push('');
      next[idx] = val;
      setOptionsHindi(next);
    }
  };

  const handleAddOption = () => {
    setOptions(prev => [...prev, '']);
    if (optionsHindi.length > 0) {
      setOptionsHindi(prev => [...prev, '']);
    }
  };

  const handleRemoveOption = (idx: number) => {
    if (options.length <= 2) {
      setFormError('A question must have at least 2 options.');
      return;
    }
    setFormError(null);
    const nextOpts = options.filter((_, i) => i !== idx);
    setOptions(nextOpts);
    if (optionsHindi.length > 0) {
      setOptionsHindi(optionsHindi.filter((_, i) => i !== idx));
    }
    if (correctIdx >= nextOpts.length) {
      setCorrectIdx(nextOpts.length - 1);
    } else if (correctIdx === idx) {
      setCorrectIdx(0);
    }
  };

  const handleGenerateAiExplanation = async () => {
    if (!qText.trim()) {
      setFormError('Please enter a question statement first.');
      return;
    }
    setFormError(null);
    setIsGeneratingAi(true);
    setAiSuccessMsg(null);
    try {
      const draftQuestion: Question = {
        id: question.id || `q_${Date.now()}`,
        question: qText.trim(),
        options: options.map(o => o.trim()),
        correctAnswerIndex: correctIdx,
        explanation: explanation,
        questionHindi: qTextHindi.trim() || undefined,
        optionsHindi: optionsHindi.length > 0 ? optionsHindi : undefined,
        explanationHindi: explanationHindi || undefined
      };

      const aiExp = await generateDeepExplanation(draftQuestion, null, 'English');
      setExplanation(aiExp);
      setExplanationHindi(aiExp);
      setAiSuccessMsg('AI Explanation generated and auto-filled. Click "Save Changes" to commit.');
      setTimeout(() => setAiSuccessMsg(null), 5000);
    } catch (err: any) {
      console.error('AI explanation generation failed:', err);
      setFormError('Failed to generate AI explanation. Please check API key or internet connection.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleSaveQuestion = () => {
    if (!qText.trim() && !qTextHindi.trim()) {
      setFormError('Question text cannot be empty.');
      return;
    }
    const validOptions = options.map(o => o.trim());
    if (validOptions.some(o => !o)) {
      setFormError('Please make sure all option fields have text.');
      return;
    }
    setFormError(null);

    const updatedQuestion: Question = {
      ...question,
      question: qText.trim() || qTextHindi.trim(),
      options: validOptions,
      correctAnswerIndex: correctIdx,
      explanation: explanation.trim(),
      questionHindi: qTextHindi.trim() || undefined,
      optionsHindi: optionsHindi.some(o => o.trim()) ? optionsHindi : undefined,
      explanationHindi: explanationHindi.trim() || undefined
    };

    onSave(updatedQuestion);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[1100] w-full h-full bg-slate-950/90 backdrop-blur-md flex flex-col overflow-hidden animate-in fade-in duration-200">
      <div className={`w-full h-full flex flex-col overflow-hidden ${
        isDarkMode ? 'bg-zinc-950 text-white' : 'bg-white text-slate-900'
      }`}>
        {/* Header */}
        <div className={`px-6 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${
          isDarkMode ? 'bg-zinc-900/90 border-zinc-800' : 'bg-slate-50 border-slate-200 shadow-2xs'
        }`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-md shadow-amber-500/20 shrink-0">
              <Edit3 size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-base sm:text-lg leading-tight truncate">
                Full-Screen Admin Question Editor — Question #{questionIndex + 1}
              </h3>
              <p className="text-xs text-slate-400 font-medium truncate">
                {quizTitle ? `Quiz: ${quizTitle}` : 'Admin Question & Options Editor'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Language Tab Switcher */}
            <div className={`p-1 rounded-xl flex items-center border ${
              isDarkMode ? 'bg-zinc-800 border-zinc-700' : 'bg-slate-200/70 border-slate-300'
            }`}>
              <button
                type="button"
                onClick={() => setActiveLangTab('EN')}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all ${
                  activeLangTab === 'EN'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setActiveLangTab('HI')}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all ${
                  activeLangTab === 'HI'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                हिंदी
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Form Body - Scrollable Full Screen Canvas */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-10 max-w-5xl mx-auto w-full space-y-6 custom-scrollbar">
          {/* Inline Validation / Error Banner */}
          {formError && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{formError}</span>
              </div>
              <button type="button" onClick={() => setFormError(null)} className="p-1 hover:bg-rose-500/10 rounded-lg">
                <X size={14} />
              </button>
            </div>
          )}

          {/* AI Success Notification */}
          {aiSuccessMsg && (
            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2 animate-in slide-in-from-top-2">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>{aiSuccessMsg}</span>
            </div>
          )}

          {/* Question Statement */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Type size={14} className="text-blue-500" />
                {activeLangTab === 'EN' ? 'Question Statement (English)' : 'प्रश्न विवरण (Hindi)'}
              </label>
              <span className="text-[10px] text-slate-400 font-bold">Required</span>
            </div>
            {activeLangTab === 'EN' ? (
              <textarea
                value={qText}
                onChange={e => setQText(e.target.value)}
                rows={3}
                placeholder="Enter question text in English..."
                className={`w-full p-3.5 rounded-2xl text-xs sm:text-sm font-medium border outline-none transition-all ${
                  isDarkMode
                    ? 'bg-zinc-800/80 border-zinc-700 text-white placeholder-zinc-500 focus:border-blue-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-blue-500'
                }`}
              />
            ) : (
              <textarea
                value={qTextHindi}
                onChange={e => setQTextHindi(e.target.value)}
                rows={3}
                placeholder="हिंदी में प्रश्न दर्ज करें..."
                className={`w-full p-3.5 rounded-2xl text-xs sm:text-sm font-medium border outline-none transition-all ${
                  isDarkMode
                    ? 'bg-zinc-800/80 border-zinc-700 text-white placeholder-zinc-500 focus:border-blue-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-blue-500'
                }`}
              />
            )}
          </div>

          {/* Options List with Correct Answer Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-emerald-500" />
                Options & Correct Answer ({options.length})
              </label>
              <span className="text-[10px] text-slate-400 font-bold">
                Select radio button for the correct option
              </span>
            </div>

            <div className="space-y-2.5">
              {options.map((opt, idx) => {
                const optLetter = String.fromCharCode(65 + idx);
                const isCorrect = correctIdx === idx;
                const optHiVal = optionsHindi[idx] || '';

                return (
                  <div
                    key={idx}
                    className={`p-2.5 sm:p-3 rounded-2xl border transition-all flex items-center gap-2.5 ${
                      isCorrect
                        ? isDarkMode
                          ? 'bg-emerald-950/30 border-emerald-500/50 shadow-xs'
                          : 'bg-emerald-50/80 border-emerald-300 shadow-xs'
                        : isDarkMode
                          ? 'bg-zinc-800/40 border-zinc-800'
                          : 'bg-slate-50/60 border-slate-200'
                    }`}
                  >
                    {/* Correct Radio Button */}
                    <button
                      type="button"
                      onClick={() => setCorrectIdx(idx)}
                      title={`Mark Option ${optLetter} as Correct Answer`}
                      className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-xs shrink-0 transition-all ${
                        isCorrect
                          ? 'bg-emerald-600 text-white shadow-sm scale-105 ring-2 ring-emerald-400/40'
                          : isDarkMode
                            ? 'bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-700'
                            : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-300'
                      }`}
                    >
                      {optLetter}
                    </button>

                    {/* Option Text Input */}
                    <input
                      type="text"
                      value={activeLangTab === 'EN' ? opt : optHiVal}
                      onChange={e => handleOptionChange(idx, e.target.value, activeLangTab)}
                      placeholder={`Option ${optLetter} (${activeLangTab === 'EN' ? 'English' : 'Hindi'})...`}
                      className={`flex-1 p-2 rounded-xl text-xs sm:text-sm font-medium border outline-none transition-all ${
                        isDarkMode
                          ? 'bg-zinc-900 border-zinc-700 text-white placeholder-zinc-500 focus:border-blue-500'
                          : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-blue-500'
                      }`}
                    />

                    {/* Correct Badge */}
                    {isCorrect && (
                      <span className="hidden sm:inline-flex px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                        Correct ✓
                      </span>
                    )}

                    {/* Delete Option Button */}
                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-colors shrink-0"
                        title="Remove this option"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add Option Button */}
            {options.length < 8 && (
              <button
                type="button"
                onClick={handleAddOption}
                className="mt-2 text-xs font-black text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1.5"
              >
                <Plus size={14} /> + Add Another Option (Option {String.fromCharCode(65 + options.length)})
              </button>
            )}
          </div>

          {/* Explanation Section with 1-Click AI Generation */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-zinc-800">
            <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2">
              <label className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <BookOpen size={14} className="text-purple-500" />
                Explanation / Solution
              </label>

              {/* Instant AI Explanation Generator */}
              <button
                type="button"
                onClick={handleGenerateAiExplanation}
                disabled={isGeneratingAi}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-60"
              >
                {isGeneratingAi ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    Generating AI...
                  </>
                ) : (
                  <>
                    <Sparkles size={13} />
                    ✨ Auto-Generate AI Explanation
                  </>
                )}
              </button>
            </div>

            {activeLangTab === 'EN' ? (
              <textarea
                value={explanation}
                onChange={e => setExplanation(e.target.value)}
                rows={4}
                placeholder="Provide detailed explanation or solution in English (or use Auto-Generate AI button above)..."
                className={`w-full p-3.5 rounded-2xl text-xs sm:text-sm font-medium border outline-none transition-all ${
                  isDarkMode
                    ? 'bg-zinc-800/80 border-zinc-700 text-white placeholder-zinc-500 focus:border-purple-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-purple-500'
                }`}
              />
            ) : (
              <textarea
                value={explanationHindi}
                onChange={e => setExplanationHindi(e.target.value)}
                rows={4}
                placeholder="हिंदी में विस्तृत व्याख्या/हल दर्ज करें (या ऊपर दिए गए AI बटन का उपयोग करें)..."
                className={`w-full p-3.5 rounded-2xl text-xs sm:text-sm font-medium border outline-none transition-all ${
                  isDarkMode
                    ? 'bg-zinc-800/80 border-zinc-700 text-white placeholder-zinc-500 focus:border-purple-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-purple-500'
                }`}
              />
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className={`px-5 py-4 border-t flex items-center justify-between gap-3 ${
          isDarkMode ? 'bg-zinc-950/80 border-zinc-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-2xl text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-white"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSaveQuestion}
            className="px-6 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/25 flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
          >
            <Save size={14} />
            Save Changes (सहेजें)
          </button>
        </div>
      </div>
    </div>
  );
};
