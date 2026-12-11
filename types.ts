
export interface Question {
  id: string;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  // Bilingual support (Hindi & English)
  questionHindi?: string;
  optionsHindi?: string[];
  explanationHindi?: string;
  questionEnglish?: string;
  optionsEnglish?: string[];
  explanationEnglish?: string;
}

export interface Quiz {
  id: string;
  title: string;
  categoryId?: string;
  subCategoryId?: string;
  thumbnailUrl?: string;
  questions: Question[];
  createdAt: number;
  isAiGenerated?: boolean;
  isInfinite?: boolean;
  originalPrompt?: string;
  language?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  order?: number;
  lastTranslatedAt?: number;
}

export interface StoredQuiz extends Quiz {
  lastScore?: number;
  lastPoints?: number;
  isLocalOnly?: boolean;
}

export function formatDuration(totalSeconds?: number): string {
  if (!totalSeconds || isNaN(totalSeconds) || totalSeconds <= 0) return '0s';
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);

  if (h > 0) {
    return `${h}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`;
  }
  if (m > 0) {
    return `${m}m ${s.toString().padStart(2, '0')}s`;
  }
  return `${s}s`;
}

export interface Category {
  id: string;
  name: string;
  parentId?: string | null;
  thumbnailUrl?: string;
  icon?: string;
  createdAt?: number;
}

export type AppState = 'IDLE' | 'PROCESSING_PDF' | 'CONFIGURING_QUIZ' | 'GENERATING_QUIZ' | 'QUIZ_IN_PROGRESS' | 'RESULTS';
export type TabState = 'HOME' | 'LIBRARY' | 'SAVED' | 'AI_PROMPT' | 'ADMIN' | 'LEADERBOARD' | 'SETTINGS' | 'ACHIEVEMENTS';

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: 'streak' | 'mastery' | 'habit' | 'speed' | 'explorer';
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  currentProgress: number;
  maxProgress: number;
  isUnlocked: boolean;
  unlockedAt?: number;
  xpReward: number;
}

export interface UserAnswer {
  questionId: string;
  questionIndex?: number;
  selectedOptionIndex: number | null; // null for skipped
  isCorrect: boolean;
  timeSpent?: number; // in seconds
}

export interface BookmarkedQuestion {
  quizTitle: string;
  question: Question;
}

export type QuizMode = 'PRACTICE' | 'TEST';

export interface QuizConfig {
  mode: QuizMode;
  positiveMarks: number;
  negativeMarks: number;
  timePerQuestion: number; // seconds, 0 = no limit
  testDurationMinutes: number; // minutes, 0 = no limit
  shuffleQuestions?: boolean;
  defaultLanguage?: 'en' | 'hi' | 'both';
}

export interface SavedQuizSession {
  quiz: Quiz;
  quizConfig: QuizConfig;
  currentQuestionIndex: number;
  userAnswers: UserAnswer[];
  timer: number;
  savedAt?: number;
}

export type SlideDesignVariant =
  | 'classic_frame'
  | 'diagonal_hero'
  | 'editorial_magazine'
  | 'bento_modern'
  | 'chalkboard_sketch'
  | 'blueprint_tech';

export type SlideLayoutType =
  | 'cover'
  | 'flowchart_cards'
  | 'bullet_sites'
  | 'timeline'
  | 'comparison_two_col'
  | 'theory_deep'
  | 'mnemonic_tricks'
  | 'english_grammar'
  | 'concept_mindmap'
  | 'cause_effect_chain'
  | 'infographic_stats'
  | 'case_study_story'
  | 'pyq_mcq'
  | 'answer_key'
  | 'thank_you';

export type PresentationGenerationMode = 'theory_only' | 'theory_and_mcq' | 'mcq_only';
export type TeacherFocusMode = 'gs' | 'english' | 'general';

export interface LectureSlideCard {
  number?: string;
  heading: string;
  headingHindi?: string;
  bodyEn: string;
  bodyHi?: string;
}

export interface LectureSlideBullet {
  textEn: string;
  textHi?: string;
  highlight?: boolean;
}

export interface LectureSlideColumn {
  header: string;
  headerHindi?: string;
  items: Array<{ en: string; hi?: string }>;
}

export interface LectureSlideTheoryBox {
  definitionEn: string;
  definitionHi?: string;
  formulaOrRule?: string;
  keyPointsEn: string[];
  keyPointsHi?: string[];
  realWorldExampleEn?: string;
  realWorldExampleHi?: string;
  examTipEn?: string;
  examTipHi?: string;
  examplesCorrect?: string[];
  examplesError?: string[];
  vocabItems?: Array<{ word: string; meaning: string; synonym?: string }>;
}

export interface LectureMindmapNode {
  label: string;
  labelHindi?: string;
  detailEn: string;
  detailHi?: string;
}

export interface LectureChainStep {
  stage: string;
  title: string;
  titleHindi?: string;
  detailEn: string;
  detailHi?: string;
}

export interface LectureStatTile {
  value: string;
  label: string;
  labelHindi?: string;
  subtextEn: string;
  subtextHi?: string;
}

export interface LectureCaseStudy {
  scenarioTitle: string;
  scenarioTitleHi?: string;
  storyEn: string;
  storyHi?: string;
  whyItMattersEn: string;
  whyItMattersHi?: string;
  takeawaysEn: string[];
  takeawaysHi?: string[];
}

export interface LectureSlideMcq {
  qNumber: number;
  questionEn: string;
  questionHi?: string;
  examTag?: string;
  optionsEn: string[];
  optionsHi?: string[];
  correctIndex: number;
  explanationEn?: string;
  explanationHi?: string;
}

export interface LectureAnswerRow {
  qNo: number;
  optionLetter: string;
  answerText?: string;
}

export interface LectureSlide {
  id: string;
  layout: SlideLayoutType;
  designVariant?: SlideDesignVariant;
  title: string;
  titleHindi?: string;
  subtitle?: string;
  ribbonTag?: string;
  speakerScript?: string;
  cards?: LectureSlideCard[];
  bullets?: LectureSlideBullet[];
  columns?: LectureSlideColumn[];
  theoryBox?: LectureSlideTheoryBox;
  mindmapCenter?: string;
  mindmapCenterHi?: string;
  mindmapNodes?: LectureMindmapNode[];
  chainSteps?: LectureChainStep[];
  statTiles?: LectureStatTile[];
  statTakeawayEn?: string;
  statTakeawayHi?: string;
  caseStudy?: LectureCaseStudy;
  mcq?: LectureSlideMcq;
  answerRows?: LectureAnswerRow[];
}

export interface LectureSlideDeck {
  id: string;
  seriesBadge: string;
  subject: string;
  lectureLabel: string;
  chapterTitle: string;
  chapterTitleHindi?: string;
  watermarkText: string;
  pyqBannerSubject?: string;
  language: string;
  generationMode?: PresentationGenerationMode;
  focusSubject?: TeacherFocusMode;
  slides: LectureSlide[];
  questions?: Question[];
  createdAt?: number;
}


