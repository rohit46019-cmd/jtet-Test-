import React, { useState } from 'react';
import { 
  X, Copy, Check, FileJson, Info, Sparkles, CheckCircle2, 
  HelpCircle, Code2, ArrowRight, ExternalLink
} from 'lucide-react';

interface JsonGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  jsonTemplate: string;
  onUseTemplate?: (template: string) => void;
  isDarkMode?: boolean;
}

export default function JsonGuideModal({
  isOpen,
  onClose,
  jsonTemplate,
  onUseTemplate,
  isDarkMode = false
}: JsonGuideModalProps) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'code' | 'fields' | 'bilingual'>('code');

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(jsonTemplate).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }).catch(() => {});
  };

  const handleUseTemplate = () => {
    if (onUseTemplate) {
      onUseTemplate(jsonTemplate);
      onClose();
    } else {
      handleCopy();
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 w-full max-w-3xl rounded-[2.2rem] shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden relative flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between shrink-0 bg-slate-50/50 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/25 shrink-0">
              <FileJson size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                  Zero-API Quiz JSON Format
                </h3>
                <span className="hidden sm:inline-block px-2 py-0.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 rounded-full text-[8px] font-black uppercase tracking-wider">
                  Instant Load
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                क्विज JSON फॉर्मेट गाइड • Direct Import Template
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all shadow-sm ${copied ? 'bg-emerald-600 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white active:scale-95'}`}
              title="Copy JSON Template"
            >
              {copied ? <Check size={14} className="stroke-[3]" /> : <Copy size={14} />}
              <span>{copied ? 'Copied! ✓' : 'Copy JSON'}</span>
            </button>
            <button 
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Close Guide"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="px-6 pt-3 shrink-0">
          <div className="flex bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl gap-1">
            <button
              onClick={() => setActiveTab('code')}
              className={`flex-1 py-1.5 text-center rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${activeTab === 'code' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
            >
              <Code2 size={13} /> Sample JSON Template
            </button>
            <button
              onClick={() => setActiveTab('fields')}
              className={`flex-1 py-1.5 text-center rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${activeTab === 'fields' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
            >
              <Info size={13} /> Field Specifications
            </button>
            <button
              onClick={() => setActiveTab('bilingual')}
              className={`flex-1 py-1.5 text-center rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${activeTab === 'bilingual' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
            >
              <Sparkles size={13} /> Bilingual (Hindi & English)
            </button>
          </div>
        </div>

        {/* Scrollable Body Content */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar">

          {activeTab === 'code' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                <span>Copy this format and paste into the <strong>Quiz Forge &gt; Paste JSON</strong> tab to import instantly.</span>
                <span className="font-mono text-[9px] uppercase tracking-wider text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900/50">
                  JSON Schema v4
                </span>
              </div>

              {/* Code block container */}
              <div className="relative group rounded-2xl overflow-hidden border-2 border-slate-800 bg-[#090a0f] shadow-inner">
                {/* Top Code Bar */}
                <div className="flex items-center justify-between px-4 py-2 bg-slate-900/90 border-b border-slate-800 text-[10px] font-mono text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80"></span>
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80"></span>
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80"></span>
                    <span className="ml-2 font-bold text-slate-300">sample_quiz.json</span>
                  </div>
                  <button
                    onClick={handleCopy}
                    className="flex items-center gap-1 text-blue-400 hover:text-blue-300 transition-colors uppercase font-bold text-[9px] tracking-wider"
                  >
                    {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    <span>{copied ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>

                {/* Preformatted Code */}
                <pre className="p-4 text-xs font-mono text-blue-300/90 leading-relaxed overflow-x-auto whitespace-pre-wrap selection:bg-blue-600 selection:text-white">
                  {jsonTemplate}
                </pre>
              </div>

              <div className="p-3.5 bg-blue-50 dark:bg-blue-950/30 rounded-2xl border border-blue-200/60 dark:border-blue-900/40 flex items-start gap-3">
                <div className="p-2 bg-blue-600 text-white rounded-xl shrink-0 mt-0.5">
                  <Info size={16} />
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                  <strong className="text-slate-900 dark:text-white block mb-0.5">Zero AI Token Consumption:</strong>
                  When your uploaded file or pasted text matches this JSON format, QuizFlash bypasses AI parsing and loads your quiz in <strong className="text-blue-600 dark:text-blue-400">under 0.1 seconds</strong> directly to your device storage!
                </div>
              </div>
            </div>
          )}

          {activeTab === 'fields' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Detailed specification of the required and optional JSON properties:
              </p>

              <div className="grid grid-cols-1 gap-2.5">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-xs font-black text-blue-600 dark:text-blue-400">title</span>
                    <span className="text-[9px] font-black uppercase text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">Required (String)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">Name of the quiz or mock test (e.g. "SSC CGL General Science Mock 1").</p>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-xs font-black text-blue-600 dark:text-blue-400">questions</span>
                    <span className="text-[9px] font-black uppercase text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">Required (Array)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">List of question objects containing question prompt, options, answer key, and explanation.</p>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-xs font-black text-blue-600 dark:text-blue-400">question / options</span>
                    <span className="text-[9px] font-black uppercase text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">Required</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">`question` is the text string. `options` must be an array of 4 choices (e.g. `["A", "B", "C", "D"]`).</p>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-xs font-black text-blue-600 dark:text-blue-400">correctAnswerIndex</span>
                    <span className="text-[9px] font-black uppercase text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">Required (Number)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">0-based index of correct option. 0 for Option A, 1 for Option B, 2 for Option C, 3 for Option D.</p>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-xs font-black text-blue-600 dark:text-blue-400">explanation</span>
                    <span className="text-[9px] font-black uppercase text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">Optional (String)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">Detailed educational rationale displayed on the solutions and analysis screen.</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'bilingual' && (
            <div className="space-y-3">
              <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200/60 dark:border-amber-900/40 flex items-start gap-3">
                <Sparkles size={18} className="text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed font-medium">
                  <strong>Dual Language Support (हिंदी + English):</strong>
                  You can provide both English and Hindi versions of every question. Students can switch between English and Hindi during the live test with one click!
                </div>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                  Supported Hindi Keys:
                </div>
                <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc list-inside">
                  <li><code className="text-blue-600 dark:text-blue-400 font-bold">questionHindi</code>: प्रश्न का हिंदी अनुवाद</li>
                  <li><code className="text-blue-600 dark:text-blue-400 font-bold">optionsHindi</code>: हिंदी विकल्पों की सूची (4 विकल्प)</li>
                  <li><code className="text-blue-600 dark:text-blue-400 font-bold">explanationHindi</code>: समाधान व विस्तृत व्याख्या</li>
                </ul>
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/40 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider text-center sm:text-left">
            Fast Quiz Upload • 100% Client-Side Safe
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* COPY BUTTON */}
            <button
              onClick={handleCopy}
              className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer ${copied ? 'bg-emerald-600 text-white shadow-emerald-500/25' : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-blue-500/25'}`}
            >
              {copied ? <Check size={15} className="stroke-[3]" /> : <Copy size={15} />}
              <span>{copied ? 'Copied to Clipboard! ✓' : 'Copy JSON Format'}</span>
            </button>

            {/* CLOSE BUTTON */}
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
            >
              <X size={15} />
              <span>Close Guide (बंद करें)</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
