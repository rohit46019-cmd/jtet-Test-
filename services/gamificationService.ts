import { AchievementBadge } from '../types';

export interface GamificationStats {
  totalQuizzesTaken: number;
  totalQuestionsAnswered: number;
  totalCorrectAnswers: number;
  perfectQuizzes: number;
  masteryQuizzes: number; // quizzes with accuracy >= 80%
  speedyQuizzes: number; // avg time per question < 20s
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string; // YYYY-MM-DD
  earlyBirdCount: number; // completed 4 AM - 9 AM
  nightOwlCount: number; // completed 10 PM - 4 AM
  flashcardsReviewed: number;
  bilingualTestsCount: number;
  foldersCreated: number;
  aiQuizzesCreated: number;
  totalXp: number;
  unlockedBadgeIds: string[];
}

const STATS_STORAGE_KEY = 'qf_gamification_stats_v2';
const UNLOCKED_DATES_KEY = 'qf_badge_unlock_dates_v2';

function getTodayString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const DEFAULT_STATS: GamificationStats = {
  totalQuizzesTaken: 0,
  totalQuestionsAnswered: 0,
  totalCorrectAnswers: 0,
  perfectQuizzes: 0,
  masteryQuizzes: 0,
  speedyQuizzes: 0,
  currentStreak: 1,
  longestStreak: 1,
  lastActiveDate: getTodayString(),
  earlyBirdCount: 0,
  nightOwlCount: 0,
  flashcardsReviewed: 0,
  bilingualTestsCount: 0,
  foldersCreated: 0,
  aiQuizzesCreated: 0,
  totalXp: 50,
  unlockedBadgeIds: []
};

export class GamificationService {
  private static getStoredStats(): GamificationStats {
    try {
      const raw = localStorage.getItem(STATS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...DEFAULT_STATS, ...parsed };
      }
    } catch {}
    return { ...DEFAULT_STATS };
  }

  private static saveStats(stats: GamificationStats): void {
    try {
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
    } catch {}
  }

  private static getBadgeUnlockDates(): Record<string, number> {
    try {
      const raw = localStorage.getItem(UNLOCKED_DATES_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  private static recordUnlockDate(badgeId: string): void {
    try {
      const dates = this.getBadgeUnlockDates();
      if (!dates[badgeId]) {
        dates[badgeId] = Date.now();
        localStorage.setItem(UNLOCKED_DATES_KEY, JSON.stringify(dates));
      }
    } catch {}
  }

  public static updateDailyStreak(): GamificationStats {
    const stats = this.getStoredStats();
    const today = getTodayString();
    const yesterday = getYesterdayString();

    if (stats.lastActiveDate === today) {
      // Already active today, streak unchanged
      return stats;
    } else if (stats.lastActiveDate === yesterday) {
      // Consecutive day streak continue
      stats.currentStreak += 1;
      if (stats.currentStreak > stats.longestStreak) {
        stats.longestStreak = stats.currentStreak;
      }
    } else {
      // Missed a day or first time
      stats.currentStreak = 1;
    }

    stats.lastActiveDate = today;
    this.saveStats(stats);
    return stats;
  }

  public static recordQuizFinished(params: {
    correctCount: number;
    totalQuestions: number;
    accuracy: number;
    durationSeconds: number;
    isBilingual?: boolean;
    pointsEarned?: number;
  }): { newlyUnlocked: AchievementBadge[]; stats: GamificationStats } {
    this.updateDailyStreak();
    const stats = this.getStoredStats();

    stats.totalQuizzesTaken += 1;
    stats.totalQuestionsAnswered += params.totalQuestions;
    stats.totalCorrectAnswers += params.correctCount;

    // Accuracy check
    if (params.accuracy >= 100) {
      stats.perfectQuizzes += 1;
    }
    if (params.accuracy >= 80) {
      stats.masteryQuizzes += 1;
    }

    // Speed check (avg seconds per question)
    const avgSecPerQ = params.totalQuestions > 0 ? params.durationSeconds / params.totalQuestions : 999;
    if (avgSecPerQ > 0 && avgSecPerQ <= 20) {
      stats.speedyQuizzes += 1;
    }

    // Bilingual check
    if (params.isBilingual) {
      stats.bilingualTestsCount += 1;
    }

    // Time of day check
    const currentHour = new Date().getHours();
    if (currentHour >= 4 && currentHour < 9) {
      stats.earlyBirdCount += 1;
    } else if (currentHour >= 22 || currentHour < 4) {
      stats.nightOwlCount += 1;
    }

    // XP earned
    const earnedXp = (params.pointsEarned || params.correctCount * 10) + 20;
    stats.totalXp += earnedXp;

    this.saveStats(stats);
    return this.evaluateBadges();
  }

  public static recordFlashcardReviewed(count: number = 1): { newlyUnlocked: AchievementBadge[]; stats: GamificationStats } {
    const stats = this.getStoredStats();
    stats.flashcardsReviewed += count;
    stats.totalXp += count * 2;
    this.saveStats(stats);
    return this.evaluateBadges();
  }

  public static recordBookmarkAdded(): { newlyUnlocked: AchievementBadge[]; stats: GamificationStats } {
    const stats = this.getStoredStats();
    stats.totalXp += 5;
    this.saveStats(stats);
    return this.evaluateBadges();
  }

  public static recordFolderCreated(): { newlyUnlocked: AchievementBadge[]; stats: GamificationStats } {
    const stats = this.getStoredStats();
    stats.foldersCreated += 1;
    stats.totalXp += 25;
    this.saveStats(stats);
    return this.evaluateBadges();
  }

  public static recordAiQuizGenerated(): { newlyUnlocked: AchievementBadge[]; stats: GamificationStats } {
    const stats = this.getStoredStats();
    stats.aiQuizzesCreated += 1;
    stats.totalXp += 50;
    this.saveStats(stats);
    return this.evaluateBadges();
  }

  public static getStats(): GamificationStats {
    this.updateDailyStreak();
    return this.getStoredStats();
  }

  public static getBadges(): AchievementBadge[] {
    const stats = this.getStats();
    const unlockDates = this.getBadgeUnlockDates();

    // Check bookmarks count from localStorage if available
    let savedBookmarksCount = 0;
    try {
      const saved = localStorage.getItem('qf_bookmarks_v4');
      if (saved) savedBookmarksCount = JSON.parse(saved).length || 0;
    } catch {}

    const badgeDefinitions: AchievementBadge[] = [
      {
        id: 'early_bird',
        title: 'Early Bird',
        description: 'Complete a quiz session in the morning between 4:00 AM and 9:00 AM.',
        icon: 'Sunrise',
        category: 'habit',
        tier: 'bronze',
        currentProgress: stats.earlyBirdCount,
        maxProgress: 1,
        isUnlocked: stats.earlyBirdCount >= 1,
        unlockedAt: unlockDates['early_bird'],
        xpReward: 100
      },
      {
        id: 'quiz_master',
        title: 'Quiz Master',
        description: 'Complete 5 or more quizzes with an accuracy of 80% or higher.',
        icon: 'Crown',
        category: 'mastery',
        tier: 'gold',
        currentProgress: stats.masteryQuizzes,
        maxProgress: 5,
        isUnlocked: stats.masteryQuizzes >= 5,
        unlockedAt: unlockDates['quiz_master'],
        xpReward: 300
      },
      {
        id: 'streak_champion',
        title: 'Streak Champion',
        description: 'Maintain a 3-day continuous daily test practice streak.',
        icon: 'Flame',
        category: 'streak',
        tier: 'gold',
        currentProgress: stats.currentStreak,
        maxProgress: 3,
        isUnlocked: stats.currentStreak >= 3 || stats.longestStreak >= 3,
        unlockedAt: unlockDates['streak_champion'],
        xpReward: 250
      },
      {
        id: 'flawless_victory',
        title: 'Flawless 100%',
        description: 'Score a perfect 100% on any full-length practice test.',
        icon: 'Sparkles',
        category: 'mastery',
        tier: 'platinum',
        currentProgress: stats.perfectQuizzes,
        maxProgress: 1,
        isUnlocked: stats.perfectQuizzes >= 1,
        unlockedAt: unlockDates['flawless_victory'],
        xpReward: 500
      },
      {
        id: 'speed_demon',
        title: 'Speed Demon',
        description: 'Solve questions rapidly with an average speed under 20 seconds per question.',
        icon: 'Zap',
        category: 'speed',
        tier: 'silver',
        currentProgress: stats.speedyQuizzes,
        maxProgress: 2,
        isUnlocked: stats.speedyQuizzes >= 2,
        unlockedAt: unlockDates['speed_demon'],
        xpReward: 150
      },
      {
        id: 'centurion',
        title: 'Centurion',
        description: 'Answer 100 or more total quiz questions across all study sessions.',
        icon: 'Target',
        category: 'mastery',
        tier: 'gold',
        currentProgress: stats.totalQuestionsAnswered,
        maxProgress: 100,
        isUnlocked: stats.totalQuestionsAnswered >= 100,
        unlockedAt: unlockDates['centurion'],
        xpReward: 350
      },
      {
        id: 'vault_keeper',
        title: 'Vault Keeper',
        description: 'Save 5 or more tricky questions to your Mastery Bookmarks Vault.',
        icon: 'Bookmark',
        category: 'explorer',
        tier: 'bronze',
        currentProgress: savedBookmarksCount,
        maxProgress: 5,
        isUnlocked: savedBookmarksCount >= 5,
        unlockedAt: unlockDates['vault_keeper'],
        xpReward: 100
      },
      {
        id: 'night_owl',
        title: 'Night Owl',
        description: 'Ace a study or mock test session late at night (after 10:00 PM).',
        icon: 'Moon',
        category: 'habit',
        tier: 'bronze',
        currentProgress: stats.nightOwlCount,
        maxProgress: 1,
        isUnlocked: stats.nightOwlCount >= 1,
        unlockedAt: unlockDates['night_owl'],
        xpReward: 100
      },
      {
        id: 'flashcard_prodigy',
        title: 'Flashcard Prodigy',
        description: 'Flip and review 20 or more cards in Interactive Swipe Revision Mode.',
        icon: 'Layers',
        category: 'explorer',
        tier: 'silver',
        currentProgress: stats.flashcardsReviewed,
        maxProgress: 20,
        isUnlocked: stats.flashcardsReviewed >= 20,
        unlockedAt: unlockDates['flashcard_prodigy'],
        xpReward: 200
      },
      {
        id: 'bilingual_scholar',
        title: 'Bilingual Scholar',
        description: 'Attempt tests in Hindi or Bilingual language mode.',
        icon: 'Globe',
        category: 'explorer',
        tier: 'silver',
        currentProgress: stats.bilingualTestsCount,
        maxProgress: 2,
        isUnlocked: stats.bilingualTestsCount >= 2,
        unlockedAt: unlockDates['bilingual_scholar'],
        xpReward: 150
      },
      {
        id: 'folder_architect',
        title: 'Folder Architect',
        description: 'Create custom subject folders to organize tests and study materials.',
        icon: 'FolderPlus',
        category: 'explorer',
        tier: 'bronze',
        currentProgress: stats.foldersCreated,
        maxProgress: 1,
        isUnlocked: stats.foldersCreated >= 1,
        unlockedAt: unlockDates['folder_architect'],
        xpReward: 80
      },
      {
        id: 'ai_forge_pioneer',
        title: 'AI Forge Pioneer',
        description: 'Generate study questions using the AI Quiz Studio or PDF scanning.',
        icon: 'Bot',
        category: 'explorer',
        tier: 'silver',
        currentProgress: stats.aiQuizzesCreated,
        maxProgress: 1,
        isUnlocked: stats.aiQuizzesCreated >= 1,
        unlockedAt: unlockDates['ai_forge_pioneer'],
        xpReward: 150
      }
    ];

    return badgeDefinitions;
  }

  public static evaluateBadges(): { newlyUnlocked: AchievementBadge[]; stats: GamificationStats } {
    const stats = this.getStats();
    const badges = this.getBadges();
    const newlyUnlocked: AchievementBadge[] = [];

    const existingUnlockedSet = new Set(stats.unlockedBadgeIds || []);

    badges.forEach(badge => {
      if (badge.isUnlocked && !existingUnlockedSet.has(badge.id)) {
        newlyUnlocked.push(badge);
        existingUnlockedSet.add(badge.id);
        this.recordUnlockDate(badge.id);
        stats.totalXp += badge.xpReward;
      }
    });

    stats.unlockedBadgeIds = Array.from(existingUnlockedSet);
    this.saveStats(stats);

    return { newlyUnlocked, stats };
  }

  public static getUserLevelInfo() {
    const stats = this.getStats();
    const xp = stats.totalXp;

    const levels = [
      { level: 1, name: 'Novice Learner', minXp: 0, maxXp: 200, badge: '🌱' },
      { level: 2, name: 'Active Scholar', minXp: 200, maxXp: 500, badge: '⭐' },
      { level: 3, name: 'Quiz Virtuoso', minXp: 500, maxXp: 1000, badge: '🔥' },
      { level: 4, name: 'Master Mind', minXp: 1000, maxXp: 2000, badge: '👑' },
      { level: 5, name: 'Grand Champion', minXp: 2000, maxXp: 5000, badge: '💎' }
    ];

    const currentLevel = levels.slice().reverse().find(l => xp >= l.minXp) || levels[0];
    const nextLevel = levels.find(l => l.level === currentLevel.level + 1);

    const xpInLevel = xp - currentLevel.minXp;
    const xpNeededForLevel = nextLevel ? nextLevel.minXp - currentLevel.minXp : 1000;
    const progressPercent = nextLevel ? Math.min(100, Math.round((xpInLevel / xpNeededForLevel) * 100)) : 100;

    return {
      currentLevel,
      nextLevel,
      xp,
      progressPercent,
      xpRemaining: nextLevel ? nextLevel.minXp - xp : 0
    };
  }
}
