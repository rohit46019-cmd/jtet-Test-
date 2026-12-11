import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Download,
  FileText,
  Presentation,
  Palette,
  CheckCircle2,
  Sparkles,
  Eye,
  Printer,
  Wand2,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Loader2,
  Sliders,
} from 'lucide-react';
import { Quiz, SlideDesignVariant, StoredQuiz } from '../types';
import {
  DESIGN_VARIANT_OPTIONS,
  LECTURE_FONT_STYLES,
  LECTURE_THEMES,
  LectureTheme,
  PresentationExportConfig,
  SlideTransitionMode,
  createRandomUniqueTheme,
  exportDeckElementToPdf,
  exportDeckToPptx,
  quizToLectureDeck,
} from '../services/presentationExportService';
import {
  AnimatedLectureSlidePreview,
  LectureSlideCardView,
} from './LectureSlideStage';

interface PptExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  quiz: Quiz | StoredQuiz;
  isDarkMode?: boolean;
}

export const PPT_STYLES = LECTURE_THEMES;

export const PptExportModal: React.FC<PptExportModalProps> = ({
  isOpen,
  onClose,
  quiz,
  isDarkMode = false,
}) => {
  const [exportFormat, setExportFormat] = useState<'PPTX' | 'PDF'>('PPTX');
  const [selectedTheme, setSelectedTheme] = useState<LectureTheme>(LECTURE_THEMES[0]);
  const [customStyle, setCustomStyle] = useState<LectureTheme | null>(null);

  const [headerText, setHeaderText] = useState<string>('Quiz Flash Academic Series · Exam & Revision Notes');
  const [footerLeft, setFooterLeft] = useState<string>('Quiz Flash Study Notes');
  const [footerCenter, setFooterCenter] = useState<string>(quiz.title || 'TEST SERIES');
  const [footerRight, setFooterRight] = useState<string>('Previous Year & Practice');

  const [includeHeader, setIncludeHeader] = useState<boolean>(true);
  const [includeFooter, setIncludeFooter] = useState<boolean>(true);
  const [includeExplanations, setIncludeExplanations] = useState<boolean>(true);
  const [showAnswerOnSlide, setShowAnswerOnSlide] = useState<boolean>(true);
  const [includePyqBanner, setIncludePyqBanner] = useState<boolean>(true);
  const [includeWatermark, setIncludeWatermark] = useState<boolean>(true);
  const [watermarkText, setWatermarkText] = useState<string>('QUIZ FLASH');
  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(8);

  const [aiPrompt, setAiPrompt] = useState<string>('');
  const [designVariantMode, setDesignVariantMode] = useState<
    'theme_default' | 'auto_mix' | SlideDesignVariant
  >('auto_mix');
  const [fontStyleId, setFontStyleId] = useState<string>('theme_default');
  const [transitionStyle, setTransitionStyle] = useState<SlideTransitionMode>('push');
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(true);
  const [previewSlideIdx, setPreviewSlideIdx] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const pdfExportContainerRef = useRef<HTMLDivElement | null>(null);

  const deck = useMemo(
    () =>
      quizToLectureDeck(quiz, {
        seriesBadge: 'TEST REVISION SERIES',
        subject: (quiz.title || 'EXAM PRACTICE').toUpperCase().slice(0, 28),
        lectureLabel: `${quiz.questions?.length || 0} MCQS`,
        watermarkText,
      }),
    [quiz, watermarkText]
  );

  useEffect(() => {
    setPreviewSlideIdx(0);
    setFooterCenter((quiz.title || 'QUIZ FLASH').slice(0, 28));
  }, [quiz.id, quiz.title]);

  useEffect(() => {
    if (!isAutoPlaying || deck.slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setPreviewSlideIdx((prev) => (prev + 1) % deck.slides.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [isAutoPlaying, deck.slides.length]);

  if (!isOpen) return null;

  const activeStyle = selectedTheme;
  const totalSlides = deck.slides.length;

  const exportConfig: PresentationExportConfig = {
    theme: activeStyle,
    fontStyleId,
    designVariantMode,
    aiStylePrompt: aiPrompt,
    includeHeader,
    headerText,
    includeFooter,
    footerLeft,
    footerCenter,
    footerRight,
    includeWatermark,
    watermarkText,
    watermarkOpacity,
    includePyqBanner,
    pyqBannerPrefix: 'All',
    pyqBannerSuffix: 'Questions & Detailed Practice Solutions',
    showAnswerOnQuestionSlide: showAnswerOnSlide,
    showExplanations: includeExplanations,
    showHindiBilingual: true,
    transitionStyle,
  };

  const handleGenerateRandomUniqueDesign = () => {
    const newCustom = createRandomUniqueTheme(aiPrompt, activeStyle.designVariant);
    setCustomStyle(newCustom);
    setSelectedTheme(newCustom);
    const altFonts = LECTURE_FONT_STYLES.filter((f) => f.id !== 'theme_default' && f.id !== fontStyleId);
    const pickedFont = altFonts[Math.floor(Math.random() * altFonts.length)];
    if (pickedFont) setFontStyleId(pickedFont.id);
    if (designVariantMode !== 'auto_mix') {
      setDesignVariantMode('theme_default');
    }
    if (!aiPrompt.trim()) {
      setAiPrompt(`Dynamic ${newCustom.name} · ${newCustom.fontFamily}`);
    }
    setStatusMessage({ type: 'ok', text: `Applied ${newCustom.name}` });
    window.setTimeout(() => setStatusMessage(null), 2600);
  };

  const handleGeneratePptx = async () => {
    setIsGenerating(true);
    setStatusMessage(null);
    try {
      const filename = await exportDeckToPptx(deck, exportConfig);
      setStatusMessage({ type: 'ok', text: `Downloaded ${filename}` });
      setIsGenerating(false);
    } catch (err: any) {
      setStatusMessage({
        type: 'err',
        text: err?.message || 'Failed to generate PowerPoint presentation.',
      });
      setIsGenerating(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!pdfExportContainerRef.current) return;
    setIsGenerating(true);
    setStatusMessage(null);
    try {
      const filename = await exportDeckElementToPdf(
        pdfExportContainerRef.current,
        quiz.title || 'quiz_lecture_notes'
      );
      setStatusMessage({ type: 'ok', text: `Downloaded ${filename}` });
    } catch (err: any) {
      setStatusMessage({
        type: 'err',
        text: err?.message || 'Failed to render PDF document.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-2 sm:p-5 animate-in fade-in duration-300">
      <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-md" onClick={onClose} />

      <div
        className={`relative w-full max-w-5xl max-h-[93vh] rounded-3xl shadow-2xl border flex flex-col overflow-hidden z-10 ${
          isDarkMode
            ? 'bg-slate-900 border-slate-700 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Presentation size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black tracking-tight uppercase truncate">
                PPT Presentation &amp; Lecture PDF Exporter
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                Export <b className="text-blue-500">{quiz.title}</b> with 11 lecture themes, animations, start-to-end header/footer &amp; direct PDF download
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Status Toast */}
        {statusMessage && (
          <div
            className={`px-5 py-2 text-xs font-bold flex items-center justify-between ${
              statusMessage.type === 'ok'
                ? 'bg-emerald-600 text-white'
                : 'bg-rose-600 text-white'
            }`}
          >
            <span>{statusMessage.text}</span>
            <button onClick={() => setStatusMessage(null)} className="opacity-80 hover:opacity-100">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Format Selector Tabs */}
          <div className="grid grid-cols-2 gap-2.5 p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
            <button
              onClick={() => setExportFormat('PPTX')}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all ${
                exportFormat === 'PPTX'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Presentation size={15} /> PowerPoint (.pptx)
            </button>
            <button
              onClick={() => setExportFormat('PDF')}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all ${
                exportFormat === 'PDF'
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-500/25'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText size={15} /> Lecture PDF (.pdf)
            </button>
          </div>

          {/* Random Unique Design & AI Style Prompt Bar */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-blue-500/10 to-indigo-500/10 border border-amber-500/30 space-y-3">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-2">
                  <Wand2 size={15} /> Random Unique Design &amp; AI Style Prompt
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Generate a unique palette and font pairing, choose slide animations, or type a custom visual prompt.
                </p>
              </div>
              <button
                onClick={handleGenerateRandomUniqueDesign}
                className="w-full sm:w-auto px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white rounded-xl font-black text-xs uppercase tracking-wider shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Sparkles size={14} className="text-amber-200" /> Random Unique Design
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <div className="md:col-span-2">
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                  Custom Style Prompt (Optional)
                </label>
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g. Coaching master batch parchment notes with bold red headers..."
                  className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-amber-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                  Slide Design Layout
                </label>
                <select
                  value={designVariantMode}
                  onChange={(e) =>
                    setDesignVariantMode(
                      e.target.value as 'theme_default' | 'auto_mix' | SlideDesignVariant
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                >
                  <option value="auto_mix">Auto-Mix Unique Designs</option>
                  <option value="theme_default">Theme Matched Layout</option>
                  {DESIGN_VARIANT_OPTIONS.map((dv) => (
                    <option key={dv.id} value={dv.id}>
                      {dv.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                  Slide Animation Effect
                </label>
                <select
                  value={transitionStyle}
                  onChange={(e) => setTransitionStyle(e.target.value as SlideTransitionMode)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                >
                  <option value="push">Slide Push</option>
                  <option value="fade">Smooth Fade</option>
                  <option value="zoom">Zoom Reveal</option>
                  <option value="wipe">Clean Wipe</option>
                  <option value="cover">Rise Cover</option>
                  <option value="random">Random Per Slide</option>
                </select>
              </div>
            </div>
          </div>

          {/* Optional Header, 3-Column Footer & Watermark Customization */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Optional Top Header (Start to End)
                </span>
                <label className="flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeHeader}
                    onChange={(e) => setIncludeHeader(e.target.checked)}
                    className="w-3.5 h-3.5 accent-amber-600"
                  />
                  <span>Enable</span>
                </label>
              </div>
              <input
                type="text"
                value={headerText}
                onChange={(e) => setHeaderText(e.target.value)}
                disabled={!includeHeader}
                placeholder="Top banner text spanning full slide width..."
                className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-40 outline-none"
              />
            </div>

            <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Optional 3-Column Footer Strip
                </span>
                <label className="flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeFooter}
                    onChange={(e) => setIncludeFooter(e.target.checked)}
                    className="w-3.5 h-3.5 accent-amber-600"
                  />
                  <span>Enable</span>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="text"
                  value={footerLeft}
                  disabled={!includeFooter}
                  onChange={(e) => setFooterLeft(e.target.value)}
                  placeholder="Left text"
                  className="px-2.5 py-2 rounded-lg text-[11px] font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-40 outline-none"
                />
                <input
                  type="text"
                  value={footerCenter}
                  disabled={!includeFooter}
                  onChange={(e) => setFooterCenter(e.target.value)}
                  placeholder="Center brand"
                  className="px-2.5 py-2 rounded-lg text-[11px] font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-40 outline-none"
                />
                <input
                  type="text"
                  value={footerRight}
                  disabled={!includeFooter}
                  onChange={(e) => setFooterRight(e.target.value)}
                  placeholder="Right tag"
                  className="px-2.5 py-2 rounded-lg text-[11px] font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-40 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Slide Content Toggles & Watermark */}
          <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePyqBanner}
                  onChange={(e) => setIncludePyqBanner(e.target.checked)}
                  className="w-4 h-4 accent-amber-600"
                />
                <span>PYQ Top Banner</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAnswerOnSlide}
                  onChange={(e) => setShowAnswerOnSlide(e.target.checked)}
                  className="w-4 h-4 accent-amber-600"
                />
                <span>Highlight Correct Option</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeExplanations}
                  onChange={(e) => setIncludeExplanations(e.target.checked)}
                  className="w-4 h-4 accent-amber-600"
                />
                <span>Include Explanations</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeWatermark}
                  onChange={(e) => setIncludeWatermark(e.target.checked)}
                  className="w-4 h-4 accent-amber-600"
                />
                <span>Watermark</span>
              </label>
            </div>

            {includeWatermark && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  placeholder="Watermark..."
                  className="w-28 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="range"
                  min={4}
                  max={22}
                  value={watermarkOpacity}
                  onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                  className="w-20 accent-amber-600"
                  title={`Watermark opacity ${watermarkOpacity}%`}
                />
              </div>
            )}
          </div>

          {/* 11 Educational Slide Styles Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <Palette size={14} className="text-amber-500" /> Educational Slide Styles ({LECTURE_THEMES.length} + Random)
              </h3>
              <button
                onClick={() => setIsPreviewMode(!isPreviewMode)}
                className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Eye size={14} /> {isPreviewMode ? 'Hide Slide Preview' : 'Show Live Slide Preview'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
              {customStyle && (
                <div
                  onClick={() => setSelectedTheme(customStyle)}
                  className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between gap-2 ${
                    activeStyle.id === customStyle.id
                      ? 'border-amber-500 shadow-lg ring-2 ring-amber-500/25'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                  style={{ backgroundColor: `#${customStyle.bgHex}`, color: `#${customStyle.textHex}` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black tracking-tight">{customStyle.name}</span>
                    <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                  </div>
                  <p className="text-[10px] opacity-80 leading-snug">{customStyle.description}</p>
                </div>
              )}

              {LECTURE_THEMES.map((style) => (
                <div
                  key={style.id}
                  onClick={() => setSelectedTheme(style)}
                  className={`p-3.5 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between gap-2 ${
                    activeStyle.id === style.id
                      ? 'border-blue-600 shadow-md ring-2 ring-blue-500/25'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                  style={{ backgroundColor: `#${style.bgHex}`, color: `#${style.textHex}` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black tracking-tight truncate">{style.name}</span>
                    {activeStyle.id === style.id && (
                      <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                    )}
                  </div>
                  <p className="text-[10px] opacity-80 leading-snug line-clamp-2">{style.description}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Live Animated Slide Preview Stage */}
          {isPreviewMode && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Live Animated Preview · Slide {previewSlideIdx + 1} of {totalSlides}
                </h4>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setIsAutoPlaying((p) => !p)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border flex items-center gap-1 cursor-pointer ${
                      isAutoPlaying
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {isAutoPlaying ? <Pause size={12} /> : <Play size={12} />}
                    <span>{isAutoPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <button
                    onClick={() => setPreviewSlideIdx(Math.max(0, previewSlideIdx - 1))}
                    disabled={previewSlideIdx === 0}
                    className="p-1.5 bg-slate-100 dark:bg-slate-800 disabled:opacity-40 rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    onClick={() => setPreviewSlideIdx(Math.min(totalSlides - 1, previewSlideIdx + 1))}
                    disabled={previewSlideIdx === totalSlides - 1}
                    className="p-1.5 bg-blue-600 text-white disabled:opacity-40 rounded-lg"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>

              <AnimatedLectureSlidePreview
                deck={deck}
                slideIndex={previewSlideIdx}
                config={exportConfig}
              />

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {deck.slides.map((s, idx) => (
                  <button
                    key={s.id || idx}
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setPreviewSlideIdx(idx);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap shrink-0 border ${
                      previewSlideIdx === idx
                        ? 'bg-amber-600 text-white border-amber-600'
                        : isDarkMode
                          ? 'bg-slate-800 border-slate-700 text-slate-300'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {idx + 1}.{' '}
                    {s.layout === 'cover'
                      ? 'Cover'
                      : s.layout === 'pyq_mcq'
                        ? `Q${s.mcq?.qNumber || idx}`
                        : s.layout === 'answer_key'
                          ? 'Answer Key'
                          : s.layout === 'thank_you'
                            ? 'Thank You'
                            : s.title.slice(0, 14)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/55 shrink-0">
          <div className="text-xs font-bold text-slate-500">
            {totalSlides} slides ready · {activeStyle.name}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl font-bold text-xs bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 transition-all"
            >
              Close
            </button>
            <button
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-xl font-bold text-xs border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Printer size={14} /> Print
            </button>
            {exportFormat === 'PDF' ? (
              <button
                onClick={handleDownloadPdf}
                disabled={isGenerating || totalSlides === 0}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl font-black text-xs uppercase tracking-wider shadow-lg shadow-rose-500/25 flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Rendering PDF...</span>
                  </>
                ) : (
                  <>
                    <Download size={15} />
                    <span>Download Lecture PDF</span>
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={handleGeneratePptx}
                disabled={isGenerating || totalSlides === 0}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-black text-xs uppercase tracking-wider shadow-lg shadow-blue-500/25 flex items-center gap-2 active:scale-95 transition-all cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Building PPTX...</span>
                  </>
                ) : (
                  <>
                    <Download size={15} />
                    <span>Download PowerPoint (.pptx)</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Offscreen Landscape Container for High-Resolution html2pdf.js Export */}
      <div
        ref={pdfExportContainerRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-99999px',
          top: 0,
          width: '960px',
          pointerEvents: 'none',
          zIndex: -1,
        }}
      >
        {deck.slides.map((sl, idx) => (
          <LectureSlideCardView
            key={`export_pdf_${sl.id}_${idx}`}
            deck={deck}
            slide={sl}
            slideIndex={idx}
            totalSlides={deck.slides.length}
            config={exportConfig}
            forPdfExport={true}
          />
        ))}
      </div>
    </div>
  );
};
