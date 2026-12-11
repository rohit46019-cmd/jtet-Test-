// Helper utility for generating or retrieving AI topic thumbnails and dynamic smart icons
import React, { useState } from 'react';

const TOPIC_PRESETS: { [key: string]: string } = {
  science: 'https://images.unsplash.com/photo-1507668077129-56e32842fceb?auto=format&fit=crop&w=300&q=80',
  physics: 'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?auto=format&fit=crop&w=300&q=80',
  chemistry: 'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=300&q=80',
  biology: 'https://images.unsplash.com/photo-1530026405186-ed1f139313f8?auto=format&fit=crop&w=300&q=80',
  botany: 'https://images.unsplash.com/photo-1530026405186-ed1f139313f8?auto=format&fit=crop&w=300&q=80',
  zoology: 'https://images.unsplash.com/photo-1530026405186-ed1f139313f8?auto=format&fit=crop&w=300&q=80',
  math: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=300&q=80',
  mathematics: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=300&q=80',
  algebra: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=300&q=80',
  geometry: 'https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=300&q=80',
  technology: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=300&q=80',
  tech: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=300&q=80',
  coding: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=300&q=80',
  computer: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=300&q=80',
  python: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=300&q=80',
  history: 'https://images.unsplash.com/photo-1461360370896-922624d12aa1?auto=format&fit=crop&w=300&q=80',
  geography: 'https://images.unsplash.com/photo-1524661135-423995f22d0b?auto=format&fit=crop&w=300&q=80',
  polity: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=300&q=80',
  constitution: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=300&q=80',
  economics: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=300&q=80',
  finance: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=300&q=80',
  banking: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=300&q=80',
  english: 'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?auto=format&fit=crop&w=300&q=80',
  hindi: 'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?auto=format&fit=crop&w=300&q=80',
  railway: 'https://images.unsplash.com/photo-1474487548417-781cb71495f3?auto=format&fit=crop&w=300&q=80',
  ssc: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=300&q=80',
  upsc: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=300&q=80',
  general: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=300&q=80',
  quiz: 'https://images.unsplash.com/photo-1606326608606-aa0b62935f2b?auto=format&fit=crop&w=300&q=80'
};

const COLOR_GRADIENTS = [
  ['#3b82f6', '#8b5cf6'], // blue to purple
  ['#ec4899', '#8b5cf6'], // pink to purple
  ['#10b981', '#3b82f6'], // emerald to blue
  ['#f59e0b', '#ef4444'], // amber to red
  ['#06b6d4', '#3b82f6'], // cyan to blue
  ['#8b5cf6', '#d946ef'], // purple to fuchsia
];

/**
 * Dynamically resolves distinct thematic icons based on subtopic, topic, title, and category keywords
 */
export function getTopicSmartIcon(title?: string, categoryName?: string, subCategoryName?: string): string {
  const text = `${title || ''} ${subCategoryName || ''} ${categoryName || ''}`.toLowerCase().trim();
  if (!text) return '📝';

  // Physics, Waves, Optics, Electricity
  if (text.includes('physic') || text.includes('optic') || text.includes('mechanic') || text.includes('gravity') || text.includes('nuclear') || text.includes('quantum') || text.includes('thermo') || text.includes('electric') || text.includes('current') || text.includes('magnet') || text.includes('wave') || text.includes('प्रकाश') || text.includes('विद्युत') || text.includes('भौतिक')) return '⚛️';
  
  // Chemistry, Organic, Inorganic, Reactions, Acids
  if (text.includes('chem') || text.includes('react') || text.includes('acid') || text.includes('base') || text.includes('organic') || text.includes('inorganic') || text.includes('periodic') || text.includes('element') || text.includes('atom') || text.includes('molecule') || text.includes('धातु') || text.includes('रसायन')) return '🧪';
  
  // Biology, Botany, Zoology, Genetics, Ecology, Cell
  if (text.includes('bio') || text.includes('botan') || text.includes('zool') || text.includes('dna') || text.includes('gene') || text.includes('cell') || text.includes('plant') || text.includes('animal') || text.includes('organism') || text.includes('जीव विज्ञान') || text.includes('कोशिका') || text.includes('वनस्पति')) return '🧬';
  
  // Medical, Anatomy, Disease, Health, Vitamin
  if (text.includes('medic') || text.includes('health') || text.includes('disease') || text.includes('doctor') || text.includes('anatomy') || text.includes('pharma') || text.includes('vitamin') || text.includes('रोग') || text.includes('विटामिन') || text.includes('स्वास्थ्य')) return '🏥';
  
  // Space, Astronomy, Planetary, Universe
  if (text.includes('space') || text.includes('astro') || text.includes('planet') || text.includes('isro') || text.includes('nasa') || text.includes('galaxy') || text.includes('satellite') || text.includes('moon') || text.includes('sun') || text.includes('सौर मंडल') || text.includes('अंतरिक्ष')) return '🚀';
  
  // Mathematics, Algebra, Geometry, Trigonometry, Calculus, Mensuration
  if (text.includes('math') || text.includes('algebra') || text.includes('trigo') || text.includes('geomet') || text.includes('calcul') || text.includes('arith') || text.includes('fraction') || text.includes('mensurat') || text.includes('त्रिकोणमिति') || text.includes('बीजगणित') || text.includes('रेखागणित') || text.includes('गणित')) return '📐';
  if (text.includes('number') || text.includes('series') || text.includes('percent') || text.includes('profit') || text.includes('loss') || text.includes('ratio') || text.includes('proportion') || text.includes('interest') || text.includes('time and work') || text.includes('speed') || text.includes('संख्या') || text.includes('प्रतिशत') || text.includes('औसत')) return '🔢';
  
  // Reasoning, Logic, Brain, Puzzles, Coding-Decoding, Blood Relation, Syllogism
  if (text.includes('reason') || text.includes('logic') || text.includes('puzzle') || text.includes('syllog') || text.includes('blood relat') || text.includes('direction') || text.includes('seating') || text.includes('analogy') || text.includes('aptitude') || text.includes('tark') || text.includes('तर्कशक्ति') || text.includes('कैलेंडर') || text.includes('दिशा')) return '🧠';
  
  // History: Ancient, Medieval, Modern, Freedom Movement, Indus Valley, Empires
  if (text.includes('hist') || text.includes('ancient') || text.includes('medieval') || text.includes('modern') || text.includes('mughal') || text.includes('maurya') || text.includes('gupta') || text.includes('maratha') || text.includes('british') || text.includes('vedic') || text.includes('इतिहास') || text.includes('हड़प्पा') || text.includes('सिंधु')) return '📜';
  if (text.includes('war') || text.includes('battle') || text.includes('freedom') || text.includes('revolution') || text.includes('1857') || text.includes('gandhi') || text.includes('सत्याग्रह') || text.includes('संग्राम') || text.includes('आंदोलन')) return '⚔️';
  if (text.includes('monument') || text.includes('heritage') || text.includes('temple') || text.includes('palace') || text.includes('culture') || text.includes('art') || text.includes('किला') || text.includes('संस्कृति')) return '🏛️';
  
  // Geography, Rivers, Mountains, Climate, Soils, Continents
  if (text.includes('geo') || text.includes('river') || text.includes('mountain') || text.includes('ocean') || text.includes('climate') || text.includes('soil') || text.includes('plateau') || text.includes('volcano') || text.includes('earth') || text.includes('भूगोल') || text.includes('नदी') || text.includes('पर्वत') || text.includes('झील')) return '🌍';
  if (text.includes('map') || text.includes('state') || text.includes('capital') || text.includes('boundary') || text.includes('country') || text.includes('राजधानी') || text.includes('नक्शा')) return '🗺️';
  if (text.includes('env') || text.includes('ecolog') || text.includes('forest') || text.includes('wildlife') || text.includes('biodiversity') || text.includes('pollution') || text.includes('पर्यावरण') || text.includes('वन')) return '🌿';
  
  // Polity, Constitution, Articles, Parliament, President, Judiciary, Amendments
  if (text.includes('polit') || text.includes('constitut') || text.includes('article') || text.includes('amend') || text.includes('parliament') || text.includes('lok sabha') || text.includes('rajya sabha') || text.includes('president') || text.includes('supreme court') || text.includes('fundamental right') || text.includes('संविधान') || text.includes('राजव्यवस्था') || text.includes('अनुच्छेद') || text.includes('संसद')) return '⚖️';
  if (text.includes('law') || text.includes('judic') || text.includes('act') || text.includes('ipc') || text.includes('right') || text.includes('न्यायालय') || text.includes('अधिकार')) return '🏛️';
  
  // Economy, GDP, Inflation, Budget, Tax, Banking, RBI, Money
  if (text.includes('econ') || text.includes('gdp') || text.includes('inflation') || text.includes('budget') || text.includes('tax') || text.includes('gst') || text.includes('market') || text.includes('अर्थव्यवस्था') || text.includes('बजट') || text.includes('राजकोषीय')) return '📈';
  if (text.includes('bank') || text.includes('rbi') || text.includes('monetary') || text.includes('loan') || text.includes('finance') || text.includes('sebi') || text.includes('बैंक') || text.includes('ऋण')) return '🏦';
  if (text.includes('money') || text.includes('currency') || text.includes('coin') || text.includes('stock') || text.includes('मुद्रा')) return '💰';
  
  // Computer Science, IT, Programming, AI, Web
  if (text.includes('computer') || text.includes('tech') || text.includes('software') || text.includes('hardware') || text.includes('internet') || text.includes('network') || text.includes('कंप्यूटर') || text.includes('इंटरनेट')) return '💻';
  if (text.includes('code') || text.includes('program') || text.includes('python') || text.includes('java') || text.includes('html') || text.includes('css') || text.includes('react') || text.includes('database') || text.includes('sql') || text.includes('c++')) return '⚡';
  if (text.includes('ai') || text.includes('robot') || text.includes('machine learning') || text.includes('cyber') || text.includes('cloud')) return '🤖';
  
  // English, Grammar, Vocabulary, Idioms, Hindi Literature & Vyakaran
  if (text.includes('eng') || text.includes('grammar') || text.includes('vocab') || text.includes('synonym') || text.includes('antonym') || text.includes('idiom') || text.includes('comprehen') || text.includes('cloze') || text.includes('spelling') || text.includes('sentence')) return '📚';
  if (text.includes('hindi') || text.includes('sanskrit') || text.includes('sahitya') || text.includes('vyakaran') || text.includes('संधि') || text.includes('समास') || text.includes('मुहावरे') || text.includes('हिंदी') || text.includes('व्याकरण') || text.includes('पर्यायवाची')) return '✍️';
  
  // Competitive Exam Categories
  if (text.includes('railway') || text.includes('rrb') || text.includes('ntpc') || text.includes('group d') || text.includes('alp') || text.includes('रेलवे')) return '🚆';
  if (text.includes('ssc') || text.includes('cgl') || text.includes('chsl') || text.includes('mts') || text.includes('cpo') || text.includes('gd')) return '🎯';
  if (text.includes('upsc') || text.includes('ias') || text.includes('ips') || text.includes('civil service') || text.includes('psc') || text.includes('uppsc') || text.includes('bpsc')) return '🏛️';
  if (text.includes('police') || text.includes('si') || text.includes('constable') || text.includes('daroga') || text.includes('दरोगा') || text.includes('पुलिस')) return '👮';
  if (text.includes('defence') || text.includes('army') || text.includes('navy') || text.includes('air force') || text.includes('nda') || text.includes('cds') || text.includes('सेना')) return '🎖️';
  if (text.includes('teach') || text.includes('ctet') || text.includes('tet') || text.includes('bed') || text.includes('reet') || text.includes('kvs') || text.includes('शिक्षक') || text.includes('अध्यापक')) return '👨‍🏫';
  
  // Sports, Awards, Current Affairs
  if (text.includes('sport') || text.includes('cricket') || text.includes('football') || text.includes('olympic') || text.includes('trophy') || text.includes('cup') || text.includes('medal') || text.includes('ipl') || text.includes('खेल') || text.includes('क्रिकेट')) return '🏆';
  if (text.includes('current') || text.includes('affair') || text.includes('news') || text.includes('samayiki') || text.includes('daily') || text.includes('monthly') || text.includes('करेंट') || text.includes('समसामयिकी')) return '📰';
  
  // General Knowledge, Static GK & Mock Tests
  if (text.includes('gk') || text.includes('general') || text.includes('knowledge') || text.includes('static') || text.includes('facts') || text.includes('सामान्य ज्ञान')) return '💡';
  if (text.includes('mock') || text.includes('practice') || text.includes('test') || text.includes('speed test') || text.includes('अभ्यास')) return '📝';
  
  return '📁';
}

export function getSvgFallbackThumbnail(text: string): string {
  const hash = Math.abs((text || 'Q').split('').reduce((acc, char) => acc + char.charCodeAt(0), 0));
  const gradient = COLOR_GRADIENTS[hash % COLOR_GRADIENTS.length];
  const initial = (text ? text.trim().charAt(0) : 'Q').toUpperCase();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="g_${hash}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${gradient[0]}" />
        <stop offset="100%" stop-color="${gradient[1]}" />
      </linearGradient>
    </defs>
    <rect width="240" height="240" rx="36" fill="url(#g_${hash})" />
    <circle cx="120" cy="120" r="65" fill="white" fill-opacity="0.18" />
    <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="900" font-size="90" fill="#ffffff" letter-spacing="-2">${initial}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getTopicThumbnail(text: string, customUrl?: string): string {
  if (customUrl && customUrl.trim().length > 5) {
    return customUrl;
  }

  const clean = (text || '').toLowerCase().trim();
  
  for (const [key, url] of Object.entries(TOPIC_PRESETS)) {
    if (clean.includes(key)) {
      return url;
    }
  }

  return getSvgFallbackThumbnail(text || 'Quiz');
}

export interface TopicImageProps {
  title: string;
  categoryName?: string;
  subCategoryName?: string;
  customUrl?: string;
  className?: string;
  alt?: string;
}

export const TopicImage: React.FC<TopicImageProps> = ({ 
  title, 
  categoryName, 
  subCategoryName, 
  customUrl, 
  className = '', 
  alt 
}) => {
  const [imgError, setImgError] = useState(false);
  const smartIcon = getTopicSmartIcon(title, categoryName, subCategoryName);

  // Dynamic gradient and tint based on topic icon
  const getThemedStyle = (icon: string) => {
    switch (icon) {
      case '🌍':
      case '🗺️':
      case '🌿':
        return {
          bg: 'bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-cyan-500/10 dark:from-emerald-500/25 dark:via-teal-500/15 dark:to-cyan-500/10',
          border: 'border-emerald-300/60 dark:border-emerald-600/40',
          shadow: 'shadow-emerald-500/10'
        };
      case '⚛️':
      case '🧪':
      case '🧬':
        return {
          bg: 'bg-gradient-to-br from-cyan-500/15 via-blue-500/10 to-indigo-500/10 dark:from-cyan-500/25 dark:via-blue-500/15 dark:to-indigo-500/10',
          border: 'border-cyan-300/60 dark:border-cyan-600/40',
          shadow: 'shadow-cyan-500/10'
        };
      case '🏛️':
      case '📜':
      case '⚔️':
        return {
          bg: 'bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-yellow-500/10 dark:from-amber-500/25 dark:via-orange-500/15 dark:to-yellow-500/10',
          border: 'border-amber-300/60 dark:border-amber-600/40',
          shadow: 'shadow-amber-500/10'
        };
      case '⚖️':
      case '📈':
      case '🏦':
      case '💰':
        return {
          bg: 'bg-gradient-to-br from-blue-500/15 via-indigo-500/10 to-violet-500/10 dark:from-blue-500/25 dark:via-indigo-500/15 dark:to-violet-500/10',
          border: 'border-blue-300/60 dark:border-blue-600/40',
          shadow: 'shadow-blue-500/10'
        };
      case '🤖':
      case '💻':
      case '⚡':
        return {
          bg: 'bg-gradient-to-br from-purple-500/15 via-violet-500/10 to-pink-500/10 dark:from-purple-500/25 dark:via-violet-500/15 dark:to-pink-500/10',
          border: 'border-purple-300/60 dark:border-purple-600/40',
          shadow: 'shadow-purple-500/10'
        };
      case '🏆':
      case '🎯':
      case '🎖️':
      case '💡':
        return {
          bg: 'bg-gradient-to-br from-rose-500/15 via-pink-500/10 to-orange-500/10 dark:from-rose-500/25 dark:via-pink-500/15 dark:to-orange-500/10',
          border: 'border-rose-300/60 dark:border-rose-600/40',
          shadow: 'shadow-rose-500/10'
        };
      default:
        return {
          bg: 'bg-gradient-to-br from-indigo-500/15 via-blue-500/10 to-sky-500/10 dark:from-indigo-500/25 dark:via-blue-500/15 dark:to-sky-500/10',
          border: 'border-indigo-300/60 dark:border-indigo-600/40',
          shadow: 'shadow-indigo-500/10'
        };
    }
  };

  const theme = getThemedStyle(smartIcon);

  // If customUrl is provided and hasn't errored
  if (customUrl && customUrl.trim().length > 5 && !imgError) {
    return (
      <div className={`shrink-0 overflow-hidden flex items-center justify-center border shadow-xs ${className || 'w-11 h-11 rounded-2xl'}`}>
        <img
          src={customUrl}
          alt={alt || title}
          className="w-full h-full object-cover"
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  return (
    <div 
      className={`shrink-0 flex items-center justify-center border shadow-xs overflow-hidden select-none transition-all ${theme.bg} ${theme.border} ${theme.shadow} ${className || 'w-11 h-11 rounded-2xl'}`}
      title={title}
    >
      <span className="text-xl sm:text-2xl leading-none flex items-center justify-center select-none drop-shadow-xs transform-gpu transition-transform group-hover:scale-110">
        {smartIcon}
      </span>
    </div>
  );
};
