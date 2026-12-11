import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Trophy, Flame, Sunrise, Crown, Sparkles, Zap, Target, 
  Bookmark, Moon, Layers, Globe, FolderPlus, Bot, CheckCircle2, 
  Lock, Award, Star, ArrowRight, RefreshCw, ChevronRight, Shield, Play
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { GamificationService, GamificationStats } from '../services/gamificationService';
import { AchievementBadge } from '../types';

interface AchievementsDashboardProps {
  isDarkMode?: boolean;
  onNavigateToQuiz?: () => void;
  onNavigateToFlashcards?: () => void;
}

export const AchievementsDashboard: React.FC<AchievementsDashboardProps> = ({
  isDarkMode = true,
  onNavigateToQuiz,
  onNavigateToFlashcards
}) => {
  const [stats, setStats] = useState<GamificationStats>(GamificationService.getStats());
  const [badges, setBadges] = useState<AchievementBadge[]>(GamificationService.getBadges());
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'UNLOCKED' | 'LOCKED'>('ALL');
  const [selectedBadge, setSelectedBadge] = useState<AchievementBadge | null>(null);

  const levelInfo = GamificationService.getUserLevelInfo();

  const refreshData = () => {
    const { newlyUnlocked, stats: newStats } = GamificationService.evaluateBadges();
    setStats(newStats);
    setBadges(GamificationService.getBadges());

    if (newlyUnlocked.length > 0) {
      try {
        confetti({ particleCount: 60, spread: 70, origin: { y: 0.6 } });
      } catch {}
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  const getBadgeIcon = (iconName: string, size: number = 22, isUnlocked: boolean = false) => {
    const iconProps = { 
      size, 
      className: isUnlocked ? "text-amber-300 drop-shadow-sm" : "text-slate-400 dark:text-slate-500" 
    };

    switch (iconName) {
      case 'Sunrise': return <Sunrise {...iconProps} />;
      case 'Crown': return <Crown {...iconProps} />;
      case 'Flame': return <Flame {...iconProps} className={isUnlocked ? "text-orange-400" : "text-slate-400"} />;
      case 'Sparkles': return <Sparkles {...iconProps} />;
      case 'Zap': return <Zap {...iconProps} />;
      case 'Target': return <Target {...iconProps} />;
      case 'Bookmark': return <Bookmark {...iconProps} />;
      case 'Moon': return <Moon {...iconProps} />;
      case 'Layers': return <Layers {...iconProps} />;
      case 'Globe': return <Globe {...iconProps} />;
      case 'FolderPlus': return <FolderPlus {...iconProps} />;
      case 'Bot': return <Bot {...iconProps} />;
      default: return <Award {...iconProps} />;
    }
  };

  const getTierBadgeStyle = (tier: AchievementBadge['tier']) => {
    switch (tier) {
      case 'platinum':
        return 'bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-600 dark:text-cyan-300 border-cyan-400/40';
      case 'gold':
        return 'bg-gradient-to-r from-amber-500/20 to-yellow-500/20 text-amber-600 dark:text-amber-300 border-amber-400/40';
      case 'silver':
        return 'bg-gradient-to-r from-slate-400/20 to-slate-200/20 text-slate-700 dark:text-slate-300 border-slate-400/40';
      case 'bronze':
      default:
        return 'bg-gradient-to-r from-orange-500/20 to-amber-700/20 text-orange-700 dark:text-orange-300 border-orange-400/40';
    }
  };

  const unlockedCount = badges.filter(b => b.isUnlocked).length;
  const filteredBadges = badges.filter(b => {
    if (activeFilter === 'UNLOCKED') return b.isUnlocked;
    if (activeFilter === 'LOCKED') return !b.isUnlocked;
    return true;
  });

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 animate-in fade-in duration-300 pb-16">
      
      {/* 1. HERO GAMIFICATION BANNER */}
      <div className="relative rounded-[2.5rem] p-6 sm:p-8 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950 text-white shadow-2xl border border-indigo-500/30 overflow-hidden">
        {/* Ambient background glows */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl -ml-20 -mb-20 pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          
          {/* Level & User Status */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-gradient-to-tr from-amber-400 via-orange-500 to-indigo-600 p-0.5 shadow-xl shadow-orange-500/20 flex items-center justify-center">
                <div className="w-full h-full bg-slate-900 rounded-[22px] flex items-center justify-center text-3xl sm:text-4xl select-none">
                  {levelInfo.currentLevel.badge}
                </div>
              </div>
              <div className="absolute -bottom-2 -right-1.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-md">
                LVL {levelInfo.currentLevel.level}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white">
                  {levelInfo.currentLevel.name}
                </h2>
                <span className="px-2 py-0.5 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-[10px] font-black uppercase">
                  Rank {levelInfo.currentLevel.level}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Earn badges and complete daily quizzes to level up your mastery rank!
              </p>

              {/* XP Progress Bar */}
              <div className="mt-3 flex items-center gap-3">
                <div className="w-48 sm:w-64 bg-slate-800/80 rounded-full h-2.5 overflow-hidden border border-white/10 p-0.5">
                  <div 
                    className="bg-gradient-to-r from-amber-400 via-orange-400 to-indigo-400 h-full rounded-full transition-all duration-500"
                    style={{ width: `${levelInfo.progressPercent}%` }}
                  />
                </div>
                <span className="text-[11px] font-black text-amber-300 whitespace-nowrap">
                  {levelInfo.xp} XP
                </span>
                {levelInfo.nextLevel && (
                  <span className="text-[10px] text-slate-400 font-bold hidden sm:inline">
                    ({levelInfo.xpRemaining} XP to Level {levelInfo.nextLevel.level})
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Key Stat Badges: Streak & Unlocked Count */}
          <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end border-t md:border-t-0 pt-4 md:pt-0 border-white/10">
            {/* Daily Streak Card */}
            <div className="flex-1 md:flex-initial px-4 py-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-500/30 flex items-center justify-center text-orange-400 shadow-inner">
                <Flame size={22} />
              </div>
              <div>
                <div className="text-base sm:text-lg font-black text-white leading-tight">
                  {stats.currentStreak} {stats.currentStreak === 1 ? 'Day' : 'Days'}
                </div>
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-orange-300">
                  Daily Streak
                </div>
              </div>
            </div>

            {/* Badges Unlocked Card */}
            <div className="flex-1 md:flex-initial px-4 py-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-300 shadow-inner">
                <Trophy size={20} />
              </div>
              <div>
                <div className="text-base sm:text-lg font-black text-white leading-tight">
                  {unlockedCount} / {badges.length}
                </div>
                <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-amber-300">
                  Unlocked
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* Quick Activity Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-6 pt-5 border-t border-white/10 text-center">
          <div className="bg-white/5 rounded-2xl p-2.5 border border-white/5">
            <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-400">Total Quizzes</span>
            <div className="text-base sm:text-lg font-black text-white">{stats.totalQuizzesTaken}</div>
          </div>
          <div className="bg-white/5 rounded-2xl p-2.5 border border-white/5">
            <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-400">Questions Solved</span>
            <div className="text-base sm:text-lg font-black text-white">{stats.totalQuestionsAnswered}</div>
          </div>
          <div className="bg-white/5 rounded-2xl p-2.5 border border-white/5">
            <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-400">Accuracy Rate</span>
            <div className="text-base sm:text-lg font-black text-emerald-400">
              {stats.totalQuestionsAnswered > 0 
                ? `${Math.round((stats.totalCorrectAnswers / stats.totalQuestionsAnswered) * 100)}%` 
                : '0%'}
            </div>
          </div>
          <div className="bg-white/5 rounded-2xl p-2.5 border border-white/5">
            <span className="text-[9px] uppercase tracking-wider font-extrabold text-slate-400">Cards Reviewed</span>
            <div className="text-base sm:text-lg font-black text-indigo-300">{stats.flashcardsReviewed}</div>
          </div>
        </div>
      </div>

      {/* 2. FILTER TABS & HEADER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-1">
        <div>
          <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Award size={18} className="text-amber-500" />
            <span>Gamification Badges</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            Unlock trophies as you test, practice, and build consistency.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-2xl border border-slate-200 dark:border-slate-800 self-stretch sm:self-auto">
          <button
            onClick={() => setActiveFilter('ALL')}
            className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
              activeFilter === 'ALL'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            All ({badges.length})
          </button>
          <button
            onClick={() => setActiveFilter('UNLOCKED')}
            className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
              activeFilter === 'UNLOCKED'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-emerald-500'
            }`}
          >
            Unlocked ({unlockedCount})
          </button>
          <button
            onClick={() => setActiveFilter('LOCKED')}
            className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
              activeFilter === 'LOCKED'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            In Progress ({badges.length - unlockedCount})
          </button>
        </div>
      </div>

      {/* 3. BADGES GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredBadges.map((badge) => {
          const progressPercent = Math.min(100, Math.round((badge.currentProgress / badge.maxProgress) * 100));

          return (
            <div
              key={badge.id}
              onClick={() => setSelectedBadge(badge)}
              className={`p-5 rounded-3xl border transition-all duration-200 relative flex flex-col justify-between cursor-pointer group active:scale-[0.99] ${
                badge.isUnlocked
                  ? 'bg-white dark:bg-slate-900/90 border-amber-500/30 shadow-md hover:border-amber-500/60 hover:shadow-lg dark:hover:shadow-amber-500/5'
                  : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800/80 opacity-80 hover:opacity-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {/* Top Badge Head: Icon, Tier & XP */}
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm border transition-transform group-hover:scale-105 ${
                  badge.isUnlocked
                    ? 'bg-gradient-to-tr from-amber-500/20 via-orange-500/20 to-indigo-500/20 border-amber-400/40 shadow-amber-500/10'
                    : 'bg-slate-200/80 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400'
                }`}>
                  {getBadgeIcon(badge.icon, 24, badge.isUnlocked)}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider border ${getTierBadgeStyle(badge.tier)}`}>
                    {badge.tier}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-indigo-500/10 dark:bg-indigo-950/40 border border-indigo-400/20 text-indigo-600 dark:text-indigo-400 text-[9px] font-black uppercase tracking-wider">
                    +{badge.xpReward} XP
                  </span>
                </div>
              </div>

              {/* Title & Description */}
              <div className="mb-4">
                <div className="flex items-center gap-1.5 mb-1">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
                    {badge.title}
                  </h4>
                  {badge.isUnlocked ? (
                    <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                  ) : (
                    <Lock size={12} className="text-slate-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
                  {badge.description}
                </p>
              </div>

              {/* Bottom Progress Bar & Requirement */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider mb-1.5">
                  <span className={badge.isUnlocked ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"}>
                    {badge.isUnlocked ? "Completed" : "Progress"}
                  </span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {badge.currentProgress} / {badge.maxProgress}
                  </span>
                </div>

                <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      badge.isUnlocked
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                        : 'bg-gradient-to-r from-blue-500 to-indigo-500'
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {badge.isUnlocked && badge.unlockedAt && (
                  <div className="text-[9px] font-bold text-slate-400 mt-1.5">
                    Unlocked on {new Date(badge.unlockedAt).toLocaleDateString()}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. CALL TO ACTION / BOOST SUGGESTION */}
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-purple-600/10 border border-blue-500/20 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20">
            <Zap size={22} className="text-amber-300" />
          </div>
          <div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">
              Ready to unlock your next badge?
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Start a practice test or review tricky questions to increase your streak and earn more XP.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto shrink-0">
          {onNavigateToFlashcards && (
            <button
              onClick={onNavigateToFlashcards}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all"
            >
              <Layers size={13} /> Flashcards
            </button>
          )}
          {onNavigateToQuiz && (
            <button
              onClick={onNavigateToQuiz}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md shadow-blue-600/25 active:scale-95 transition-all"
            >
              <Play size={13} fill="currentColor" /> Take a Quiz
            </button>
          )}
        </div>
      </div>

      {/* 5. BADGE DETAIL MODAL */}
      <AnimatePresence>
        {selectedBadge && (
          <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 w-full max-w-sm shadow-2xl text-center space-y-4 relative"
            >
              <div className={`w-20 h-20 rounded-3xl mx-auto flex items-center justify-center shadow-lg border ${
                selectedBadge.isUnlocked 
                  ? 'bg-gradient-to-tr from-amber-400/20 via-orange-500/20 to-indigo-600/20 border-amber-400/40 shadow-amber-500/20' 
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
              }`}>
                {getBadgeIcon(selectedBadge.icon, 36, selectedBadge.isUnlocked)}
              </div>

              <div>
                <div className="flex items-center justify-center gap-1.5 mb-1">
                  <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight">
                    {selectedBadge.title}
                  </h3>
                  {selectedBadge.isUnlocked && (
                    <CheckCircle2 size={16} className="text-emerald-500" />
                  )}
                </div>
                <span className={`px-2.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border ${getTierBadgeStyle(selectedBadge.tier)}`}>
                  {selectedBadge.tier} Tier • +{selectedBadge.xpReward} XP
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                {selectedBadge.description}
              </p>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-left">
                <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider mb-1.5">
                  <span className={selectedBadge.isUnlocked ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"}>
                    {selectedBadge.isUnlocked ? "Unlocked & Mastered" : "Progress"}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {selectedBadge.currentProgress} / {selectedBadge.maxProgress}
                  </span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${selectedBadge.isUnlocked ? 'bg-emerald-500' : 'bg-blue-600'}`}
                    style={{ width: `${Math.min(100, Math.round((selectedBadge.currentProgress / selectedBadge.maxProgress) * 100))}%` }}
                  />
                </div>
              </div>

              <button
                onClick={() => setSelectedBadge(null)}
                className="w-full py-3 rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-black text-xs uppercase tracking-wider hover:opacity-90 transition-opacity"
              >
                Close
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
