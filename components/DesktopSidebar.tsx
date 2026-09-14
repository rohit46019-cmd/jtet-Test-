import React from 'react';
import { 
  Home, Sparkles, LayoutGrid, Bookmark, Trophy, Settings, Shield,
  Database, Smartphone, Brackets, Plus, FileType, ClipboardList, FolderPlus,
  Moon, Sun, Maximize2, Download, LogOut, Wifi, WifiOff, CheckCircle2, ChevronRight, Zap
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
}) => {
  const totalQuestions = library.reduce((acc, q) => acc + (q.questions?.length || 0), 0);

  return (
    <aside 
      className={`hidden lg:flex flex-col fixed inset-y-0 left-0 w-64 xl:w-72 z-[70] border-r transition-colors select-none shadow-sm ${
        isDarkMode 
          ? 'bg-slate-900/95 border-slate-800 text-slate-100' 
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      {/* 1. App Branding & Logo */}
      <div className="p-4 xl:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <div 
          onClick={() => navigateTo('HOME')} 
          className="flex items-center gap-3 cursor-pointer group"
          title="Go to Home"
        >
          <div className="relative">
            <img 
              src="/icon.jpg" 
              alt="Quiz Flash Logo" 
              className="w-9 h-9 rounded-xl object-cover shadow-md border border-slate-200 dark:border-slate-700 group-hover:scale-105 transition-transform" 
              referrerPolicy="no-referrer" 
            />
            <div className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 ${isDarkMode ? 'border-slate-900' : 'border-white'} ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-black uppercase tracking-tight leading-tight">
                Quiz <span className="text-blue-500">Flash</span>
              </h1>
              <span className="px-1.5 py-0.5 rounded-md bg-gradient-to-r from-blue-500/20 to-indigo-500/20 text-blue-600 dark:text-blue-400 font-black text-[8px] uppercase tracking-wider border border-blue-500/30">
                PRO
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
              {isOnline ? 'Exam & AI Prep' : 'Offline Ready'}
            </p>
          </div>
        </div>

        {/* Offline Badge */}
        {!isOnline && (
          <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20" title="Offline Mode">
            <WifiOff size={13} />
          </div>
        )}
      </div>

      {/* 2. User Profile Card */}
      <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 shrink-0">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img 
                  src={user.photoURL} 
                  alt="Profile" 
                  className="w-9 h-9 rounded-xl object-cover border border-slate-300 dark:border-slate-700 shrink-0 shadow-xs" 
                />
              ) : (
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                  {user.displayName ? user.displayName.charAt(0).toUpperCase() : 'U'}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold truncate leading-tight">
                  {user.displayName || 'Learner'}
                </div>
                <div className="text-[10px] text-slate-400 font-medium truncate">
                  {user.email || 'Pro Learner'}
                </div>
              </div>
            </div>

            <button
              onClick={() => navigateTo('SETTINGS')}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              title="Profile & Settings"
            >
              <Settings size={14} />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 flex items-center justify-center font-bold text-xs">
                👤
              </div>
              <div>
                <div className="text-xs font-bold leading-tight">Guest User</div>
                <div className="text-[10px] text-slate-400">Local Device Mode</div>
              </div>
            </div>
            <button
              onClick={onLogin}
              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[10px] font-bold uppercase transition-all shadow-xs"
            >
              Login
            </button>
          </div>
        )}
      </div>

      {/* 3. Primary Quick Action: FORGE NEW QUIZ */}
      <div className="p-2.5 pb-1 shrink-0">
        <button
          onClick={() => navigateTo('AI_PROMPT')}
          className="w-full py-2 px-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white font-black text-[11px] uppercase tracking-wider shadow-sm flex items-center justify-center gap-1.5 transition-all active:scale-95 group"
        >
          <Sparkles size={13} className="group-hover:rotate-12 transition-transform text-amber-300" />
          <span>Forge New Quiz</span>
        </button>
      </div>

      {/* 4. Navigation Menu Links (Scrollable Area) */}
      <div className="flex-1 overflow-y-auto px-2.5 py-1.5 space-y-0.5 custom-scrollbar">
        <div className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 px-2.5 py-0.5">
          Navigation
        </div>

        {/* Home / Hub */}
        <button
          onClick={() => navigateTo('HOME')}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition-all ${
            tab === 'HOME'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Home size={14} />
            <span>Home Hub</span>
          </div>
          {tab === 'HOME' && <ChevronRight size={13} className="opacity-80" />}
        </button>

        {/* AI Quiz Forge */}
        <button
          onClick={() => navigateTo('AI_PROMPT')}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition-all ${
            tab === 'AI_PROMPT'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Sparkles size={14} className={tab === 'AI_PROMPT' ? 'text-amber-300' : 'text-blue-500'} />
            <span>AI Quiz Forge</span>
          </div>
          <span className={`px-1.5 py-0.2 rounded text-[8px] font-black uppercase ${
            tab === 'AI_PROMPT' ? 'bg-white/20 text-white' : 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300'
          }`}>
            AI
          </span>
        </button>

        {/* Library & Tests */}
        <button
          onClick={() => navigateTo('LIBRARY')}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition-all ${
            tab === 'LIBRARY'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <LayoutGrid size={14} />
            <span>Library & Vault</span>
          </div>
          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
            tab === 'LIBRARY' ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
          }`}>
            {library.length}
          </span>
        </button>

        {/* Saved MCQs Vault */}
        <button
          onClick={() => navigateTo('SAVED')}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition-all ${
            tab === 'SAVED'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Bookmark size={14} />
            <span>Saved Questions</span>
          </div>
          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
            tab === 'SAVED' ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
          }`}>
            {savedCount}
          </span>
        </button>

        {/* Leaderboard & Rank */}
        <button
          onClick={() => navigateTo('LEADERBOARD')}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition-all ${
            tab === 'LEADERBOARD'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Trophy size={14} className="text-amber-500" />
            <span>Leaderboard</span>
          </div>
        </button>

        {/* Settings */}
        <button
          onClick={() => navigateTo('SETTINGS')}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition-all ${
            tab === 'SETTINGS'
              ? 'bg-blue-600 text-white shadow-2xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Settings size={14} />
            <span>Settings</span>
          </div>
        </button>

        {/* Admin Panel (If authorized) */}
        {isAdmin && (
          <button
            onClick={() => navigateTo('ADMIN')}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition-all ${
              tab === 'ADMIN'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Shield size={14} className="text-rose-500" />
              <span>Admin Panel</span>
            </div>
            <span className="px-1.5 py-0.2 rounded text-[8px] font-black uppercase bg-rose-500/10 text-rose-500">
              Admin
            </span>
          </button>
        )}

        {/* 5. Quick Tools & Utilities */}
        <div className="pt-2">
          <div className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 px-2.5 py-0.5">
            Tools & Storage
          </div>

          {/* Paste JSON */}
          <button
            onClick={onOpenPasteJson}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-all text-left"
          >
            <ClipboardList size={13} className="text-emerald-500 shrink-0" />
            <span className="truncate">Paste JSON Questions</span>
          </button>

          {/* Create Folder */}
          <button
            onClick={onOpenCreateFolder}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-all text-left"
          >
            <FolderPlus size={13} className="text-violet-500 shrink-0" />
            <span className="truncate">New Topic Folder</span>
          </button>

          {/* MongoDB Cloud Sync */}
          <button
            onClick={onOpenMongoModal}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-all text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Database size={13} className="text-emerald-500 shrink-0" />
              <span className="truncate">MongoDB Cloud</span>
            </div>
            <span className={`w-2 h-2 rounded-full shrink-0 ${mongoDbStatus?.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
          </button>

          {/* Phone Storage & Offline Sync */}
          <button
            onClick={onOpenPhoneStorageModal}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-all text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Smartphone size={13} className="text-blue-500 shrink-0" />
              <span className="truncate">Offline Storage</span>
            </div>
            <span className={`w-2 h-2 rounded-full shrink-0 ${storagePermissionGranted ? 'bg-emerald-500' : 'bg-slate-400'}`} />
          </button>

          {/* JSON Format Guide */}
          <button
            onClick={onOpenJsonGuide}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-all text-left"
          >
            <Brackets size={13} className="text-indigo-500 shrink-0" />
            <span className="truncate">JSON Schema Guide</span>
          </button>
        </div>
      </div>

      {/* 6. Sidebar Bottom Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2 shrink-0">
        {/* System Buttons Row */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={onToggleTheme}
            className="flex items-center justify-center gap-2 py-2 px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-2xs"
            title="Toggle Theme"
          >
            {isDarkMode ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-slate-600" />}
            <span>{isDarkMode ? 'Light' : 'Dark'}</span>
          </button>

          <button
            onClick={onToggleFullscreen}
            className="flex items-center justify-center gap-2 py-2 px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-2xs"
            title="Toggle Fullscreen"
          >
            <Maximize2 size={14} />
            <span>Full</span>
          </button>
        </div>

        {/* Install / Download App button */}
        <button
          onClick={onInstallApp}
          className="w-full py-2 px-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50 flex items-center justify-center gap-2 text-xs font-bold transition-colors"
        >
          <Download size={13} />
          <span>Install Web App</span>
        </button>

        {/* Logout session if user logged in */}
        {user && (
          <button
            onClick={onLogout}
            className="w-full py-1.5 px-3 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400 flex items-center justify-center gap-2 text-[11px] font-bold transition-colors"
          >
            <LogOut size={13} />
            <span>Logout Session</span>
          </button>
        )}
      </div>
    </aside>
  );
};
