import React from 'react';
import {
  Home, Sparkles, LayoutGrid, Bookmark, Trophy, Award, Settings, Shield,
  Database, Smartphone, Brackets, ClipboardList, FolderPlus,
  Moon, Sun, Maximize2, Download, LogOut, WifiOff, ChevronRight, Zap, Presentation, User as UserIcon
} from 'lucide-react';
import { TabState, StoredQuiz, Category } from '../types';

interface DesktopSidebarProps {
  tab: TabState;
  navigateTo: (tab: TabState) => void;
  user: any;
  isAdmin: boolean;
  library: StoredQuiz[];
  categories: Category[];
  savedCount: number;
  mongoDbStatus: { connected: boolean; storageType: string } | null;
  storagePermissionGranted: boolean;
  isDarkMode: boolean;
  onToggleTheme: () => void;
  onToggleFullscreen: () => void;
  onOpenMongoModal: () => void;
  onOpenPhoneStorageModal: () => void;
  onOpenJsonGuide: () => void;
  onOpenCreateFolder: () => void;
  onOpenPasteJson: () => void;
  onInstallApp: () => void;
  onLogout: () => void;
  onLogin: () => void;
  isOnline: boolean;
  onOpenAdminLogin?: () => void;
  onAdminLogout?: () => void;
  onOpenPresentationStudio?: () => void;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  tab,
  navigateTo,
  user,
  isAdmin,
  library,
  savedCount,
  mongoDbStatus,
  storagePermissionGranted,
  isDarkMode,
  onToggleTheme,
  onToggleFullscreen,
  onOpenMongoModal,
  onOpenPhoneStorageModal,
  onOpenJsonGuide,
  onOpenCreateFolder,
  onOpenPasteJson,
  onInstallApp,
  onLogout,
  onLogin,
  isOnline,
  onOpenAdminLogin,
  onAdminLogout,
  onOpenPresentationStudio,
}) => {
  const isVerifiedMasterAdmin =
    isAdmin &&
    (user?.email === 'rohit37816@gmail.com' ||
      user?.email === 'rohit@2026' ||
      user?.displayName?.toLowerCase().includes('rohit'));

  const navItemClass = (active: boolean) =>
    `w-full flex items-center justify-between px-3 py-2 rounded-xl font-semibold text-[13px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-500 ${
      active
        ? 'bg-blue-600 text-white shadow-xs'
        : isDarkMode
          ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
    }`;

  const toolItemClass = `w-full flex items-center justify-between px-3 py-2 rounded-xl text-[12.5px] font-medium transition-colors text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-500 ${
    isDarkMode
      ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
  }`;

  return (
    <aside
      className={`hidden lg:flex flex-col fixed inset-y-0 left-0 w-64 xl:w-72 z-[70] border-r transition-colors select-none ${
        isDarkMode
          ? 'bg-slate-950 border-slate-800 text-slate-100'
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      {/* 1. App Branding & Logo (Aligned h-14 with Desktop Header) */}
      <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('HOME')}
          className="flex items-center gap-2.5 cursor-pointer group text-left focus-visible:outline-2 focus-visible:outline-blue-500 rounded-lg"
          title="Go to Home"
        >
          <div className="relative">
            <img
              src="/icon.jpg"
              alt="Quiz Flash Logo"
              className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 group-hover:scale-105 transition-transform"
              referrerPolicy="no-referrer"
            />
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${
                isDarkMode ? 'border-slate-950' : 'border-white'
              } ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`}
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-extrabold tracking-tight leading-none">
                Quiz <span className="text-blue-600 dark:text-blue-400">Flash</span>
              </span>
              <span className="px-1.5 py-0.5 rounded bg-blue-600/10 text-blue-600 dark:text-blue-400 font-bold text-[10px] uppercase tracking-wider">
                PC
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-tight mt-0.5">
              {isOnline ? 'Exam & AI Prep' : 'Offline Ready'}
            </p>
          </div>
        </button>

        {!isOnline && (
          <div
            className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
            title="Offline Mode"
          >
            <WifiOff size={14} />
          </div>
        )}
      </div>

      {/* 2. User Profile Card */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 shrink-0">
        {user ? (
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt="Profile"
                  className="w-9 h-9 rounded-xl object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                  {user.displayName ? user.displayName.charAt(0).toUpperCase() : 'U'}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-[13px] font-bold truncate leading-tight">
                  {user.displayName || 'Learner'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {isVerifiedMasterAdmin ? (
                    <span className="text-blue-600 dark:text-blue-400 font-semibold inline-flex items-center gap-1">
                      <Zap size={11} className="text-amber-500" /> Master Admin
                    </span>
                  ) : isAdmin ? (
                    <span className="text-amber-600 dark:text-amber-400 font-semibold">
                      Admin Academy
                    </span>
                  ) : (
                    <span>Student Portal</span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigateTo('SETTINGS')}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Profile & Settings"
            >
              <Settings size={15} />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                <UserIcon size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-bold leading-tight truncate">Guest User</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {isAdmin ? 'Admin Academy' : 'Local Device Mode'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogin}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}
      </div>

      {/* 3. Primary Quick Action: Forge New Quiz */}
      <div className="p-3 pb-1.5 shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('AI_PROMPT')}
          className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[13px] shadow-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Sparkles size={15} className="text-amber-300" />
          <span>Forge New Quiz</span>
        </button>
      </div>

      {/* 4. Navigation Menu Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1 custom-scrollbar">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-3 py-1">
          Workspace
        </div>

        <button type="button" onClick={() => navigateTo('HOME')} className={navItemClass(tab === 'HOME')}>
          <div className="flex items-center gap-2.5">
            <Home size={16} />
            <span>Home Hub</span>
          </div>
          {tab === 'HOME' && <ChevronRight size={14} className="opacity-80" />}
        </button>

        <button type="button" onClick={() => navigateTo('AI_PROMPT')} className={navItemClass(tab === 'AI_PROMPT')}>
          <div className="flex items-center gap-2.5">
            <Sparkles size={16} className={tab === 'AI_PROMPT' ? 'text-amber-300' : 'text-blue-500'} />
            <span>AI Quiz Forge</span>
          </div>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
              tab === 'AI_PROMPT'
                ? 'bg-white/20 text-white'
                : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
            }`}
          >
            AI
          </span>
        </button>

        {onOpenPresentationStudio && (
          <button
            type="button"
            onClick={onOpenPresentationStudio}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl font-semibold text-[13px] transition-colors cursor-pointer ${
              isDarkMode
                ? 'text-slate-300 hover:bg-amber-950/30 hover:text-amber-300'
                : 'text-slate-700 hover:bg-amber-50 hover:text-amber-800'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Presentation size={16} className="text-amber-500 shrink-0" />
              <span className="truncate">AI PPT &amp; PDF Studio</span>
            </div>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
              Studio
            </span>
          </button>
        )}

        <button type="button" onClick={() => navigateTo('LIBRARY')} className={navItemClass(tab === 'LIBRARY')}>
          <div className="flex items-center gap-2.5">
            <LayoutGrid size={16} />
            <span>Library &amp; Tests</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
              tab === 'LIBRARY'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            {library.length}
          </span>
        </button>

        <button type="button" onClick={() => navigateTo('SAVED')} className={navItemClass(tab === 'SAVED')}>
          <div className="flex items-center gap-2.5">
            <Bookmark size={16} />
            <span>Saved Questions</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
              tab === 'SAVED'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            {savedCount}
          </span>
        </button>

        <button type="button" onClick={() => navigateTo('LEADERBOARD')} className={navItemClass(tab === 'LEADERBOARD')}>
          <div className="flex items-center gap-2.5">
            <Trophy size={16} className={tab === 'LEADERBOARD' ? 'text-amber-300' : 'text-amber-500'} />
            <span>Leaderboard</span>
          </div>
        </button>

        <button type="button" onClick={() => navigateTo('ACHIEVEMENTS')} className={navItemClass(tab === 'ACHIEVEMENTS')}>
          <div className="flex items-center gap-2.5">
            <Award size={16} className={tab === 'ACHIEVEMENTS' ? 'text-amber-300' : 'text-amber-500'} />
            <span>Achievements</span>
          </div>
        </button>

        <button type="button" onClick={() => navigateTo('SETTINGS')} className={navItemClass(tab === 'SETTINGS')}>
          <div className="flex items-center gap-2.5">
            <Settings size={16} />
            <span>Settings</span>
          </div>
        </button>

        {isAdmin && (
          <button type="button" onClick={() => navigateTo('ADMIN')} className={navItemClass(tab === 'ADMIN')}>
            <div className="flex items-center gap-2.5">
              <Shield size={16} className={tab === 'ADMIN' ? 'text-rose-200' : 'text-rose-500'} />
              <span>Admin Panel</span>
            </div>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                tab === 'ADMIN' ? 'bg-white/20 text-white' : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
              }`}
            >
              Admin
            </span>
          </button>
        )}

        {/* 5. Quick Tools & Storage */}
        <div className="pt-3 mt-2 border-t border-slate-200/70 dark:border-slate-800/80 space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-3 py-1">
            Tools &amp; Storage
          </div>

          <button type="button" onClick={onOpenPasteJson} className={toolItemClass}>
            <div className="flex items-center gap-2.5 min-w-0">
              <ClipboardList size={15} className="text-emerald-500 shrink-0" />
              <span className="truncate">Paste JSON Questions</span>
            </div>
          </button>

          {isAdmin && (
            <button type="button" onClick={onOpenCreateFolder} className={toolItemClass}>
              <div className="flex items-center gap-2.5 min-w-0">
                <FolderPlus size={15} className="text-violet-500 shrink-0" />
                <span className="truncate">New Topic Folder</span>
              </div>
            </button>
          )}

          {isAdmin && (
            <button type="button" onClick={onOpenMongoModal} className={toolItemClass}>
              <div className="flex items-center gap-2.5 min-w-0">
                <Database size={15} className="text-emerald-500 shrink-0" />
                <span className="truncate">MongoDB Cloud Sync</span>
              </div>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  mongoDbStatus?.connected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </button>
          )}

          <button type="button" onClick={onOpenPhoneStorageModal} className={toolItemClass}>
            <div className="flex items-center gap-2.5 min-w-0">
              <Smartphone size={15} className="text-blue-500 shrink-0" />
              <span className="truncate">Offline Storage</span>
            </div>
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                storagePermissionGranted ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
          </button>

          <button type="button" onClick={onOpenJsonGuide} className={toolItemClass}>
            <div className="flex items-center gap-2.5 min-w-0">
              <Brackets size={15} className="text-indigo-500 shrink-0" />
              <span className="truncate">JSON Schema Guide</span>
            </div>
          </button>

          <button
            type="button"
            onClick={isAdmin ? onAdminLogout : onOpenAdminLogin}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors text-left mt-1 border border-dashed border-rose-200 dark:border-rose-900/40 cursor-pointer"
          >
            <Shield size={14} className="shrink-0 text-rose-500" />
            <span className="truncate">{isAdmin ? 'Admin Logout' : 'Admin Portal Sign-In'}</span>
          </button>
        </div>
      </nav>

      {/* 6. Sidebar Bottom Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-2 shrink-0">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex items-center justify-center gap-2 py-2 px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Switch Light / Dark Theme"
          >
            {isDarkMode ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-slate-600" />}
            <span>{isDarkMode ? 'Light' : 'Dark'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="flex items-center justify-center gap-2 py-2 px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Toggle Fullscreen (F11)"
          >
            <Maximize2 size={14} />
            <span>Fullscreen</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onInstallApp}
          className="w-full py-2 px-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50 flex items-center justify-center gap-2 text-xs font-bold transition-colors cursor-pointer"
        >
          <Download size={14} />
          <span>Install Desktop App</span>
        </button>

        {user && (
          <button
            type="button"
            onClick={onLogout}
            className="w-full py-1.5 px-3 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogOut size={14} />
            <span>Logout Session</span>
          </button>
        )}
      </div>
    </aside>
  );
};
