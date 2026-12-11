import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Presentation,
  FileText,
  Sparkles,
  Wand2,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Upload,
  Palette,
  Sliders,
  CheckCircle2,
  Loader2,
  Printer,
  Save,
  Eye,
  EyeOff,
  Languages,
  Maximize2,
  Minimize2,
  PenTool,
  Highlighter,
  Eraser,
  Trash2,
  Timer,
  Copy,
  Edit3,
  BookOpen,
  Undo2,
  MousePointer2,
  Radio,
  Volume2,
  Square,
  LayoutTemplate,
  Mic,
  StopCircle,
} from 'lucide-react';
import {
  LectureSlide,
  LectureSlideDeck,
  PresentationGenerationMode,
  Quiz,
  SlideDesignVariant,
  StoredQuiz,
  TeacherFocusMode,
} from '../types';
import {
  generateLargePresentationDeck,
  LargePresentationProgress,
} from '../services/geminiService';
import { extractTextFromPDF } from '../services/pdfService';
import {
  DESIGN_VARIANT_OPTIONS,
  LECTURE_FONT_STYLES,
  LECTURE_THEMES,
  LectureTheme,
  PresentationExportConfig,
  SlideTransitionMode,
  createRandomUniqueTheme,
  quizToLectureDeck,
  resolveSlideDesignVariant,
  exportDeckToPptx,
  exportDeckElementToPdf,
} from '../services/presentationExportService';
import {
  AnimatedLectureSlidePreview,
  LectureSlideCardView,
} from './LectureSlideStage';

interface AiPresentationStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode?: boolean;
  library: StoredQuiz[];
  initialTab?: 'ai' | 'pdf' | 'library';
  initialQuiz?: Quiz | StoredQuiz | null;
  onSaveQuizToLibrary?: (quiz: Quiz) => void;
}

type DrawToolMode = 'off' | 'pen' | 'highlighter' | 'eraser' | 'laser';

interface NormalizedStroke {
  tool: 'pen' | 'highlighter' | 'eraser';
  color: string;
  widthNorm: number;
  points: Array<{ x: number; y: number }>;
}

const PEN_COLORS = [
  { hex: '#FACC15', label: 'Yellow Chalk' },
  { hex: '#EF4444', label: 'Red Marker' },
  { hex: '#38BDF8', label: 'Cyan Ink' },
  { hex: '#FFFFFF', label: 'White Chalk' },
];

const DEFAULT_SAMPLE_DECK: LectureSlideDeck = {
  id: 'sample_stone_age',
  seriesBadge: 'MASTER BATCH 5.0',
  subject: 'ANCIENT HISTORY',
  lectureLabel: 'LECTURE - 1',
  chapterTitle: 'STONE AGE',
  chapterTitleHindi: 'पाषाण काल',
  watermarkText: 'QUIZ FLASH',
  pyqBannerSubject: 'ANCIENT HISTORY',
  language: 'Bilingual (English + Hindi)',
  generationMode: 'theory_and_mcq',
  focusSubject: 'gs',
  slides: [
    {
      id: 'sample_cover',
      layout: 'cover',
      title: 'STONE AGE',
      titleHindi: 'पाषाण काल',
      subtitle: 'Pre-Historic Period · Palaeolithic, Mesolithic & Neolithic Cultures + PYQs',
      ribbonTag: 'MASTER BATCH 5.0',
    },
    {
      id: 'sample_theory_deep',
      layout: 'theory_deep',
      title: 'Pre-Historic India: Core Concepts',
      titleHindi: 'प्रागैतिहासिक भारत: मुख्य अवधारणाएँ',
      ribbonTag: 'CORE THEORY',
      theoryBox: {
        definitionEn:
          'Pre-historic age refers to human history before written script; reconstructed purely from stone tools, fossils, and cave art.',
        definitionHi:
          'प्रागैतिहासिक काल वह युग है जब लिखित साक्ष्य नहीं थे; इसका अध्ययन केवल पाषाण औज़ारों और अवशेषों से होता है।',
        formulaOrRule: 'Robert Bruce Foote (1863) = Father of Indian Pre-history (Pallavaram Hand-axe)',
        keyPointsEn: [
          'Three Ages classified on tool technology: Palaeolithic, Mesolithic, Neolithic.',
          'Bhimbetka (MP) rock shelters showcase earliest Upper Palaeolithic cave paintings.',
          'Copper + Stone together marked the Chalcolithic transition after Neolithic.',
        ],
        keyPointsHi: [
          'औज़ारों के आधार पर तीन चरण: पुरापाषाण, मध्यपाषाण और नवपाषाण काल।',
          'भीमबेटका (म.प्र.) की गुफाओं में प्राचीनतम शैलचित्र मिले हैं।',
          'नवपाषाण के बाद ताम्रपाषाण (तांबा + पत्थर) संस्कृति का विकास हुआ।',
        ],
        examTipEn: 'Question Alert: Pallavaram hand-axe (1863) by Robert Bruce Foote is a repeat PYQ.',
        examTipHi: 'रॉबर्ट ब्रूस फुट द्वारा पल्लवरम से खोजी गई कुल्हाड़ी बार-बार पूछी जाती है।',
      },
    },
    {
      id: 'sample_flowchart',
      layout: 'flowchart_cards',
      title: 'Sub-divisions of Stone Age',
      titleHindi: 'पाषाण काल का वर्गीकरण',
      ribbonTag: 'CLASSIFICATION',
      cards: [
        {
          number: '1.',
          heading: 'Palaeolithic Age',
          headingHindi: 'पुरापाषाण काल',
          bodyEn: '500,000 BCE – 10,000 BCE. Rough stone hand-axes, hunters & food gatherers.',
          bodyHi: 'अपरिष्कृत पत्थर के औज़ार, शिकार और खाद्य संग्रहण।',
        },
        {
          number: '2.',
          heading: 'Mesolithic Age',
          headingHindi: 'मध्यपाषाण काल',
          bodyEn: '10,000 BCE – 6,000 BCE. Microlith sharp tools, earliest animal domestication.',
          bodyHi: 'सूक्ष्म पाषाण (माइक्रोलिथ) औज़ार व पशुपालन की शुरुआत।',
        },
        {
          number: '3.',
          heading: 'Neolithic Age',
          headingHindi: 'नवपाषाण काल',
          bodyEn: '6,000 BCE – 1,000 BCE. Polished axes, settled agriculture & wheel invention.',
          bodyHi: 'पॉलिश किए औज़ार, स्थायी कृषि, बस्तियाँ और पहिये का आविष्कार।',
        },
      ],
    },
    {
      id: 'sample_sites',
      layout: 'bullet_sites',
      title: 'Neolithic Period — Major Archaeological Sites',
      titleHindi: 'नवपाषाण काल के प्रमुख पुरातात्विक स्थल',
      ribbonTag: 'IMPORTANT SITES',
      bullets: [
        {
          textEn: 'Mehrgarh (Balochistan): Earliest evidence of wheat, barley & mud-brick houses.',
          textHi: 'मेहरगढ़: गेहूँ, जौ और कच्ची ईंटों के घरों के प्राचीनतम साक्ष्य।',
          highlight: true,
        },
        {
          textEn: 'Burzahom (Kashmir): Pit dwellings and domestic dogs buried with masters.',
          textHi: 'बुर्ज़होम: गर्तावास (गड्ढे वाले घर) और मालिक के साथ कुत्ते दफनाने के साक्ष्य।',
          highlight: false,
        },
        {
          textEn: 'Koldihwa (Belan Valley, UP): Earliest evidence of rice cultivation.',
          textHi: 'कोल्डिहवा: चावल की खेती के प्राचीनतम प्रमाण।',
          highlight: false,
        },
      ],
    },
    {
      id: 'sample_pyq_1',
      layout: 'pyq_mcq',
      title: 'Question 1',
      ribbonTag: 'SSC CGL PYQ',
      mcq: {
        qNumber: 1,
        questionEn: 'At which Neolithic site have pit dwellings and dog burials with masters been found?',
        questionHi: 'किस नवपाषाण स्थल से गर्तावास और मालिक के साथ कुत्ते को दफनाने के साक्ष्य मिले हैं?',
        examTag: 'SSC CGL Tier-1 · Ancient History PYQ',
        optionsEn: ['Mehrgarh', 'Burzahom', 'Chirand', 'Hallur'],
        optionsHi: ['मेहरगढ़', 'बुर्ज़होम', 'चिरांद', 'हल्लूर'],
        correctIndex: 1,
        explanationEn: 'Burzahom in Kashmir yielded pit-houses and human graves accompanied by domesticated dogs.',
        explanationHi: 'कश्मीर के बुर्ज़होम स्थल से गर्तावास और मनुष्य के साथ कुत्ते दफनाने के प्रमाण मिले हैं।',
      },
    },
    {
      id: 'sample_anskey',
      layout: 'answer_key',
      title: 'Answer Key Summary',
      titleHindi: 'उत्तर कुंजी',
      answerRows: [{ qNo: 1, optionLetter: 'B', answerText: 'Burzahom / बुर्ज़होम' }],
    },
    {
      id: 'sample_thanks',
      layout: 'thank_you',
      title: 'Thank You!',
      titleHindi: 'धन्यवाद!',
      subtitle: 'Subscribe & Like · Daily Live GS & English Classes',
    },
  ],
};

interface QuickPreset {
  label: string;
  focus: TeacherFocusMode;
  topic: string;
  subject: string;
  lecture: string;
  exam: string;
}

const QUICK_AI_PRESETS: QuickPreset[] = [
  {
    label: 'GS: Stone Age',
    focus: 'gs',
    topic: 'Ancient History Stone Age: Palaeolithic, Mesolithic, Neolithic, Chalcolithic sites & memory tricks',
    subject: 'ANCIENT HISTORY',
    lecture: 'LECTURE - 1',
    exam: 'SSC CGL / CDS / PCS',
  },
  {
    label: 'GS: Fundamental Rights',
    focus: 'gs',
    topic: 'Indian Constitution Fundamental Rights Articles 12 to 35, 5 Writs & Landmark Cases',
    subject: 'INDIAN POLITY',
    lecture: 'LECTURE - 4',
    exam: 'UPSC / SSC CGL / BPSC',
  },
  {
    label: 'GS: Vitamins & Biology',
    focus: 'gs',
    topic: 'Human Nutrition, Vitamins A B C D E K, Chemical Names & Deficiency Diseases',
    subject: 'GENERAL SCIENCE',
    lecture: 'LECTURE - 2',
    exam: 'RRB NTPC / SSC CHSL',
  },
  {
    label: 'GS: Revolt of 1857',
    focus: 'gs',
    topic: 'Revolt of 1857 Causes, Major Centres, Indian Leaders & British Suppression',
    subject: 'MODERN HISTORY',
    lecture: 'LECTURE - 7',
    exam: 'UPSC / State PCS',
  },
  {
    label: 'GS: Indian Rivers & Dams',
    focus: 'gs',
    topic: 'Himalayan & Peninsular River Systems, Tributaries, Origin & Major Dams',
    subject: 'INDIAN GEOGRAPHY',
    lecture: 'LECTURE - 5',
    exam: 'SSC / NDA / State PCS',
  },
  {
    label: 'ENG: Golden Tenses Rules',
    focus: 'english',
    topic: 'English Grammar Golden Tense Rules, Fixed Structures, Common Error Spotting & Tense Traps',
    subject: 'ENGLISH GRAMMAR',
    lecture: 'CLASS - 1',
    exam: 'SSC CGL / CHSL / CDS',
  },
  {
    label: 'ENG: Voice & Narration',
    focus: 'english',
    topic: 'Active-Passive Voice & Direct-Indirect Narration Conversion Rules with Exceptions',
    subject: 'ENGLISH GRAMMAR',
    lecture: 'CLASS - 6',
    exam: 'SSC CGL Mains / CPO',
  },
  {
    label: 'ENG: Vocab, Idioms & OWS',
    focus: 'english',
    topic: 'High-Frequency SSC Idioms, One Word Substitution, Root Words & Synonym-Antonym Pairs',
    subject: 'ENGLISH VOCAB',
    lecture: 'CLASS - 9',
    exam: 'SSC / Banking / NDA',
  },
];

export const AiPresentationStudioModal: React.FC<AiPresentationStudioModalProps> = ({
  isOpen,
  onClose,
  isDarkMode = false,
  library,
  initialTab = 'ai',
  initialQuiz = null,
  onSaveQuizToLibrary,
}) => {
  const [sourceTab, setSourceTab] = useState<'ai' | 'pdf' | 'library'>(
    initialQuiz ? 'library' : initialTab
  );

  // Generation parameters
  const [generationMode, setGenerationMode] =
    useState<PresentationGenerationMode>('theory_and_mcq');
  const [focusSubject, setFocusSubject] = useState<TeacherFocusMode>('gs');

  const [topicPrompt, setTopicPrompt] = useState<string>(
    'Ancient History: Stone Age — Palaeolithic, Mesolithic, Neolithic & Major Sites'
  );
  const [notesText, setNotesText] = useState<string>('');
  const [uploadedPdfName, setUploadedPdfName] = useState<string>('');
  const [isExtractingPdf, setIsExtractingPdf] = useState<boolean>(false);
  const [selectedQuizId, setSelectedQuizId] = useState<string>(
    initialQuiz?.id || library[0]?.id || ''
  );

  const [seriesBadge, setSeriesBadge] = useState<string>('MASTER BATCH 5.0');
  const [subjectName, setSubjectName] = useState<string>('ANCIENT HISTORY');
  const [lectureLabel, setLectureLabel] = useState<string>('LECTURE - 1');
  const [examTag, setExamTag] = useState<string>('SSC CGL / UPSC / State PCS');
  const [language, setLanguage] = useState<string>('Bilingual (English + Hindi)');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [conceptSlideCount, setConceptSlideCount] = useState<number>(6);
  const [mcqSlideCount, setMcqSlideCount] = useState<number>(5);

  const [includeFlowcharts, setIncludeFlowcharts] = useState<boolean>(true);
  const [includeTimeline, setIncludeTimeline] = useState<boolean>(true);
  const [includeComparison, setIncludeComparison] = useState<boolean>(true);
  const [includeAnswerKey, setIncludeAnswerKey] = useState<boolean>(true);

  // Visual theme, typography & branding
  const [selectedTheme, setSelectedTheme] = useState<LectureTheme>(LECTURE_THEMES[0]);
  const [fontStyleId, setFontStyleId] = useState<string>('theme_default');
  const [designVariantMode, setDesignVariantMode] = useState<
    'theme_default' | 'auto_mix' | SlideDesignVariant
  >('auto_mix');
  const [elaborationLevel, setElaborationLevel] = useState<'deep' | 'standard'>('deep');
  const [customRandomTheme, setCustomRandomTheme] = useState<LectureTheme | null>(null);
  const [aiStylePrompt, setAiStylePrompt] = useState<string>('');

  const [includeHeader, setIncludeHeader] = useState<boolean>(false);
  const [headerText, setHeaderText] = useState<string>(
    'Live YouTube Class · Complete Concept + PYQ'
  );

  const [includeFooter, setIncludeFooter] = useState<boolean>(true);
  const [footerLeft, setFooterLeft] = useState<string>('GS & English Live');
  const [footerCenter, setFooterCenter] = useState<string>('QUIZ FLASH ACADEMY');
  const [footerRight, setFooterRight] = useState<string>('Subscribe · Share');

  const [includeWatermark, setIncludeWatermark] = useState<boolean>(true);
  const [watermarkText, setWatermarkText] = useState<string>('QUIZ FLASH');
  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(8);

  const [includePyqBanner, setIncludePyqBanner] = useState<boolean>(true);
  const [pyqBannerPrefix, setPyqBannerPrefix] = useState<string>('All');
  const [pyqBannerSuffix, setPyqBannerSuffix] = useState<string>(
    'Questions Asked in Previous Year Exams'
  );

  const [showAnswerOnQuestionSlide, setShowAnswerOnQuestionSlide] = useState<boolean>(true);
  const [showExplanations, setShowExplanations] = useState<boolean>(true);
  const [showHindiBilingual, setShowHindiBilingual] = useState<boolean>(true);
  const [transitionStyle, setTransitionStyle] = useState<SlideTransitionMode>('push');

  // Deck state & playback
  const [deck, setDeck] = useState<LectureSlideDeck>(() =>
    initialQuiz
      ? quizToLectureDeck(initialQuiz, {
          seriesBadge: 'MASTER BATCH 5.0',
          lectureLabel: `${initialQuiz.questions?.length || 0} PYQs`,
          watermarkText: 'QUIZ FLASH',
        })
      : DEFAULT_SAMPLE_DECK
  );
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [isGeneratingDeck, setIsGeneratingDeck] = useState<boolean>(false);
  const [generationProgress, setGenerationProgress] = useState<LargePresentationProgress | null>(
    null
  );
  const [isExportingPptx, setIsExportingPptx] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [exportStatusLabel, setExportStatusLabel] = useState<string>('');
  const [pdfExportSlice, setPdfExportSlice] = useState<{
    slides: LectureSlide[];
    startIndex: number;
    totalSlides: number;
  } | null>(null);
  const [statusNotice, setStatusNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [leftSection, setLeftSection] = useState<'content' | 'design' | 'branding'>('content');

  // Scalable 500-slide navigator & Teacher Teleprompter / TTS tools
  const [slideFilter, setSlideFilter] = useState<'all' | 'theory' | 'mcq'>('all');
  const [jumpSlideInput, setJumpSlideInput] = useState<string>('');
  const [showTeleprompter, setShowTeleprompter] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);

  // YouTube Teaching Studio tools
  const [isPresenterMode, setIsPresenterMode] = useState<boolean>(false);
  const [liveAnswerRevealed, setLiveAnswerRevealed] = useState<boolean>(false);
  const [showInlineEditor, setShowInlineEditor] = useState<boolean>(false);

  // Poll countdown timer + class elapsed stopwatch
  const [pollRemainingSec, setPollRemainingSec] = useState<number | null>(null);
  const [classSeconds, setClassSeconds] = useState<number>(0);
  const [classTimerRunning, setClassTimerRunning] = useState<boolean>(false);

  // Whiteboard Canvas Drawing & Laser Pointer state
  const [drawTool, setDrawTool] = useState<DrawToolMode>('off');
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].hex);
  const [strokesBySlide, setStrokesBySlide] = useState<Record<number, NormalizedStroke[]>>({});
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);

  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const activeStrokeRef = useRef<NormalizedStroke | null>(null);
  const pdfExportContainerRef = useRef<HTMLDivElement | null>(null);
  const generationAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialQuiz) {
      setSourceTab('library');
      setSelectedQuizId(initialQuiz.id);
      setDeck(
        quizToLectureDeck(initialQuiz, {
          seriesBadge,
          subject: subjectName,
          lectureLabel,
          watermarkText,
          examTag,
        })
      );
      setActiveSlideIdx(0);
    }
  }, [initialQuiz, isOpen]);

  useEffect(() => {
    if (!isAutoPlaying || !deck.slides.length) return;
    const timer = setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % deck.slides.length);
    }, 2800);
    return () => clearInterval(timer);
  }, [isAutoPlaying, deck.slides.length]);

  // Poll countdown tick
  useEffect(() => {
    if (pollRemainingSec === null || pollRemainingSec <= 0) return;
    const t = setInterval(() => {
      setPollRemainingSec((prev) => (prev !== null && prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [pollRemainingSec]);

  // Lecture stopwatch tick
  useEffect(() => {
    if (!classTimerRunning) return;
    const t = setInterval(() => setClassSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [classTimerRunning]);

  // Keyboard shortcuts for YouTube Smartboard Presenter Navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditingInput) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setIsAutoPlaying(false);
        setActiveSlideIdx((i) => Math.min(deck.slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setIsAutoPlaying(false);
        setActiveSlideIdx((i) => Math.max(0, i - 1));
      } else if (e.key === ' ') {
        e.preventDefault();
        setLiveAnswerRevealed((v) => !v);
      } else if (e.key === 'Escape') {
        if (isPresenterMode) {
          setIsPresenterMode(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, deck.slides.length, isPresenterMode, onClose]);

  // Redraw strokes onto HTML5 overlay canvas whenever slide or strokes change
  const redrawCanvas = useCallback(
    (inProgressStroke?: NormalizedStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const slideStrokes = strokesBySlide[activeSlideIdx] || [];
      const list = inProgressStroke ? [...slideStrokes, inProgressStroke] : slideStrokes;

      for (const st of list) {
        if (st.points.length === 0) continue;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (st.tool === 'eraser') {
          ctx.globalCompositeOperation = 'destination-out';
          ctx.lineWidth = Math.max(14, st.widthNorm * w);
          ctx.strokeStyle = 'rgba(0,0,0,1)';
        } else if (st.tool === 'highlighter') {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 0.34;
          ctx.lineWidth = Math.max(16, st.widthNorm * w);
          ctx.strokeStyle = st.color;
        } else {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 0.96;
          ctx.lineWidth = Math.max(3, st.widthNorm * w);
          ctx.strokeStyle = st.color;
        }

        ctx.beginPath();
        ctx.moveTo(st.points[0].x * w, st.points[0].y * h);
        for (let i = 1; i < st.points.length; i++) {
          ctx.lineTo(st.points[i].x * w, st.points[i].y * h);
        }
        ctx.stroke();
        ctx.restore();
      }
    },
    [activeSlideIdx, strokesBySlide]
  );

  // Sync canvas dimensions cleanly with ResizeObserver
  useEffect(() => {
    if (!isOpen) return;
    const wrapper = stageWrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const syncSize = () => {
      const rect = wrapper.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
        redrawCanvas();
      }
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [isOpen, isPresenterMode, redrawCanvas]);

  // Cancel any active speech synthesis when changing slides or closing studio
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [activeSlideIdx, isOpen]);

  useEffect(() => {
    redrawCanvas();
  }, [activeSlideIdx, strokesBySlide, redrawCanvas]);

  if (!isOpen) return null;

  const activeSlide = deck.slides[activeSlideIdx] || deck.slides[0];
  const isActivePyqSlide = activeSlide?.layout === 'pyq_mcq';
  const effectiveRevealOverride = isPresenterMode ? liveAnswerRevealed : null;

  const exportConfig: PresentationExportConfig = {
    theme: selectedTheme,
    fontStyleId,
    designVariantMode,
    aiStylePrompt,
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
    pyqBannerPrefix,
    pyqBannerSuffix,
    showAnswerOnQuestionSlide,
    showExplanations,
    showHindiBilingual,
    transitionStyle,
  };

  const activeSlideVariant = activeSlide
    ? resolveSlideDesignVariant(activeSlide, activeSlideIdx, exportConfig)
    : 'classic_frame';

  const getSpeakableText = (sl?: LectureSlide): string => {
    if (!sl) return '';
    if (sl.speakerScript && sl.speakerScript.trim()) return sl.speakerScript.trim();
    if (sl.layout === 'cover') {
      return `Welcome students to ${deck.subject}. Today we will master ${sl.title}. ${sl.subtitle || ''}`;
    }
    if (sl.layout === 'theory_deep' && sl.theoryBox) {
      return `${sl.title}. ${sl.theoryBox.definitionEn}. ${
        sl.theoryBox.realWorldExampleEn ? `Think of it like this: ${sl.theoryBox.realWorldExampleEn}. ` : ''
      }${(sl.theoryBox.keyPointsEn || []).slice(0, 3).join('. ')}. ${sl.theoryBox.examTipEn || ''}`;
    }
    if (sl.layout === 'concept_mindmap' && sl.mindmapNodes) {
      return `${sl.title}. ${sl.mindmapNodes
        .map((n) => `${n.label}: ${n.detailEn}`)
        .join('. ')}`;
    }
    if (sl.layout === 'cause_effect_chain' && sl.chainSteps) {
      return `${sl.title}. ${sl.chainSteps
        .map((st) => `${st.stage}: ${st.title}. ${st.detailEn}`)
        .join('. ')}`;
    }
    if (sl.layout === 'infographic_stats' && sl.statTiles) {
      return `${sl.title}. ${sl.statTiles
        .map((t) => `${t.label} is ${t.value}: ${t.subtextEn}`)
        .join('. ')}. ${sl.statTakeawayEn || ''}`;
    }
    if (sl.layout === 'case_study_story' && sl.caseStudy) {
      return `${sl.title}. ${sl.caseStudy.storyEn}. ${sl.caseStudy.whyItMattersEn}`;
    }
    if (sl.layout === 'pyq_mcq' && sl.mcq) {
      const ans = sl.mcq.optionsEn?.[sl.mcq.correctIndex] || '';
      return `Question ${sl.mcq.qNumber}: ${sl.mcq.questionEn}. Correct answer is ${ans}. ${
        sl.mcq.explanationEn || ''
      }`;
    }
    if (sl.cards?.length) {
      return `${sl.title}. ${sl.cards.map((c) => `${c.heading}: ${c.bodyEn}`).join('. ')}`;
    }
    if (sl.bullets?.length) {
      return `${sl.title}. ${sl.bullets.map((b) => b.textEn).join('. ')}`;
    }
    return `${sl.title}. ${sl.subtitle || ''}`;
  };

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('err', 'Text-to-Speech is not supported in this browser.');
      return;
    }
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const text = getSpeakableText(activeSlide);
    if (!text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.98;
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const showToast = (type: 'ok' | 'err', text: string) => {
    setStatusNotice({ type, text });
    setTimeout(() => setStatusNotice(null), 4500);
  };

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawTool === 'off' || drawTool === 'laser') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);
    isDrawingRef.current = true;
    const stroke: NormalizedStroke = {
      tool: drawTool,
      color: penColor,
      widthNorm: drawTool === 'pen' ? 0.0045 : drawTool === 'highlighter' ? 0.022 : 0.025,
      points: [pt],
    };
    activeStrokeRef.current = stroke;
    redrawCanvas(stroke);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawTool === 'laser') {
      setLaserPos(getNormPoint(e));
      return;
    }
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getNormPoint(e);
    activeStrokeRef.current = {
      ...activeStrokeRef.current,
      points: [...activeStrokeRef.current.points, pt],
    };
    redrawCanvas(activeStrokeRef.current);
  };

  const handleCanvasPointerUp = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const finished = activeStrokeRef.current;
    isDrawingRef.current = false;
    activeStrokeRef.current = null;
    if (finished.points.length > 0) {
      setStrokesBySlide((prev) => ({
        ...prev,
        [activeSlideIdx]: [...(prev[activeSlideIdx] || []), finished],
      }));
    }
  };

  const handleUndoStroke = () => {
    setStrokesBySlide((prev) => {
      const existing = prev[activeSlideIdx] || [];
      if (existing.length === 0) return prev;
      return {
        ...prev,
        [activeSlideIdx]: existing.slice(0, -1),
      };
    });
  };

  const handleClearSlideBoard = () => {
    setStrokesBySlide((prev) => {
      const next = { ...prev };
      delete next[activeSlideIdx];
      return next;
    });
  };

  const handleCopyYoutubeChapters = async () => {
    const lines = deck.slides.map((sl, i) => {
      const totalSec = i * 90;
      const mins = Math.floor(totalSec / 60)
        .toString()
        .padStart(2, '0');
      const secs = (totalSec % 60).toString().padStart(2, '0');
      const cleanTitle =
        sl.layout === 'cover'
          ? `Intro: ${deck.chapterTitle}`
          : sl.layout === 'pyq_mcq'
            ? `PYQ Question #${sl.mcq?.qNumber || i}`
            : sl.title;
      return `${mins}:${secs} ${cleanTitle}`;
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('ok', `Copied ${lines.length} YouTube video chapter timestamps!`);
    } catch {
      showToast('err', 'Clipboard access denied by browser.');
    }
  };

  const updateActiveSlideField = (updater: (slide: LectureSlide) => LectureSlide) => {
    setDeck((prev) => ({
      ...prev,
      slides: prev.slides.map((sl, idx) => (idx === activeSlideIdx ? updater(sl) : sl)),
    }));
  };

  const handlePdfFileUpload = async (file: File) => {
    setIsExtractingPdf(true);
    setUploadedPdfName(file.name);
    try {
      const text = await extractTextFromPDF(file);
      if (!text.trim()) {
        showToast('err', 'Could not extract readable text from this PDF.');
      } else {
        setNotesText(text.slice(0, 50000));
        if (!topicPrompt.trim() || topicPrompt.includes('Stone Age')) {
          setTopicPrompt(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
        }
        showToast('ok', `Extracted ${text.length.toLocaleString()} characters from ${file.name}`);
      }
    } catch (err: any) {
      showToast('err', err?.message || 'PDF reading failed');
    } finally {
      setIsExtractingPdf(false);
    }
  };

  const handleStopGeneration = () => {
    generationAbortRef.current?.abort();
  };

  const handleGenerateAiDeck = async () => {
    if (sourceTab === 'library') {
      const target = library.find((q) => q.id === selectedQuizId);
      if (!target) {
        showToast('err', 'Please select a quiz from your Library first.');
        return;
      }
      const built = quizToLectureDeck(target, {
        seriesBadge,
        subject: subjectName,
        lectureLabel,
        watermarkText,
        examTag,
      });
      setDeck(built);
      setActiveSlideIdx(0);
      setStrokesBySlide({});
      showToast('ok', `Loaded "${target.title}" into ${built.slides.length} lecture slides!`);
      return;
    }

    if (sourceTab === 'ai' && !topicPrompt.trim()) {
      showToast('err', 'Please enter a topic or prompt to generate slides.');
      return;
    }

    if (sourceTab === 'pdf' && !notesText.trim()) {
      showToast('err', 'Please upload a PDF or paste study notes first.');
      return;
    }

    generationAbortRef.current?.abort();
    const controller = new AbortController();
    generationAbortRef.current = controller;

    setIsGeneratingDeck(true);
    setGenerationProgress(null);
    let jumpedToStart = false;

    try {
      const resolvedMcqCount = generationMode === 'theory_only' ? 0 : mcqSlideCount;
      const resolvedConceptCount =
        generationMode === 'mcq_only' ? Math.min(3, conceptSlideCount) : conceptSlideCount;

      const generated = await generateLargePresentationDeck(
        {
          topicOrPrompt: topicPrompt.trim() || uploadedPdfName || 'Study Notes Lecture',
          sourceText: sourceTab === 'pdf' ? notesText : undefined,
          seriesBadge,
          subject: subjectName,
          lectureLabel,
          examTag,
          watermarkText,
          language,
          difficulty,
          conceptSlideCount: resolvedConceptCount,
          mcqSlideCount: resolvedMcqCount,
          generationMode,
          focusSubject,
          includeFlowcharts,
          includeTimeline,
          includeComparison,
          includeAnswerKey: generationMode !== 'theory_only' && includeAnswerKey,
          designVariantMode:
            designVariantMode === 'theme_default'
              ? selectedTheme.designVariant || 'classic_frame'
              : designVariantMode,
          elaborationLevel,
        },
        (progress) => {
          setGenerationProgress(progress);
          if (progress.partialDeck && progress.partialDeck.slides.length > 0) {
            setDeck(progress.partialDeck);
            if (!jumpedToStart) {
              jumpedToStart = true;
              setActiveSlideIdx(0);
              setStrokesBySlide({});
            }
          }
        },
        controller.signal
      );

      setDeck(generated);
      setShowHindiBilingual(!/^english$/i.test(language.trim()));
      showToast(
        'ok',
        generationMode === 'theory_only'
          ? `Generated ${generated.slides.length} deeply elaborated theory slides!`
          : `Generated ${generated.slides.length} slides (${generated.questions?.length || 0} PYQs)!`
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        showToast('err', err?.message || 'Failed to generate AI deck.');
      }
    } finally {
      setIsGeneratingDeck(false);
      setGenerationProgress(null);
      generationAbortRef.current = null;
    }
  };

  const handleRandomDesign = () => {
    const unique = createRandomUniqueTheme(aiStylePrompt, selectedTheme.designVariant);
    setCustomRandomTheme(unique);
    setSelectedTheme(unique);
    // Also rotate font pairing so Random Style transforms palette, architecture, and typography together
    const altFonts = LECTURE_FONT_STYLES.filter((f) => f.id !== 'theme_default' && f.id !== fontStyleId);
    const randomFont = altFonts[Math.floor(Math.random() * altFonts.length)];
    if (randomFont) setFontStyleId(randomFont.id);
    // Apply the newly generated architectural structure unless user is intentionally in auto_mix
    if (designVariantMode !== 'auto_mix' && unique.designVariant) {
      setDesignVariantMode('theme_default');
    }
    if (!aiStylePrompt.trim()) {
      setAiStylePrompt(`${unique.name} · ${unique.fontFamily}`);
    }
    showToast('ok', `Applied unique design: ${unique.name}`);
  };

  const handleDownloadPptx = async () => {
    setIsExportingPptx(true);
    setExportStatusLabel('Starting PPTX...');
    try {
      const fname = await exportDeckToPptx(deck, exportConfig, (done, total) => {
        setExportStatusLabel(`Slide ${done}/${total}`);
      });
      showToast('ok', `Downloaded ${fname}`);
    } catch (err: any) {
      showToast('err', err?.message || 'PPTX generation failed');
    } finally {
      setIsExportingPptx(false);
      setExportStatusLabel('');
    }
  };

  const handleDownloadPdf = async () => {
    const slides = deck.slides || [];
    if (slides.length === 0) return;
    setIsExportingPdf(true);
    const CHUNK_SIZE = 35;
    const totalParts = Math.ceil(slides.length / CHUNK_SIZE);

    try {
      for (let p = 0; p < totalParts; p++) {
        const start = p * CHUNK_SIZE;
        const slice = slides.slice(start, start + CHUNK_SIZE);
        setExportStatusLabel(
          totalParts > 1 ? `PDF Part ${p + 1}/${totalParts}...` : `Rendering ${slides.length} slides...`
        );
        setPdfExportSlice({
          slides: slice,
          startIndex: start,
          totalSlides: slides.length,
        });

        // Allow React + SVG backdrop nodes to flush into DOM before html2pdf snapshots
        await new Promise((r) => setTimeout(r, 150));
        if (!pdfExportContainerRef.current) continue;

        const partSuffix = totalParts > 1 ? `_Part_${p + 1}_of_${totalParts}` : '';
        await exportDeckElementToPdf(
          pdfExportContainerRef.current,
          deck.chapterTitle || 'lecture_slides',
          partSuffix
        );
      }
      showToast(
        'ok',
        totalParts > 1
          ? `Downloaded ${totalParts} PDF parts (${slides.length} slides total)!`
          : `Downloaded lecture PDF (${slides.length} slides)!`
      );
    } catch (err: any) {
      showToast('err', err?.message || 'PDF export failed');
    } finally {
      setPdfExportSlice(null);
      setIsExportingPdf(false);
      setExportStatusLabel('');
    }
  };

  const handleSaveMcqsToQuizLibrary = () => {
    if (!onSaveQuizToLibrary || !deck.questions || deck.questions.length === 0) return;
    const newQuiz: Quiz = {
      id: crypto.randomUUID(),
      title: `${deck.chapterTitle} (${deck.lectureLabel})`,
      questions: deck.questions,
      createdAt: Date.now(),
      isAiGenerated: true,
      originalPrompt: topicPrompt,
      language: deck.language,
      difficulty,
    };
    onSaveQuizToLibrary(newQuiz);
    showToast('ok', `Saved ${deck.questions.length} PYQ MCQs to Quiz Library!`);
  };

  const formatTimerClock = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="fixed inset-0 z-[2100] w-screen h-screen flex flex-col overflow-hidden animate-in fade-in duration-150">
      <div
        className={`w-full h-full flex flex-col overflow-hidden ${
          isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'
        }`}
      >
        {/* Top Studio Bar */}
        <div
          className={`px-4 sm:px-6 py-2.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-600 via-orange-600 to-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Presentation size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black tracking-tight truncate">
                AI Lecture PPT &amp; YouTube Smartboard Studio
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Theory Only or PYQs · GS &amp; English Layouts · Custom Fonts · Zero-Overflow Slides · Chalk &amp; Presenter Mode
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {statusNotice && (
              <span
                className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
                  statusNotice.type === 'ok'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                }`}
              >
                {statusNotice.text}
              </span>
            )}

            <button
              onClick={() => {
                setIsPresenterMode((p) => !p);
                if (!isPresenterMode) setClassTimerRunning(true);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 whitespace-nowrap border transition-colors cursor-pointer ${
                isPresenterMode
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-amber-600 text-white border-amber-600 hover:bg-amber-500'
              }`}
              title="Toggle Distraction-Free YouTube Smartboard View"
            >
              {isPresenterMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{isPresenterMode ? 'Exit Live Teach' : 'YouTube Live Mode'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Close Studio (Esc)"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Workspace Grid (Collapses Left Panel cleanly in YouTube Presenter Mode) */}
        <div
          className={`flex-1 grid min-h-0 overflow-hidden ${
            isPresenterMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
          }`}
        >
          {/* LEFT ZONE: Controls & Options (5 Cols when not presenting) */}
          {!isPresenterMode && (
            <div
              className={`lg:col-span-5 xl:col-span-4 border-r flex flex-col min-h-0 ${
                isDarkMode ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'
              }`}
            >
              {/* Left Sub-navigation */}
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-1.5 shrink-0 bg-slate-100/70 dark:bg-slate-950/60">
                {[
                  { id: 'content' as const, label: '1. Topic & AI', icon: <Sparkles size={13} /> },
                  { id: 'design' as const, label: '2. Themes & Fonts', icon: <Palette size={13} /> },
                  { id: 'branding' as const, label: '3. Header & PDF', icon: <Sliders size={13} /> },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setLeftSection(t.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                      leftSection === t.id
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {leftSection === 'content' && (
                  <>
                    {/* Source Input Tabs */}
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                      {[
                        { id: 'ai' as const, label: 'AI Topic' },
                        { id: 'pdf' as const, label: 'PDF / Notes' },
                        { id: 'library' as const, label: 'Saved Quiz' },
                      ].map((s) => (
                        <button
                          key={s.id}
                          onClick={() => setSourceTab(s.id)}
                          className={`py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                            sourceTab === s.id
                              ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs'
                              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>

                    {sourceTab !== 'library' && (
                      <div className="space-y-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                        {/* Generation Mode Segmented Control */}
                        <div>
                          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                            Class Content Mode (Theory / Questions)
                          </label>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                { id: 'theory_only', label: 'Theory Only' },
                                { id: 'theory_and_mcq', label: 'Theory + PYQs' },
                                { id: 'mcq_only', label: 'MCQs Only' },
                              ] as const
                            ).map((gm) => (
                              <button
                                key={gm.id}
                                onClick={() => setGenerationMode(gm.id)}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border whitespace-nowrap transition-all cursor-pointer ${
                                  generationMode === gm.id
                                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                                    : isDarkMode
                                      ? 'bg-slate-900 border-slate-800 text-slate-300'
                                      : 'bg-white border-slate-200 text-slate-700'
                                }`}
                              >
                                {gm.label}
                              </button>
                            ))}
                          </div>
                          {generationMode === 'theory_only' && (
                            <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                              Pure Teaching Mode: Generates deep concepts, tricks &amp; charts with 0 MCQs.
                            </p>
                          )}
                        </div>

                        {/* Subject Focus Mode (GS vs English) */}
                        <div>
                          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                            YouTube Teaching Track
                          </label>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                { id: 'gs', label: 'GS / GK' },
                                { id: 'english', label: 'English' },
                                { id: 'general', label: 'General' },
                              ] as const
                            ).map((fs) => (
                              <button
                                key={fs.id}
                                onClick={() => setFocusSubject(fs.id)}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border whitespace-nowrap transition-all cursor-pointer ${
                                  focusSubject === fs.id
                                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500'
                                    : isDarkMode
                                      ? 'bg-slate-900 border-slate-800 text-slate-300'
                                      : 'bg-white border-slate-200 text-slate-700'
                                }`}
                              >
                                {fs.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {sourceTab === 'ai' && (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                            Lecture Topic or Custom Prompt
                          </label>
                          <textarea
                            rows={3}
                            value={topicPrompt}
                            onChange={(e) => setTopicPrompt(e.target.value)}
                            placeholder="e.g. English Tenses with Error Rules & Vocab, or Indian Polity Fundamental Rights..."
                            className={`w-full p-3 rounded-xl border text-xs font-medium outline-none focus:ring-2 focus:ring-amber-500/30 resize-none ${
                              isDarkMode
                                ? 'bg-slate-950 border-slate-800 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-900'
                            }`}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold text-slate-400">
                            Quick GS &amp; English Presets:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {QUICK_AI_PRESETS.map((p) => (
                              <button
                                key={p.label}
                                onClick={() => {
                                  setTopicPrompt(p.topic);
                                  setSubjectName(p.subject);
                                  setLectureLabel(p.lecture);
                                  setExamTag(p.exam);
                                  setFocusSubject(p.focus);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                                  isDarkMode
                                    ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-amber-500'
                                    : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
                                }`}
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {sourceTab === 'pdf' && (
                      <div className="space-y-3">
                        <label
                          className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed cursor-pointer transition-colors ${
                            isDarkMode
                              ? 'border-slate-700 bg-slate-950 hover:border-amber-500'
                              : 'border-slate-300 bg-slate-50 hover:border-amber-500'
                          }`}
                        >
                          <input
                            type="file"
                            accept=".pdf"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handlePdfFileUpload(f);
                            }}
                          />
                          {isExtractingPdf ? (
                            <div className="flex items-center gap-2 text-xs font-bold text-amber-500">
                              <Loader2 size={16} className="animate-spin" />
                              <span>Reading PDF pages...</span>
                            </div>
                          ) : (
                            <>
                              <Upload size={20} className="text-amber-500 mb-1" />
                              <span className="text-xs font-bold">
                                {uploadedPdfName
                                  ? `Loaded: ${uploadedPdfName}`
                                  : 'Upload Reference PDF to Extract Notes'}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                Converts notes into theory, tricks &amp; optional PYQ slides
                              </span>
                            </>
                          )}
                        </label>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                            Or Paste Notes / Syllabus Text
                          </label>
                          <textarea
                            rows={4}
                            value={notesText}
                            onChange={(e) => setNotesText(e.target.value)}
                            placeholder="Paste lecture notes, grammar rules, or textbook paragraphs here..."
                            className={`w-full p-3 rounded-xl border text-xs font-medium outline-none focus:ring-2 focus:ring-amber-500/30 resize-none ${
                              isDarkMode
                                ? 'bg-slate-950 border-slate-800 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-900'
                            }`}
                          />
                        </div>
                      </div>
                    )}

                    {sourceTab === 'library' && (
                      <div className="space-y-3">
                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          Select Saved Quiz from Library ({library.length})
                        </label>
                        {library.length === 0 ? (
                          <div className="p-4 rounded-xl border border-dashed text-xs text-slate-400 text-center">
                            No quizzes in library yet. Generate one using AI Topic or upload a PDF!
                          </div>
                        ) : (
                          <select
                            value={selectedQuizId}
                            onChange={(e) => setSelectedQuizId(e.target.value)}
                            className={`w-full p-3 rounded-xl border text-xs font-bold outline-none ${
                              isDarkMode
                                ? 'bg-slate-950 border-slate-800 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-900'
                            }`}
                          >
                            {library.map((q) => (
                              <option key={q.id} value={q.id}>
                                {q.title} ({q.questions?.length || 0} MCQs)
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    {/* Cover Labels & Exam Metadata */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1">
                          Batch / Series Badge
                        </label>
                        <input
                          type="text"
                          value={seriesBadge}
                          onChange={(e) => setSeriesBadge(e.target.value)}
                          className={`w-full px-3 py-2 rounded-lg border text-xs font-bold ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1">
                          Subject Header
                        </label>
                        <input
                          type="text"
                          value={subjectName}
                          onChange={(e) => setSubjectName(e.target.value)}
                          className={`w-full px-3 py-2 rounded-lg border text-xs font-bold ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1">
                          Lecture Label
                        </label>
                        <input
                          type="text"
                          value={lectureLabel}
                          onChange={(e) => setLectureLabel(e.target.value)}
                          className={`w-full px-3 py-2 rounded-lg border text-xs font-bold ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-1">
                          Target Exam Tag
                        </label>
                        <input
                          type="text"
                          value={examTag}
                          onChange={(e) => setExamTag(e.target.value)}
                          className={`w-full px-3 py-2 rounded-lg border text-xs font-bold ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                        />
                      </div>
                    </div>

                    {sourceTab !== 'library' && (
                      <>
                        {/* Language & Difficulty */}
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 mb-1">
                              Deck Language
                            </label>
                            <select
                              value={language}
                              onChange={(e) => setLanguage(e.target.value)}
                              className={`w-full px-3 py-2 rounded-lg border text-xs font-bold ${
                                isDarkMode
                                  ? 'bg-slate-950 border-slate-800 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-900'
                              }`}
                            >
                              <option value="Bilingual (English + Hindi)">Bilingual (EN + HI)</option>
                              <option value="English">English Only</option>
                              <option value="Hindi">Hindi Only (हिन्दी)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 mb-1">
                              Difficulty Level
                            </label>
                            <select
                              value={difficulty}
                              onChange={(e) => setDifficulty(e.target.value as any)}
                              className={`w-full px-3 py-2 rounded-lg border text-xs font-bold ${
                                isDarkMode
                                  ? 'bg-slate-950 border-slate-800 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-900'
                              }`}
                            >
                              <option value="easy">Easy / Foundation</option>
                              <option value="medium">Medium / SSC &amp; PCS</option>
                              <option value="hard">Hard / UPSC Level</option>
                            </select>
                          </div>
                        </div>

                        {/* Mega-Deck Scale Presets & Sliders (1 to 500 Slides!) */}
                        <div className="p-3 rounded-xl bg-slate-100/70 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                              Slide Count Scale (Up to 500 Slides)
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {[12, 50, 100, 250, 500].map((totalPreset) => {
                                const cTarget =
                                  generationMode === 'theory_only'
                                    ? Math.max(1, totalPreset - 2)
                                    : generationMode === 'mcq_only'
                                      ? 2
                                      : Math.max(1, Math.round((totalPreset - 2) * 0.55));
                                const mTarget =
                                  generationMode === 'theory_only'
                                    ? 0
                                    : Math.max(0, totalPreset - 2 - cTarget);
                                return (
                                  <button
                                    key={totalPreset}
                                    type="button"
                                    onClick={() => {
                                      setConceptSlideCount(cTarget);
                                      setMcqSlideCount(mTarget);
                                    }}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-black border cursor-pointer transition-colors ${
                                      conceptSlideCount + (generationMode === 'theory_only' ? 0 : mcqSlideCount) ===
                                      cTarget + mTarget
                                        ? 'bg-amber-600 text-white border-amber-600'
                                        : isDarkMode
                                          ? 'bg-slate-900 border-slate-700 text-slate-300 hover:border-amber-500'
                                          : 'bg-white border-slate-200 text-slate-700 hover:border-amber-500'
                                    }`}
                                  >
                                    {totalPreset}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <div className="flex items-center justify-between text-[11px] font-bold mb-1 gap-1">
                                <span className="truncate">Theory Slides</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={500}
                                  disabled={generationMode === 'mcq_only'}
                                  value={generationMode === 'mcq_only' ? 2 : conceptSlideCount}
                                  onChange={(e) => {
                                    const val = Math.max(1, Math.min(500, Number(e.target.value) || 1));
                                    setConceptSlideCount(val);
                                    if (val + mcqSlideCount > 500) {
                                      setMcqSlideCount(Math.max(0, 500 - val));
                                    }
                                  }}
                                  className={`w-16 px-1.5 py-0.5 rounded border text-right font-mono tabular-nums text-[11px] font-black ${
                                    isDarkMode
                                      ? 'bg-slate-900 border-slate-700 text-amber-400'
                                      : 'bg-white border-slate-300 text-amber-700'
                                  }`}
                                />
                              </div>
                              <input
                                type="range"
                                min={1}
                                max={500}
                                disabled={generationMode === 'mcq_only'}
                                value={conceptSlideCount}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setConceptSlideCount(val);
                                  if (val + mcqSlideCount > 500) {
                                    setMcqSlideCount(Math.max(0, 500 - val));
                                  }
                                }}
                                className="w-full accent-amber-600 disabled:opacity-40"
                              />
                            </div>
                            <div>
                              <div className="flex items-center justify-between text-[11px] font-bold mb-1 gap-1">
                                <span className="truncate">PYQ MCQs</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={500}
                                  disabled={generationMode === 'theory_only'}
                                  value={generationMode === 'theory_only' ? 0 : mcqSlideCount}
                                  onChange={(e) => {
                                    const maxAllowed = Math.max(0, 500 - (generationMode === 'mcq_only' ? 2 : conceptSlideCount));
                                    const val = Math.max(0, Math.min(maxAllowed, Number(e.target.value) || 0));
                                    setMcqSlideCount(val);
                                  }}
                                  className={`w-16 px-1.5 py-0.5 rounded border text-right font-mono tabular-nums text-[11px] font-black ${
                                    isDarkMode
                                      ? 'bg-slate-900 border-slate-700 text-amber-400'
                                      : 'bg-white border-slate-300 text-amber-700'
                                  }`}
                                />
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={Math.max(0, 500 - (generationMode === 'mcq_only' ? 2 : conceptSlideCount))}
                                disabled={generationMode === 'theory_only'}
                                value={generationMode === 'theory_only' ? 0 : mcqSlideCount}
                                onChange={(e) => setMcqSlideCount(Number(e.target.value))}
                                className="w-full accent-amber-600 disabled:opacity-40"
                              />
                            </div>
                          </div>

                          {/* Elaboration Depth Selector */}
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] font-bold text-slate-500">
                              Teaching Depth:
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setElaborationLevel('deep')}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                  elaborationLevel === 'deep'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : isDarkMode
                                      ? 'bg-slate-900 border-slate-700 text-slate-400'
                                      : 'bg-white border-slate-200 text-slate-600'
                                }`}
                              >
                                Deep Elaboration (Why + Analogy)
                              </button>
                              <button
                                type="button"
                                onClick={() => setElaborationLevel('standard')}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                  elaborationLevel === 'standard'
                                    ? 'bg-amber-600 text-white border-amber-600'
                                    : isDarkMode
                                      ? 'bg-slate-900 border-slate-700 text-slate-400'
                                      : 'bg-white border-slate-200 text-slate-600'
                                }`}
                              >
                                Crisp Notes
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Slide Structure Checkboxes */}
                        <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={includeFlowcharts}
                              onChange={(e) => setIncludeFlowcharts(e.target.checked)}
                              className="accent-amber-600"
                            />
                            <span>Flowchart &amp; Mindmaps</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={includeTimeline}
                              onChange={(e) => setIncludeTimeline(e.target.checked)}
                              className="accent-amber-600"
                            />
                            <span>Timeline &amp; Cause Chain</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={includeComparison}
                              onChange={(e) => setIncludeComparison(e.target.checked)}
                              className="accent-amber-600"
                            />
                            <span>Stats &amp; Comparisons</span>
                          </label>
                          <label
                            className={`flex items-center gap-2 ${
                              generationMode === 'theory_only'
                                ? 'opacity-40 cursor-not-allowed'
                                : 'cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              disabled={generationMode === 'theory_only'}
                              checked={generationMode !== 'theory_only' && includeAnswerKey}
                              onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                              className="accent-amber-600"
                            />
                            <span>Answer Key Grid</span>
                          </label>
                        </div>
                      </>
                    )}

                    {/* Live Batched Generation Streaming Progress */}
                    {isGeneratingDeck && generationProgress && (
                      <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-black">
                          <span className="text-amber-600 dark:text-amber-400">
                            {generationProgress.statusText}
                          </span>
                          <span className="font-mono tabular-nums">
                            {Math.min(
                              100,
                              Math.round(
                                (generationProgress.completedSlides /
                                  Math.max(1, generationProgress.targetSlides)) *
                                  100
                              )
                            )}
                            %
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-300"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (generationProgress.completedSlides /
                                    Math.max(1, generationProgress.targetSlides)) *
                                    100
                                )
                              )}%`,
                            }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleStopGeneration}
                          className="w-full py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <StopCircle size={13} />
                          <span>
                            Stop &amp; Keep {generationProgress.completedSlides} Generated Slides
                          </span>
                        </button>
                      </div>
                    )}

                    <button
                      onClick={handleGenerateAiDeck}
                      disabled={isGeneratingDeck}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-black text-xs uppercase tracking-wider shadow-md flex items-center justify-center gap-2 disabled:opacity-50 transition-all cursor-pointer"
                    >
                      {isGeneratingDeck ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>
                            {generationProgress
                              ? `Batch ${generationProgress.currentBatch}/${generationProgress.totalBatches} Streaming...`
                              : 'Generating Lecture Deck...'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Wand2 size={16} />
                          <span>
                            {sourceTab === 'library'
                              ? 'Load Quiz Into Lecture Deck'
                              : generationMode === 'theory_only'
                                ? `Generate ${conceptSlideCount} Deep Theory Slides`
                                : `Generate ${
                                    (generationMode === 'mcq_only' ? 2 : conceptSlideCount) +
                                    mcqSlideCount
                                  }+ AI Slides`}
                          </span>
                        </>
                      )}
                    </button>
                  </>
                )}

                {leftSection === 'design' && (
                  <>
                    {/* Architectural Slide Design Structure Picker */}
                    <div className="space-y-2">
                      <label className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                        <LayoutTemplate size={13} className="text-amber-500" />
                        <span>Slide Architectural Design Structure</span>
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDesignVariantMode('auto_mix')}
                          className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                            designVariantMode === 'auto_mix'
                              ? 'border-amber-500 bg-amber-500/15 ring-1 ring-amber-500/40'
                              : isDarkMode
                                ? 'border-slate-800 bg-slate-950 hover:border-slate-700'
                                : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-[11px] font-black flex items-center justify-between">
                            <span>Auto-Mix Unique</span>
                            {designVariantMode === 'auto_mix' && (
                              <CheckCircle2 size={12} className="text-amber-500 shrink-0" />
                            )}
                          </div>
                          <div className="text-[9.5px] opacity-75">
                            Varied layouts slide-by-slide
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDesignVariantMode('theme_default')}
                          className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                            designVariantMode === 'theme_default'
                              ? 'border-amber-500 bg-amber-500/15 ring-1 ring-amber-500/40'
                              : isDarkMode
                                ? 'border-slate-800 bg-slate-950 hover:border-slate-700'
                                : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-[11px] font-black flex items-center justify-between">
                            <span>Theme Default</span>
                            {designVariantMode === 'theme_default' && (
                              <CheckCircle2 size={12} className="text-amber-500 shrink-0" />
                            )}
                          </div>
                          <div className="text-[9.5px] opacity-75">
                            Uses template’s architecture
                          </div>
                        </button>

                        {DESIGN_VARIANT_OPTIONS.map((dv) => {
                          const active = designVariantMode === dv.id;
                          return (
                            <button
                              key={dv.id}
                              type="button"
                              onClick={() => setDesignVariantMode(dv.id)}
                              className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                                active
                                  ? 'border-amber-500 bg-amber-500/15 ring-1 ring-amber-500/40'
                                  : isDarkMode
                                    ? 'border-slate-800 bg-slate-950 hover:border-slate-700'
                                    : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                              }`}
                            >
                              <div className="text-[11px] font-black flex items-center justify-between gap-1">
                                <span className="truncate">{dv.name}</span>
                                {active && <CheckCircle2 size={12} className="text-amber-500 shrink-0" />}
                              </div>
                              <div className="text-[9.5px] opacity-75 line-clamp-1">
                                {dv.description}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Typography / Font Style Picker */}
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400">
                        Slide Font Style Pairing (Web, PDF &amp; PPTX)
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {LECTURE_FONT_STYLES.map((fs) => {
                          const active = fontStyleId === fs.id;
                          return (
                            <button
                              key={fs.id}
                              onClick={() => setFontStyleId(fs.id)}
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                active
                                  ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/40'
                                  : isDarkMode
                                    ? 'border-slate-800 bg-slate-950 hover:border-slate-700'
                                    : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className="text-xs font-black truncate"
                                  style={{ fontFamily: fs.cssDisplayFont }}
                                >
                                  {fs.name}
                                </span>
                                {active && (
                                  <CheckCircle2 size={13} className="text-amber-500 shrink-0" />
                                )}
                              </div>
                              <p
                                className="text-[10px] opacity-75 mt-0.5 line-clamp-2"
                                style={{ fontFamily: fs.cssBodyFont }}
                              >
                                Aa Bb · पाषाण काल · Grammar
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Random Unique Theme + Custom AI Prompt */}
                    <div className="p-3.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-black text-amber-600 dark:text-amber-400">
                            Random Unique Design Engine
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            Generate a fresh palette + font style on click
                          </div>
                        </div>
                        <button
                          onClick={handleRandomDesign}
                          className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                        >
                          <Sparkles size={13} /> Random Style
                        </button>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">
                          Custom Style / Mood Prompt (Optional)
                        </label>
                        <input
                          type="text"
                          value={aiStylePrompt}
                          onChange={(e) => setAiStylePrompt(e.target.value)}
                          placeholder="e.g. Ancient history parchment, royal navy gold, dark smartboard..."
                          className={`w-full px-3 py-2 rounded-lg border text-xs font-medium ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-white border-slate-200 text-slate-900'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Animation / Slide Transition Selector */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400">
                        Slide Animation &amp; Transition Effect
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'push', label: 'Slide Push' },
                            { id: 'fade', label: 'Smooth Fade' },
                            { id: 'zoom', label: 'Zoom Pop' },
                            { id: 'wipe', label: 'Clean Wipe' },
                            { id: 'cover', label: 'Rise Cover' },
                            { id: 'random', label: 'Random Mix' },
                          ] as const
                        ).map((tr) => (
                          <button
                            key={tr.id}
                            onClick={() => setTransitionStyle(tr.id)}
                            className={`py-2 px-2 rounded-lg text-[11px] font-bold border whitespace-nowrap transition-all cursor-pointer ${
                              transitionStyle === tr.id
                                ? 'bg-amber-600 text-white border-amber-600'
                                : isDarkMode
                                  ? 'bg-slate-950 border-slate-800 text-slate-300'
                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            {tr.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Theme Gallery (11 Curated Themes + Random) */}
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-500 dark:text-slate-400">
                        11 Educational &amp; Smartboard Templates
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {customRandomTheme && (
                          <button
                            onClick={() => setSelectedTheme(customRandomTheme)}
                            className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                              selectedTheme.id === customRandomTheme.id
                                ? 'border-amber-500 ring-2 ring-amber-500/25'
                                : 'border-slate-300/40'
                            }`}
                            style={{
                              backgroundColor: `#${customRandomTheme.bgHex}`,
                              color: `#${customRandomTheme.textHex}`,
                            }}
                          >
                            <div className="flex items-center justify-between text-xs font-black">
                              <span className="truncate">{customRandomTheme.name}</span>
                              {selectedTheme.id === customRandomTheme.id && (
                                <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                              )}
                            </div>
                            <p className="text-[10px] opacity-80 mt-0.5 line-clamp-2">
                              {customRandomTheme.description}
                            </p>
                          </button>
                        )}

                        {LECTURE_THEMES.map((t) => (
                          <button
                            key={t.id}
                            onClick={() => setSelectedTheme(t)}
                            className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                              selectedTheme.id === t.id
                                ? 'border-amber-500 ring-2 ring-amber-500/25'
                                : 'border-slate-300/40 hover:border-slate-400'
                            }`}
                            style={{
                              backgroundColor: `#${t.bgHex}`,
                              color: `#${t.textHex}`,
                            }}
                          >
                            <div className="flex items-center justify-between gap-1 text-xs font-black">
                              <span className="truncate">{t.name}</span>
                              {selectedTheme.id === t.id && (
                                <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                              )}
                            </div>
                            <p className="text-[10px] opacity-80 mt-0.5 line-clamp-2">
                              {t.description}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {leftSection === 'branding' && (
                  <div className="space-y-4">
                    {/* Language & Answer Visibility */}
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                      <div className="text-xs font-black flex items-center gap-1.5">
                        <Languages size={14} className="text-amber-500" /> Slide Content Options
                      </div>
                      <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                        <span>Show Bilingual Hindi Translations</span>
                        <input
                          type="checkbox"
                          checked={showHindiBilingual}
                          onChange={(e) => setShowHindiBilingual(e.target.checked)}
                          className="accent-amber-600 w-4 h-4"
                        />
                      </label>
                      <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                        <span>Show Highlighted Answer on MCQ Slides</span>
                        <input
                          type="checkbox"
                          checked={showAnswerOnQuestionSlide}
                          onChange={(e) => setShowAnswerOnQuestionSlide(e.target.checked)}
                          className="accent-amber-600 w-4 h-4"
                        />
                      </label>
                      <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                        <span>Show Explanations on MCQ Slides</span>
                        <input
                          type="checkbox"
                          checked={showExplanations}
                          onChange={(e) => setShowExplanations(e.target.checked)}
                          className="accent-amber-600 w-4 h-4"
                        />
                      </label>
                    </div>

                    {/* PYQ Top Banner */}
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <label className="flex items-center justify-between text-xs font-black cursor-pointer">
                        <span>PYQ Top Banner Bar</span>
                        <input
                          type="checkbox"
                          checked={includePyqBanner}
                          onChange={(e) => setIncludePyqBanner(e.target.checked)}
                          className="accent-amber-600 w-4 h-4"
                        />
                      </label>
                      {includePyqBanner && (
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={pyqBannerPrefix}
                            onChange={(e) => setPyqBannerPrefix(e.target.value)}
                            placeholder="All"
                            className={`px-2.5 py-1.5 rounded-lg border text-xs ${
                              isDarkMode
                                ? 'bg-slate-950 border-slate-800 text-white'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                          <input
                            type="text"
                            value={pyqBannerSuffix}
                            onChange={(e) => setPyqBannerSuffix(e.target.value)}
                            placeholder="Questions Asked in Previous Year Exams"
                            className={`col-span-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                              isDarkMode
                                ? 'bg-slate-950 border-slate-800 text-white'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          />
                        </div>
                      )}
                    </div>

                    {/* Optional Edge-to-Edge Header */}
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <label className="flex items-center justify-between text-xs font-black cursor-pointer">
                        <span>Optional Top Header Bar (Start to End)</span>
                        <input
                          type="checkbox"
                          checked={includeHeader}
                          onChange={(e) => setIncludeHeader(e.target.checked)}
                          className="accent-amber-600 w-4 h-4"
                        />
                      </label>
                      <input
                        type="text"
                        value={headerText}
                        disabled={!includeHeader}
                        onChange={(e) => setHeaderText(e.target.value)}
                        className={`w-full px-3 py-2 rounded-lg border text-xs disabled:opacity-40 ${
                          isDarkMode
                            ? 'bg-slate-950 border-slate-800 text-white'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      />
                    </div>

                    {/* Optional Edge-to-Edge 3-Column Footer Bar */}
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <label className="flex items-center justify-between text-xs font-black cursor-pointer">
                        <span>Optional Bottom Footer Strip (3-Column)</span>
                        <input
                          type="checkbox"
                          checked={includeFooter}
                          onChange={(e) => setIncludeFooter(e.target.checked)}
                          className="accent-amber-600 w-4 h-4"
                        />
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        <input
                          type="text"
                          value={footerLeft}
                          disabled={!includeFooter}
                          onChange={(e) => setFooterLeft(e.target.value)}
                          placeholder="Left (Tag)"
                          className={`px-2 py-1.5 rounded-lg border text-[11px] disabled:opacity-40 ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                        <input
                          type="text"
                          value={footerCenter}
                          disabled={!includeFooter}
                          onChange={(e) => setFooterCenter(e.target.value)}
                          placeholder="Channel Brand"
                          className={`px-2 py-1.5 rounded-lg border text-[11px] disabled:opacity-40 ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                        <input
                          type="text"
                          value={footerRight}
                          disabled={!includeFooter}
                          onChange={(e) => setFooterRight(e.target.value)}
                          placeholder="Subscribe CTA"
                          className={`px-2 py-1.5 rounded-lg border text-[11px] disabled:opacity-40 ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-800 text-white'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Center Watermark */}
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <label className="flex items-center justify-between text-xs font-black cursor-pointer">
                        <span>Center Slide Watermark</span>
                        <input
                          type="checkbox"
                          checked={includeWatermark}
                          onChange={(e) => setIncludeWatermark(e.target.checked)}
                          className="accent-amber-600 w-4 h-4"
                        />
                      </label>
                      <input
                        type="text"
                        value={watermarkText}
                        disabled={!includeWatermark}
                        onChange={(e) => setWatermarkText(e.target.value)}
                        placeholder="Watermark text..."
                        className={`w-full px-3 py-2 rounded-lg border text-xs disabled:opacity-40 ${
                          isDarkMode
                            ? 'bg-slate-950 border-slate-800 text-white'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      />
                      {includeWatermark && (
                        <div>
                          <div className="flex justify-between text-[10px] font-bold text-slate-400">
                            <span>Watermark Opacity</span>
                            <span className="font-mono tabular-nums">{watermarkOpacity}%</span>
                          </div>
                          <input
                            type="range"
                            min={4}
                            max={24}
                            value={watermarkOpacity}
                            onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                            className="w-full accent-amber-600"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* RIGHT ZONE: Live Interactive Slide Stage, Whiteboard Chalk, Presenter Tools & Downloads */}
          <div
            className={`${
              isPresenterMode ? 'col-span-1 max-w-6xl mx-auto w-full' : 'lg:col-span-7 xl:col-span-8'
            } flex flex-col min-h-0 p-3 sm:p-5 space-y-2.5 overflow-y-auto`}
          >
            {/* Stage Controls & YouTube Teaching Dock */}
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Eye size={15} className="text-amber-500" />
                <span>
                  Slide {activeSlideIdx + 1} of {deck.slides.length}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500 dark:text-slate-400 capitalize">
                  {activeSlide?.layout.replace(/_/g, ' ')}
                </span>
                {classTimerRunning && (
                  <>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono tabular-nums text-rose-500 font-black">
                      LIVE {formatTimerClock(classSeconds)}
                    </span>
                  </>
                )}
              </div>

              {/* Annotation, Design, Teleprompter, Timer & Navigation Toolbar */}
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Per-Slide Architectural Design Switcher */}
                {activeSlide && (
                  <select
                    value={activeSlide.designVariant || ''}
                    onChange={(e) => {
                      const val = e.target.value as SlideDesignVariant | '';
                      updateActiveSlideField((sl) => ({
                        ...sl,
                        designVariant: val || undefined,
                      }));
                    }}
                    title="Change design structure for this slide"
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border outline-none cursor-pointer ${
                      isDarkMode
                        ? 'bg-slate-900 border-slate-800 text-amber-300'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <option value="">Design: {activeSlideVariant.replace('_', ' ')}</option>
                    {DESIGN_VARIANT_OPTIONS.map((dv) => (
                      <option key={dv.id} value={dv.id}>
                        Slide: {dv.name}
                      </option>
                    ))}
                  </select>
                )}

                {/* Teacher Teleprompter + Read Aloud Audio */}
                <button
                  onClick={() => setShowTeleprompter((v) => !v)}
                  title="Toggle Teacher Teleprompter Script"
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 border whitespace-nowrap cursor-pointer ${
                    showTeleprompter
                      ? 'bg-amber-600 text-white border-amber-600'
                      : isDarkMode
                        ? 'bg-slate-900 border-slate-800 text-slate-300'
                        : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <Mic size={13} />
                  <span className="hidden sm:inline">Script</span>
                </button>
                <button
                  onClick={handleToggleSpeech}
                  title="Read Active Slide Aloud (TTS)"
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 border whitespace-nowrap cursor-pointer ${
                    isSpeaking
                      ? 'bg-rose-600 text-white border-rose-600'
                      : isDarkMode
                        ? 'bg-slate-900 border-slate-800 text-slate-300'
                        : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  {isSpeaking ? <Square size={12} /> : <Volume2 size={13} />}
                  <span className="hidden sm:inline">{isSpeaking ? 'Stop' : 'Speak'}</span>
                </button>

                {/* Pen / Chalk Drawing Tools */}
                <div
                  className={`flex items-center gap-1 p-1 rounded-xl border ${
                    isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <button
                    onClick={() => setDrawTool('off')}
                    title="Pointer Mode"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      drawTool === 'off'
                        ? 'bg-slate-800 text-white dark:bg-amber-600'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <MousePointer2 size={13} />
                  </button>
                  <button
                    onClick={() => setDrawTool('pen')}
                    title="Smartboard Pen"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      drawTool === 'pen'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <PenTool size={13} />
                  </button>
                  <button
                    onClick={() => setDrawTool('highlighter')}
                    title="Highlighter Marker"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      drawTool === 'highlighter'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Highlighter size={13} />
                  </button>
                  <button
                    onClick={() => setDrawTool('eraser')}
                    title="Eraser"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      drawTool === 'eraser'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Eraser size={13} />
                  </button>
                  <button
                    onClick={() => {
                      setDrawTool((d) => (d === 'laser' ? 'off' : 'laser'));
                      setLaserPos(null);
                    }}
                    title="Live Red Laser Pointer"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      drawTool === 'laser'
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-500 hover:text-rose-500'
                    }`}
                  >
                    <Radio size={13} />
                  </button>

                  {drawTool !== 'off' && drawTool !== 'laser' && (
                    <div className="flex items-center gap-1 pl-1 border-l border-slate-200 dark:border-slate-700">
                      {PEN_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          onClick={() => setPenColor(c.hex)}
                          title={c.label}
                          className={`w-4 h-4 rounded-full border cursor-pointer ${
                            penColor === c.hex
                              ? 'ring-2 ring-amber-500 scale-110'
                              : 'border-slate-400/50'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  )}

                  {(strokesBySlide[activeSlideIdx]?.length || 0) > 0 && (
                    <>
                      <button
                        onClick={handleUndoStroke}
                        title="Undo Last Stroke"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-amber-500 cursor-pointer"
                      >
                        <Undo2 size={13} />
                      </button>
                      <button
                        onClick={handleClearSlideBoard}
                        title="Clear Slide Ink"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>

                {/* Live Poll Reveal Toggle (for PYQ MCQ Slides) */}
                {isActivePyqSlide && (
                  <button
                    onClick={() => {
                      if (!isPresenterMode) setIsPresenterMode(true);
                      setLiveAnswerRevealed((v) => !v);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border whitespace-nowrap cursor-pointer ${
                      (isPresenterMode ? liveAnswerRevealed : showAnswerOnQuestionSlide)
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-800 text-amber-300 border-slate-700'
                    }`}
                    title="Spacebar toggles Reveal/Hide Answer in YouTube Live Mode"
                  >
                    {(isPresenterMode ? liveAnswerRevealed : showAnswerOnQuestionSlide) ? (
                      <Eye size={13} />
                    ) : (
                      <EyeOff size={13} />
                    )}
                    <span>
                      {(isPresenterMode ? liveAnswerRevealed : showAnswerOnQuestionSlide)
                        ? 'Answer Shown'
                        : 'Reveal Ans (Space)'}
                    </span>
                  </button>
                )}

                {/* Quick 30s Student Poll Countdown */}
                <button
                  onClick={() =>
                    setPollRemainingSec((cur) => (cur && cur > 0 ? null : 30))
                  }
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 border whitespace-nowrap cursor-pointer ${
                    pollRemainingSec !== null && pollRemainingSec > 0
                      ? 'bg-rose-600 text-white border-rose-600'
                      : isDarkMode
                        ? 'bg-slate-900 border-slate-800 text-slate-300'
                        : 'bg-white border-slate-200 text-slate-700'
                  }`}
                  title="30-Second Student Poll Timer"
                >
                  <Timer size={13} />
                  <span className="font-mono tabular-nums">
                    {pollRemainingSec !== null ? `${pollRemainingSec}s` : '30s Poll'}
                  </span>
                </button>

                {/* Autoplay & Prev/Next */}
                <button
                  onClick={() => setIsAutoPlaying((p) => !p)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 border whitespace-nowrap transition-colors cursor-pointer ${
                    isAutoPlaying
                      ? 'bg-amber-600 text-white border-amber-600'
                      : isDarkMode
                        ? 'bg-slate-900 border-slate-800 text-slate-200'
                        : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  {isAutoPlaying ? <Pause size={13} /> : <Play size={13} />}
                  <span>{isAutoPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  onClick={() => {
                    setIsAutoPlaying(false);
                    setActiveSlideIdx((i) => Math.max(0, i - 1));
                  }}
                  disabled={activeSlideIdx === 0}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  onClick={() => {
                    setIsAutoPlaying(false);
                    setActiveSlideIdx((i) => Math.min(deck.slides.length - 1, i + 1));
                  }}
                  disabled={activeSlideIdx >= deck.slides.length - 1}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            {/* Interactive Animated 16:9 Stage with Transparent Chalk/Laser Overlay */}
            <div
              ref={stageWrapperRef}
              className="relative w-full mx-auto"
              onMouseLeave={() => drawTool === 'laser' && setLaserPos(null)}
            >
              <AnimatedLectureSlidePreview
                deck={deck}
                slideIndex={activeSlideIdx}
                config={exportConfig}
                revealMcqAnswerOverride={effectiveRevealOverride}
              />

              {/* HTML5 Smartboard Annotation Canvas */}
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                className={`absolute inset-0 w-full h-full z-20 rounded-xl touch-none ${
                  drawTool === 'off'
                    ? 'pointer-events-none'
                    : drawTool === 'laser'
                      ? 'cursor-none'
                      : 'cursor-crosshair'
                }`}
              />

              {/* Red Laser Dot */}
              {drawTool === 'laser' && laserPos && (
                <div
                  className="pointer-events-none absolute z-30 w-4 h-4 -ml-2 -mt-2 rounded-full bg-rose-500 shadow-[0_0_16px_5px_rgba(244,63,94,0.85)] border-2 border-white"
                  style={{
                    left: `${laserPos.x * 100}%`,
                    top: `${laserPos.y * 100}%`,
                  }}
                />
              )}
            </div>

            {/* Teacher Teleprompter / Speaker Script Bar */}
            {showTeleprompter && activeSlide && (
              <div
                className={`px-3.5 py-2 rounded-xl border text-xs flex items-start justify-between gap-3 shrink-0 ${
                  isDarkMode
                    ? 'bg-slate-900 border-amber-500/40 text-slate-200'
                    : 'bg-amber-50/90 border-amber-300 text-slate-800'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-0.5">
                    Teacher Teleprompter · How to Explain Slide {activeSlideIdx + 1}
                  </div>
                  <p className="font-medium leading-snug">{getSpeakableText(activeSlide)}</p>
                </div>
                <button
                  onClick={handleToggleSpeech}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {isSpeaking ? <Square size={11} /> : <Volume2 size={12} />}
                  <span>{isSpeaking ? 'Stop Audio' : 'Read Aloud'}</span>
                </button>
              </div>
            )}

            {/* Scalable 500-Slide Navigator (Section Filter + Jump + Windowed Paginator) */}
            {(() => {
              const indexed = deck.slides
                .map((s, idx) => ({ s, idx }))
                .filter(({ s }) => {
                  if (slideFilter === 'mcq') return s.layout === 'pyq_mcq';
                  if (slideFilter === 'theory')
                    return s.layout !== 'pyq_mcq' && s.layout !== 'answer_key';
                  return true;
                });

              const WINDOW = 20;
              const activePos = indexed.findIndex((item) => item.idx === activeSlideIdx);
              const centerPos = activePos >= 0 ? activePos : 0;
              const startWin = Math.max(0, centerPos - Math.floor(WINDOW / 2));
              const endWin = Math.min(indexed.length, startWin + WINDOW);
              const visibleItems = indexed.slice(Math.max(0, endWin - WINDOW), endWin);

              return (
                <div className="space-y-1.5 shrink-0">
                  {deck.slides.length > 10 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { id: 'all', label: `All (${deck.slides.length})` },
                            {
                              id: 'theory',
                              label: `Theory (${deck.slides.filter((x) => x.layout !== 'pyq_mcq' && x.layout !== 'answer_key').length})`,
                            },
                            {
                              id: 'mcq',
                              label: `MCQs (${deck.slides.filter((x) => x.layout === 'pyq_mcq').length})`,
                            },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setSlideFilter(f.id)}
                            className={`px-2 py-0.5 rounded-md font-bold border cursor-pointer ${
                              slideFilter === f.id
                                ? 'bg-amber-600 text-white border-amber-600'
                                : isDarkMode
                                  ? 'bg-slate-900 border-slate-800 text-slate-400'
                                  : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const targetNum = parseInt(jumpSlideInput, 10);
                          if (!isNaN(targetNum)) {
                            const clamped = Math.max(0, Math.min(deck.slides.length - 1, targetNum - 1));
                            setIsAutoPlaying(false);
                            setActiveSlideIdx(clamped);
                            setJumpSlideInput('');
                          }
                        }}
                        className="flex items-center gap-1"
                      >
                        <button
                          type="button"
                          onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 10))}
                          disabled={activeSlideIdx === 0}
                          className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          -10
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveSlideIdx((i) => Math.min(deck.slides.length - 1, i + 10))
                          }
                          disabled={activeSlideIdx >= deck.slides.length - 1}
                          className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          +10
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={deck.slides.length}
                          value={jumpSlideInput}
                          onChange={(e) => setJumpSlideInput(e.target.value)}
                          placeholder={`Go #1-${deck.slides.length}`}
                          className={`w-24 px-2 py-0.5 rounded border text-[11px] font-mono ${
                            isDarkMode
                              ? 'bg-slate-900 border-slate-700 text-white'
                              : 'bg-white border-slate-300 text-slate-900'
                          }`}
                        />
                        <button
                          type="submit"
                          className="px-2 py-0.5 rounded bg-slate-800 dark:bg-amber-600 text-white font-bold cursor-pointer"
                        >
                          Go
                        </button>
                      </form>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {startWin > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveSlideIdx(indexed[0]?.idx ?? 0)}
                        className="px-2 py-1.5 rounded-lg text-[10px] font-bold border border-slate-300 dark:border-slate-700 shrink-0 cursor-pointer"
                      >
                        #1...
                      </button>
                    )}
                    {visibleItems.map(({ s, idx }) => (
                      <button
                        key={s.id || idx}
                        onClick={() => {
                          setIsAutoPlaying(false);
                          setActiveSlideIdx(idx);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                          activeSlideIdx === idx
                            ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                            : isDarkMode
                              ? 'bg-slate-900 border-slate-800 text-slate-300 hover:border-amber-500'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-amber-500'
                        }`}
                      >
                        {idx + 1}.{' '}
                        {s.layout === 'cover'
                          ? 'Cover'
                          : s.layout === 'pyq_mcq'
                            ? `PYQ #${s.mcq?.qNumber || idx}`
                            : s.layout === 'answer_key'
                              ? 'Answer Key'
                              : s.layout === 'thank_you'
                                ? 'Thank You'
                                : s.title.slice(0, 18)}
                      </button>
                    ))}
                    {endWin < indexed.length && (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveSlideIdx(indexed[indexed.length - 1]?.idx ?? deck.slides.length - 1)
                        }
                        className="px-2 py-1.5 rounded-lg text-[10px] font-bold border border-slate-300 dark:border-slate-700 shrink-0 cursor-pointer"
                      >
                        ...#{deck.slides.length}
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {!isPresenterMode && (
              <>
                {/* Quick Title + Active Slide Editor Row */}
                <div
                  className={`p-3 rounded-xl border space-y-2.5 ${
                    isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black">
                      <BookOpen size={14} className="text-amber-500" />
                      <span>Quick Slide &amp; YouTube Utilities</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setShowInlineEditor((v) => !v)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                          showInlineEditor
                            ? 'bg-amber-600 text-white border-amber-600'
                            : isDarkMode
                              ? 'bg-slate-950 border-slate-800 text-slate-300'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <Edit3 size={12} />
                        <span>{showInlineEditor ? 'Hide Slide Editor' : 'Edit Active Slide'}</span>
                      </button>
                      <button
                        onClick={handleCopyYoutubeChapters}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                          isDarkMode
                            ? 'bg-slate-950 border-slate-800 text-amber-400 hover:border-amber-500'
                            : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        <Copy size={12} />
                        <span>Copy YT Chapters</span>
                      </button>
                    </div>
                  </div>

                  {showInlineEditor && activeSlide && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                          Active Slide Heading (EN)
                        </label>
                        <input
                          type="text"
                          value={activeSlide.title}
                          onChange={(e) =>
                            updateActiveSlideField((sl) => ({ ...sl, title: e.target.value }))
                          }
                          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-700 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                          Active Slide Heading (HI)
                        </label>
                        <input
                          type="text"
                          value={activeSlide.titleHindi || ''}
                          onChange={(e) =>
                            updateActiveSlideField((sl) => ({ ...sl, titleHindi: e.target.value }))
                          }
                          className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold ${
                            isDarkMode
                              ? 'bg-slate-950 border-slate-700 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                        />
                      </div>
                      {activeSlide.theoryBox && (
                        <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                              Definition / Core Explanation
                            </label>
                            <input
                              type="text"
                              value={activeSlide.theoryBox.definitionEn}
                              onChange={(e) =>
                                updateActiveSlideField((sl) => ({
                                  ...sl,
                                  theoryBox: sl.theoryBox
                                    ? { ...sl.theoryBox, definitionEn: e.target.value }
                                    : sl.theoryBox,
                                }))
                              }
                              className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                                isDarkMode
                                  ? 'bg-slate-950 border-slate-700 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-900'
                              }`}
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                              Formula / Grammar Rule Banner
                            </label>
                            <input
                              type="text"
                              value={activeSlide.theoryBox.formulaOrRule || ''}
                              onChange={(e) =>
                                updateActiveSlideField((sl) => ({
                                  ...sl,
                                  theoryBox: sl.theoryBox
                                    ? { ...sl.theoryBox, formulaOrRule: e.target.value }
                                    : sl.theoryBox,
                                }))
                              }
                              className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold ${
                                isDarkMode
                                  ? 'bg-slate-950 border-slate-700 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-900'
                              }`}
                            />
                          </div>
                        </div>
                      )}
                      {activeSlide.mcq && (
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                            Question Stem (EN)
                          </label>
                          <input
                            type="text"
                            value={activeSlide.mcq.questionEn}
                            onChange={(e) =>
                              updateActiveSlideField((sl) => ({
                                ...sl,
                                mcq: sl.mcq ? { ...sl.mcq, questionEn: e.target.value } : sl.mcq,
                              }))
                            }
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold ${
                              isDarkMode
                                ? 'bg-slate-950 border-slate-700 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-900'
                            }`}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">
                        Chapter Cover Title
                      </label>
                      <input
                        type="text"
                        value={deck.chapterTitle}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDeck((prev) => ({
                            ...prev,
                            chapterTitle: val,
                            slides: prev.slides.map((sl, i) =>
                              i === 0 ? { ...sl, title: val } : sl
                            ),
                          }));
                        }}
                        className={`w-full px-3 py-1.5 rounded-lg border text-xs font-bold ${
                          isDarkMode
                            ? 'bg-slate-950 border-slate-700 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-1">
                        PYQ Banner Subject
                      </label>
                      <input
                        type="text"
                        value={deck.pyqBannerSubject || deck.subject}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDeck((prev) => ({ ...prev, pyqBannerSubject: val, subject: val }));
                        }}
                        className={`w-full px-3 py-1.5 rounded-lg border text-xs font-bold ${
                          isDarkMode
                            ? 'bg-slate-950 border-slate-700 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                {/* Action Download Toolbar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 shrink-0">
                  <button
                    onClick={handleDownloadPptx}
                    disabled={isExportingPptx}
                    className="py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs uppercase tracking-wider shadow-md flex items-center justify-center gap-2 disabled:opacity-50 transition-all cursor-pointer whitespace-nowrap"
                  >
                    {isExportingPptx ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Presentation size={15} />
                    )}
                    <span>
                      {isExportingPptx
                        ? exportStatusLabel || 'Building PPTX...'
                        : `Download PPT (${deck.slides.length} Slides)`}
                    </span>
                  </button>

                  <button
                    onClick={handleDownloadPdf}
                    disabled={isExportingPdf}
                    className="py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs uppercase tracking-wider shadow-md flex items-center justify-center gap-2 disabled:opacity-50 transition-all cursor-pointer whitespace-nowrap"
                  >
                    {isExportingPdf ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <FileText size={15} />
                    )}
                    <span>
                      {isExportingPdf
                        ? exportStatusLabel || 'Rendering PDF...'
                        : 'Download Lecture PDF'}
                    </span>
                  </button>

                  {onSaveQuizToLibrary && deck.questions && deck.questions.length > 0 ? (
                    <button
                      onClick={handleSaveMcqsToQuizLibrary}
                      className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Save size={15} />
                      <span>Save {deck.questions.length} MCQs</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => window.print()}
                      className={`py-3 px-4 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                        isDarkMode
                          ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Printer size={15} />
                      <span>Print Handout</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Memory-Safe Lazy Offscreen Container (Only mounts 35 slides per PDF export chunk!) */}
      {isExportingPdf && pdfExportSlice && (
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
          {pdfExportSlice.slides.map((sl, offset) => (
            <LectureSlideCardView
              key={`pdf_${sl.id}_${pdfExportSlice.startIndex + offset}`}
              deck={deck}
              slide={sl}
              slideIndex={pdfExportSlice.startIndex + offset}
              totalSlides={pdfExportSlice.totalSlides}
              config={exportConfig}
              forPdfExport={true}
            />
          ))}
        </div>
      )}
    </div>
  );
};
