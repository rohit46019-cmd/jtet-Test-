import pptxgen from 'pptxgenjs';
import {
  LectureSlide,
  LectureSlideDeck,
  Question,
  Quiz,
  SlideDesignVariant,
  StoredQuiz,
} from '../types';

export interface DesignVariantOption {
  id: SlideDesignVariant;
  name: string;
  description: string;
}

export const DESIGN_VARIANT_OPTIONS: DesignVariantOption[] = [
  {
    id: 'classic_frame',
    name: 'Classic Coaching Pill',
    description: 'Traditional arched pill header, warm framed cards & classic cover border.',
  },
  {
    id: 'diagonal_hero',
    name: 'Diagonal Split Hero',
    description: 'Angled geometric corner wedges, bold ribbon header & elevated accent bars.',
  },
  {
    id: 'editorial_magazine',
    name: 'Editorial Magazine',
    description: 'Broadsheet double-rule masthead, numbered drop-caps & sleek minimalist rows.',
  },
  {
    id: 'bento_modern',
    name: 'Modern Bento Grid',
    description: 'Dot-matrix studio backdrop, modular square-tag tiles & split title bar.',
  },
  {
    id: 'chalkboard_sketch',
    name: 'Chalkboard Classroom',
    description: 'Smartboard rule grid, dashed chalk highlights & hand-ruled underline headers.',
  },
  {
    id: 'blueprint_tech',
    name: 'Architectural Blueprint',
    description: 'Engineering grid lines, corner brackets, mono slide tag & sharp crisp cards.',
  },
];

export interface LectureTheme {
  id: string;
  name: string;
  description: string;
  designVariant?: SlideDesignVariant;
  bgHex: string;
  coverBgHex: string;
  cardBgHex: string;
  textHex: string;
  hindiAccentHex: string;
  accentHex: string;
  secondaryHex: string;
  bannerBgHex: string;
  bannerBadgeHex: string;
  pillHeaderBgHex: string;
  pyqBodyBgHex: string;
  pyqTextHex: string;
  fontFamily: string;
}

export type SlideTransitionMode =
  | 'fade'
  | 'push'
  | 'wipe'
  | 'zoom'
  | 'cover'
  | 'random';

export interface LectureFontStyle {
  id: string;
  name: string;
  description: string;
  cssDisplayFont: string;
  cssBodyFont: string;
  pptFontFace: string;
}

export const LECTURE_FONT_STYLES: LectureFontStyle[] = [
  {
    id: 'theme_default',
    name: 'Theme Matched Font',
    description: 'Uses the selected template font pairing cleanly.',
    cssDisplayFont: '"Outfit", "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif',
    cssBodyFont: '"DM Sans", "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif',
    pptFontFace: 'Arial',
  },
  {
    id: 'youtube_impact',
    name: 'YouTube Bold Display',
    description: 'Punchy Oswald headings + crisp DM Sans body ideal for live thumbnails & screen reading.',
    cssDisplayFont: '"Oswald", "Outfit", "Noto Sans Devanagari", sans-serif',
    cssBodyFont: '"DM Sans", "Noto Sans Devanagari", sans-serif',
    pptFontFace: 'Trebuchet MS',
  },
  {
    id: 'editorial_serif',
    name: 'Academic Editorial Serif',
    description: 'Playfair Display headlines paired with Lora book serif for History, Polity & Literature.',
    cssDisplayFont: '"Playfair Display", Georgia, "Noto Sans Devanagari", serif',
    cssBodyFont: '"Lora", Georgia, "Noto Sans Devanagari", serif',
    pptFontFace: 'Georgia',
  },
  {
    id: 'modern_bricolage',
    name: 'Creative Classroom',
    description: 'Expressive Bricolage Grotesque titles with Plus Jakarta Sans notes for high engagement.',
    cssDisplayFont: '"Bricolage Grotesque", "Outfit", "Noto Sans Devanagari", sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif',
    pptFontFace: 'Verdana',
  },
  {
    id: 'clean_outfit',
    name: 'Geometric Studio Sans',
    description: 'Ultra-clean geometric clarity across dual-language GS & English tables.',
    cssDisplayFont: '"Outfit", "Noto Sans Devanagari", sans-serif',
    cssBodyFont: '"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif',
    pptFontFace: 'Helvetica',
  },
  {
    id: 'grammar_mono',
    name: 'Grammar & Formula Mono',
    description: 'JetBrains Mono emphasis for sentence patterns, coding, formulas & strict rules.',
    cssDisplayFont: '"Outfit", "Noto Sans Devanagari", sans-serif',
    cssBodyFont: '"JetBrains Mono", "DM Sans", "Noto Sans Devanagari", monospace',
    pptFontFace: 'Courier New',
  },
];

export function resolveSlideFonts(config: PresentationExportConfig): {
  displayFont: string;
  bodyFont: string;
  pptFont: string;
} {
  const chosen = LECTURE_FONT_STYLES.find((f) => f.id === config.fontStyleId);
  if (!chosen || chosen.id === 'theme_default') {
    const basePpt = config.theme.fontFamily || 'Arial';
    const baseCss =
      basePpt === 'Georgia'
        ? '"Playfair Display", Georgia, "Noto Sans Devanagari", serif'
        : basePpt === 'Courier New'
          ? '"JetBrains Mono", "Courier New", "Noto Sans Devanagari", monospace'
          : `"Outfit", "${basePpt}", "Noto Sans Devanagari", sans-serif`;
    const bodyCss =
      basePpt === 'Georgia'
        ? '"Lora", Georgia, "Noto Sans Devanagari", serif'
        : `"DM Sans", "${basePpt}", "Noto Sans Devanagari", sans-serif`;
    return { displayFont: baseCss, bodyFont: bodyCss, pptFont: basePpt };
  }
  return {
    displayFont: chosen.cssDisplayFont,
    bodyFont: chosen.cssBodyFont,
    pptFont: chosen.pptFontFace,
  };
}

function fitFontSize(
  text: string | undefined,
  softCap: number,
  defaultPt: number,
  minPt: number
): number {
  const len = (text || '').trim().length;
  if (len <= softCap) return defaultPt;
  const ratio = softCap / len;
  return Math.max(minPt, Math.round(defaultPt * Math.pow(ratio, 0.55) * 10) / 10);
}

export interface PresentationExportConfig {
  theme: LectureTheme;
  fontStyleId?: string;
  designVariantMode?: 'theme_default' | 'auto_mix' | SlideDesignVariant;
  aiStylePrompt: string;
  includeHeader: boolean;
  headerText: string;
  includeFooter: boolean;
  footerLeft: string;
  footerCenter: string;
  footerRight: string;
  includeWatermark: boolean;
  watermarkText: string;
  watermarkOpacity: number; // 4 to 24
  includePyqBanner: boolean;
  pyqBannerPrefix: string;
  pyqBannerSuffix: string;
  showAnswerOnQuestionSlide: boolean;
  showExplanations: boolean;
  showHindiBilingual: boolean;
  transitionStyle: SlideTransitionMode;
}

export function resolveSlideDesignVariant(
  slide: LectureSlide,
  slideIndex: number,
  config: PresentationExportConfig
): SlideDesignVariant {
  const mode = config.designVariantMode;
  if (mode === 'auto_mix') {
    if (slide.designVariant) return slide.designVariant;
    return DESIGN_VARIANT_OPTIONS[slideIndex % DESIGN_VARIANT_OPTIONS.length].id;
  }
  if (mode && mode !== 'theme_default') {
    return mode;
  }
  return slide.designVariant || config.theme.designVariant || 'classic_frame';
}

export const LECTURE_THEMES: LectureTheme[] = [
  {
    id: 'coaching_master',
    name: '0. Coaching Lecture Master (PDF Match)',
    description:
      'Matches the attached GK Batch PDF: textured dark cover, warm parchment cards, maroon bar & crisp PYQ slides.',
    designVariant: 'classic_frame',
    bgHex: 'F7EFE2',
    coverBgHex: '1F2421',
    cardBgHex: 'EFE3CF',
    textHex: '2E1B0E',
    hindiAccentHex: '9A3412',
    accentHex: 'D97706',
    secondaryHex: '8B1E24',
    bannerBgHex: '1E293B',
    bannerBadgeHex: 'B91C1C',
    pillHeaderBgHex: '233554',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '111827',
    fontFamily: 'Arial',
  },
  {
    id: 'warm_parchment',
    name: '1. Royal Heritage Parchment',
    description:
      'Classic archival cream canvas with deep umber ink and amber-gold milestones for history & humanities.',
    designVariant: 'editorial_magazine',
    bgHex: 'FEF7E6',
    coverBgHex: '2C1810',
    cardBgHex: 'FDEAC6',
    textHex: '431407',
    hindiAccentHex: 'B45309',
    accentHex: 'D97706',
    secondaryHex: '78350F',
    bannerBgHex: '451A03',
    bannerBadgeHex: 'B45309',
    pillHeaderBgHex: '5C260B',
    pyqBodyBgHex: 'FFFBEB',
    pyqTextHex: '271506',
    fontFamily: 'Georgia',
  },
  {
    id: 'modern_blue',
    name: '2. Modern Academic Blue',
    description:
      'Clean university cobalt Bento architecture with crisp contrast cards and structured syllabus banners.',
    designVariant: 'bento_modern',
    bgHex: 'EFF6FF',
    coverBgHex: '0F172A',
    cardBgHex: 'DBEAFE',
    textHex: '0F172A',
    hindiAccentHex: '1D4ED8',
    accentHex: '2563EB',
    secondaryHex: '1E3A8A',
    bannerBgHex: '0F172A',
    bannerBadgeHex: '2563EB',
    pillHeaderBgHex: '1E40AF',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '0F172A',
    fontFamily: 'Arial',
  },
  {
    id: 'chalkboard_green',
    name: '3. Chalkboard Classroom',
    description:
      'Deep blackboard emerald slate with chalk-white lettering, dashed callouts and bright mint highlights.',
    designVariant: 'chalkboard_sketch',
    bgHex: '0F291E',
    coverBgHex: '081C15',
    cardBgHex: '153A2B',
    textHex: 'ECFDF5',
    hindiAccentHex: '86EFAC',
    accentHex: '4ADE80',
    secondaryHex: '166534',
    bannerBgHex: '052E16',
    bannerBadgeHex: '15803D',
    pillHeaderBgHex: '14532D',
    pyqBodyBgHex: '0F291E',
    pyqTextHex: 'F0FDF4',
    fontFamily: 'Verdana',
  },
  {
    id: 'minimalist_indigo',
    name: '4. Minimalist Indigo Studio',
    description:
      'Refined violet-indigo Bento layout with soft lilac panels for conceptual masterclasses.',
    designVariant: 'bento_modern',
    bgHex: 'F5F3FF',
    coverBgHex: '1E1B4B',
    cardBgHex: 'EDE9FE',
    textHex: '1E1B4B',
    hindiAccentHex: '6D28D9',
    accentHex: '7C3AED',
    secondaryHex: '3730A3',
    bannerBgHex: '1E1B4B',
    bannerBadgeHex: '6D28D9',
    pillHeaderBgHex: '4C1D95',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '1E1B4B',
    fontFamily: 'Helvetica',
  },
  {
    id: 'vibrant_science',
    name: '5. Science Lab Cyan',
    description:
      'Crisp glacier-teal lecture blueprint with corner brackets & cyan markers for Physics, Chem & Bio.',
    designVariant: 'blueprint_tech',
    bgHex: 'F0FDFA',
    coverBgHex: '042F2E',
    cardBgHex: 'CCFBF1',
    textHex: '042F2E',
    hindiAccentHex: '0F766E',
    accentHex: '0D9488',
    secondaryHex: '115E59',
    bannerBgHex: '042F2E',
    bannerBadgeHex: '0F766E',
    pillHeaderBgHex: '134E4A',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '042F2E',
    fontFamily: 'Arial',
  },
  {
    id: 'royal_gold',
    name: '6. Royal Gold & Obsidian',
    description:
      'Executive obsidian dark canvas with diagonal split wedges & amber-gold accents.',
    designVariant: 'diagonal_hero',
    bgHex: '0F172A',
    coverBgHex: '020617',
    cardBgHex: '1E293B',
    textHex: 'F8FAFC',
    hindiAccentHex: 'FCD34D',
    accentHex: 'F59E0B',
    secondaryHex: 'B45309',
    bannerBgHex: '020617',
    bannerBadgeHex: 'D97706',
    pillHeaderBgHex: '334155',
    pyqBodyBgHex: '0F172A',
    pyqTextHex: 'F8FAFC',
    fontFamily: 'Georgia',
  },
  {
    id: 'tech_coding',
    name: '7. Tech & Coding Blueprint',
    description:
      'Developer slate with architectural blueprint grids and emerald-mint contrast.',
    designVariant: 'blueprint_tech',
    bgHex: '090D16',
    coverBgHex: '030712',
    cardBgHex: '111827',
    textHex: 'F3F4F6',
    hindiAccentHex: '6EE7B7',
    accentHex: '10B981',
    secondaryHex: '065F46',
    bannerBgHex: '030712',
    bannerBadgeHex: '059669',
    pillHeaderBgHex: '1F2937',
    pyqBodyBgHex: '090D16',
    pyqTextHex: 'F9FAFB',
    fontFamily: 'Courier New',
  },
  {
    id: 'pastel_notes',
    name: '8. Clean Rose Editorial',
    description:
      'Warm ivory-blush editorial broadsheet with deep burgundy headlines for printable handouts.',
    designVariant: 'editorial_magazine',
    bgHex: 'FFF1F2',
    coverBgHex: '4C0519',
    cardBgHex: 'FFE4E6',
    textHex: '4C0519',
    hindiAccentHex: 'BE123C',
    accentHex: 'E11D48',
    secondaryHex: '881337',
    bannerBgHex: '4C0519',
    bannerBadgeHex: 'BE123C',
    pillHeaderBgHex: '9F1239',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '4C0519',
    fontFamily: 'Arial',
  },
  {
    id: 'sunset_orange',
    name: '9. Terracotta Diagonal Hero',
    description:
      'Bold saffron & deep cocoa diagonal geometric deck designed for marathon classes.',
    designVariant: 'diagonal_hero',
    bgHex: 'FFF7ED',
    coverBgHex: '431407',
    cardBgHex: 'FFEDD5',
    textHex: '431407',
    hindiAccentHex: 'C2410C',
    accentHex: 'EA580C',
    secondaryHex: '9A3412',
    bannerBgHex: '431407',
    bannerBadgeHex: 'C2410C',
    pillHeaderBgHex: '7C2D12',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '291206',
    fontFamily: 'Trebuchet MS',
  },
  {
    id: 'executive_corporate',
    name: '10. Editorial Slate Monochrome',
    description:
      'Ultra-clean broadsheet aesthetic with crisp charcoal text and crimson editorial dividers.',
    designVariant: 'editorial_magazine',
    bgHex: 'F8FAFC',
    coverBgHex: '18181B',
    cardBgHex: 'E2E8F0',
    textHex: '0F172A',
    hindiAccentHex: '334155',
    accentHex: 'DC2626',
    secondaryHex: '18181B',
    bannerBgHex: '18181B',
    bannerBadgeHex: 'DC2626',
    pillHeaderBgHex: '27272A',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '09090B',
    fontFamily: 'Arial',
  },
];

const RANDOM_SEED_PALETTES = [
  {
    bgHex: 'F5F0E6',
    coverBgHex: '1C1917',
    cardBgHex: 'E7DFD0',
    textHex: '1C1917',
    hindiAccentHex: '9A3412',
    accentHex: 'D97706',
    secondaryHex: '7F1D1D',
    bannerBgHex: '1C1917',
    bannerBadgeHex: 'B91C1C',
    pillHeaderBgHex: '292524',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '1C1917',
  },
  {
    bgHex: 'EEF2FF',
    coverBgHex: '1E1B4B',
    cardBgHex: 'E0E7FF',
    textHex: '1E1B4B',
    hindiAccentHex: '4338CA',
    accentHex: 'F59E0B',
    secondaryHex: '312E81',
    bannerBgHex: '1E1B4B',
    bannerBadgeHex: '4F46E5',
    pillHeaderBgHex: '3730A3',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '1E1B4B',
  },
  {
    bgHex: '0B132B',
    coverBgHex: '050814',
    cardBgHex: '1C2541',
    textHex: 'F8FAFC',
    hindiAccentHex: '5BC0BE',
    accentHex: 'F59E0B',
    secondaryHex: '3A506B',
    bannerBgHex: '050814',
    bannerBadgeHex: '0D9488',
    pillHeaderBgHex: '1C2541',
    pyqBodyBgHex: '0B132B',
    pyqTextHex: 'F8FAFC',
  },
  {
    bgHex: 'ECFDF5',
    coverBgHex: '064E3B',
    cardBgHex: 'D1FAE5',
    textHex: '064E3B',
    hindiAccentHex: '047857',
    accentHex: 'D97706',
    secondaryHex: '065F46',
    bannerBgHex: '022C22',
    bannerBadgeHex: '059669',
    pillHeaderBgHex: '065F46',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '022C22',
  },
  {
    bgHex: '18181B',
    coverBgHex: '09090B',
    cardBgHex: '27272A',
    textHex: 'FAFAFA',
    hindiAccentHex: 'FB923C',
    accentHex: 'F43F5E',
    secondaryHex: '9F1239',
    bannerBgHex: '09090B',
    bannerBadgeHex: 'E11D48',
    pillHeaderBgHex: '3F3F46',
    pyqBodyBgHex: '18181B',
    pyqTextHex: 'FAFAFA',
  },
  {
    bgHex: 'FDF8F6',
    coverBgHex: '3B0764',
    cardBgHex: 'F5E8FF',
    textHex: '2E1065',
    hindiAccentHex: '7E22CE',
    accentHex: 'C026D3',
    secondaryHex: '581C87',
    bannerBgHex: '2E1065',
    bannerBadgeHex: '9333EA',
    pillHeaderBgHex: '4C1D95',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '2E1065',
  },
  {
    bgHex: 'F0F9FF',
    coverBgHex: '082F49',
    cardBgHex: 'E0F2FE',
    textHex: '0C4A6E',
    hindiAccentHex: '0284C7',
    accentHex: 'F97316',
    secondaryHex: '075985',
    bannerBgHex: '082F49',
    bannerBadgeHex: '0EA5E9',
    pillHeaderBgHex: '0369A1',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '0C4A6E',
  },
  {
    bgHex: '111827',
    coverBgHex: '030712',
    cardBgHex: '1F2937',
    textHex: 'F9FAFB',
    hindiAccentHex: '38BDF8',
    accentHex: '22D3EE',
    secondaryHex: '0E7490',
    bannerBgHex: '030712',
    bannerBadgeHex: '0284C7',
    pillHeaderBgHex: '1E293B',
    pyqBodyBgHex: '111827',
    pyqTextHex: 'F9FAFB',
  },
  {
    bgHex: 'FEFCE8',
    coverBgHex: '1A2E05',
    cardBgHex: 'ECFCCB',
    textHex: '1A2E05',
    hindiAccentHex: '4D7C0F',
    accentHex: '65A30D',
    secondaryHex: '365314',
    bannerBgHex: '1A2E05',
    bannerBadgeHex: '4D7C0F',
    pillHeaderBgHex: '3F6212',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '1A2E05',
  },
  {
    bgHex: 'FAF5FF',
    coverBgHex: '4A044E',
    cardBgHex: 'FAE8FF',
    textHex: '4A044E',
    hindiAccentHex: 'A21CAF',
    accentHex: 'DB2777',
    secondaryHex: '831843',
    bannerBgHex: '4A044E',
    bannerBadgeHex: 'BE185D',
    pillHeaderBgHex: '701A75',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '4A044E',
  },
  {
    bgHex: 'FFFBEB',
    coverBgHex: '0F172A',
    cardBgHex: 'FEF3C7',
    textHex: '1E293B',
    hindiAccentHex: 'B45309',
    accentHex: 'E11D48',
    secondaryHex: '0F172A',
    bannerBgHex: '0F172A',
    bannerBadgeHex: 'D97706',
    pillHeaderBgHex: '1E293B',
    pyqBodyBgHex: 'FFFFFF',
    pyqTextHex: '0F172A',
  },
  {
    bgHex: '022C22',
    coverBgHex: '011E17',
    cardBgHex: '064E3B',
    textHex: 'ECFDF5',
    hindiAccentHex: 'FDE047',
    accentHex: '34D399',
    secondaryHex: '065F46',
    bannerBgHex: '011E17',
    bannerBadgeHex: '059669',
    pillHeaderBgHex: '047857',
    pyqBodyBgHex: '022C22',
    pyqTextHex: 'ECFDF5',
  },
];

const RANDOM_FONTS = ['Arial', 'Georgia', 'Verdana', 'Trebuchet MS', 'Helvetica'];

export function createRandomUniqueTheme(
  promptHint?: string,
  previousVariant?: SlideDesignVariant
): LectureTheme {
  const hint = (promptHint || '').toLowerCase();
  let pool = RANDOM_SEED_PALETTES;
  if (hint.includes('dark') || hint.includes('neon') || hint.includes('cyber') || hint.includes('night')) {
    pool = RANDOM_SEED_PALETTES.filter((p) => p.bgHex.startsWith('0') || p.bgHex.startsWith('1'));
  } else if (hint.includes('history') || hint.includes('parchment') || hint.includes('ancient') || hint.includes('stone')) {
    pool = [RANDOM_SEED_PALETTES[0], RANDOM_SEED_PALETTES[8], RANDOM_SEED_PALETTES[10]];
  } else if (hint.includes('green') || hint.includes('bio') || hint.includes('eco')) {
    pool = [RANDOM_SEED_PALETTES[3], RANDOM_SEED_PALETTES[8], RANDOM_SEED_PALETTES[11]];
  }
  const selected = pool[Math.floor(Math.random() * pool.length)] || RANDOM_SEED_PALETTES[0];
  const fontFamily = RANDOM_FONTS[Math.floor(Math.random() * RANDOM_FONTS.length)];
  const availableVariants = DESIGN_VARIANT_OPTIONS.filter((v) => v.id !== previousVariant);
  const pickedVariant =
    availableVariants[Math.floor(Math.random() * availableVariants.length)] || DESIGN_VARIANT_OPTIONS[0];
  const uid = Math.floor(Math.random() * 900 + 100);
  return {
    id: `random_${Date.now()}_${uid}`,
    name: `${pickedVariant.name} #${uid}`,
    description: `${pickedVariant.description} (${fontFamily})`,
    designVariant: pickedVariant.id,
    ...selected,
    fontFamily,
  };
}

/**
 * Converts an existing Quiz / StoredQuiz into a structured LectureSlideDeck
 * so existing quizzes also export with Cover + Overview + Bilingual PYQs + Answer Key + Thank You!
 */
export function quizToLectureDeck(
  quiz: Quiz | StoredQuiz,
  meta?: {
    seriesBadge?: string;
    subject?: string;
    lectureLabel?: string;
    watermarkText?: string;
    examTag?: string;
  }
): LectureSlideDeck {
  const questions: Question[] = quiz.questions || [];
  const cleanTitle = (quiz.title || 'Practice Assessment').trim();
  const subject = (meta?.subject || 'PRACTICE TEST SERIES').toUpperCase();
  const seriesBadge = meta?.seriesBadge || 'QUIZ FLASH MASTER SERIES';
  const lectureLabel = meta?.lectureLabel || `${questions.length} QUESTIONS MODULE`;
  const watermarkText = meta?.watermarkText || 'QUIZ FLASH';

  const slides: LectureSlide[] = [
    {
      id: `cover_${quiz.id}`,
      layout: 'cover',
      title: cleanTitle.toUpperCase(),
      subtitle: `${questions.length} Multiple-Choice Questions • Bilingual Study & Revision Deck`,
      ribbonTag: seriesBadge,
    },
  ];

  // Quick structural overview card slide
  if (questions.length > 0) {
    slides.push({
      id: `overview_${quiz.id}`,
      layout: 'flowchart_cards',
      title: `${cleanTitle} — Module Blueprint`,
      titleHindi: 'परीक्षा मॉड्यूल एवं अभ्यास रूपरेखा',
      ribbonTag: 'OVERVIEW',
      cards: [
        {
          number: '1.',
          heading: 'Total Practice Questions',
          headingHindi: 'कुल प्रश्न संख्या',
          bodyEn: `${questions.length} carefully curated MCQs with verified answer keys.`,
          bodyHi: `सटीक उत्तर कुंजी सहित ${questions.length} महत्वपूर्ण बहुविकल्पीय प्रश्न।`,
        },
        {
          number: '2.',
          heading: 'Exam Level & Focus',
          headingHindi: 'परीक्षा स्तर',
          bodyEn: meta?.examTag || 'Competitive Exam Standard (SSC, UPSC, State PCS & Teaching)',
          bodyHi: 'प्रतियोगी परीक्षाओं के नवीनतम पैटर्न पर आधारित।',
        },
        {
          number: '3.',
          heading: 'Revision Format',
          headingHindi: 'रिवीजन प्रारूप',
          bodyEn: 'Includes bilingual questions, key explanations, and consolidated Answer Key grid.',
          bodyHi: 'द्विभाषी प्रश्न, व्याख्या और अंतिम उत्तर कुंजी तालिका सहित।',
        },
      ],
    });
  }

  const answerRows: Array<{ qNo: number; optionLetter: string; answerText?: string }> = [];

  questions.forEach((q, idx) => {
    const qNo = idx + 1;
    const safeCorrect =
      typeof q.correctAnswerIndex === 'number' &&
      q.correctAnswerIndex >= 0 &&
      q.correctAnswerIndex < (q.options?.length || 4)
        ? q.correctAnswerIndex
        : 0;
    const optionsEn = q.optionsEnglish?.length ? q.optionsEnglish : q.options || [];
    const optionsHi = q.optionsHindi?.length ? q.optionsHindi : undefined;

    answerRows.push({
      qNo,
      optionLetter: String.fromCharCode(65 + safeCorrect),
      answerText: optionsEn[safeCorrect] || q.options?.[safeCorrect] || '',
    });

    slides.push({
      id: `mcq_${q.id || idx}`,
      layout: 'pyq_mcq',
      title: `Question ${qNo}`,
      ribbonTag: meta?.examTag || 'EXAM PRACTICE PYQ',
      mcq: {
        qNumber: qNo,
        questionEn: q.questionEnglish || q.question,
        questionHi: q.questionHindi && q.questionHindi !== q.question ? q.questionHindi : undefined,
        examTag: meta?.examTag || `${cleanTitle} • Q${qNo}`,
        optionsEn,
        optionsHi,
        correctIndex: safeCorrect,
        explanationEn: q.explanationEnglish || q.explanation || '',
        explanationHi: q.explanationHindi && q.explanationHindi !== q.explanation ? q.explanationHindi : undefined,
      },
    });
  });

  if (answerRows.length > 0) {
    slides.push({
      id: `anskey_${quiz.id}`,
      layout: 'answer_key',
      title: 'Answer Key Summary',
      titleHindi: 'उत्तर कुंजी (Answer Key)',
      answerRows,
    });
  }

  slides.push({
    id: `thankyou_${quiz.id}`,
    layout: 'thank_you',
    title: 'Thank You!',
    titleHindi: 'धन्यवाद!',
    subtitle: `${seriesBadge} • Keep Practicing for 100% Accuracy!`,
  });

  return {
    id: quiz.id,
    seriesBadge,
    subject,
    lectureLabel,
    chapterTitle: cleanTitle.toUpperCase(),
    watermarkText,
    pyqBannerSubject: cleanTitle,
    language: quiz.language || 'Bilingual',
    slides,
    questions,
    createdAt: quiz.createdAt,
  };
}

function addStartToEndHeaderFooter(
  slide: pptxgen.Slide,
  pres: pptxgen,
  config: PresentationExportConfig,
  slideIdx: number,
  totalSlides: number,
  isDarkSlide: boolean,
  pptFont: string
) {
  const { theme } = config;

  if (config.includeHeader && config.headerText.trim()) {
    slide.addShape(pres.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 10,
      h: 0.34,
      fill: { color: theme.secondaryHex },
    });
    slide.addText(config.headerText.trim(), {
      x: 0.25,
      y: 0.03,
      w: 8.3,
      h: 0.28,
      fontSize: 9.5,
      bold: true,
      color: 'FFFFFF',
      fontFace: pptFont,
      valign: 'middle',
      fit: 'shrink',
    });
    slide.addText(`${slideIdx + 1} / ${totalSlides}`, {
      x: 8.6,
      y: 0.03,
      w: 1.15,
      h: 0.28,
      fontSize: 9,
      bold: true,
      color: 'FDE68A',
      align: 'right',
      fontFace: pptFont,
      valign: 'middle',
    });
  }

  if (config.includeFooter) {
    const footerY = 5.28;
    slide.addShape(pres.ShapeType.rect, {
      x: 0,
      y: footerY,
      w: 10,
      h: 0.345,
      fill: { color: theme.secondaryHex },
    });
    if (config.footerLeft.trim()) {
      slide.addText(config.footerLeft.trim(), {
        x: 0.22,
        y: footerY + 0.03,
        w: 3.1,
        h: 0.28,
        fontSize: 9,
        bold: true,
        color: 'FFFFFF',
        align: 'left',
        fontFace: pptFont,
        valign: 'middle',
        fit: 'shrink',
      });
    }
    if (config.footerCenter.trim()) {
      slide.addText(config.footerCenter.trim(), {
        x: 3.3,
        y: footerY + 0.03,
        w: 3.4,
        h: 0.28,
        fontSize: 10,
        bold: true,
        color: 'FDE68A',
        align: 'center',
        fontFace: pptFont,
        valign: 'middle',
        fit: 'shrink',
      });
    }
    if (config.footerRight.trim()) {
      slide.addText(config.footerRight.trim(), {
        x: 6.7,
        y: footerY + 0.03,
        w: 3.08,
        h: 0.28,
        fontSize: 9,
        bold: true,
        color: 'FFFFFF',
        align: 'right',
        fontFace: pptFont,
        valign: 'middle',
        fit: 'shrink',
      });
    }
  }

  if (config.includeWatermark && config.watermarkText.trim()) {
    const wmTransparency = Math.max(72, Math.min(94, 100 - config.watermarkOpacity));
    slide.addText(config.watermarkText.trim(), {
      x: 1.5,
      y: 2.1,
      w: 7,
      h: 1.4,
      fontSize: 42,
      bold: true,
      align: 'center',
      valign: 'middle',
      color: isDarkSlide ? 'FFFFFF' : '64748B',
      transparency: wmTransparency,
      rotate: -18,
      fontFace: pptFont,
    });
  }
}

function applyTransitionHint(slide: pptxgen.Slide, mode: SlideTransitionMode, idx: number) {
  const pool: Array<'fade' | 'push' | 'wipe' | 'cover' | 'zoom'> = [
    'fade',
    'push',
    'wipe',
    'cover',
    'zoom',
  ];
  const chosen = mode === 'random' ? pool[idx % pool.length] : mode;
  // pptxgenjs supports runtime transition XML via slide internals or typed property if present
  try {
    (slide as any).transition = {
      type: chosen === 'zoom' ? 'fade' : chosen,
      duration: 0.45,
    };
  } catch {
    // Graceful no-op if pptxgenjs ignores unsupported transition properties
  }
}

function applyPptxVariantChrome(
  slide: pptxgen.Slide,
  pres: pptxgen,
  variant: SlideDesignVariant,
  theme: LectureTheme,
  isCover: boolean,
  isPyq: boolean
) {
  if (isPyq) return;

  if (variant === 'diagonal_hero') {
    // Top-right accent triangle wedge
    slide.addShape(pres.ShapeType.rtTriangle, {
      x: 7.7,
      y: 0,
      w: 2.3,
      h: 1.5,
      fill: { color: theme.accentHex, transparency: isCover ? 55 : 82 },
      flipH: true,
      flipV: true,
    });
    // Left angled stripe
    slide.addShape(pres.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 0.14,
      h: 5.625,
      fill: { color: theme.accentHex },
    });
  } else if (variant === 'editorial_magazine') {
    // Broadsheet double editorial rule line
    slide.addShape(pres.ShapeType.line, {
      x: 0.45,
      y: 0.24,
      w: 9.1,
      h: 0,
      line: { color: theme.accentHex, width: 1.5 },
    });
  } else if (variant === 'bento_modern') {
    // Subtle corner geometric tile accent
    slide.addShape(pres.ShapeType.rect, {
      x: 9.48,
      y: 0.18,
      w: 0.34,
      h: 0.34,
      fill: { color: theme.accentHex, transparency: 40 },
    });
    slide.addShape(pres.ShapeType.rect, {
      x: 9.08,
      y: 0.18,
      w: 0.34,
      h: 0.34,
      fill: { color: theme.secondaryHex, transparency: 55 },
    });
  } else if (variant === 'chalkboard_sketch') {
    // Dashed inner chalk frame
    slide.addShape(pres.ShapeType.rect, {
      x: 0.22,
      y: 0.22,
      w: 9.56,
      h: 5.18,
      fill: { color: theme.bgHex, transparency: 100 },
      line: { color: theme.accentHex, width: 1, dashType: 'dash' },
    });
  } else if (variant === 'blueprint_tech') {
    // Engineering grid frame + subtle corner brackets
    slide.addShape(pres.ShapeType.rect, {
      x: 0.24,
      y: 0.2,
      w: 9.52,
      h: 5.22,
      fill: { color: theme.bgHex, transparency: 100 },
      line: { color: theme.accentHex, width: 0.75, transparency: 45 },
    });
    slide.addShape(pres.ShapeType.rect, {
      x: 0.24,
      y: 0.2,
      w: 0.3,
      h: 0.06,
      fill: { color: theme.accentHex },
    });
    slide.addShape(pres.ShapeType.rect, {
      x: 9.46,
      y: 5.36,
      w: 0.3,
      h: 0.06,
      fill: { color: theme.accentHex },
    });
  }
}

function renderPptxVariantHeader(
  slide: pptxgen.Slide,
  pres: pptxgen,
  variant: SlideDesignVariant,
  theme: LectureTheme,
  pillTitle: string,
  ribbonTag: string,
  topOffset: number,
  slideIdx: number,
  pptFont: string
) {
  if (variant === 'editorial_magazine') {
    slide.addText(ribbonTag ? ribbonTag.toUpperCase() : `SECTION ${String(slideIdx + 1).padStart(2, '0')}`, {
      x: 0.5,
      y: topOffset + 0.02,
      w: 3.0,
      h: 0.22,
      fontSize: 8.5,
      bold: true,
      color: theme.accentHex,
      fontFace: pptFont,
    });
    slide.addText(pillTitle, {
      x: 0.5,
      y: topOffset + 0.2,
      w: 9.0,
      h: 0.42,
      fontSize: fitFontSize(pillTitle, 52, 16.5, 11),
      bold: true,
      color: theme.textHex,
      align: 'left',
      valign: 'middle',
      fontFace: pptFont,
      wrap: true,
      fit: 'shrink',
    });
    slide.addShape(pres.ShapeType.line, {
      x: 0.5,
      y: topOffset + 0.65,
      w: 9.0,
      h: 0,
      line: { color: theme.accentHex, width: 1.5 },
    });
    return;
  }

  if (variant === 'diagonal_hero') {
    slide.addShape(pres.ShapeType.rect, {
      x: 0.45,
      y: topOffset + 0.06,
      w: 1.05,
      h: 0.52,
      fill: { color: theme.accentHex },
    });
    slide.addText(String(slideIdx + 1).padStart(2, '0'), {
      x: 0.45,
      y: topOffset + 0.06,
      w: 1.05,
      h: 0.52,
      fontSize: 16,
      bold: true,
      color: 'FFFFFF',
      align: 'center',
      valign: 'middle',
      fontFace: pptFont,
    });
    slide.addShape(pres.ShapeType.rect, {
      x: 1.54,
      y: topOffset + 0.06,
      w: 8.01,
      h: 0.52,
      fill: { color: theme.pillHeaderBgHex },
    });
    slide.addText(pillTitle, {
      x: 1.7,
      y: topOffset + 0.08,
      w: 7.7,
      h: 0.48,
      fontSize: fitFontSize(pillTitle, 50, 15, 10.5),
      bold: true,
      color: 'FFFFFF',
      align: 'left',
      valign: 'middle',
      fontFace: pptFont,
      wrap: true,
      fit: 'shrink',
    });
    return;
  }

  if (variant === 'bento_modern' || variant === 'blueprint_tech') {
    slide.addShape(pres.ShapeType.rect, {
      x: 0.5,
      y: topOffset + 0.06,
      w: 9.0,
      h: 0.54,
      fill: { color: theme.pillHeaderBgHex },
      line: { color: theme.accentHex, width: variant === 'blueprint_tech' ? 1.5 : 1 },
    });
    slide.addText(
      variant === 'blueprint_tech'
        ? `[${String(slideIdx + 1).padStart(2, '0')}]  ${pillTitle}`
        : pillTitle,
      {
        x: 0.68,
        y: topOffset + 0.08,
        w: 8.64,
        h: 0.5,
        fontSize: fitFontSize(pillTitle, 52, 15, 10.5),
        bold: true,
        color: 'FFFFFF',
        align: 'left',
        valign: 'middle',
        fontFace: pptFont,
        wrap: true,
        fit: 'shrink',
      }
    );
    return;
  }

  if (variant === 'chalkboard_sketch') {
    slide.addText(pillTitle, {
      x: 0.55,
      y: topOffset + 0.04,
      w: 8.9,
      h: 0.48,
      fontSize: fitFontSize(pillTitle, 52, 17, 11),
      bold: true,
      color: theme.textHex,
      align: 'center',
      valign: 'middle',
      fontFace: pptFont,
      wrap: true,
      fit: 'shrink',
    });
    slide.addShape(pres.ShapeType.line, {
      x: 1.8,
      y: topOffset + 0.56,
      w: 6.4,
      h: 0,
      line: { color: theme.accentHex, width: 2, dashType: 'dash' },
    });
    return;
  }

  // Default classic_frame rounded pill header
  slide.addShape(pres.ShapeType.roundRect, {
    x: 0.55,
    y: topOffset + 0.06,
    w: 8.9,
    h: 0.54,
    fill: { color: theme.pillHeaderBgHex },
    line: { color: theme.accentHex, width: 1.75 },
  });
  slide.addText(pillTitle, {
    x: 0.7,
    y: topOffset + 0.08,
    w: 8.6,
    h: 0.5,
    fontSize: fitFontSize(pillTitle, 52, 15.5, 11),
    bold: true,
    color: 'FFFFFF',
    align: 'center',
    valign: 'middle',
    fontFace: pptFont,
    wrap: true,
    fit: 'shrink',
  });
}

export async function exportDeckToPptx(
  deck: LectureSlideDeck,
  config: PresentationExportConfig,
  onProgress?: (current: number, total: number) => void
): Promise<string> {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_16x9';
  pres.title = deck.chapterTitle;
  pres.subject = deck.subject;

  const { theme } = config;
  const { pptFont } = resolveSlideFonts(config);
  const slides = deck.slides || [];
  const totalSlides = slides.length;

  for (let idx = 0; idx < slides.length; idx++) {
    if (idx > 0 && idx % 25 === 0) {
      onProgress?.(idx, totalSlides);
      await new Promise((r) => setTimeout(r, 0));
    }

    const s = slides[idx];
    const slide = pres.addSlide();
    applyTransitionHint(slide, config.transitionStyle, idx);
    if (s.speakerScript) {
      try {
        slide.addNotes(s.speakerScript);
      } catch {
        // Ignore if notes API unavailable
      }
    }

    const variant = resolveSlideDesignVariant(s, idx, config);
    const topOffset = config.includeHeader ? 0.42 : 0.14;
    const isCover = s.layout === 'cover';
    const isPyq = s.layout === 'pyq_mcq';

    if (isCover) {
      slide.background = { color: theme.coverBgHex };
      applyPptxVariantChrome(slide, pres, variant, theme, true, false);

      if (variant !== 'editorial_magazine') {
        slide.addShape(pres.ShapeType.rect, {
          x: 0.35,
          y: config.includeHeader ? 0.5 : 0.28,
          w: 9.3,
          h: config.includeFooter ? 4.55 : 4.9,
          fill: { color: theme.coverBgHex, transparency: 100 },
          line: {
            color: theme.accentHex,
            width: variant === 'blueprint_tech' ? 1.2 : 2,
            dashType: variant === 'chalkboard_sketch' ? 'dash' : 'solid',
          },
        });
      }

      slide.addShape(pres.ShapeType.roundRect, {
        x: 2.7,
        y: topOffset + 0.34,
        w: 4.6,
        h: 0.42,
        fill: { color: theme.bannerBadgeHex },
        line: { color: 'FBBF24', width: 1.5 },
      });
      slide.addText((s.ribbonTag || deck.seriesBadge || 'MASTER BATCH').toUpperCase(), {
        x: 2.7,
        y: topOffset + 0.34,
        w: 4.6,
        h: 0.42,
        fontSize: 12.5,
        bold: true,
        color: 'FFFFFF',
        align: 'center',
        valign: 'middle',
        fontFace: pptFont,
        fit: 'shrink',
      });

      slide.addText((deck.subject || 'GENERAL STUDIES').toUpperCase(), {
        x: 0.8,
        y: topOffset + 0.98,
        w: 8.4,
        h: 0.62,
        fontSize: fitFontSize(deck.subject, 24, 26, 17),
        bold: true,
        color: 'FBBF24',
        align: 'center',
        valign: 'middle',
        fontFace: pptFont,
        fit: 'shrink',
      });

      slide.addShape(pres.ShapeType.roundRect, {
        x: 3.55,
        y: topOffset + 1.72,
        w: 2.9,
        h: 0.4,
        fill: { color: theme.pillHeaderBgHex },
        line: { color: theme.accentHex, width: 1.5 },
      });
      slide.addText((deck.lectureLabel || 'LECTURE - 1').toUpperCase(), {
        x: 3.55,
        y: topOffset + 1.72,
        w: 2.9,
        h: 0.4,
        fontSize: 12.5,
        bold: true,
        color: 'FFFFFF',
        align: 'center',
        valign: 'middle',
        fontFace: pptFont,
        fit: 'shrink',
      });

      const coverTitle = (s.title || deck.chapterTitle).toUpperCase();
      slide.addText(coverTitle, {
        x: 0.7,
        y: topOffset + 2.26,
        w: 8.6,
        h: 1.15,
        fontSize: fitFontSize(coverTitle, 28, 36, 20),
        bold: true,
        color: 'FFFFFF',
        align: 'center',
        valign: 'middle',
        fontFace: pptFont,
        wrap: true,
        fit: 'shrink',
      });

      if (s.subtitle) {
        slide.addText(s.subtitle, {
          x: 1.0,
          y: topOffset + 3.48,
          w: 8.0,
          h: 0.48,
          fontSize: fitFontSize(s.subtitle, 70, 12, 9.5),
          color: 'CBD5E1',
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
      }

      if (config.aiStylePrompt.trim()) {
        slide.addText(`Theme: ${config.aiStylePrompt.trim().slice(0, 72)}`, {
          x: 1.2,
          y: topOffset + 3.96,
          w: 7.6,
          h: 0.28,
          fontSize: 9,
          italic: true,
          color: 'FDE68A',
          align: 'center',
          fontFace: pptFont,
          fit: 'shrink',
        });
      }

      addStartToEndHeaderFooter(slide, pres, config, idx, totalSlides, true, pptFont);
      continue;
    }

    if (isPyq && s.mcq) {
      slide.background = { color: theme.pyqBodyBgHex };
      const mcq = s.mcq;

      const pyqBannerY = config.includeHeader ? 0.34 : 0;
      if (config.includePyqBanner) {
        slide.addShape(pres.ShapeType.rect, {
          x: 0,
          y: pyqBannerY,
          w: 10,
          h: 0.52,
          fill: { color: theme.bannerBgHex },
        });
        const subj = (deck.pyqBannerSubject || deck.subject || 'TOPIC').toUpperCase();
        slide.addText(`${config.pyqBannerPrefix} [${subj}] ${config.pyqBannerSuffix}`, {
          x: 0.3,
          y: pyqBannerY + 0.04,
          w: 7.4,
          h: 0.44,
          fontSize: 13,
          bold: true,
          color: 'FFFFFF',
          valign: 'middle',
          fontFace: pptFont,
          fit: 'shrink',
        });
        slide.addShape(pres.ShapeType.roundRect, {
          x: 7.9,
          y: pyqBannerY + 0.08,
          w: 1.85,
          h: 0.36,
          fill: { color: theme.bannerBadgeHex },
        });
        slide.addText(`PYQ #${mcq.qNumber}`, {
          x: 7.9,
          y: pyqBannerY + 0.08,
          w: 1.85,
          h: 0.36,
          fontSize: 11,
          bold: true,
          color: 'FFFFFF',
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
        });
      }

      const contentStartY = pyqBannerY + (config.includePyqBanner ? 0.6 : 0.16);
      const qEn = mcq.questionEn || '';
      const qHi = config.showHindiBilingual && mcq.questionHi ? mcq.questionHi : '';
      const questionFull = qHi ? `Q${mcq.qNumber}. ${qEn}\n${qHi}` : `Q${mcq.qNumber}. ${qEn}`;

      slide.addText(questionFull, {
        x: 0.45,
        y: contentStartY,
        w: 9.1,
        h: qHi ? 1.08 : 0.82,
        fontSize: fitFontSize(questionFull, qHi ? 180 : 120, qHi ? 12.5 : 14, 9.5),
        bold: true,
        color: theme.pyqTextHex,
        valign: 'top',
        fontFace: pptFont,
        wrap: true,
        fit: 'shrink',
      });

      const tagY = contentStartY + (qHi ? 1.1 : 0.85);
      if (mcq.examTag) {
        slide.addText(mcq.examTag, {
          x: 0.45,
          y: tagY,
          w: 9.1,
          h: 0.24,
          fontSize: 9.5,
          bold: true,
          color: 'EA580C',
          fontFace: pptFont,
          fit: 'shrink',
        });
      }

      const optStartY = tagY + (mcq.examTag ? 0.3 : 0.08);
      const optH = 0.47;
      const optGap = 0.07;

      (mcq.optionsEn || []).slice(0, 4).forEach((optEn, oIdx) => {
        const isCorrect = config.showAnswerOnQuestionSlide && oIdx === mcq.correctIndex;
        const optHi =
          config.showHindiBilingual && mcq.optionsHi?.[oIdx] ? mcq.optionsHi[oIdx] : '';
        const yPos = optStartY + oIdx * (optH + optGap);
        const letter = String.fromCharCode(65 + oIdx);

        slide.addShape(pres.ShapeType.roundRect, {
          x: 0.45,
          y: yPos,
          w: 9.1,
          h: optH,
          fill: { color: isCorrect ? 'DCFCE7' : 'F8FAFC' },
          line: { color: isCorrect ? '16A34A' : 'CBD5E1', width: isCorrect ? 1.8 : 1 },
        });

        const labelText =
          optHi && optHi !== optEn
            ? `${letter}) ${optEn} / ${optHi}${isCorrect ? ' ✓' : ''}`
            : `${letter}) ${optEn}${isCorrect ? ' ✓' : ''}`;

        slide.addText(labelText, {
          x: 0.62,
          y: yPos,
          w: 8.76,
          h: optH,
          fontSize: fitFontSize(labelText, 75, 11.5, 8.5),
          bold: isCorrect,
          color: isCorrect ? '14532D' : '1E293B',
          valign: 'middle',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
      });

      if (
        config.showAnswerOnQuestionSlide &&
        config.showExplanations &&
        (mcq.explanationEn || mcq.explanationHi)
      ) {
        const expText =
          config.showHindiBilingual && mcq.explanationHi
            ? `${mcq.explanationEn || ''} (${mcq.explanationHi})`
            : mcq.explanationEn || mcq.explanationHi || '';
        slide.addShape(pres.ShapeType.roundRect, {
          x: 0.45,
          y: 4.58,
          w: 9.1,
          h: 0.6,
          fill: { color: 'FEF3C7' },
          line: { color: 'F59E0B', width: 1 },
        });
        const cleanExp = `Explanation: ${expText.replace(/\*\*/g, '')}`;
        slide.addText(cleanExp.slice(0, 210), {
          x: 0.58,
          y: 4.6,
          w: 8.84,
          h: 0.56,
          fontSize: fitFontSize(cleanExp, 140, 9.5, 7.8),
          color: '78350F',
          valign: 'middle',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
      }

      addStartToEndHeaderFooter(slide, pres, config, idx, totalSlides, false, pptFont);
      continue;
    }

    slide.background = { color: theme.bgHex };
    applyPptxVariantChrome(slide, pres, variant, theme, false, false);

    if (s.layout === 'thank_you') {
      slide.addShape(pres.ShapeType.roundRect, {
        x: 1.5,
        y: 1.4,
        w: 7.0,
        h: 2.6,
        fill: { color: theme.cardBgHex },
        line: { color: theme.accentHex, width: 2 },
      });
      slide.addText(s.title || 'Thank You!', {
        x: 1.7,
        y: 1.72,
        w: 6.6,
        h: 0.95,
        fontSize: 40,
        bold: true,
        color: theme.textHex,
        align: 'center',
        valign: 'middle',
        fontFace: pptFont,
        fit: 'shrink',
      });
      if (config.showHindiBilingual && s.titleHindi) {
        slide.addText(s.titleHindi, {
          x: 1.7,
          y: 2.7,
          w: 6.6,
          h: 0.48,
          fontSize: 19,
          bold: true,
          color: theme.hindiAccentHex,
          align: 'center',
          fontFace: pptFont,
          fit: 'shrink',
        });
      }
      if (s.subtitle) {
        slide.addText(s.subtitle, {
          x: 1.7,
          y: 3.25,
          w: 6.6,
          h: 0.45,
          fontSize: 12,
          color: theme.accentHex,
          align: 'center',
          fontFace: pptFont,
          fit: 'shrink',
        });
      }
      addStartToEndHeaderFooter(slide, pres, config, idx, totalSlides, false, pptFont);
      continue;
    }

    // Variant-aware Slide Header
    const pillTitle =
      config.showHindiBilingual && s.titleHindi
        ? `${s.title}  /  ${s.titleHindi}`
        : s.title;

    renderPptxVariantHeader(
      slide,
      pres,
      variant,
      theme,
      pillTitle,
      s.ribbonTag || '',
      topOffset,
      idx,
      pptFont
    );

    const bodyTop = topOffset + 0.76;
    const tileShape =
      variant === 'blueprint_tech' || variant === 'editorial_magazine'
        ? pres.ShapeType.rect
        : pres.ShapeType.roundRect;

    if (s.layout === 'theory_deep' && s.theoryBox) {
      const tb = s.theoryBox;
      const defText =
        config.showHindiBilingual && tb.definitionHi
          ? `${tb.definitionEn}\n${tb.definitionHi}`
          : tb.definitionEn;

      slide.addShape(tileShape, {
        x: 0.5,
        y: bodyTop,
        w: 9.0,
        h: 0.92,
        fill: { color: theme.cardBgHex },
        line: { color: theme.accentHex, width: 1.4 },
      });
      slide.addText(defText, {
        x: 0.68,
        y: bodyTop + 0.05,
        w: 8.64,
        h: 0.82,
        fontSize: fitFontSize(defText, 145, 11.2, 8.5),
        bold: true,
        color: theme.textHex,
        valign: 'middle',
        fontFace: pptFont,
        wrap: true,
        fit: 'shrink',
      });

      let ptsTop = bodyTop + 1.0;
      if (tb.formulaOrRule) {
        slide.addShape(tileShape, {
          x: 0.5,
          y: ptsTop,
          w: 9.0,
          h: 0.4,
          fill: { color: theme.bannerBgHex },
          line: { color: theme.accentHex, width: 1 },
        });
        slide.addText(tb.formulaOrRule, {
          x: 0.65,
          y: ptsTop + 0.02,
          w: 8.7,
          h: 0.36,
          fontSize: fitFontSize(tb.formulaOrRule, 75, 10.5, 8.2),
          bold: true,
          color: 'FDE68A',
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
          fit: 'shrink',
        });
        ptsTop += 0.48;
      }

      const pts = (tb.keyPointsEn || []).slice(0, 3);
      const hasBottomStrip = Boolean(tb.examTipEn || tb.realWorldExampleEn);
      const availH = (hasBottomStrip ? 4.42 : 4.9) - ptsTop;
      const ptsGap = 0.07;
      const rowH = Math.min(0.68, (availH - ptsGap * Math.max(pts.length - 1, 0)) / Math.max(pts.length, 1));

      pts.forEach((ptEn, pIdx) => {
        const ptHi = config.showHindiBilingual && tb.keyPointsHi?.[pIdx] ? tb.keyPointsHi[pIdx] : '';
        const yPos = ptsTop + pIdx * (rowH + ptsGap);
        const fullPt = ptHi ? `▸ ${ptEn}  |  ${ptHi}` : `▸ ${ptEn}`;
        slide.addShape(tileShape, {
          x: 0.5,
          y: yPos,
          w: 9.0,
          h: rowH,
          fill: { color: theme.pyqBodyBgHex },
          line: { color: 'CBD5E1', width: 0.8 },
        });
        slide.addText(fullPt, {
          x: 0.66,
          y: yPos + 0.03,
          w: 8.68,
          h: rowH - 0.06,
          fontSize: fitFontSize(fullPt, 120, 10.2, 7.8),
          color: theme.pyqTextHex,
          valign: 'middle',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
      });

      if (hasBottomStrip) {
        const parts: string[] = [];
        if (tb.realWorldExampleEn) {
          parts.push(
            `Example: ${tb.realWorldExampleEn}${
              config.showHindiBilingual && tb.realWorldExampleHi ? ` (${tb.realWorldExampleHi})` : ''
            }`
          );
        }
        if (tb.examTipEn) {
          parts.push(
            `Tip: ${tb.examTipEn}${config.showHindiBilingual && tb.examTipHi ? ` (${tb.examTipHi})` : ''}`
          );
        }
        const tipFull = parts.join('   •   ');
        slide.addShape(tileShape, {
          x: 0.5,
          y: 4.5,
          w: 9.0,
          h: 0.62,
          fill: { color: 'FEF3C7' },
          line: { color: 'D97706', width: 1.2 },
        });
        slide.addText(tipFull, {
          x: 0.66,
          y: 4.52,
          w: 8.68,
          h: 0.58,
          fontSize: fitFontSize(tipFull, 140, 9.5, 7.5),
          bold: true,
          color: '78350F',
          valign: 'middle',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
      }
    } else if (s.layout === 'concept_mindmap' && s.mindmapNodes?.length) {
      // Central Hub + 4 Corner Connected Concept Spokes
      const nodes = s.mindmapNodes.slice(0, 4);
      const centerLabel =
        config.showHindiBilingual && s.mindmapCenterHi
          ? `${s.mindmapCenter || s.title}\n${s.mindmapCenterHi}`
          : s.mindmapCenter || s.title;

      // Cross connector lines
      slide.addShape(pres.ShapeType.line, {
        x: 2.35,
        y: bodyTop + 1.05,
        w: 5.3,
        h: 1.85,
        line: { color: theme.accentHex, width: 1.6, dashType: 'dash' },
      });
      slide.addShape(pres.ShapeType.line, {
        x: 2.35,
        y: bodyTop + 1.05,
        w: 5.3,
        h: 1.85,
        flipV: true,
        line: { color: theme.accentHex, width: 1.6, dashType: 'dash' },
      });

      const positions = [
        { x: 0.45, y: bodyTop + 0.05 },
        { x: 5.85, y: bodyTop + 0.05 },
        { x: 0.45, y: bodyTop + 2.18 },
        { x: 5.85, y: bodyTop + 2.18 },
      ];
      nodes.forEach((n, nIdx) => {
        const pos = positions[nIdx];
        slide.addShape(tileShape, {
          x: pos.x,
          y: pos.y,
          w: 3.7,
          h: 1.72,
          fill: { color: theme.cardBgHex },
          line: { color: theme.accentHex, width: 1.4 },
        });
        const nodeHeading =
          config.showHindiBilingual && n.labelHindi ? `${n.label} / ${n.labelHindi}` : n.label;
        slide.addText(nodeHeading, {
          x: pos.x + 0.14,
          y: pos.y + 0.06,
          w: 3.42,
          h: 0.42,
          fontSize: fitFontSize(nodeHeading, 34, 11.5, 8.5),
          bold: true,
          color: theme.secondaryHex,
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
        const nodeDetail =
          config.showHindiBilingual && n.detailHi ? `${n.detailEn}\n${n.detailHi}` : n.detailEn;
        slide.addText(nodeDetail, {
          x: pos.x + 0.14,
          y: pos.y + 0.5,
          w: 3.42,
          h: 1.14,
          fontSize: fitFontSize(nodeDetail, 110, 9.8, 7.6),
          color: theme.textHex,
          valign: 'top',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
      });

      // Center Hub on top
      slide.addShape(pres.ShapeType.roundRect, {
        x: 3.7,
        y: bodyTop + 1.38,
        w: 2.6,
        h: 1.18,
        fill: { color: theme.pillHeaderBgHex },
        line: { color: theme.accentHex, width: 2.2 },
      });
      slide.addText(centerLabel, {
        x: 3.82,
        y: bodyTop + 1.44,
        w: 2.36,
        h: 1.06,
        fontSize: fitFontSize(centerLabel, 32, 12.5, 8.5),
        bold: true,
        color: 'FFFFFF',
        align: 'center',
        valign: 'middle',
        fontFace: pptFont,
        wrap: true,
        fit: 'shrink',
      });
    } else if (s.layout === 'cause_effect_chain' && s.chainSteps?.length) {
      const steps = s.chainSteps.slice(0, 3);
      const count = steps.length;
      const boxW = count === 3 ? 2.86 : 4.25;
      const arrowW = 0.28;
      const gap = 0.08;
      const totalUsed = count * boxW + (count - 1) * (arrowW + gap * 2);
      const startX = (10 - totalUsed) / 2;

      steps.forEach((st, stIdx) => {
        const bx = startX + stIdx * (boxW + arrowW + gap * 2);
        slide.addShape(tileShape, {
          x: bx,
          y: bodyTop + 0.1,
          w: boxW,
          h: 3.72,
          fill: { color: theme.cardBgHex },
          line: { color: theme.accentHex, width: 1.5 },
        });
        slide.addShape(pres.ShapeType.rect, {
          x: bx,
          y: bodyTop + 0.1,
          w: boxW,
          h: 0.42,
          fill: { color: stIdx === 0 ? theme.pillHeaderBgHex : stIdx === 1 ? theme.secondaryHex : theme.bannerBadgeHex },
        });
        slide.addText(st.stage.toUpperCase(), {
          x: bx + 0.1,
          y: bodyTop + 0.12,
          w: boxW - 0.2,
          h: 0.38,
          fontSize: 10,
          bold: true,
          color: 'FFFFFF',
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
          fit: 'shrink',
        });
        const stepTitle =
          config.showHindiBilingual && st.titleHindi ? `${st.title}\n${st.titleHindi}` : st.title;
        slide.addText(stepTitle, {
          x: bx + 0.14,
          y: bodyTop + 0.62,
          w: boxW - 0.28,
          h: 0.72,
          fontSize: fitFontSize(stepTitle, 32, 12.5, 9),
          bold: true,
          color: theme.textHex,
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
        const stepDetail =
          config.showHindiBilingual && st.detailHi ? `${st.detailEn}\n\n${st.detailHi}` : st.detailEn;
        slide.addText(stepDetail, {
          x: bx + 0.16,
          y: bodyTop + 1.42,
          w: boxW - 0.32,
          h: 2.28,
          fontSize: fitFontSize(stepDetail, 120, 10.5, 8),
          color: theme.pyqTextHex,
          valign: 'top',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });

        if (stIdx < count - 1) {
          slide.addShape(pres.ShapeType.rightArrow, {
            x: bx + boxW + gap,
            y: bodyTop + 1.75,
            w: arrowW,
            h: 0.34,
            fill: { color: theme.accentHex },
          });
        }
      });
    } else if (s.layout === 'infographic_stats' && s.statTiles?.length) {
      const tiles = s.statTiles.slice(0, 4);
      const tileW = 4.42;
      const tileH = 1.54;
      tiles.forEach((t, tIdx) => {
        const col = tIdx % 2;
        const row = Math.floor(tIdx / 2);
        const tx = col === 0 ? 0.45 : 5.13;
        const ty = bodyTop + row * (tileH + 0.14);
        slide.addShape(tileShape, {
          x: tx,
          y: ty,
          w: tileW,
          h: tileH,
          fill: { color: theme.cardBgHex },
          line: { color: theme.accentHex, width: 1.5 },
        });
        slide.addText(t.value, {
          x: tx + 0.18,
          y: ty + 0.1,
          w: tileW - 0.36,
          h: 0.48,
          fontSize: fitFontSize(t.value, 14, 22, 13),
          bold: true,
          color: theme.accentHex,
          fontFace: pptFont,
          fit: 'shrink',
        });
        const labelFull =
          config.showHindiBilingual && t.labelHindi ? `${t.label} · ${t.labelHindi}` : t.label;
        slide.addText(labelFull, {
          x: tx + 0.18,
          y: ty + 0.56,
          w: tileW - 0.36,
          h: 0.32,
          fontSize: fitFontSize(labelFull, 34, 11.5, 8.8),
          bold: true,
          color: theme.textHex,
          fontFace: pptFont,
          fit: 'shrink',
        });
        const subFull =
          config.showHindiBilingual && t.subtextHi ? `${t.subtextEn} (${t.subtextHi})` : t.subtextEn;
        slide.addText(subFull, {
          x: tx + 0.18,
          y: ty + 0.88,
          w: tileW - 0.36,
          h: 0.6,
          fontSize: fitFontSize(subFull, 95, 9.5, 7.6),
          color: theme.hindiAccentHex,
          valign: 'top',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
      });

      if (s.statTakeawayEn || s.statTakeawayHi) {
        const takeawayTxt =
          config.showHindiBilingual && s.statTakeawayHi
            ? `${s.statTakeawayEn || ''} · ${s.statTakeawayHi}`
            : s.statTakeawayEn || s.statTakeawayHi || '';
        slide.addShape(tileShape, {
          x: 0.45,
          y: bodyTop + 3.42,
          w: 9.1,
          h: 0.52,
          fill: { color: theme.bannerBgHex },
          line: { color: theme.accentHex, width: 1.2 },
        });
        slide.addText(takeawayTxt, {
          x: 0.62,
          y: bodyTop + 3.44,
          w: 8.76,
          h: 0.48,
          fontSize: fitFontSize(takeawayTxt, 110, 10.5, 8),
          bold: true,
          color: 'FDE68A',
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
          fit: 'shrink',
        });
      }
    } else if (s.layout === 'case_study_story' && s.caseStudy) {
      const cs = s.caseStudy;
      const colW = 4.42;
      // Left: Scenario Story
      slide.addShape(tileShape, {
        x: 0.45,
        y: bodyTop,
        w: colW,
        h: 3.85,
        fill: { color: theme.cardBgHex },
        line: { color: theme.accentHex, width: 1.5 },
      });
      slide.addShape(pres.ShapeType.rect, {
        x: 0.45,
        y: bodyTop,
        w: colW,
        h: 0.5,
        fill: { color: theme.pillHeaderBgHex },
      });
      const scTitle =
        config.showHindiBilingual && cs.scenarioTitleHi
          ? `${cs.scenarioTitle} / ${cs.scenarioTitleHi}`
          : cs.scenarioTitle;
      slide.addText(scTitle, {
        x: 0.6,
        y: bodyTop + 0.04,
        w: colW - 0.3,
        h: 0.42,
        fontSize: fitFontSize(scTitle, 32, 11.5, 8.5),
        bold: true,
        color: 'FFFFFF',
        valign: 'middle',
        fontFace: pptFont,
        fit: 'shrink',
      });
      const storyTxt =
        config.showHindiBilingual && cs.storyHi ? `${cs.storyEn}\n\n${cs.storyHi}` : cs.storyEn;
      slide.addText(storyTxt, {
        x: 0.62,
        y: bodyTop + 0.62,
        w: colW - 0.34,
        h: 3.1,
        fontSize: fitFontSize(storyTxt, 175, 11, 8.2),
        color: theme.textHex,
        valign: 'top',
        fontFace: pptFont,
        wrap: true,
        fit: 'shrink',
      });

      // Right: Why It Matters + Key Takeaways
      slide.addShape(tileShape, {
        x: 5.13,
        y: bodyTop,
        w: colW,
        h: 3.85,
        fill: { color: theme.pyqBodyBgHex },
        line: { color: theme.secondaryHex, width: 1.5 },
      });
      slide.addShape(pres.ShapeType.rect, {
        x: 5.13,
        y: bodyTop,
        w: colW,
        h: 0.5,
        fill: { color: theme.secondaryHex },
      });
      slide.addText('WHY IT MATTERS & EXAM TAKEAWAYS', {
        x: 5.28,
        y: bodyTop + 0.04,
        w: colW - 0.3,
        h: 0.42,
        fontSize: 10.5,
        bold: true,
        color: 'FFFFFF',
        valign: 'middle',
        fontFace: pptFont,
      });
      const whyTxt =
        config.showHindiBilingual && cs.whyItMattersHi
          ? `${cs.whyItMattersEn}\n${cs.whyItMattersHi}`
          : cs.whyItMattersEn;
      slide.addText(whyTxt, {
        x: 5.28,
        y: bodyTop + 0.6,
        w: colW - 0.3,
        h: 1.35,
        fontSize: fitFontSize(whyTxt, 130, 10.5, 8),
        bold: true,
        color: theme.pyqTextHex,
        valign: 'top',
        fontFace: pptFont,
        wrap: true,
        fit: 'shrink',
      });
      const takeawaysCombined = (cs.takeawaysEn || [])
        .slice(0, 3)
        .map((tk, i) => {
          const tkHi = config.showHindiBilingual && cs.takeawaysHi?.[i] ? ` (${cs.takeawaysHi[i]})` : '';
          return `✓ ${tk}${tkHi}`;
        })
        .join('\n\n');
      slide.addText(takeawaysCombined, {
        x: 5.28,
        y: bodyTop + 2.02,
        w: colW - 0.3,
        h: 1.72,
        fontSize: fitFontSize(takeawaysCombined, 130, 10, 7.8),
        color: theme.hindiAccentHex,
        valign: 'top',
        fontFace: pptFont,
        wrap: true,
        fit: 'shrink',
      });
    } else if (s.layout === 'english_grammar' && s.theoryBox) {
      const tb = s.theoryBox;
      if (tb.formulaOrRule) {
        slide.addShape(tileShape, {
          x: 0.5,
          y: bodyTop,
          w: 9.0,
          h: 0.56,
          fill: { color: theme.bannerBgHex },
          line: { color: 'FBBF24', width: 1.5 },
        });
        slide.addText(tb.formulaOrRule, {
          x: 0.68,
          y: bodyTop + 0.03,
          w: 8.64,
          h: 0.5,
          fontSize: fitFontSize(tb.formulaOrRule, 75, 12, 9),
          bold: true,
          color: 'FDE68A',
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
          fit: 'shrink',
        });
      }

      const gridY = bodyTop + (tb.formulaOrRule ? 0.68 : 0);
      const colW = 4.4;
      slide.addShape(tileShape, {
        x: 0.5,
        y: gridY,
        w: colW,
        h: 2.25,
        fill: { color: 'ECFDF5' },
        line: { color: '16A34A', width: 1.3 },
      });
      slide.addText('CORRECT USAGE ✓', {
        x: 0.66,
        y: gridY + 0.08,
        w: colW - 0.32,
        h: 0.3,
        fontSize: 10.5,
        bold: true,
        color: '166534',
        fontFace: pptFont,
      });
      const correctTxt = (tb.examplesCorrect || tb.keyPointsEn || []).slice(0, 3).join('\n\n');
      slide.addText(correctTxt, {
        x: 0.66,
        y: gridY + 0.42,
        w: colW - 0.32,
        h: 1.72,
        fontSize: fitFontSize(correctTxt, 130, 10.5, 8.2),
        color: '14532D',
        valign: 'top',
        fontFace: pptFont,
        wrap: true,
        fit: 'shrink',
      });

      slide.addShape(tileShape, {
        x: 5.1,
        y: gridY,
        w: colW,
        h: 2.25,
        fill: { color: 'FFF1F2' },
        line: { color: 'E11D48', width: 1.3 },
      });
      slide.addText('COMMON ERROR TRAPS ✗ → ✓', {
        x: 5.26,
        y: gridY + 0.08,
        w: colW - 0.32,
        h: 0.3,
        fontSize: 10.5,
        bold: true,
        color: '9F1239',
        fontFace: pptFont,
      });
      const errTxt = (tb.examplesError || []).slice(0, 3).join('\n\n') || tb.definitionEn;
      slide.addText(errTxt, {
        x: 5.26,
        y: gridY + 0.42,
        w: colW - 0.32,
        h: 1.72,
        fontSize: fitFontSize(errTxt, 130, 10.5, 8.2),
        color: '881337',
        valign: 'top',
        fontFace: pptFont,
        wrap: true,
        fit: 'shrink',
      });

      const bottomY = gridY + 2.38;
      if (tb.vocabItems && tb.vocabItems.length > 0) {
        const vocabStr = tb.vocabItems
          .slice(0, 3)
          .map((v) => `${v.word}: ${v.meaning}${v.synonym ? ` (${v.synonym})` : ''}`)
          .join('   •   ');
        slide.addShape(tileShape, {
          x: 0.5,
          y: bottomY,
          w: 9.0,
          h: 0.96,
          fill: { color: theme.cardBgHex },
          line: { color: theme.accentHex, width: 1.2 },
        });
        slide.addText(`VOCAB BOOSTER: ${vocabStr}`, {
          x: 0.66,
          y: bottomY + 0.05,
          w: 8.68,
          h: 0.86,
          fontSize: fitFontSize(vocabStr, 140, 10, 8),
          bold: true,
          color: theme.textHex,
          valign: 'middle',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
      } else if (tb.examTipEn) {
        slide.addShape(tileShape, {
          x: 0.5,
          y: bottomY,
          w: 9.0,
          h: 0.85,
          fill: { color: 'FEF3C7' },
          line: { color: 'D97706', width: 1 },
        });
        slide.addText(tb.examTipEn, {
          x: 0.66,
          y: bottomY + 0.05,
          w: 8.68,
          h: 0.75,
          fontSize: 10,
          bold: true,
          color: '78350F',
          valign: 'middle',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
      }
    } else if ((s.layout === 'flowchart_cards' || s.layout === 'timeline') && s.cards?.length) {
      const cards = s.cards.slice(0, 4);
      const count = cards.length;
      const marginX = 0.45;
      const totalW = 9.1;
      const gap = 0.22;
      const cardW = (totalW - gap * (count - 1)) / count;
      const cardH = 3.72;

      if (count > 1) {
        slide.addShape(pres.ShapeType.line, {
          x: marginX + cardW / 2,
          y: bodyTop + 0.26,
          w: totalW - cardW,
          h: 0,
          line: { color: theme.accentHex, width: 2.2 },
        });
      }

      cards.forEach((c, cIdx) => {
        const cx = marginX + cIdx * (cardW + gap);
        slide.addShape(tileShape, {
          x: cx,
          y: bodyTop + 0.45,
          w: cardW,
          h: cardH - 0.45,
          fill: { color: theme.cardBgHex },
          line: { color: theme.accentHex, width: 1.4 },
        });

        slide.addShape(pres.ShapeType.ellipse, {
          x: cx + cardW / 2 - 0.24,
          y: bodyTop + 0.02,
          w: 0.48,
          h: 0.48,
          fill: { color: theme.secondaryHex },
          line: { color: 'FFFFFF', width: 1.5 },
        });
        slide.addText(c.number || `${cIdx + 1}.`, {
          x: cx + cardW / 2 - 0.24,
          y: bodyTop + 0.02,
          w: 0.48,
          h: 0.48,
          fontSize: 11.5,
          bold: true,
          color: 'FFFFFF',
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
        });

        const hText =
          config.showHindiBilingual && c.headingHindi
            ? `${c.heading}\n${c.headingHindi}`
            : c.heading;

        slide.addText(hText, {
          x: cx + 0.12,
          y: bodyTop + 0.6,
          w: cardW - 0.24,
          h: 0.78,
          fontSize: fitFontSize(hText, 38, 12, 8.8),
          bold: true,
          color: theme.textHex,
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });

        slide.addShape(pres.ShapeType.line, {
          x: cx + 0.25,
          y: bodyTop + 1.44,
          w: cardW - 0.5,
          h: 0,
          line: { color: theme.accentHex, width: 1 },
        });

        slide.addText(c.bodyEn, {
          x: cx + 0.14,
          y: bodyTop + 1.54,
          w: cardW - 0.28,
          h: config.showHindiBilingual && c.bodyHi ? 1.02 : 1.92,
          fontSize: fitFontSize(c.bodyEn, 90, 10.5, 8),
          color: theme.textHex,
          align: 'left',
          valign: 'top',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });

        if (config.showHindiBilingual && c.bodyHi) {
          slide.addText(c.bodyHi, {
            x: cx + 0.14,
            y: bodyTop + 2.6,
            w: cardW - 0.28,
            h: 1.0,
            fontSize: fitFontSize(c.bodyHi, 90, 10, 7.8),
            color: theme.hindiAccentHex,
            align: 'left',
            valign: 'top',
            fontFace: pptFont,
            wrap: true,
            fit: 'shrink',
          });
        }
      });
    } else if (s.layout === 'comparison_two_col' && s.columns?.length) {
      const cols = s.columns.slice(0, 2);
      const colW = 4.42;
      cols.forEach((col, colIdx) => {
        const xPos = colIdx === 0 ? 0.45 : 5.13;
        slide.addShape(tileShape, {
          x: xPos,
          y: bodyTop,
          w: colW,
          h: 3.82,
          fill: { color: theme.cardBgHex },
          line: { color: theme.accentHex, width: 1.4 },
        });
        slide.addShape(pres.ShapeType.rect, {
          x: xPos,
          y: bodyTop,
          w: colW,
          h: 0.52,
          fill: { color: colIdx === 0 ? theme.pillHeaderBgHex : theme.secondaryHex },
        });
        const colTitle =
          config.showHindiBilingual && col.headerHindi
            ? `${col.header} / ${col.headerHindi}`
            : col.header;
        slide.addText(colTitle, {
          x: xPos + 0.15,
          y: bodyTop + 0.04,
          w: colW - 0.3,
          h: 0.44,
          fontSize: fitFontSize(colTitle, 32, 12.5, 9),
          bold: true,
          color: 'FFFFFF',
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
          fit: 'shrink',
        });

        (col.items || []).slice(0, 5).forEach((it, itemIdx) => {
          const iy = bodyTop + 0.64 + itemIdx * 0.6;
          const rowText =
            config.showHindiBilingual && it.hi ? `• ${it.en}\n  (${it.hi})` : `• ${it.en}`;
          slide.addText(rowText, {
            x: xPos + 0.16,
            y: iy,
            w: colW - 0.32,
            h: 0.56,
            fontSize: fitFontSize(rowText, 95, 10, 7.8),
            color: theme.textHex,
            valign: 'top',
            fontFace: pptFont,
            wrap: true,
            fit: 'shrink',
          });
        });
      });
    } else if (s.layout === 'answer_key' && s.answerRows?.length) {
      const rows = s.answerRows;
      const chunkSize = Math.ceil(rows.length / 2);
      const leftRows = rows.slice(0, chunkSize);
      const rightRows = rows.slice(chunkSize);

      const renderCol = (list: typeof rows, startX: number) => {
        const tableData: any[][] = [
          [
            { text: 'Q. No.', options: { bold: true, fill: { color: theme.pillHeaderBgHex }, color: 'FFFFFF', align: 'center' } },
            { text: 'Ans', options: { bold: true, fill: { color: theme.pillHeaderBgHex }, color: 'FFFFFF', align: 'center' } },
            { text: 'Key Reference', options: { bold: true, fill: { color: theme.pillHeaderBgHex }, color: 'FFFFFF', align: 'left' } },
          ],
          ...list.slice(0, 18).map((r) => [
            { text: `Q${r.qNo}`, options: { bold: true, align: 'center', color: theme.textHex } },
            { text: r.optionLetter, options: { bold: true, align: 'center', color: '15803D', fill: { color: 'DCFCE7' } } },
            { text: (r.answerText || '').slice(0, 40), options: { color: theme.textHex } },
          ]),
        ];
        slide.addTable(tableData, {
          x: startX,
          y: bodyTop,
          w: 4.4,
          fontSize: list.length > 12 ? 8 : 9.5,
          border: { pt: 1, color: theme.accentHex },
          fill: { color: theme.cardBgHex },
          fontFace: pptFont,
        });
      };

      renderCol(leftRows, 0.45);
      if (rightRows.length > 0) {
        renderCol(rightRows, 5.15);
      }
    } else {
      // bullet_sites & mnemonic_tricks layout
      if (s.ribbonTag) {
        slide.addShape(tileShape, {
          x: 0.55,
          y: bodyTop,
          w: 2.6,
          h: 0.4,
          fill: { color: s.layout === 'mnemonic_tricks' ? theme.accentHex : theme.bannerBadgeHex },
        });
        slide.addText(s.ribbonTag.toUpperCase(), {
          x: 0.55,
          y: bodyTop,
          w: 2.6,
          h: 0.4,
          fontSize: 11.5,
          bold: true,
          color: 'FFFFFF',
          align: 'center',
          valign: 'middle',
          fontFace: pptFont,
          fit: 'shrink',
        });
      }

      const bStartY = bodyTop + (s.ribbonTag ? 0.52 : 0.05);
      const bullets = (s.bullets || []).slice(0, 5);
      const rowH = Math.min(0.7, 3.35 / Math.max(bullets.length, 1));

      bullets.forEach((b, bIdx) => {
        const yPos = bStartY + bIdx * (rowH + 0.08);
        slide.addShape(tileShape, {
          x: 0.55,
          y: yPos,
          w: 8.9,
          h: rowH,
          fill: { color: b.highlight ? theme.cardBgHex : theme.pyqBodyBgHex },
          line: { color: b.highlight ? theme.accentHex : 'CBD5E1', width: b.highlight ? 1.5 : 0.75 },
        });
        const bText =
          config.showHindiBilingual && b.textHi
            ? `▸ ${b.textEn}\n   ${b.textHi}`
            : `▸ ${b.textEn}`;
        slide.addText(bText, {
          x: 0.72,
          y: yPos + 0.03,
          w: 8.56,
          h: rowH - 0.06,
          fontSize: fitFontSize(bText, 120, config.showHindiBilingual && b.textHi ? 10.5 : 12, 8),
          bold: Boolean(b.highlight),
          color: b.highlight ? theme.textHex : theme.pyqTextHex,
          valign: 'middle',
          fontFace: pptFont,
          wrap: true,
          fit: 'shrink',
        });
      });
    }

    addStartToEndHeaderFooter(slide, pres, config, idx, totalSlides, false, pptFont);
  }

  onProgress?.(totalSlides, totalSlides);
  const safeTitle = (deck.chapterTitle || 'lecture_presentation')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 48);
  const fileName = `${safeTitle}_QuizFlash.pptx`;
  await pres.writeFile({ fileName });
  return fileName;
}

export async function exportDeckElementToPdf(
  containerEl: HTMLElement,
  deckTitle: string,
  partSuffix?: string
): Promise<string> {
  const html2pdfMod: any = await import('html2pdf.js');
  const html2pdf = html2pdfMod.default || html2pdfMod;
  const safeTitle = (deckTitle || 'lecture_notes')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 48);
  const fileName = partSuffix
    ? `${safeTitle}_Lecture_${partSuffix}.pdf`
    : `${safeTitle}_Lecture_Slides.pdf`;

  const opt = {
    margin: 0,
    filename: fileName,
    image: { type: 'jpeg' as const, quality: 0.94 },
    html2canvas: {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    },
    jsPDF: {
      unit: 'in',
      format: [10, 5.625] as [number, number],
      orientation: 'landscape' as const,
    },
    pagebreak: { mode: ['css', 'legacy'] },
  };

  await html2pdf().set(opt).from(containerEl).save();
  return fileName;
}
