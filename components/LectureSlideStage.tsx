import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LectureSlide, LectureSlideDeck, SlideDesignVariant } from '../types';
import {
  PresentationExportConfig,
  SlideTransitionMode,
  resolveSlideDesignVariant,
  resolveSlideFonts,
} from '../services/presentationExportService';

interface LectureSlideCardViewProps {
  deck: LectureSlideDeck;
  slide: LectureSlide;
  slideIndex: number;
  totalSlides: number;
  config: PresentationExportConfig;
  forPdfExport?: boolean;
  revealMcqAnswerOverride?: boolean | null;
}

/**
 * Computes an adaptive pixel size so dense bilingual content scales down
 * cleanly instead of spilling outside cards or fixed 960x540 PDF bounds.
 */
function adaptiveFontPx(
  text: string | undefined,
  softCap: number,
  defaultPx: number,
  minPx: number
): number {
  const len = (text || '').trim().length;
  if (len <= softCap) return defaultPx;
  const ratio = softCap / len;
  return Math.max(minPx, Math.round(defaultPx * Math.pow(ratio, 0.5) * 10) / 10);
}

export const LectureSlideCardView: React.FC<LectureSlideCardViewProps> = ({
  deck,
  slide,
  slideIndex,
  totalSlides,
  config,
  forPdfExport = false,
  revealMcqAnswerOverride = null,
}) => {
  const { theme } = config;
  const { displayFont, bodyFont } = resolveSlideFonts(config);
  const designVariant: SlideDesignVariant = resolveSlideDesignVariant(slide, slideIndex, config);

  const isCover = slide.layout === 'cover';
  const isPyq = slide.layout === 'pyq_mcq';
  const isThankYou = slide.layout === 'thank_you';

  const cardShapeClass =
    designVariant === 'blueprint_tech'
      ? 'rounded-none'
      : designVariant === 'editorial_magazine'
        ? 'rounded-md'
        : designVariant === 'bento_modern'
          ? 'rounded-2xl'
          : 'rounded-xl';
  const cardBorderClass = designVariant === 'chalkboard_sketch' ? 'border-2 border-dashed' : 'border';

  const effectiveShowAnswer =
    !forPdfExport && typeof revealMcqAnswerOverride === 'boolean'
      ? revealMcqAnswerOverride
      : config.showAnswerOnQuestionSlide;

  const bgColor = isCover
    ? `#${theme.coverBgHex}`
    : isPyq
      ? `#${theme.pyqBodyBgHex}`
      : `#${theme.bgHex}`;
  const primaryText = isCover ? '#FFFFFF' : isPyq ? `#${theme.pyqTextHex}` : `#${theme.textHex}`;

  const containerStyle: React.CSSProperties = {
    backgroundColor: bgColor,
    color: primaryText,
    fontFamily: bodyFont,
    ...(forPdfExport
      ? { width: '960px', height: '540px', pageBreakAfter: 'always' as const }
      : {}),
  };

  const titleLine =
    config.showHindiBilingual && slide.titleHindi
      ? `${slide.title} / ${slide.titleHindi}`
      : slide.title;

  const uidPrefix = `${slide.id || 'sl'}_${slideIndex}_${forPdfExport ? 'pdf' : 'ui'}`.replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );

  return (
    <div
      style={containerStyle}
      className={`relative overflow-hidden flex flex-col justify-between select-none ${
        forPdfExport
          ? 'shrink-0'
          : 'w-full aspect-[16/9] rounded-xl shadow-lg border border-black/15'
      }`}
    >
      {/* Architectural Design Backdrop SVG (Distinct visual geometry per designVariant) */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        {designVariant === 'diagonal_hero' && (
          <svg viewBox="0 0 960 540" preserveAspectRatio="none" className="w-full h-full">
            <polygon
              points="700,0 960,0 960,210"
              fill={`#${theme.accentHex}`}
              opacity={isCover ? 0.24 : 0.14}
            />
            <polygon
              points="0,390 220,540 0,540"
              fill={`#${theme.secondaryHex}`}
              opacity={isCover ? 0.28 : 0.11}
            />
            <rect
              x="0"
              y="0"
              width="10"
              height="540"
              fill={`#${theme.accentHex}`}
              opacity="0.85"
            />
          </svg>
        )}

        {designVariant === 'editorial_magazine' && (
          <div className="w-full h-full relative">
            <div
              className="absolute inset-x-4 top-2.5 h-[2px] opacity-30"
              style={{ backgroundColor: `#${theme.accentHex}` }}
            />
            <div
              className="absolute inset-x-4 bottom-2.5 h-[2px] opacity-30"
              style={{ backgroundColor: `#${theme.accentHex}` }}
            />
            <div
              className="absolute top-3 bottom-3 left-3 w-[3px] opacity-35"
              style={{ backgroundColor: `#${theme.secondaryHex}` }}
            />
          </div>
        )}

        {designVariant === 'bento_modern' && (
          <svg viewBox="0 0 960 540" preserveAspectRatio="none" className="w-full h-full">
            <defs>
              <pattern
                id={`dots_${uidPrefix}`}
                width="24"
                height="24"
                patternUnits="userSpaceOnUse"
              >
                <circle
                  cx="3"
                  cy="3"
                  r="1.4"
                  fill={isCover ? '#FFFFFF' : `#${theme.accentHex}`}
                  opacity={isCover ? 0.22 : 0.24}
                />
              </pattern>
            </defs>
            <rect width="960" height="540" fill={`url(#dots_${uidPrefix})`} />
            <rect
              x="928"
              y="12"
              width="20"
              height="20"
              rx="4"
              fill={`#${theme.accentHex}`}
              opacity="0.32"
            />
          </svg>
        )}

        {designVariant === 'chalkboard_sketch' && (
          <svg viewBox="0 0 960 540" preserveAspectRatio="none" className="w-full h-full">
            <defs>
              <pattern
                id={`lines_${uidPrefix}`}
                width="40"
                height="28"
                patternUnits="userSpaceOnUse"
              >
                <line
                  x1="0"
                  y1="27"
                  x2="40"
                  y2="27"
                  stroke={isCover ? '#FFFFFF' : `#${theme.textHex}`}
                  strokeWidth="0.8"
                  opacity={isCover ? 0.14 : 0.09}
                />
              </pattern>
            </defs>
            <rect width="960" height="540" fill={`url(#lines_${uidPrefix})`} />
            <rect
              x="12"
              y="12"
              width="936"
              height="516"
              rx="8"
              fill="none"
              stroke={`#${theme.accentHex}`}
              strokeWidth="1.8"
              strokeDasharray="8 6"
              opacity="0.4"
            />
          </svg>
        )}

        {designVariant === 'blueprint_tech' && (
          <svg viewBox="0 0 960 540" preserveAspectRatio="none" className="w-full h-full">
            <defs>
              <pattern
                id={`grid_${uidPrefix}`}
                width="32"
                height="32"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 32 0 L 0 0 0 32"
                  fill="none"
                  stroke={isCover ? '#FFFFFF' : `#${theme.accentHex}`}
                  strokeWidth="0.7"
                  opacity={isCover ? 0.16 : 0.18}
                />
              </pattern>
            </defs>
            <rect width="960" height="540" fill={`url(#grid_${uidPrefix})`} />
            <path
              d="M 14 34 L 14 14 L 34 14 M 926 14 L 946 14 L 946 34 M 14 506 L 14 526 L 34 526 M 926 526 L 946 526 L 946 506"
              fill="none"
              stroke={`#${theme.accentHex}`}
              strokeWidth="2.4"
              opacity="0.65"
            />
          </svg>
        )}
      </div>

      {/* Subtle Diagonal Watermark */}
      {config.includeWatermark && config.watermarkText.trim() && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden"
          aria-hidden="true"
        >
          <span
            className="font-black uppercase tracking-[0.22em] -rotate-12 whitespace-nowrap text-center"
            style={{
              fontFamily: displayFont,
              fontSize: forPdfExport ? '46px' : 'clamp(20px, 4.2vw, 42px)',
              color: isCover ? '#FFFFFF' : '#475569',
              opacity: Math.max(0.04, Math.min(0.24, config.watermarkOpacity / 100)),
            }}
          >
            {config.watermarkText.trim()}
          </span>
        </div>
      )}

      {/* Optional Start-to-End Top Header Strip */}
      {config.includeHeader && config.headerText.trim() && (
        <div
          className="relative z-10 w-full px-4 py-1 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-bold shrink-0 overflow-hidden"
          style={{ backgroundColor: `#${theme.secondaryHex}`, color: '#FFFFFF' }}
        >
          <span className="truncate min-w-0">{config.headerText.trim()}</span>
          <span className="shrink-0 font-mono tabular-nums text-amber-200">
            {slideIndex + 1} / {totalSlides}
          </span>
        </div>
      )}

      {/* PYQ Top Banner */}
      {isPyq && config.includePyqBanner && (
        <div
          className="relative z-10 w-full px-4 py-1.5 flex items-center justify-between gap-3 shrink-0 border-b-2 overflow-hidden"
          style={{
            backgroundColor: `#${theme.bannerBgHex}`,
            borderColor: `#${theme.accentHex}`,
          }}
        >
          <div
            className="text-[11px] sm:text-[13px] font-extrabold text-white truncate min-w-0"
            style={{ fontFamily: displayFont }}
          >
            <span>{config.pyqBannerPrefix} </span>
            <span className="text-amber-400">
              {(deck.pyqBannerSubject || deck.subject || 'TOPIC').toUpperCase()}
            </span>
            <span> {config.pyqBannerSuffix}</span>
          </div>
          <span
            className="px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider text-white shrink-0 whitespace-nowrap"
            style={{ backgroundColor: `#${theme.bannerBadgeHex}` }}
          >
            PYQ #{slide.mcq?.qNumber || slideIndex}
          </span>
        </div>
      )}

      {/* MAIN SLIDE BODY */}
      <div className="relative z-10 flex-1 flex flex-col justify-center px-4 sm:px-7 py-2.5 min-h-0 min-w-0 overflow-hidden">
        {/* COVER SLIDE */}
        {isCover && (
          <div
            className="w-full h-full flex flex-col items-center justify-center text-center px-4 py-3 rounded-lg border-2 overflow-hidden min-h-0 min-w-0"
            style={{ borderColor: `#${theme.accentHex}` }}
          >
            <span
              className="px-4 py-1 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-widest text-white border border-amber-400 shadow-sm mb-2.5 max-w-full truncate shrink-0"
              style={{ backgroundColor: `#${theme.bannerBadgeHex}`, fontFamily: displayFont }}
            >
              {(slide.ribbonTag || deck.seriesBadge || 'MASTER BATCH').toUpperCase()}
            </span>

            <div
              className="text-sm sm:text-xl font-black uppercase tracking-wider mb-2 drop-shadow max-w-full truncate shrink-0"
              style={{ color: '#FBBF24', fontFamily: displayFont }}
            >
              {(deck.subject || 'GENERAL STUDIES').toUpperCase()}
            </div>

            <span
              className="px-4 py-1 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-wider text-white border mb-2.5 max-w-full truncate shrink-0"
              style={{
                backgroundColor: `#${theme.pillHeaderBgHex}`,
                borderColor: `#${theme.accentHex}`,
                fontFamily: displayFont,
              }}
            >
              {(deck.lectureLabel || 'LECTURE - 1').toUpperCase()}
            </span>

            <h2
              className="font-black uppercase tracking-tight leading-tight text-white max-w-3xl break-words px-2"
              style={{
                fontFamily: displayFont,
                fontSize: `${adaptiveFontPx(slide.title || deck.chapterTitle, 28, forPdfExport ? 34 : 32, 18)}px`,
              }}
            >
              {(slide.title || deck.chapterTitle).toUpperCase()}
            </h2>

            {config.showHindiBilingual && slide.titleHindi && (
              <p
                className="font-bold text-amber-300 mt-1 max-w-2xl break-words"
                style={{
                  fontSize: `${adaptiveFontPx(slide.titleHindi, 36, 16, 12)}px`,
                }}
              >
                {slide.titleHindi}
              </p>
            )}

            {slide.subtitle && (
              <p
                className="text-slate-300 font-medium mt-2 max-w-2xl break-words line-clamp-2"
                style={{
                  fontSize: `${adaptiveFontPx(slide.subtitle, 70, 12.5, 10)}px`,
                }}
              >
                {slide.subtitle}
              </p>
            )}

            {config.aiStylePrompt.trim() && (
              <p className="text-[9.5px] text-amber-200/80 italic mt-1.5 truncate max-w-md">
                Style Note: {config.aiStylePrompt.trim()}
              </p>
            )}
          </div>
        )}

        {/* THANK YOU SLIDE */}
        {isThankYou && (
          <div
            className="mx-auto max-w-xl w-full py-7 px-6 rounded-2xl border-2 text-center shadow-sm overflow-hidden min-w-0"
            style={{
              backgroundColor: `#${theme.cardBgHex}`,
              borderColor: `#${theme.accentHex}`,
            }}
          >
            <h2
              className="font-black tracking-tight break-words"
              style={{
                color: `#${theme.textHex}`,
                fontFamily: displayFont,
                fontSize: `${adaptiveFontPx(slide.title || 'Thank You!', 24, 38, 22)}px`,
              }}
            >
              {slide.title || 'Thank You!'}
            </h2>
            {config.showHindiBilingual && slide.titleHindi && (
              <p
                className="text-base sm:text-xl font-bold mt-2 break-words"
                style={{ color: `#${theme.hindiAccentHex}` }}
              >
                {slide.titleHindi}
              </p>
            )}
            {slide.subtitle && (
              <p className="text-xs sm:text-sm font-semibold mt-3 opacity-85 break-words line-clamp-2">
                {slide.subtitle}
              </p>
            )}
          </div>
        )}

        {/* CONCEPT / THEORY / GRAMMAR / MNEMONIC / NEW LAYOUTS / ANSWER KEY BODY */}
        {!isCover && !isPyq && !isThankYou && (
          <div className="flex flex-col h-full justify-between gap-2 min-h-0 min-w-0 overflow-hidden">
            {/* Architectural Section Header matching designVariant */}
            {designVariant === 'editorial_magazine' ? (
              <div
                className="w-full pb-1.5 border-b-2 flex items-end justify-between gap-3 shrink-0 min-w-0"
                style={{ borderColor: `#${theme.accentHex}` }}
              >
                <div className="min-w-0">
                  <div
                    className="text-[9.5px] font-black uppercase tracking-[0.18em] truncate"
                    style={{ color: `#${theme.hindiAccentHex}` }}
                  >
                    {(slide.ribbonTag || deck.subject || 'CONCEPT BRIEF').toUpperCase()}
                  </div>
                  <div
                    className="font-black tracking-tight truncate"
                    style={{
                      fontFamily: displayFont,
                      color: `#${theme.textHex}`,
                      fontSize: `${adaptiveFontPx(titleLine, 46, 16.5, 11.5)}px`,
                    }}
                  >
                    {titleLine}
                  </div>
                </div>
                <span
                  className="px-2 py-0.5 text-[10px] font-mono font-black shrink-0 text-white"
                  style={{ backgroundColor: `#${theme.secondaryHex}` }}
                >
                  {String(slideIndex + 1).padStart(2, '0')}
                </span>
              </div>
            ) : designVariant === 'diagonal_hero' ? (
              <div
                className="w-full px-3.5 py-1.5 rounded-r-xl flex items-center justify-between gap-2 border-l-4 shrink-0 shadow-xs overflow-hidden"
                style={{
                  backgroundColor: `#${theme.pillHeaderBgHex}`,
                  borderColor: `#${theme.accentHex}`,
                  color: '#FFFFFF',
                  fontFamily: displayFont,
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="px-2 py-0.5 rounded text-[10px] font-black shrink-0"
                    style={{ backgroundColor: `#${theme.accentHex}`, color: '#111827' }}
                  >
                    #{String(slideIndex + 1).padStart(2, '0')}
                  </span>
                  <span
                    className="font-black tracking-tight truncate"
                    style={{ fontSize: `${adaptiveFontPx(titleLine, 46, 15, 11)}px` }}
                  >
                    {titleLine}
                  </span>
                </div>
                {slide.ribbonTag && (
                  <span className="text-[9.5px] font-black uppercase tracking-wider text-amber-200 shrink-0 hidden sm:inline">
                    {slide.ribbonTag}
                  </span>
                )}
              </div>
            ) : designVariant === 'bento_modern' ? (
              <div className="w-full flex items-center justify-between gap-2 shrink-0 min-w-0">
                <div
                  className="flex-1 px-3.5 py-1.5 rounded-xl text-white font-black truncate min-w-0"
                  style={{
                    backgroundColor: `#${theme.pillHeaderBgHex}`,
                    fontFamily: displayFont,
                    fontSize: `${adaptiveFontPx(titleLine, 46, 14.5, 11)}px`,
                  }}
                >
                  {titleLine}
                </div>
                <span
                  className="px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider text-white shrink-0"
                  style={{ backgroundColor: `#${theme.secondaryHex}` }}
                >
                  {(slide.ribbonTag || `SLIDE ${slideIndex + 1}`).slice(0, 16)}
                </span>
              </div>
            ) : designVariant === 'chalkboard_sketch' ? (
              <div
                className="w-full pb-1 border-b-2 border-dashed flex items-center justify-between gap-2 shrink-0 min-w-0"
                style={{ borderColor: `#${theme.accentHex}` }}
              >
                <span
                  className="font-black tracking-tight truncate"
                  style={{
                    fontFamily: displayFont,
                    color: `#${theme.textHex}`,
                    fontSize: `${adaptiveFontPx(titleLine, 46, 16, 11.5)}px`,
                  }}
                >
                  ✎ {titleLine}
                </span>
                <span
                  className="px-2.5 py-0.5 rounded-md border border-dashed text-[10px] font-bold shrink-0"
                  style={{
                    borderColor: `#${theme.accentHex}`,
                    color: `#${theme.hindiAccentHex}`,
                  }}
                >
                  {slide.ribbonTag || 'CLASS NOTES'}
                </span>
              </div>
            ) : designVariant === 'blueprint_tech' ? (
              <div
                className="w-full px-3 py-1 border flex items-center justify-between gap-2 shrink-0 min-w-0"
                style={{
                  backgroundColor: `#${theme.cardBgHex}`,
                  borderColor: `#${theme.accentHex}`,
                  color: `#${theme.textHex}`,
                  fontFamily: displayFont,
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="font-mono text-[10px] font-black px-1.5 py-0.5 text-white shrink-0"
                    style={{ backgroundColor: `#${theme.secondaryHex}` }}
                  >
                    [{String(slideIndex + 1).padStart(2, '0')}]
                  </span>
                  <span
                    className="font-black tracking-tight truncate"
                    style={{ fontSize: `${adaptiveFontPx(titleLine, 46, 14.5, 11)}px` }}
                  >
                    {titleLine}
                  </span>
                </div>
                <span className="font-mono text-[9.5px] font-bold opacity-75 shrink-0">
                  {(slide.ribbonTag || 'MODULE').toUpperCase()}
                </span>
              </div>
            ) : (
              <div
                className="mx-auto w-full max-w-4xl px-4 py-1 rounded-full text-center border-2 shrink-0 shadow-xs overflow-hidden"
                style={{
                  backgroundColor: `#${theme.pillHeaderBgHex}`,
                  borderColor: `#${theme.accentHex}`,
                  color: '#FFFFFF',
                  fontFamily: displayFont,
                }}
              >
                <div
                  className="font-black tracking-tight truncate"
                  style={{ fontSize: `${adaptiveFontPx(titleLine, 46, 15, 11)}px` }}
                >
                  {titleLine}
                </div>
              </div>
            )}

            {/* 1. DEEP THEORY SLIDE (GS & Concept Mastery) */}
            {slide.layout === 'theory_deep' && slide.theoryBox && (
              <div className="flex-1 flex flex-col justify-between gap-2 min-h-0 min-w-0 overflow-hidden">
                {/* Top Definition + Optional Formula/Rule Strip */}
                <div className="space-y-1.5 shrink-0 min-w-0">
                  <div
                    className="px-3.5 py-2 rounded-xl border min-w-0 overflow-hidden"
                    style={{
                      backgroundColor: `#${theme.cardBgHex}`,
                      borderColor: `#${theme.accentHex}`,
                      color: `#${theme.textHex}`,
                    }}
                  >
                    <p
                      className="font-bold leading-snug break-words"
                      style={{
                        fontSize: `${adaptiveFontPx(slide.theoryBox.definitionEn, 110, 12.5, 9.5)}px`,
                      }}
                    >
                      {slide.theoryBox.definitionEn}
                    </p>
                    {config.showHindiBilingual && slide.theoryBox.definitionHi && (
                      <p
                        className="font-semibold leading-snug mt-0.5 break-words"
                        style={{
                          color: `#${theme.hindiAccentHex}`,
                          fontSize: `${adaptiveFontPx(slide.theoryBox.definitionHi, 110, 11.5, 9)}px`,
                        }}
                      >
                        {slide.theoryBox.definitionHi}
                      </p>
                    )}
                  </div>

                  {slide.theoryBox.formulaOrRule && (
                    <div
                      className="px-3.5 py-1.5 rounded-lg border text-white font-mono font-bold tracking-tight text-center break-words overflow-hidden"
                      style={{
                        backgroundColor: `#${theme.secondaryHex}`,
                        borderColor: `#${theme.accentHex}`,
                        fontSize: `${adaptiveFontPx(slide.theoryBox.formulaOrRule, 65, 12, 9.5)}px`,
                      }}
                    >
                      {slide.theoryBox.formulaOrRule}
                    </div>
                  )}
                </div>

                {/* Key Points Stack (bounded to prevent box spill) */}
                <div className="flex-1 flex flex-col justify-center gap-1 min-h-0 min-w-0 overflow-hidden">
                  {(slide.theoryBox.keyPointsEn || []).slice(0, 4).map((pt, idx) => {
                    const ptHi =
                      config.showHindiBilingual && slide.theoryBox?.keyPointsHi?.[idx]
                        ? slide.theoryBox.keyPointsHi[idx]
                        : '';
                    return (
                      <div
                        key={idx}
                        className="px-3 py-1.5 rounded-lg border flex items-start gap-2 min-w-0 overflow-hidden"
                        style={{
                          backgroundColor: `#${theme.pyqBodyBgHex}`,
                          borderColor: 'rgba(148,163,184,0.38)',
                          color: `#${theme.pyqTextHex}`,
                        }}
                      >
                        <span
                          className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-black text-white mt-0.5"
                          style={{ backgroundColor: `#${theme.bannerBadgeHex}` }}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1 overflow-hidden">
                          <div
                            className="font-bold leading-snug break-words"
                            style={{ fontSize: `${adaptiveFontPx(pt, 95, 11.5, 9)}px` }}
                          >
                            {pt}
                          </div>
                          {ptHi && (
                            <div
                              className="font-semibold leading-snug break-words"
                              style={{
                                color: `#${theme.hindiAccentHex}`,
                                fontSize: `${adaptiveFontPx(ptHi, 95, 10.5, 8.5)}px`,
                              }}
                            >
                              {ptHi}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Real-World Example + Exam Tip Footer Strip */}
                {(slide.theoryBox.realWorldExampleEn ||
                  slide.theoryBox.examTipEn ||
                  slide.theoryBox.examTipHi) && (
                  <div
                    className={`grid gap-1.5 shrink-0 min-w-0 ${
                      slide.theoryBox.realWorldExampleEn &&
                      (slide.theoryBox.examTipEn || slide.theoryBox.examTipHi)
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : 'grid-cols-1'
                    }`}
                  >
                    {slide.theoryBox.realWorldExampleEn && (
                      <div className="px-3 py-1.5 rounded-lg border border-sky-500/50 bg-sky-50 text-sky-950 min-w-0 overflow-hidden">
                        <div
                          className="font-bold leading-snug break-words"
                          style={{
                            fontSize: `${adaptiveFontPx(
                              slide.theoryBox.realWorldExampleEn,
                              85,
                              10.5,
                              8.5
                            )}px`,
                          }}
                        >
                          <span className="font-black text-sky-700 uppercase tracking-wide mr-1">
                            Analogy:
                          </span>
                          {slide.theoryBox.realWorldExampleEn}
                          {config.showHindiBilingual && slide.theoryBox.realWorldExampleHi
                            ? ` · ${slide.theoryBox.realWorldExampleHi}`
                            : ''}
                        </div>
                      </div>
                    )}
                    {(slide.theoryBox.examTipEn || slide.theoryBox.examTipHi) && (
                      <div className="px-3 py-1.5 rounded-lg border border-amber-500/60 bg-amber-50 text-amber-950 min-w-0 overflow-hidden">
                        <div
                          className="font-bold leading-snug break-words"
                          style={{
                            fontSize: `${adaptiveFontPx(slide.theoryBox.examTipEn, 95, 10.5, 8.5)}px`,
                          }}
                        >
                          <span className="font-black text-amber-700 uppercase tracking-wide mr-1">
                            Exam Tip:
                          </span>
                          {slide.theoryBox.examTipEn}
                          {config.showHindiBilingual && slide.theoryBox.examTipHi
                            ? ` · ${slide.theoryBox.examTipHi}`
                            : ''}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 2. ENGLISH GRAMMAR & VOCAB BOOSTER SLIDE */}
            {slide.layout === 'english_grammar' && slide.theoryBox && (
              <div className="flex-1 flex flex-col justify-between gap-2 min-h-0 min-w-0 overflow-hidden">
                {/* Grammar Rule / Structure Strip */}
                <div
                  className="px-3.5 py-1.5 rounded-xl border text-center shrink-0 min-w-0 overflow-hidden"
                  style={{
                    backgroundColor: `#${theme.secondaryHex}`,
                    borderColor: `#${theme.accentHex}`,
                    color: '#FFFFFF',
                  }}
                >
                  {slide.theoryBox.formulaOrRule && (
                    <div
                      className="font-mono font-black tracking-tight break-words text-amber-300"
                      style={{
                        fontSize: `${adaptiveFontPx(slide.theoryBox.formulaOrRule, 60, 13, 10)}px`,
                      }}
                    >
                      {slide.theoryBox.formulaOrRule}
                    </div>
                  )}
                  <div
                    className="font-semibold opacity-95 break-words leading-snug mt-0.5"
                    style={{
                      fontSize: `${adaptiveFontPx(slide.theoryBox.definitionEn, 95, 11, 8.5)}px`,
                    }}
                  >
                    {slide.theoryBox.definitionEn}
                    {config.showHindiBilingual && slide.theoryBox.definitionHi
                      ? ` (${slide.theoryBox.definitionHi})`
                      : ''}
                  </div>
                </div>

                {/* 2-Col Correct Usage vs Error Spotting Traps */}
                <div className="flex-1 grid grid-cols-2 gap-2.5 min-h-0 min-w-0 overflow-hidden">
                  <div className="rounded-xl border border-emerald-500/50 bg-emerald-50/95 text-emerald-950 flex flex-col overflow-hidden min-h-0 min-w-0">
                    <div
                      className="px-3 py-1 bg-emerald-700 text-white text-[10.5px] font-black uppercase tracking-wider shrink-0"
                      style={{ fontFamily: displayFont }}
                    >
                      Correct Usage ✓
                    </div>
                    <div className="p-2.5 space-y-1.5 flex-1 overflow-hidden min-w-0">
                      {(slide.theoryBox.examplesCorrect || slide.theoryBox.keyPointsEn || [])
                        .slice(0, 4)
                        .map((ex, i) => (
                          <div
                            key={i}
                            className="font-bold leading-snug break-words"
                            style={{ fontSize: `${adaptiveFontPx(ex, 65, 11, 8.5)}px` }}
                          >
                            ✓ {ex}
                          </div>
                        ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-rose-500/50 bg-rose-50/95 text-rose-950 flex flex-col overflow-hidden min-h-0 min-w-0">
                    <div
                      className="px-3 py-1 bg-rose-700 text-white text-[10.5px] font-black uppercase tracking-wider shrink-0"
                      style={{ fontFamily: displayFont }}
                    >
                      Common Error Traps ✗ → ✓
                    </div>
                    <div className="p-2.5 space-y-1.5 flex-1 overflow-hidden min-w-0">
                      {(slide.theoryBox.examplesError || []).slice(0, 4).map((errEx, i) => (
                        <div
                          key={i}
                          className="font-bold leading-snug break-words"
                          style={{ fontSize: `${adaptiveFontPx(errEx, 65, 11, 8.5)}px` }}
                        >
                          ✗ {errEx}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Bottom Vocab Booster or Exam Tip */}
                {slide.theoryBox.vocabItems && slide.theoryBox.vocabItems.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2 shrink-0 min-w-0 overflow-hidden">
                    {slide.theoryBox.vocabItems.slice(0, 3).map((v, i) => (
                      <div
                        key={i}
                        className="px-2.5 py-1.5 rounded-lg border overflow-hidden min-w-0"
                        style={{
                          backgroundColor: `#${theme.cardBgHex}`,
                          borderColor: `#${theme.accentHex}`,
                          color: `#${theme.textHex}`,
                        }}
                      >
                        <div
                          className="font-black truncate text-amber-600"
                          style={{ fontFamily: displayFont, fontSize: '11px' }}
                        >
                          {v.word}
                        </div>
                        <div className="text-[9.5px] font-bold leading-tight break-words line-clamp-2">
                          {v.meaning}
                          {v.synonym ? ` · Syn: ${v.synonym}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  (slide.theoryBox.examTipEn || slide.theoryBox.examTipHi) && (
                    <div className="px-3 py-1 rounded-lg border border-amber-500/60 bg-amber-50 text-amber-950 text-[10.5px] font-bold shrink-0 truncate">
                      <span className="font-black text-amber-700 mr-1">Exam Rule:</span>
                      {slide.theoryBox.examTipEn}
                    </div>
                  )
                )}
              </div>
            )}

            {/* 3. MNEMONIC / MEMORY TRICKS SLIDE */}
            {slide.layout === 'mnemonic_tricks' && (
              <div className="flex-1 flex flex-col justify-center gap-2 min-h-0 min-w-0 overflow-hidden">
                <div className="shrink-0">
                  <span
                    className="inline-block px-3 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-white"
                    style={{ backgroundColor: `#${theme.bannerBadgeHex}`, fontFamily: displayFont }}
                  >
                    {slide.ribbonTag || 'MEMORY TRICK & SHORTCUT'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 overflow-hidden min-w-0">
                  {(slide.bullets || []).slice(0, 4).map((b, bIdx) => (
                    <div
                      key={bIdx}
                      className="px-3.5 py-2 rounded-xl border-2 leading-snug min-w-0 overflow-hidden"
                      style={{
                        backgroundColor: b.highlight ? `#${theme.cardBgHex}` : `#${theme.pyqBodyBgHex}`,
                        borderColor: b.highlight ? `#${theme.accentHex}` : 'rgba(245,158,11,0.4)',
                        color: b.highlight ? `#${theme.textHex}` : `#${theme.pyqTextHex}`,
                      }}
                    >
                      <div
                        className="font-black break-words"
                        style={{ fontSize: `${adaptiveFontPx(b.textEn, 95, 12, 9.5)}px` }}
                      >
                        ★ {b.textEn}
                      </div>
                      {config.showHindiBilingual && b.textHi && (
                        <div
                          className="pl-3 mt-0.5 font-semibold break-words"
                          style={{
                            color: `#${theme.hindiAccentHex}`,
                            fontSize: `${adaptiveFontPx(b.textHi, 95, 11, 9)}px`,
                          }}
                        >
                          {b.textHi}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. FLOWCHART CARDS / TIMELINE */}
            {(slide.layout === 'flowchart_cards' || slide.layout === 'timeline') &&
              slide.cards && (
                <div className="flex-1 flex flex-col justify-center min-h-0 min-w-0 overflow-hidden">
                  <div
                    className={`grid gap-2 sm:gap-2.5 min-w-0 ${
                      slide.cards.length >= 4
                        ? 'grid-cols-2 sm:grid-cols-4'
                        : slide.cards.length === 3
                          ? 'grid-cols-3'
                          : 'grid-cols-2'
                    }`}
                  >
                    {slide.cards.slice(0, 4).map((card, cIdx) => (
                      <div key={cIdx} className="relative pt-3 flex flex-col min-w-0 overflow-hidden">
                        {/* Numbered Badge Circle */}
                        <div
                          className="w-6 h-6 sm:w-7 sm:h-7 rounded-full mx-auto -mb-3 relative z-10 flex items-center justify-center text-[10px] font-black text-white border-2 border-white shadow-sm shrink-0"
                          style={{ backgroundColor: `#${theme.secondaryHex}`, fontFamily: displayFont }}
                        >
                          {card.number || `${cIdx + 1}.`}
                        </div>

                        <div
                          className="flex-1 rounded-xl border p-2.5 pt-3.5 flex flex-col justify-between text-left shadow-xs overflow-hidden min-w-0"
                          style={{
                            backgroundColor: `#${theme.cardBgHex}`,
                            borderColor: `#${theme.accentHex}`,
                            color: `#${theme.textHex}`,
                          }}
                        >
                          <div className="min-w-0 overflow-hidden">
                            <div
                              className="font-black text-center leading-snug break-words"
                              style={{
                                fontFamily: displayFont,
                                fontSize: `${adaptiveFontPx(card.heading, 24, 12, 9.5)}px`,
                              }}
                            >
                              {card.heading}
                            </div>
                            {config.showHindiBilingual && card.headingHindi && (
                              <div
                                className="font-bold text-center leading-tight mt-0.5 break-words"
                                style={{
                                  color: `#${theme.hindiAccentHex}`,
                                  fontSize: `${adaptiveFontPx(card.headingHindi, 24, 10.5, 8.5)}px`,
                                }}
                              >
                                {card.headingHindi}
                              </div>
                            )}
                            <div
                              className="h-px w-full my-1.5 opacity-60"
                              style={{ backgroundColor: `#${theme.accentHex}` }}
                            />
                            <p
                              className="font-semibold leading-snug break-words"
                              style={{
                                fontSize: `${adaptiveFontPx(card.bodyEn, 70, 11, 8.5)}px`,
                              }}
                            >
                              {card.bodyEn}
                            </p>
                          </div>

                          {config.showHindiBilingual && card.bodyHi && (
                            <p
                              className="font-bold leading-snug mt-1.5 pt-1 border-t border-black/10 break-words"
                              style={{
                                color: `#${theme.hindiAccentHex}`,
                                fontSize: `${adaptiveFontPx(card.bodyHi, 70, 10, 8)}px`,
                              }}
                            >
                              {card.bodyHi}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* 5. TWO-COLUMN COMPARISON */}
            {slide.layout === 'comparison_two_col' && slide.columns && (
              <div className="flex-1 grid grid-cols-2 gap-3 min-h-0 min-w-0 overflow-hidden">
                {slide.columns.slice(0, 2).map((col, colIdx) => (
                  <div
                    key={colIdx}
                    className="rounded-xl border overflow-hidden flex flex-col min-w-0 min-h-0"
                    style={{
                      backgroundColor: `#${theme.cardBgHex}`,
                      borderColor: `#${theme.accentHex}`,
                    }}
                  >
                    <div
                      className="px-3 py-1.5 text-center text-[11px] sm:text-xs font-black text-white truncate shrink-0"
                      style={{
                        backgroundColor:
                          colIdx === 0 ? `#${theme.pillHeaderBgHex}` : `#${theme.secondaryHex}`,
                        fontFamily: displayFont,
                      }}
                    >
                      {config.showHindiBilingual && col.headerHindi
                        ? `${col.header} / ${col.headerHindi}`
                        : col.header}
                    </div>
                    <div className="p-2.5 space-y-1 flex-1 overflow-hidden min-w-0">
                      {(col.items || []).slice(0, 5).map((item, idx) => (
                        <div key={idx} className="leading-snug min-w-0 overflow-hidden">
                          <div
                            className="font-bold break-words"
                            style={{
                              color: `#${theme.textHex}`,
                              fontSize: `${adaptiveFontPx(item.en, 55, 11, 8.5)}px`,
                            }}
                          >
                            • {item.en}
                          </div>
                          {config.showHindiBilingual && item.hi && (
                            <div
                              className="pl-2.5 font-semibold break-words"
                              style={{
                                color: `#${theme.hindiAccentHex}`,
                                fontSize: `${adaptiveFontPx(item.hi, 55, 9.5, 8)}px`,
                              }}
                            >
                              {item.hi}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 6. BULLET / KEY SITES SLIDE */}
            {slide.layout === 'bullet_sites' && (
              <div className="flex-1 flex flex-col justify-center gap-1.5 min-h-0 min-w-0 overflow-hidden">
                {slide.ribbonTag && (
                  <div className="shrink-0">
                    <span
                      className="inline-block px-3 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider text-white"
                      style={{ backgroundColor: `#${theme.bannerBadgeHex}`, fontFamily: displayFont }}
                    >
                      {slide.ribbonTag}
                    </span>
                  </div>
                )}
                <div className="space-y-1.5 overflow-hidden min-w-0">
                  {(slide.bullets || []).slice(0, 5).map((b, bIdx) => (
                    <div
                      key={bIdx}
                      className="px-3 py-1.5 rounded-lg border leading-snug min-w-0 overflow-hidden"
                      style={{
                        backgroundColor: b.highlight ? `#${theme.cardBgHex}` : `#${theme.pyqBodyBgHex}`,
                        borderColor: b.highlight ? `#${theme.accentHex}` : 'rgba(148,163,184,0.35)',
                        color: b.highlight ? `#${theme.textHex}` : `#${theme.pyqTextHex}`,
                      }}
                    >
                      <div
                        className="font-bold break-words"
                        style={{ fontSize: `${adaptiveFontPx(b.textEn, 95, 11.5, 9)}px` }}
                      >
                        ▸ {b.textEn}
                      </div>
                      {config.showHindiBilingual && b.textHi && (
                        <div
                          className="pl-3 mt-0.5 font-semibold break-words"
                          style={{
                            color: `#${theme.hindiAccentHex}`,
                            fontSize: `${adaptiveFontPx(b.textHi, 95, 10, 8.5)}px`,
                          }}
                        >
                          {b.textHi}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7. CONCEPT MINDMAP (Hub + 4 Elaborated Branches) */}
            {slide.layout === 'concept_mindmap' && slide.mindmapNodes && (
              <div className="relative flex-1 flex flex-col justify-between gap-2 min-h-0 min-w-0 overflow-hidden">
                {/* Background SVG Connector Rays */}
                <svg
                  viewBox="0 0 900 380"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 w-full h-full z-0"
                  aria-hidden="true"
                >
                  <line
                    x1="220"
                    y1="100"
                    x2="450"
                    y2="190"
                    stroke={`#${theme.accentHex}`}
                    strokeWidth="2.2"
                    strokeDasharray="6 5"
                    opacity="0.55"
                  />
                  <line
                    x1="680"
                    y1="100"
                    x2="450"
                    y2="190"
                    stroke={`#${theme.accentHex}`}
                    strokeWidth="2.2"
                    strokeDasharray="6 5"
                    opacity="0.55"
                  />
                  <line
                    x1="220"
                    y1="285"
                    x2="450"
                    y2="190"
                    stroke={`#${theme.accentHex}`}
                    strokeWidth="2.2"
                    strokeDasharray="6 5"
                    opacity="0.55"
                  />
                  <line
                    x1="680"
                    y1="285"
                    x2="450"
                    y2="190"
                    stroke={`#${theme.accentHex}`}
                    strokeWidth="2.2"
                    strokeDasharray="6 5"
                    opacity="0.55"
                  />
                </svg>

                {/* Central Concept Hub */}
                <div
                  className={`relative z-10 mx-auto px-5 py-1.5 ${cardShapeClass} border-2 text-center shadow-sm shrink-0 max-w-xl`}
                  style={{
                    backgroundColor: `#${theme.secondaryHex}`,
                    borderColor: `#${theme.accentHex}`,
                    color: '#FFFFFF',
                  }}
                >
                  <div
                    className="font-black tracking-tight break-words"
                    style={{
                      fontFamily: displayFont,
                      fontSize: `${adaptiveFontPx(slide.mindmapCenter || slide.title, 40, 13.5, 10)}px`,
                    }}
                  >
                    {slide.mindmapCenter || slide.title}
                  </div>
                  {config.showHindiBilingual && slide.mindmapCenterHi && (
                    <div className="text-[10.5px] font-bold text-amber-200 truncate">
                      {slide.mindmapCenterHi}
                    </div>
                  )}
                </div>

                {/* 2x2 Connected Branch Grid */}
                <div className="relative z-10 flex-1 grid grid-cols-2 gap-2.5 min-h-0 min-w-0 overflow-hidden">
                  {slide.mindmapNodes.slice(0, 4).map((node, nIdx) => (
                    <div
                      key={nIdx}
                      className={`${cardShapeClass} ${cardBorderClass} p-2.5 flex flex-col justify-center min-w-0 overflow-hidden shadow-xs`}
                      style={{
                        backgroundColor: `#${theme.cardBgHex}`,
                        borderColor: `#${theme.accentHex}`,
                        color: `#${theme.textHex}`,
                      }}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 mb-0.5">
                        <span
                          className="w-5 h-5 rounded-md shrink-0 flex items-center justify-center text-[10px] font-black text-white"
                          style={{ backgroundColor: `#${theme.bannerBadgeHex}` }}
                        >
                          {nIdx + 1}
                        </span>
                        <span
                          className="font-black truncate"
                          style={{
                            fontFamily: displayFont,
                            fontSize: `${adaptiveFontPx(node.label, 32, 12, 9.5)}px`,
                          }}
                        >
                          {node.label}
                          {config.showHindiBilingual && node.labelHindi ? ` · ${node.labelHindi}` : ''}
                        </span>
                      </div>
                      <p
                        className="font-semibold leading-snug break-words"
                        style={{
                          fontSize: `${adaptiveFontPx(node.detailEn, 78, 10.5, 8.5)}px`,
                        }}
                      >
                        {node.detailEn}
                      </p>
                      {config.showHindiBilingual && node.detailHi && (
                        <p
                          className="font-semibold leading-snug mt-0.5 break-words"
                          style={{
                            color: `#${theme.hindiAccentHex}`,
                            fontSize: `${adaptiveFontPx(node.detailHi, 78, 9.5, 8)}px`,
                          }}
                        >
                          {node.detailHi}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 8. CAUSE & EFFECT CHAIN (3-Stage Mechanism) */}
            {slide.layout === 'cause_effect_chain' && slide.chainSteps && (
              <div className="flex-1 flex items-center justify-center min-h-0 min-w-0 overflow-hidden">
                <div className="w-full h-full grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-stretch min-w-0 overflow-hidden">
                  {slide.chainSteps.slice(0, 3).map((st, sIdx) => (
                    <div
                      key={sIdx}
                      className={`relative ${cardShapeClass} ${cardBorderClass} flex flex-col justify-between overflow-hidden min-w-0 min-h-0 shadow-xs`}
                      style={{
                        backgroundColor: `#${theme.cardBgHex}`,
                        borderColor: `#${theme.accentHex}`,
                        color: `#${theme.textHex}`,
                      }}
                    >
                      <div
                        className="px-3 py-1 flex items-center justify-between text-white shrink-0"
                        style={{
                          backgroundColor:
                            sIdx === 0
                              ? `#${theme.pillHeaderBgHex}`
                              : sIdx === 1
                                ? `#${theme.secondaryHex}`
                                : `#${theme.bannerBadgeHex}`,
                        }}
                      >
                        <span className="text-[10px] font-black uppercase tracking-wider truncate">
                          {st.stage || `STAGE ${sIdx + 1}`}
                        </span>
                        <span className="text-[11px] font-black">{sIdx < 2 ? '→' : '✓'}</span>
                      </div>

                      <div className="p-2.5 flex-1 flex flex-col justify-center gap-1 min-w-0 overflow-hidden">
                        <div
                          className="font-black leading-snug break-words"
                          style={{
                            fontFamily: displayFont,
                            fontSize: `${adaptiveFontPx(st.title, 32, 12.5, 9.5)}px`,
                          }}
                        >
                          {st.title}
                        </div>
                        {config.showHindiBilingual && st.titleHindi && (
                          <div
                            className="font-bold leading-snug break-words"
                            style={{
                              color: `#${theme.hindiAccentHex}`,
                              fontSize: `${adaptiveFontPx(st.titleHindi, 32, 10.5, 8.5)}px`,
                            }}
                          >
                            {st.titleHindi}
                          </div>
                        )}
                        <div
                          className="h-px w-full my-0.5 opacity-40"
                          style={{ backgroundColor: `#${theme.accentHex}` }}
                        />
                        <p
                          className="font-semibold leading-snug break-words"
                          style={{
                            fontSize: `${adaptiveFontPx(st.detailEn, 85, 11, 8.5)}px`,
                          }}
                        >
                          {st.detailEn}
                        </p>
                        {config.showHindiBilingual && st.detailHi && (
                          <p
                            className="font-semibold leading-snug break-words"
                            style={{
                              color: `#${theme.hindiAccentHex}`,
                              fontSize: `${adaptiveFontPx(st.detailHi, 85, 10, 8)}px`,
                            }}
                          >
                            {st.detailHi}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 9. INFOGRAPHIC STATS & HIGH-YIELD FACTS */}
            {slide.layout === 'infographic_stats' && slide.statTiles && (
              <div className="flex-1 flex flex-col justify-between gap-2 min-h-0 min-w-0 overflow-hidden">
                <div className="flex-1 grid grid-cols-2 gap-2.5 min-h-0 min-w-0 overflow-hidden">
                  {slide.statTiles.slice(0, 4).map((tile, tIdx) => (
                    <div
                      key={tIdx}
                      className={`${cardShapeClass} ${cardBorderClass} p-2.5 flex flex-col justify-center min-w-0 overflow-hidden shadow-xs`}
                      style={{
                        backgroundColor: `#${theme.cardBgHex}`,
                        borderColor: `#${theme.accentHex}`,
                        color: `#${theme.textHex}`,
                      }}
                    >
                      <div className="flex items-baseline justify-between gap-2 min-w-0">
                        <span
                          className="font-black tracking-tight tabular-nums truncate"
                          style={{
                            fontFamily: displayFont,
                            color: `#${theme.secondaryHex}`,
                            fontSize: `${adaptiveFontPx(tile.value, 16, 20, 13)}px`,
                          }}
                        >
                          {tile.value}
                        </span>
                        <span
                          className="text-[10px] font-black uppercase tracking-wider truncate"
                          style={{ color: `#${theme.hindiAccentHex}` }}
                        >
                          {tile.label}
                        </span>
                      </div>
                      {config.showHindiBilingual && tile.labelHindi && (
                        <div className="text-[10px] font-bold opacity-80 truncate">
                          {tile.labelHindi}
                        </div>
                      )}
                      <p
                        className="font-semibold leading-snug mt-1 break-words"
                        style={{
                          fontSize: `${adaptiveFontPx(tile.subtextEn, 75, 10.5, 8.5)}px`,
                        }}
                      >
                        {tile.subtextEn}
                        {config.showHindiBilingual && tile.subtextHi ? ` · ${tile.subtextHi}` : ''}
                      </p>
                    </div>
                  ))}
                </div>

                {(slide.statTakeawayEn || slide.statTakeawayHi) && (
                  <div
                    className={`px-3.5 py-1.5 ${cardShapeClass} text-white shrink-0 min-w-0 overflow-hidden`}
                    style={{ backgroundColor: `#${theme.secondaryHex}` }}
                  >
                    <p
                      className="font-bold leading-snug break-words"
                      style={{
                        fontSize: `${adaptiveFontPx(slide.statTakeawayEn, 95, 11, 8.5)}px`,
                      }}
                    >
                      <span className="text-amber-300 font-black uppercase mr-1.5">
                        Key Takeaway:
                      </span>
                      {slide.statTakeawayEn}
                      {config.showHindiBilingual && slide.statTakeawayHi
                        ? ` (${slide.statTakeawayHi})`
                        : ''}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 10. CASE STUDY / REAL-LIFE APPLICATION */}
            {slide.layout === 'case_study_story' && slide.caseStudy && (
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-h-0 min-w-0 overflow-hidden">
                <div
                  className={`${cardShapeClass} ${cardBorderClass} flex flex-col overflow-hidden min-w-0 min-h-0`}
                  style={{
                    backgroundColor: `#${theme.cardBgHex}`,
                    borderColor: `#${theme.accentHex}`,
                    color: `#${theme.textHex}`,
                  }}
                >
                  <div
                    className="px-3 py-1.5 text-white text-[10.5px] font-black uppercase tracking-wider shrink-0 truncate"
                    style={{
                      backgroundColor: `#${theme.pillHeaderBgHex}`,
                      fontFamily: displayFont,
                    }}
                  >
                    Case Scenario: {slide.caseStudy.scenarioTitle}
                  </div>
                  <div className="p-2.5 flex-1 flex flex-col justify-center gap-1.5 overflow-hidden min-w-0">
                    <p
                      className="font-bold leading-snug break-words"
                      style={{
                        fontSize: `${adaptiveFontPx(slide.caseStudy.storyEn, 115, 11.5, 9)}px`,
                      }}
                    >
                      {slide.caseStudy.storyEn}
                    </p>
                    {config.showHindiBilingual && slide.caseStudy.storyHi && (
                      <p
                        className="font-semibold leading-snug break-words"
                        style={{
                          color: `#${theme.hindiAccentHex}`,
                          fontSize: `${adaptiveFontPx(slide.caseStudy.storyHi, 115, 10.5, 8.5)}px`,
                        }}
                      >
                        {slide.caseStudy.storyHi}
                      </p>
                    )}
                  </div>
                </div>

                <div
                  className={`${cardShapeClass} ${cardBorderClass} flex flex-col overflow-hidden min-w-0 min-h-0`}
                  style={{
                    backgroundColor: `#${theme.pyqBodyBgHex}`,
                    borderColor: `#${theme.accentHex}`,
                    color: `#${theme.pyqTextHex}`,
                  }}
                >
                  <div
                    className="px-3 py-1.5 text-white text-[10.5px] font-black uppercase tracking-wider shrink-0 truncate"
                    style={{
                      backgroundColor: `#${theme.secondaryHex}`,
                      fontFamily: displayFont,
                    }}
                  >
                    Deep Analysis &amp; Student Takeaways
                  </div>
                  <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5 overflow-hidden min-w-0">
                    <div className="min-w-0 overflow-hidden">
                      <p
                        className="font-bold leading-snug break-words"
                        style={{
                          fontSize: `${adaptiveFontPx(slide.caseStudy.whyItMattersEn, 110, 11.5, 9)}px`,
                        }}
                      >
                        {slide.caseStudy.whyItMattersEn}
                      </p>
                      {config.showHindiBilingual && slide.caseStudy.whyItMattersHi && (
                        <p
                          className="font-semibold leading-snug mt-0.5 break-words"
                          style={{
                            color: `#${theme.hindiAccentHex}`,
                            fontSize: `${adaptiveFontPx(slide.caseStudy.whyItMattersHi, 110, 10, 8.5)}px`,
                          }}
                        >
                          {slide.caseStudy.whyItMattersHi}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1 shrink-0 min-w-0">
                      {(slide.caseStudy.takeawaysEn || []).slice(0, 3).map((tk, kIdx) => (
                        <div
                          key={kIdx}
                          className="px-2.5 py-1 rounded border text-[10px] font-bold truncate"
                          style={{
                            backgroundColor: `#${theme.cardBgHex}`,
                            borderColor: `#${theme.accentHex}`,
                            color: `#${theme.textHex}`,
                          }}
                        >
                          ✓ {tk}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 11. ANSWER KEY GRID (Supports up to 36 rows per paginated Answer Key slide) */}
            {slide.layout === 'answer_key' && slide.answerRows && (
              <div className="flex-1 flex items-center justify-center min-h-0 min-w-0 overflow-hidden">
                <div
                  className={`w-full grid overflow-hidden ${
                    slide.answerRows.length > 20
                      ? 'grid-cols-3 sm:grid-cols-6 gap-1.5'
                      : 'grid-cols-2 sm:grid-cols-4 gap-2'
                  }`}
                >
                  {slide.answerRows.slice(0, 36).map((row) => (
                    <div
                      key={row.qNo}
                      className={`flex items-center justify-between ${cardShapeClass} border font-bold min-w-0 overflow-hidden ${
                        slide.answerRows!.length > 20
                          ? 'px-2 py-1 text-[10px]'
                          : 'px-2.5 py-1.5 text-[11px]'
                      }`}
                      style={{
                        backgroundColor: `#${theme.cardBgHex}`,
                        borderColor: `#${theme.accentHex}`,
                        color: `#${theme.textHex}`,
                      }}
                    >
                      <span className="font-mono tabular-nums">Q{row.qNo}</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-black text-[9.5px]">
                        {row.optionLetter}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PYQ MCQ SLIDE BODY */}
        {isPyq && slide.mcq && (
          <div className="flex-1 flex flex-col justify-between gap-2 min-h-0 min-w-0 overflow-hidden">
            <div className="space-y-1 min-w-0 overflow-hidden">
              <div
                className="font-black leading-snug break-words"
                style={{
                  fontFamily: displayFont,
                  fontSize: `${adaptiveFontPx(slide.mcq.questionEn, 95, 15, 11)}px`,
                }}
              >
                Q{slide.mcq.qNumber}. {slide.mcq.questionEn}
              </div>
              {config.showHindiBilingual && slide.mcq.questionHi && (
                <div
                  className="font-bold leading-snug break-words"
                  style={{
                    color: `#${theme.hindiAccentHex}`,
                    fontSize: `${adaptiveFontPx(slide.mcq.questionHi, 95, 13, 10)}px`,
                  }}
                >
                  {slide.mcq.questionHi}
                </div>
              )}
              {slide.mcq.examTag && (
                <div className="text-[10px] font-black text-orange-600 truncate">
                  {slide.mcq.examTag}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-1.5 min-w-0 overflow-hidden">
              {(slide.mcq.optionsEn || []).slice(0, 4).map((optEn, oIdx) => {
                const isCorrect = effectiveShowAnswer && oIdx === slide.mcq!.correctIndex;
                const optHi =
                  config.showHindiBilingual && slide.mcq!.optionsHi?.[oIdx]
                    ? slide.mcq!.optionsHi[oIdx]
                    : '';
                const combinedOpt = `${optEn}${optHi && optHi !== optEn ? ` / ${optHi}` : ''}`;
                const letter = String.fromCharCode(65 + oIdx);

                return (
                  <div
                    key={oIdx}
                    className={`px-3 py-1.5 rounded-lg border flex items-center justify-between gap-2 min-w-0 overflow-hidden ${
                      isCorrect
                        ? 'bg-emerald-100 border-emerald-600 text-emerald-950 font-black'
                        : 'bg-slate-50/90 border-slate-300/80 text-slate-900 font-semibold'
                    }`}
                  >
                    <span
                      className="min-w-0 break-words leading-snug"
                      style={{
                        fontSize: `${adaptiveFontPx(combinedOpt, 60, 12, 9.5)}px`,
                      }}
                    >
                      {letter}) {combinedOpt}
                    </span>
                    {isCorrect && (
                      <span className="shrink-0 text-[10px] font-black text-emerald-700 whitespace-nowrap">
                        ✓ Correct
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {effectiveShowAnswer &&
              config.showExplanations &&
              (slide.mcq.explanationEn || slide.mcq.explanationHi) && (
                <div className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-400 text-[10px] text-amber-950 leading-snug line-clamp-2 min-w-0 overflow-hidden break-words">
                  <span className="font-black">Explanation: </span>
                  {(config.showHindiBilingual && slide.mcq.explanationHi
                    ? `${slide.mcq.explanationEn || ''} (${slide.mcq.explanationHi})`
                    : slide.mcq.explanationEn || slide.mcq.explanationHi || ''
                  ).replace(/\*\*/g, '')}
                </div>
              )}
          </div>
        )}
      </div>

      {/* Edge-to-Edge 3-Column Bottom Footer Bar */}
      {config.includeFooter && (
        <div
          className="relative z-10 w-full px-4 py-1 grid grid-cols-3 items-center gap-2 text-[9px] sm:text-[10.5px] font-bold shrink-0 overflow-hidden"
          style={{ backgroundColor: `#${theme.secondaryHex}`, color: '#FFFFFF' }}
        >
          <span className="text-left truncate min-w-0">{config.footerLeft}</span>
          <span className="text-center font-black text-amber-200 truncate min-w-0">
            {config.footerCenter}
          </span>
          <span className="text-right truncate min-w-0">{config.footerRight}</span>
        </div>
      )}
    </div>
  );
};

interface AnimatedSlidePreviewProps {
  deck: LectureSlideDeck;
  slideIndex: number;
  config: PresentationExportConfig;
  revealMcqAnswerOverride?: boolean | null;
}

const getTransitionVariants = (mode: SlideTransitionMode, idx: number) => {
  const pool: Array<'fade' | 'push' | 'wipe' | 'zoom' | 'cover'> = [
    'fade',
    'push',
    'wipe',
    'zoom',
    'cover',
  ];
  const resolved = mode === 'random' ? pool[idx % pool.length] : mode;

  switch (resolved) {
    case 'push':
      return {
        initial: { opacity: 0, x: 48 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -48 },
      };
    case 'wipe':
      return {
        initial: { opacity: 0, x: -32 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: 32 },
      };
    case 'zoom':
      return {
        initial: { opacity: 0, scale: 0.94 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 1.04 },
      };
    case 'cover':
      return {
        initial: { opacity: 0, y: 28 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -20 },
      };
    case 'fade':
    default:
      return {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      };
  }
};

export const AnimatedLectureSlidePreview: React.FC<AnimatedSlidePreviewProps> = ({
  deck,
  slideIndex,
  config,
  revealMcqAnswerOverride = null,
}) => {
  const slides = deck.slides || [];
  const activeSlide = slides[slideIndex] || slides[0];
  if (!activeSlide) return null;

  const { displayFont, bodyFont } = resolveSlideFonts(config);
  const designVariant = resolveSlideDesignVariant(activeSlide, slideIndex, config);
  const variants = getTransitionVariants(config.transitionStyle, slideIndex);

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={`${activeSlide.id}_${slideIndex}_${config.theme.id}_${designVariant}_${config.designVariantMode || 'theme_default'}_${config.fontStyleId || 'theme_default'}_${displayFont}_${bodyFont}`}
        initial={variants.initial}
        animate={variants.animate}
        exit={variants.exit}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      >
        <LectureSlideCardView
          deck={deck}
          slide={activeSlide}
          slideIndex={slideIndex}
          totalSlides={slides.length}
          config={config}
          revealMcqAnswerOverride={revealMcqAnswerOverride}
        />
      </motion.div>
    </AnimatePresence>
  );
};
