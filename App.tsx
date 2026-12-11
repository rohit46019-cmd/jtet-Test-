
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { extractTextFromPDF } from './services/pdfService';
import { generateQuizFromText, generateQuizFromPrompt, generateQuizFromImage, generateSingleQuestion, generateBatchQuestions, setUserApiKeys, verifyGeminiApiKey, KeyVerificationResult } from './services/geminiService';
import { normalizeQuestionKey } from './services/uniqueQuestionEngine';
import { getQuizHistory, appendQuizHistory, clearQuizHistory, getPromptQuestionHistory, appendPromptQuestionHistory } from './services/quizHistoryService';
import { parsePromptInstructions } from './services/promptParser';
import { AppState, TabState, Quiz as QuizType, Question, UserAnswer, StoredQuiz, BookmarkedQuestion, Category, QuizConfig, SavedQuizSession, formatDuration } from './types';
import FileUpload from './components/FileUpload';
import Quiz from './components/Quiz';
import { QuizConfigModal } from './components/QuizConfigModal';
import { ResumeOrRestartModal } from './components/ResumeOrRestartModal';
import LoadingScreen from './components/LoadingScreen';
import AdminPanel from './components/AdminPanel';
import Leaderboard from './components/Leaderboard';
import { useAuth } from './hooks/useAuth';
import { googleDriveService } from './services/googleDriveService';
import { phoneStorageService } from './services/phoneStorageService';
import { idbService } from './services/indexedDbService';
import { PhoneStorageModal } from './components/PhoneStorageModal';
import { AiAuditModal } from './components/AiAuditModal';
import { AiTranslateModal } from './components/AiTranslateModal';
import { AiExplainModal } from './components/AiExplainModal';
import { QuestionEditorModal } from './components/QuestionEditorModal';
import { TestSummary } from './components/TestSummary';
import { TestSolutionsPage } from './components/TestSolutionsPage';
import { FlashcardModal } from './components/FlashcardModal';
import { AchievementsDashboard } from './components/AchievementsDashboard';
import { PptExportModal } from './components/PptExportModal';
import { AiPresentationStudioModal } from './components/AiPresentationStudioModal';
import { GamificationService } from './services/gamificationService';
import { auditAndFixQuizQuestions, translateQuizWithAi, randomizeQuestionOptions, normalizeQuestionCorrectIndex } from './services/geminiService';
import { quizSessionService } from './services/quizSessionService';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Trophy, Award, Presentation, RefreshCcw, BookOpen, Trash2, Home, LayoutGrid, Bookmark, BookmarkCheck,
  Sparkles, Smartphone, Star, Zap, CheckCircle2, XCircle, X, 
  MessageSquare, ArrowRight, Sun, Moon, Maximize, Play, Settings, 
  ShieldCheck, Dna, Info, ChevronDown, ChevronUp, ChevronRight, AlertCircle, Maximize2,
  ClipboardList, FileType, Send, Code, Brackets, Shield, Menu, Edit2, Download, MoreVertical, FolderPlus, Folder, Tag, Layers, LogOut, Globe, Plus,
  Cloud, HardDrive, CloudUpload, CloudDownload, Database, Save, Timer, RotateCcw, Brain, CheckSquare,
  Square, ArrowUp, ArrowDown, CheckCheck, MoveRight, ListFilter, ArrowUpDown,
  Search, Loader2, ExternalLink, Check, AlertTriangle, Upload,
  ChevronLeft, Wifi, WifiOff, Languages, Bell as BellIcon
} from 'lucide-react';
import { getTopicThumbnail, TopicImage } from './lib/thumbnailHelper';
import { UserProfileSettings } from './components/UserProfileSettings';
import { MongoDbModal } from './components/MongoDbModal';
import { DesktopSidebar } from './components/DesktopSidebar';
import { NotificationModal } from './components/NotificationModal';
import AuthModal from './components/AuthModal';
import JsonGuideModal from './components/JsonGuideModal';
import { testFirestoreConnection } from './lib/firebase';

const App: React.FC = () => {



  const { user, isAdmin, loading: authLoading, login, loginAsGuest, loginAsAdmin, loginWithId, logout, authError, updateUserProfile } = useAuth();
  
  // --- STATE HOOKS GROUPED AT THE TOP ---
  const [appState, setAppState] = useState<AppState>('IDLE');
  const [tab, setTab] = useState<TabState>('HOME');
  const [quiz, setQuiz] = useState<QuizType | null>(null);
  const [results, setResults] = useState<UserAnswer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showDownloadAppModal, setShowDownloadAppModal] = useState(false);
  const [showPhoneStorageModal, setShowPhoneStorageModal] = useState(false);
  const [showMongoModal, setShowMongoModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [pendingUploadQuiz, setPendingUploadQuiz] = useState<QuizType | null>(null);
  const [mongoDbStatus, setMongoDbStatus] = useState<{ connected: boolean; storageType: string; counts?: any } | null>(null);
  const [showStoragePromptBanner, setShowStoragePromptBanner] = useState(false);
  const [storagePermissionGranted, setStoragePermissionGranted] = useState(phoneStorageService.getPermissionStatus() === 'granted');
  

  const isRohit = user?.email === 'rohit37816@gmail.com' || user?.email === 'rohit@2026' || user?.displayName?.toLowerCase().includes('rohit');
  
  // AI Audit, Translate and AI Explanation Modals
  const [auditTargetQuiz, setAuditTargetQuiz] = useState<QuizType | null>(null);
  const [showAiAuditModal, setShowAiAuditModal] = useState(false);
  const [translateTargetQuiz, setTranslateTargetQuiz] = useState<QuizType | StoredQuiz | null>(null);
  const [showAiTranslateModal, setShowAiTranslateModal] = useState(false);
  const [explainModalQuestion, setExplainModalQuestion] = useState<any | null>(null);
  const [adminQuestionToEdit, setAdminQuestionToEdit] = useState<{ question: Question; index: number; quizId: string; quizTitle: string } | null>(null);
  const [explainModalUserSelected, setExplainModalUserSelected] = useState<number | null | undefined>(null);
  const [showAiExplainModal, setShowAiExplainModal] = useState(false);
  const [isAuditingPastedJson, setIsAuditingPastedJson] = useState(false);

  // Flashcard Swipe Revision Modal State
  const [showFlashcardModal, setShowFlashcardModal] = useState(false);
  const [flashcardDeck, setFlashcardDeck] = useState<Question[]>([]);
  const [flashcardTitle, setFlashcardTitle] = useState('Flashcard Revision');
  const [flashcardSubtitle, setFlashcardSubtitle] = useState('');

  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [showPptModal, setShowPptModal] = useState(false);
  const [pptExportQuiz, setPptExportQuiz] = useState<QuizType | StoredQuiz | null>(null);
  const [showPresentationStudio, setShowPresentationStudio] = useState(false);
  const [presentationStudioInitialTab, setPresentationStudioInitialTab] = useState<'ai' | 'pdf' | 'library'>('ai');
  const [presentationStudioQuiz, setPresentationStudioQuiz] = useState<QuizType | StoredQuiz | null>(null);

  const openPresentationStudio = (
    initialTab: 'ai' | 'pdf' | 'library' = 'ai',
    quizTarget: QuizType | StoredQuiz | null = null
  ) => {
    setPresentationStudioInitialTab(initialTab);
    setPresentationStudioQuiz(quizTarget);
    setShowPresentationStudio(true);
  };

  useEffect(() => {
    const handleOpenPptExport = () => {
      if (quiz) {
        setPptExportQuiz(quiz);
        setShowPptModal(true);
      }
    };
    window.addEventListener('open-ppt-export', handleOpenPptExport as EventListener);
    return () => {
      window.removeEventListener('open-ppt-export', handleOpenPptExport as EventListener);
    };
  }, [quiz]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [library, setLibrary] = useState<StoredQuiz[]>(() => {
    try {
      const saved = localStorage.getItem('qf_lib_v4');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });
  const [bookmarks, setBookmarks] = useState<BookmarkedQuestion[]>(() => {
    try {
      const saved = localStorage.getItem('qf_bookmarks_v4');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });
  const [categories, setCategories] = useState<Category[]>(() => {
    try {
      const saved = localStorage.getItem('qf_categories');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((c: any) => 
            !c.id?.startsWith('cat_gk') && !c.id?.startsWith('sub_gk_') && 
            !c.id?.startsWith('cat_sci') && !c.id?.startsWith('sub_sci_') && 
            !c.id?.startsWith('cat_apt') && !c.id?.startsWith('sub_apt_') && 
            !c.id?.startsWith('cat_exam') && !c.id?.startsWith('sub_exam_') &&
            !c.id?.startsWith('cat_178922515')
          );
        }
      }
      return [];
    } catch {
      return [];
    }
  });
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  });
  const [scanInfo, setScanInfo] = useState<{ pages: number, words: number } | null>(null);
  
  const [showDetailedSolutions, setShowDetailedSolutions] = useState(false);

  const [isDarkMode, setIsDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('qf_theme');
      if (saved) return saved === 'dark';
      return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    } catch {
      return true;
    }
  });
  const [isFullBrowser, setIsFullBrowser] = useState(false);
  const [showJsonInfo, setShowJsonInfo] = useState(false);
  const [showTopMenu, setShowTopMenu] = useState(false);
  
  const [tempText, setTempText] = useState<string>('');
  const [pastedText, setPastedText] = useState<string>('');
  const [userApiKeys, setUserApiKeysState] = useState<string[]>([]);
  const [newKeyInput, setNewKeyInput] = useState('');
  const [isVerifyingKey, setIsVerifyingKey] = useState(false);
  const [keyVerificationFeedback, setKeyVerificationFeedback] = useState<KeyVerificationResult | null>(null);
  const [testingKeyIndex, setTestingKeyIndex] = useState<number | null>(null);
  const [keyStatusMap, setKeyStatusMap] = useState<Record<number, KeyVerificationResult>>({});
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiImageBase64, setAiImageBase64] = useState<string>('');
  const [aiImageMimeType, setAiImageMimeType] = useState<string>('');
  const [aiQuestionCount, setAiQuestionCount] = useState<number>(10);
  const [pdfQuestionCount, setPdfQuestionCount] = useState(20);
  const [showPasteArea, setShowPasteArea] = useState(false);

  // New features: category filter & quiz renaming & offline local storage
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [selectedSubCategoryFilter, setSelectedSubCategoryFilter] = useState<string>('ALL');
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [editingTitleText, setEditingTitleText] = useState<string>('');
  const [activeMenuQuizId, setActiveMenuQuizId] = useState<string | null>(null);
  const [transferModalQuiz, setTransferModalQuiz] = useState<StoredQuiz | null>(null);
  const [transferCatId, setTransferCatId] = useState<string>('');
  const [transferSubCatId, setTransferSubCatId] = useState<string>('');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [quizToDelete, setQuizToDelete] = useState<string | null>(null);
  const [aiLanguage, setAiLanguage] = useState<string>('English');
  const [quizDifficulty, setQuizDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [librarySearchQuery, setLibrarySearchQuery] = useState<string>('');

  // Google Drive Sync states
  const [isDriveConnected, setIsDriveConnected] = useState(googleDriveService.isAuthenticated());
  const [isDriveSyncing, setIsDriveSyncing] = useState(false);
  const [driveSyncMessage, setDriveSyncMessage] = useState<string | null>(null);

  // Admin config
  const [adminQuizTitle, setAdminQuizTitle] = useState('');
  const [adminCategoryId, setAdminCategoryId] = useState('');
  const [adminSubCategoryId, setAdminSubCategoryId] = useState('');
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  // User folder creation, edit & management states
  const [showCreateFolderModal, setShowCreateFolderModal] = useState(false);
  const [newFolderParentId, setNewFolderParentId] = useState<string>('');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderIcon, setNewFolderIcon] = useState('📁');
  const [folderToEdit, setFolderToEdit] = useState<Category | null>(null);
  const [editFolderName, setEditFolderName] = useState('');
  const [editFolderIcon, setEditFolderIcon] = useState('📁');
  const [folderToDelete, setFolderToDelete] = useState<Category | null>(null);
  const [activeFolderMenuId, setActiveFolderMenuId] = useState<string | null>(null);
  const [showAddQuizzesToFolderModal, setShowAddQuizzesToFolderModal] = useState(false);
  const [selectedQuizIdsToAdd, setSelectedQuizIdsToAdd] = useState<string[]>([]);

  // User Isolation & Onboarding Profiling states
  const [showProfilingModal, setShowProfilingModal] = useState<boolean>(false);
  const [profilingName, setProfilingName] = useState<string>('');

  // Admin Login and credentials states
  const [showAdminLoginModal, setShowAdminLoginModal] = useState<boolean>(false);
  const [adminEmailInput, setAdminEmailInput] = useState<string>('');
  const [adminPasswordInput, setAdminPasswordInput] = useState<string>('');
  const [adminLoginError, setAdminLoginError] = useState<string | null>(null);

  // Multi-select & Bulk Move states
  const [isBulkSelectMode, setIsBulkSelectMode] = useState(false);
  const [selectedQuizIds, setSelectedQuizIds] = useState<string[]>([]);
  const [showBulkMoveModal, setShowBulkMoveModal] = useState(false);
  const [bulkMoveTargetCatId, setBulkMoveTargetCatId] = useState('');
  const [bulkMoveTargetSubCatId, setBulkMoveTargetSubCatId] = useState('');
  const [workspaceSwipeDir, setWorkspaceSwipeDir] = useState<number>(1);

  function renderImmersiveFolderWorkspace() {
    if (selectedCategoryFilter === 'ALL') return null;

    const currentFolder = categories.find(c => c.id === selectedCategoryFilter);
    const subFolders = categories.filter(c => c.parentId === selectedCategoryFilter);

    let touchStartX = 0;
    const handleTouchStart = (e: React.TouchEvent) => {
      touchStartX = e.targetTouches[0].clientX;
    };
    const handleTouchEnd = (e: React.TouchEvent) => {
      const diff = e.changedTouches[0].clientX - touchStartX;
      if (Math.abs(diff) > 40 && subFolders.length > 0) {
        const subIds = ['ALL', ...subFolders.map(s => s.id)];
        const curIdx = subIds.indexOf(selectedSubCategoryFilter);
        if (diff > 0 && curIdx > 0) {
          setWorkspaceSwipeDir(-1);
          setSelectedSubCategoryFilter(subIds[curIdx - 1]);
        } else if (diff < 0 && curIdx < subIds.length - 1) {
          setWorkspaceSwipeDir(1);
          setSelectedSubCategoryFilter(subIds[curIdx + 1]);
        }
      }
    };

    const renderFolderQuizCard = (q: QuizType) => {
      const isSelected = selectedQuizIds.includes(q.id);
      const fullLibraryIndex = library.findIndex(item => item.id === q.id);
      const catObj = categories.find(c => c.id === q.categoryId);
      const subCatObj = categories.find(c => c.id === q.subCategoryId);
      const tIndex = fullLibraryIndex >= 0 ? fullLibraryIndex : 0;
      const libThemes = [
        { bg: isDarkMode ? 'bg-indigo-950/30' : 'bg-indigo-50', border: isDarkMode ? 'border-indigo-800/50' : 'border-indigo-200' },
        { bg: isDarkMode ? 'bg-emerald-950/30' : 'bg-emerald-50', border: isDarkMode ? 'border-emerald-800/50' : 'border-emerald-200' },
        { bg: isDarkMode ? 'bg-rose-950/30' : 'bg-rose-50', border: isDarkMode ? 'border-rose-800/50' : 'border-rose-200' },
        { bg: isDarkMode ? 'bg-amber-950/30' : 'bg-amber-50', border: isDarkMode ? 'border-amber-800/50' : 'border-amber-200' },
        { bg: isDarkMode ? 'bg-violet-950/30' : 'bg-violet-50', border: isDarkMode ? 'border-violet-800/50' : 'border-violet-200' }
      ];
      const lTheme = libThemes[tIndex % libThemes.length];

      return (
        <div 
          key={q.id} 
          onClick={() => isBulkSelectMode && toggleSelectQuiz(q.id)}
          onTouchStart={() => handleQuizTouchStart(q.id)}
          onTouchEnd={() => handleQuizTouchEnd(q.id)}
          onTouchCancel={() => handleQuizTouchEnd(q.id)}
          onMouseDown={() => handleQuizTouchStart(q.id)}
          onMouseUp={() => handleQuizTouchEnd(q.id)}
          onMouseLeave={() => handleQuizTouchEnd(q.id)}
          className={`group border shadow-xs transition-all flex items-center p-3.5 rounded-2xl gap-3 relative ${
            activeMenuQuizId === q.id ? 'z-50' : 'z-[1]'
          } ${
            isSelected
              ? 'ring-2 ring-blue-500 bg-blue-50/90 dark:bg-blue-950/60 border-blue-400'
              : `${lTheme.bg} ${lTheme.border}`
          }`}
        >
          {isBulkSelectMode && (
            <div className="shrink-0 pl-1" onClick={(e) => { e.stopPropagation(); toggleSelectQuiz(q.id); }}>
              <div className={`w-5 h-5 rounded flex items-center justify-center border transition-all ${
                isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
              }`}>
                {isSelected && <Check size={12} strokeWidth={3} />}
              </div>
            </div>
          )}

          <TopicImage 
            title={q.title} 
            categoryName={catObj?.name}
            subCategoryName={subCatObj?.name}
            customUrl={q.thumbnailUrl || catObj?.thumbnailUrl}
            className="w-12 h-12 rounded-2xl shrink-0"
          />

          <div className="flex-1 min-w-0">
            {editingQuizId === q.id ? (
              <div className="flex items-center gap-1 my-0.5" onClick={e => e.stopPropagation()}>
                <input 
                  type="text" 
                  value={editingTitleText} 
                  onChange={e => setEditingTitleText(e.target.value)} 
                  className={`w-full px-2 py-0.5 text-xs font-bold border rounded-lg outline-none focus:ring-1 focus:ring-blue-500 ${
                    isDarkMode ? 'bg-slate-800 text-white border-slate-700' : 'bg-slate-50 text-slate-900 border-slate-200'
                  }`}
                />
                <button onClick={(e) => saveRenameQuiz(q.id, e)} className="px-2 py-0.5 bg-blue-600 text-white rounded-lg text-[9px] font-black uppercase tracking-wider shrink-0">Save</button>
              </div>
            ) : (
              <div>
                <h4 className={`font-black leading-tight text-xs sm:text-sm ${isDarkMode ? 'text-slate-100' : 'text-slate-800'} truncate`} title={q.title}>
                  {q.title}
                </h4>
                <div className="flex flex-wrap items-center gap-1 mt-0.5">
                  <span className="text-[7.5px] font-black text-slate-400 uppercase tracking-wider">
                    {q.questions?.length || 0} Questions
                  </span>
                  {subCatObj && (
                    <span className={`text-[7px] font-bold px-1.5 py-0.2 rounded-md border ${isDarkMode ? 'bg-indigo-950/60 text-indigo-300 border-indigo-900/50' : 'bg-indigo-50 text-indigo-600 border-indigo-100'}`}>
                      {subCatObj.name}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
            <button 
              onClick={() => handleInitiateQuiz(q)}
              className="px-3.5 py-1.5 rounded-xl text-[10px] bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-black uppercase tracking-widest hover:from-emerald-400 hover:to-teal-400 transition-all shadow-md active:scale-95 flex items-center gap-1 cursor-pointer"
            >
              <Play size={11} fill="currentColor" /> START
            </button>

            {isAdmin && (
              <div className="relative">
                <button 
                  onClick={(e) => { e.stopPropagation(); setActiveMenuQuizId(activeMenuQuizId === q.id ? null : q.id); }}
                  className="p-1 text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-all cursor-pointer"
                  title="Admin Options"
                >
                  <MoreVertical size={14} />
                </button>

                {activeMenuQuizId === q.id && (
                  <>
                    <div 
                      className="fixed inset-0 z-[490] bg-transparent cursor-default" 
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMenuQuizId(null);
                      }} 
                    />
                    <div className="absolute right-0 top-full mt-1 w-52 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-[500] animate-in fade-in zoom-in-95 duration-150">
                    {(q.isAiGenerated || !(q as any)._id) && (
                      <>
                        <button 
                          onClick={(e) => { 
                            e.stopPropagation();
                            setActiveMenuQuizId(null); 
                            publishQuizToCloud(q as any);
                          }}
                          className="w-full text-left px-3 py-1.5 text-[10px] font-black text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-2 cursor-pointer"
                        >
                          <Globe size={12} className="text-amber-500" /> Publish to Cloud
                        </button>
                        <div className="h-px bg-slate-100 dark:bg-slate-800 my-1 mx-2" />
                      </>
                    )}
                    <button 
                      onClick={(e) => { 
                        e.stopPropagation();
                        setActiveMenuQuizId(null); 
                        setTransferModalQuiz(q);
                        setTransferCatId(q.categoryId || '');
                        setTransferSubCatId(q.subCategoryId || '');
                      }}
                      className="w-full text-left px-3 py-1.5 text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 flex items-center gap-2 cursor-pointer"
                    >
                      <FolderPlus size={12} /> Move to Folder / Subfolder
                    </button>
                    <button 
                      onClick={(e) => { 
                        e.stopPropagation();
                        setActiveMenuQuizId(null); 
                        setPositionTargetQuiz(q);
                        setPositionInputValue(fullLibraryIndex + 1);
                      }}
                      className="w-full text-left px-3 py-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 flex items-center gap-2 cursor-pointer"
                    >
                      <ArrowUpDown size={12} /> Change Position (Rank)
                    </button>
                    <button 
                      onClick={(e) => { 
                        e.stopPropagation();
                        setActiveMenuQuizId(null); 
                        setAuditTargetQuiz(q);
                        setShowAiAuditModal(true);
                      }}
                      className="w-full text-left px-3 py-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-2 cursor-pointer"
                    >
                      <ShieldCheck size={12} /> AI Audit & Fix Keys
                    </button>
                    <button 
                      onClick={(e) => { 
                        e.stopPropagation();
                        setActiveMenuQuizId(null); 
                        setTranslateTargetQuiz(q);
                        setShowAiTranslateModal(true);
                      }}
                      className="w-full text-left px-3 py-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center gap-2 cursor-pointer"
                    >
                      <Languages size={12} /> AI Translate (भाषा बदलें)
                    </button>
                    <button 
                      onClick={(e) => { setActiveMenuQuizId(null); startRenameQuiz(q, e); }}
                      className="w-full text-left px-3 py-1.5 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <Edit2 size={12} /> Rename
                    </button>
                    <div className="h-px bg-slate-100 dark:bg-slate-800 my-1 mx-2" />
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMenuQuizId(null); 
                        setQuizToDelete(q.id);
                      }} 
                      className="w-full text-left px-3 py-1.5 text-[10px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 size={12} /> Delete Quiz
                    </button>
                  </div>
                </>
              )}
              </div>
            )}
          </div>
        </div>
      );
    };

    const filteredFolderQuizzes = library.filter(q => {
      const matchesMainCat = q.categoryId === selectedCategoryFilter;
      const matchesSubCat = selectedSubCategoryFilter === 'ALL' ? true : q.subCategoryId === selectedSubCategoryFilter;
      const matchesSearch = !librarySearchQuery.trim() || q.title.toLowerCase().includes(librarySearchQuery.toLowerCase());
      return matchesMainCat && matchesSubCat && matchesSearch;
    });

    return (
      <motion.div
        key="immersive-folder-workspace"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        initial={{ x: '100%', opacity: 0.95 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: '100%', opacity: 0.95 }}
        transition={{ type: 'spring', damping: 28, stiffness: 220 }}
        className={`fixed inset-0 z-[250] w-full h-full flex flex-col overflow-y-auto overflow-x-hidden ${
          isDarkMode ? 'bg-[#090a0f] text-white' : 'bg-slate-50 text-slate-900'
        }`}
      >
        {/* Workspace Top Header */}
        <div className={`p-4 border-b sticky top-0 z-10 backdrop-blur-md flex items-center justify-between gap-3 ${
          isDarkMode ? 'bg-slate-950/80 border-slate-800' : 'bg-white/80 border-slate-200'
        }`}>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (selectedSubCategoryFilter !== 'ALL' && subFolders.length > 0) {
                  setWorkspaceSwipeDir(-1);
                  setSelectedSubCategoryFilter('ALL');
                } else {
                  setSelectedCategoryFilter('ALL');
                }
              }}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer flex items-center gap-1 text-xs font-bold"
            >
              <ChevronLeft size={16} /> Back
            </button>
            <div className="flex items-center gap-2">
              <span className="text-2xl">{currentFolder?.icon || '📁'}</span>
              <div>
                <h3 className="text-base font-black uppercase tracking-tight leading-tight">{currentFolder?.name || 'Folder'}</h3>
                <span className="text-[10px] text-slate-400 font-bold">
                  {selectedSubCategoryFilter === 'ALL' && subFolders.length > 0 
                    ? `${subFolders.length} Subfolders` 
                    : `${filteredFolderQuizzes.length} Tests Available`}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setSelectedSubCategoryFilter('ALL');
                setSelectedCategoryFilter('ALL');
              }}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white transition-all cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Subfolder Horizontal Navigation Bar */}
        {subFolders.length > 0 && (
          <div className={`p-3 border-b flex items-center gap-2 overflow-x-auto no-scrollbar ${
            isDarkMode ? 'bg-slate-900/50 border-slate-800' : 'bg-slate-100/50 border-slate-200'
          }`}>
            <button
              onClick={() => {
                setWorkspaceSwipeDir(-1);
                setSelectedSubCategoryFilter('ALL');
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap ${
                selectedSubCategoryFilter === 'ALL'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              📂 All Subfolders
            </button>
            {subFolders.map(sub => (
              <button
                key={sub.id}
                onClick={() => {
                  setWorkspaceSwipeDir(1);
                  setSelectedSubCategoryFilter(sub.id);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  selectedSubCategoryFilter === sub.id
                    ? 'bg-blue-600 text-white shadow-sm'
                    : isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                <span>{sub.icon || '📂'}</span>
                <span>{sub.name}</span>
              </button>
            ))}
          </div>
        )}

        {/* Folder Content Canvas with Directional Slide Transitions */}
        <div className="p-4 sm:p-6 flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedSubCategoryFilter}
              initial={{ x: workspaceSwipeDir * 70, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -workspaceSwipeDir * 70, opacity: 0 }}
              transition={{ type: 'spring', damping: 26, stiffness: 260 }}
              className="w-full"
            >
              {selectedSubCategoryFilter === 'ALL' && subFolders.length > 0 ? (
                /* SHOW ONLY SUBFOLDERS LIST WHEN "ALL SUBFOLDERS" IS SELECTED */
                <div className="space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
                        My Subfolders ({subFolders.length})
                      </h4>
                      {isAdmin && (
                        <button
                          onClick={() => {
                            setNewFolderParentId(selectedCategoryFilter);
                            setNewFolderName('');
                            setShowCreateFolderModal(true);
                          }}
                          className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-[9.5px] uppercase tracking-wider flex items-center gap-1 shadow-xs active:scale-95 transition-all cursor-pointer"
                          title="Admin Only: Create a new subfolder"
                        >
                          <FolderPlus size={11} />
                          <span>+ Create Subfolder</span>
                        </button>
                      )}
                    </div>

                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider hidden xs:inline">
                      Swipe left/right or tap a subfolder
                    </span>
                  </div>

                  <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 sm:gap-4">
                    {subFolders.map((sub) => {
                      const subQuizzes = library.filter(q => q.subCategoryId === sub.id || q.categoryId === sub.id);
                      return (
                        <div
                          key={sub.id}
                          onClick={() => {
                            setWorkspaceSwipeDir(1);
                            setSelectedSubCategoryFilter(sub.id);
                          }}
                          className={`p-4 rounded-2xl border transition-all cursor-pointer hover:scale-[1.02] active:scale-95 flex flex-col items-center justify-center gap-2 text-center group ${
                            isDarkMode 
                              ? 'bg-slate-900/80 border-slate-800 hover:border-blue-500/60 shadow-lg' 
                              : 'bg-white border-slate-200 shadow-sm hover:border-blue-400'
                          }`}
                        >
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-500/20 to-indigo-500/20 text-blue-500 flex items-center justify-center text-2xl group-hover:scale-110 transition-transform shadow-inner">
                            {sub.icon || '📂'}
                          </div>
                          <div className="w-full min-w-0">
                            <h4 className="font-extrabold text-xs text-slate-800 dark:text-slate-100 group-hover:text-blue-500 transition-colors truncate">
                              {sub.name}
                            </h4>
                            <span className="text-[10px] text-slate-400 font-bold">
                              {subQuizzes.length} {subQuizzes.length === 1 ? 'Test' : 'Tests'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* SHOW TESTS/QUIZZES WHEN A SPECIFIC SUBFOLDER IS SELECTED (OR IF NO SUBFOLDERS EXIST) */
                filteredFolderQuizzes.length === 0 ? (
                  <div className="text-center py-16 opacity-50 flex flex-col items-center gap-2">
                    <span className="text-4xl">{currentFolder?.icon || '📁'}</span>
                    <p className="text-xs font-bold uppercase tracking-wider">No tests found in this subfolder</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredFolderQuizzes.map(q => renderFolderQuizCard(q))}
                  </div>
                )
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    );
  }

  useEffect(() => {
    if (!user) return;
    
    const fetchNotifications = async () => {
      try {
        const res = await fetch(`/api/notifications?userId=${user.uid}`);
        if (res.ok) {
          const data = await res.json();
          setNotifications(data);
        }
      } catch (e) {}
    };

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000); // Poll every minute
    return () => clearInterval(interval);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    
    const updatePresence = async () => {
      try {
        await fetch('/api/users/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: user.uid,
            email: user.email,
            name: user.displayName,
            role: isAdmin ? 'admin' : 'user'
          })
        });
      } catch (e) {}
    };

    const interval = setInterval(updatePresence, 120000); // Every 2 mins
    return () => clearInterval(interval);
  }, [user, isAdmin]);

  const handleMarkAsRead = async (notifId: string) => {
    if (!user) return;
    try {
      await fetch('/api/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifId, userId: user.uid })
      });
      setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, readBy: [...n.readBy, user.uid] } : n));
    } catch (e) {}
  };

  // Position change modal states
  const [positionTargetQuiz, setPositionTargetQuiz] = useState<StoredQuiz | null>(null);
  const [positionInputValue, setPositionInputValue] = useState<number>(1);

  const [pendingQuizToStart, setPendingQuizToStart] = useState<QuizType | null>(null);
  const [resumeModalSession, setResumeModalSession] = useState<SavedQuizSession | null>(null);

  const [pausedSession, setPausedSession] = useState<SavedQuizSession | null>(() => {
    return quizSessionService.getActiveSession();
  });

  const [pausedQuizState, setPausedQuizState] = useState<{
    index: number;
    answers: UserAnswer[];
    timer: number;
  } | null>(null);

  // Quiz Marking and Timer Rules (Synced from Firestore)
  const [quizConfig, setQuizConfig] = useState<QuizConfig>({
    mode: 'TEST',
    positiveMarks: 1,
    negativeMarks: 0.25,
    timePerQuestion: 0,
    testDurationMinutes: 0
  });

  const [recentTestIds, setRecentTestIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('qf_recent_tests_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
  });

  const addToRecentTests = (quizId: string) => {
    try {
      const raw = localStorage.getItem('qf_recent_tests_v1');
      const recent: string[] = raw ? JSON.parse(raw) : [];
      const updated = [quizId, ...recent.filter(id => id !== quizId)].slice(0, 3);
      localStorage.setItem('qf_recent_tests_v1', JSON.stringify(updated));
      setRecentTestIds(updated);
    } catch (e) {
      console.warn("Failed to save to recent tests:", e);
    }
  };

  const hasPausedSession = (quizId?: string, quizTitle?: string) => {
    try {
      const devId = localStorage.getItem('qf_device_id') || 'default';
      const mapRaw = localStorage.getItem(`qf_saved_quiz_sessions_map_${devId}_v1`);
      if (mapRaw) {
        const map = JSON.parse(mapRaw);
        if (quizId && map[quizId]) return true;
        if (quizTitle && map[quizTitle]) return true;
      }
    } catch (e) {}
    return false;
  };

  // --- USE-EFFECT FOR SOLUTIONS & FLASHCARDS ---
  useEffect(() => {
    const handleOpenDetailedSolutions = () => {
      setShowDetailedSolutions(true);
    };
    const handleOpenFlashcardsIncorrect = () => {
      if (!quiz || !results) return;
      const wrong = quiz.questions.filter((_, idx) => {
        const ans = results[idx];
        return ans && ans.selectedOptionIndex !== null && ans.selectedOptionIndex !== undefined && !ans.isCorrect;
      });
      if (wrong.length > 0) {
        setFlashcardDeck(wrong);
        setFlashcardTitle("Mistakes Revision Flashcards");
        setFlashcardSubtitle(`${wrong.length} Incorrect Questions • ${quiz.title}`);
        setShowFlashcardModal(true);
      }
    };
    window.addEventListener('open-detailed-solutions', handleOpenDetailedSolutions);
    window.addEventListener('open-flashcards-incorrect', handleOpenFlashcardsIncorrect);
    return () => {
      window.removeEventListener('open-detailed-solutions', handleOpenDetailedSolutions);
      window.removeEventListener('open-flashcards-incorrect', handleOpenFlashcardsIncorrect);
    };
  }, [quiz, results]);

  // --- ONLINE / OFFLINE CONNECTIVITY LISTENER ---
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      fetchQuizzes();
      fetchCategories();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // --- DEVICE ID & PROFILE ONBOARDING VERIFICATION ---
  useEffect(() => {
    try {
      const existingDevId = localStorage.getItem('qf_device_id');
      if (!existingDevId) {
        setShowProfilingModal(true);
      }
    } catch (e) {
      console.warn("Local storage check failed", e);
    }
  }, []);

  // --- GOOGLE DRIVE & PERSISTENCE HELPERS ---
  const handleConnectDrive = async () => {
    try {
      setDriveSyncMessage(null);
      setIsDriveSyncing(true);
      await googleDriveService.authenticate();
      setIsDriveConnected(true);
      setDriveSyncMessage('Successfully connected to Google Drive!');
      setIsDriveSyncing(false);
    } catch (err: any) {
      setIsDriveSyncing(false);
      setDriveSyncMessage(err.message || 'Google Drive connection failed.');
    }
  };

  const handleBackupToDrive = async () => {
    try {
      setIsDriveSyncing(true);
      setDriveSyncMessage(null);
      const dataToBackup = {
        library,
        bookmarks,
        categories,
        quizConfig,
        userApiKeys,
        version: 1,
        updatedAt: Date.now()
      };
      const success = await googleDriveService.backupData(dataToBackup);
      if (success) {
        setDriveSyncMessage('Successfully backed up all tests & data to Google Drive! Available offline anytime.');
      } else {
        setDriveSyncMessage('Backup completed with warnings.');
      }
      setIsDriveSyncing(false);
    } catch (err: any) {
      setIsDriveSyncing(false);
      setDriveSyncMessage(err.message || 'Backup failed.');
    }
  };

  const handleRestoreFromDrive = async () => {
    try {
      setIsDriveSyncing(true);
      setDriveSyncMessage(null);
      const data = await googleDriveService.restoreData();
      if (data) {
        if (data.library) {
          setLibrary(data.library);
          phoneStorageService.saveItem('qf_lib_v4', data.library);
        }
        if (data.bookmarks) {
          setBookmarks(data.bookmarks);
          localStorage.setItem('qf_bookmarks_v4', JSON.stringify(data.bookmarks));
        }
        if (data.categories) {
          setCategories(data.categories);
          localStorage.setItem('qf_categories', JSON.stringify(data.categories));
        }
        if (data.quizConfig) {
          setQuizConfig(data.quizConfig);
          localStorage.setItem('qf_quiz_config', JSON.stringify(data.quizConfig));
        }
        if (data.userApiKeys) {
          setUserApiKeysState(data.userApiKeys);
          setUserApiKeys(data.userApiKeys);
          localStorage.setItem('qf_user_api_keys', JSON.stringify(data.userApiKeys));
        }
        setDriveSyncMessage('Successfully restored & synced data from Google Drive! All tests are now available offline.');
      }
      setIsDriveSyncing(false);
    } catch (err: any) {
      setIsDriveSyncing(false);
      setDriveSyncMessage(err.message || 'Restore failed.');
    }
  };

  // Checks if a quiz already has paused progress; if yes, shows Resume or Start Fresh modal
  const handleInitiateQuiz = (targetQuiz: QuizType) => {
    if (!targetQuiz) return;
    const quizId = targetQuiz.id || crypto.randomUUID();
    // Save to recent tests history
    addToRecentTests(quizId);

    // Sanitize question IDs to ensure they are strictly unique and never undefined
    const seenIds = new Set<string>();
    const rawQuestions = Array.isArray(targetQuiz.questions) ? targetQuiz.questions : [];
    const sanitizedQuestions = rawQuestions.filter(Boolean).map((q, idx) => {
      let id = q?.id;
      if (!id || seenIds.has(id)) {
        id = `q_${Date.now()}_${idx}_${crypto.randomUUID().slice(0, 8)}`;
      }
      seenIds.add(id);
      return { 
        ...q, 
        id,
        options: Array.isArray(q.options) ? q.options : ['A', 'B', 'C', 'D'],
        correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0
      };
    });
    const sanitizedQuiz = { ...targetQuiz, id: quizId, questions: sanitizedQuestions };

    const saved = quizSessionService.getSessionForQuiz(sanitizedQuiz);
    if (saved && (saved.currentQuestionIndex > 0 || (saved.userAnswers && saved.userAnswers.length > 0) || (saved.timer && saved.timer > 0))) {
      setResumeModalSession(saved);
    } else {
      setPausedQuizState(null);
      setPendingQuizToStart(sanitizedQuiz);
    }
  };

  const handleSaveAndExit = (session: SavedQuizSession) => {
    quizSessionService.saveSession(session);
    setPausedSession(session);
    restart();
    setSuccessMessage(`✓ Test paused at Question ${session.currentQuestionIndex + 1}. You can resume anytime!`);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const resumePausedSession = (session: SavedQuizSession) => {
    setQuiz(session.quiz);
    setQuizConfig(session.quizConfig);
    setPausedQuizState({
      index: session.currentQuestionIndex,
      answers: session.userAnswers,
      timer: session.timer
    });
    setAppState('QUIZ_IN_PROGRESS');
    setResumeModalSession(null);
    setPausedSession(null);
  };

  const startFreshFromPausedSession = (session: SavedQuizSession) => {
    quizSessionService.clearSessionForQuiz(session.quiz.id || session.quiz.title);
    setPausedSession(quizSessionService.getActiveSession());
    setPausedQuizState(null);
    setResumeModalSession(null);
    setPendingQuizToStart(session.quiz);
  };

  const discardPausedSession = () => {
    if (pausedSession) {
      quizSessionService.clearSessionForQuiz(pausedSession.quiz.id || pausedSession.quiz.title);
    }
    setPausedSession(null);
  };

  useEffect(() => {
    // Load User API Keys
    const savedKeys = localStorage.getItem('qf_user_api_keys');
    if (savedKeys) {
      try {
        const keys = JSON.parse(savedKeys);
        setUserApiKeysState(keys);
        setUserApiKeys(keys);
      } catch (e) {
        console.error("Failed to parse user API keys", e);
      }
    }

    // Load Quiz Config from local storage then backend
    const savedConfig = localStorage.getItem('qf_quiz_config');
    if (savedConfig) {
      try {
        setQuizConfig(JSON.parse(savedConfig));
      } catch (e) {}
    }
    fetchQuizConfig();
    testFirestoreConnection();
  }, []);

  const fetchQuizConfig = async () => {
    try {
      const res = await fetch('/api/settings/quiz_config');
      if (res.ok) {
        const data = await res.json();
        const cfg = {
          mode: 'TEST' as const,
          positiveMarks: Number(data.positiveMarks ?? 1),
          negativeMarks: Number(data.negativeMarks ?? 0.25),
          timePerQuestion: Number(data.timePerQuestion ?? 0),
          testDurationMinutes: Number(data.testDurationMinutes ?? 0)
        };
        setQuizConfig(cfg);
        localStorage.setItem('qf_quiz_config', JSON.stringify(cfg));
      }
    } catch (e) {
      console.warn("Could not fetch quiz config from backend, using local defaults:", e);
    }
  };

  const saveUserApiKeys = (keys: string[]) => {
    setUserApiKeysState(keys);
    setUserApiKeys(keys);
    localStorage.setItem('qf_user_api_keys', JSON.stringify(keys));
  };

  const addApiKey = () => {
    const trimmed = newKeyInput.trim();
    if (!trimmed) return;
    const updated = Array.from(new Set([...userApiKeys, trimmed]));
    saveUserApiKeys(updated);
    setNewKeyInput('');
    setKeyVerificationFeedback({
      success: true,
      message: 'API Key added successfully! You can verify it below.',
      keyPreview: trimmed.length > 8 ? `${trimmed.substring(0, 6)}••••${trimmed.substring(trimmed.length - 4)}` : '••••••••'
    });
  };

  const handleVerifyAndAddKey = async () => {
    const trimmed = newKeyInput.trim();
    if (!trimmed) {
      setKeyVerificationFeedback({
        success: false,
        message: 'Please enter a valid Gemini API Key.',
        error: 'Empty API key input'
      });
      return;
    }

    setIsVerifyingKey(true);
    setKeyVerificationFeedback(null);
    try {
      const result = await verifyGeminiApiKey(trimmed);
      setKeyVerificationFeedback(result);
      if (result.success) {
        const updated = Array.from(new Set([...userApiKeys, trimmed]));
        saveUserApiKeys(updated);
        setNewKeyInput('');
      }
    } catch (err: any) {
      setKeyVerificationFeedback({
        success: false,
        message: 'Failed to verify API key.',
        error: err.message || String(err)
      });
    } finally {
      setIsVerifyingKey(false);
    }
  };

  const handleTestSpecificKey = async (key: string, index: number) => {
    setTestingKeyIndex(index);
    try {
      const result = await verifyGeminiApiKey(key);
      setKeyStatusMap(prev => ({ ...prev, [index]: result }));
    } catch (err: any) {
      setKeyStatusMap(prev => ({ 
        ...prev, 
        [index]: { 
          success: false, 
          message: 'Verification failed', 
          error: err.message || String(err) 
        } 
      }));
    } finally {
      setTestingKeyIndex(null);
    }
  };

  const removeApiKey = (index: number) => {
    const updated = userApiKeys.filter((_, i) => i !== index);
    saveUserApiKeys(updated);
    setKeyStatusMap(prev => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  useEffect(() => {
    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  // Phone Storage Permission & Sync prompt
  useEffect(() => {
    const perm = phoneStorageService.getPermissionStatus();
    if (perm === 'prompt') {
      const timer = setTimeout(() => {
        setShowStoragePromptBanner(true);
      }, 1200);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleGrantPhoneStorage = async () => {
    await phoneStorageService.requestPermission();
    setStoragePermissionGranted(true);
    setShowStoragePromptBanner(false);
    setSuccessMessage("✓ Phone Storage Permission Granted! Tests are saved in device memory.");
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleDismissStoragePrompt = () => {
    phoneStorageService.denyPermission();
    setShowStoragePromptBanner(false);
  };

  const handleDataImported = (data: { library?: StoredQuiz[]; bookmarks?: BookmarkedQuestion[]; categories?: Category[]; pausedSession?: SavedQuizSession; savedSessions?: Record<string, SavedQuizSession> }) => {
    if (data.library && Array.isArray(data.library)) {
      setLibrary(data.library);
      phoneStorageService.saveItem('qf_lib_v4', data.library);
      // Sync imported quizzes to MongoDB in background
      data.library.forEach(q => {
        fetch('/api/quizzes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(q)
        }).catch(() => {});
      });
    }
    if (data.bookmarks && Array.isArray(data.bookmarks)) {
      setBookmarks(data.bookmarks);
      localStorage.setItem('qf_bookmarks_v4', JSON.stringify(data.bookmarks));
    }
    if (data.categories && Array.isArray(data.categories)) {
      setCategories(data.categories);
      localStorage.setItem('qf_categories', JSON.stringify(data.categories));
    }
    if (data.pausedSession) {
      setPausedSession(data.pausedSession);
    } else {
      const act = quizSessionService.getActiveSession();
      if (act) setPausedSession(act);
    }
    setSuccessMessage("✓ All Saved Tests, Bookmarks, and Paused Progress restored successfully!");
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else {
      // Just show the modal instructions without redirecting
      setShowDownloadAppModal(true);
    }
  };

  const loadDemoJson = () => {
    const demoObj = JSON.parse(jsonTemplate);
    processJsonQuiz(demoObj, "Demo JSON Quiz");
  };

  const startRenameQuiz = (q: StoredQuiz, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingQuizId(q.id);
    setEditingTitleText(q.title);
  };

  const saveRenameQuiz = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!editingTitleText.trim()) return;
    const savedLib = localStorage.getItem('qf_lib_v4');
    if (savedLib) {
      const lib = JSON.parse(savedLib);
      const updated = lib.map((q: StoredQuiz) => q.id === id ? { ...q, title: editingTitleText.trim() } : q);
      phoneStorageService.saveItem('qf_lib_v4', updated);
    }
    setLibrary(prev => prev.map(q => q.id === id ? { ...q, title: editingTitleText.trim() } : q));
    setEditingQuizId(null);
    setEditingTitleText('');
  };

    const handleUpdateQuizQuestion = async (quizId: string, questionIndex: number, updatedQuestion: Question) => {
    // 1. Update library state immediately
    setLibrary(prev => {
      const updated = prev.map(q => {
        if (q.id === quizId && q.questions) {
          const newQs = [...q.questions];
          newQs[questionIndex] = updatedQuestion;
          return { ...q, questions: newQs, updatedAt: Date.now() };
        }
        return q;
      });
      phoneStorageService.saveItem('qf_lib_v4', updated);
      localStorage.setItem('qf_lib_v4', JSON.stringify(updated));
      return updated;
    });

    // 2. Update active quiz if currently playing or reviewing
    if (quiz && quiz.id === quizId) {
      setQuiz(prev => {
        if (!prev) return prev;
        const newQs = [...(prev.questions || [])];
        newQs[questionIndex] = updatedQuestion;
        return { ...prev, questions: newQs };
      });
    }

    // 3. Save to backend database
    try {
      const currentTargetQuiz = library.find(q => q.id === quizId) || quiz;
      if (currentTargetQuiz) {
        const questions = [...(currentTargetQuiz.questions || [])];
        questions[questionIndex] = updatedQuestion;
        await fetch(`/api/quizzes/${quizId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ questions, updatedAt: Date.now() })
        });
      }
    } catch (err) {
      console.warn('Backend question sync delayed:', err);
    }

    setSuccessMessage('✓ Question & Options updated successfully!');
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const handleAutoSaveExplanation = async (newExplanation: string, questionId?: string) => {
    if (!explainModalQuestion) return;
    const targetQId = questionId || explainModalQuestion.id;
    const targetQText = explainModalQuestion.question;
    const targetQTextClean = targetQText?.trim().toLowerCase();
    explainModalQuestion.explanation = newExplanation;
    explainModalQuestion.explanationEnglish = newExplanation;

    // 1. Immediately call backend /api/quizzes/save-explanation to update local_db.json on disk & MongoDB
    try {
      fetch('/api/quizzes/save-explanation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quizId: quiz?.id,
          questionId: targetQId,
          questionText: targetQText,
          explanation: newExplanation
        })
      }).catch(() => {});
    } catch (_) {}

    // 2. Update library in memory & persistent client storage
    setLibrary(prev => {
      let modified = false;
      const updated = prev.map(q => {
        if (q.questions && Array.isArray(q.questions)) {
          const isTargetQuiz = quiz?.id ? (String(q.id) === String(quiz.id)) : true;
          let quizModified = false;
          const updatedQs = q.questions.map(item => {
            const idMatch = targetQId && item.id && (String(item.id) === String(targetQId));
            const textMatch = targetQTextClean && item.question && (item.question.trim().toLowerCase() === targetQTextClean);
            if (idMatch || (isTargetQuiz && textMatch) || (!quiz?.id && textMatch)) {
              quizModified = true;
              modified = true;
              return {
                ...item,
                explanation: newExplanation,
                explanationEnglish: newExplanation
              };
            }
            return item;
          });

          if (quizModified) {
            return { ...q, questions: updatedQs, updatedAt: Date.now() };
          }
        }
        return q;
      });
      if (modified) {
        phoneStorageService.saveItem('qf_lib_v4', updated);
        try { localStorage.setItem('qf_lib_v4', JSON.stringify(updated)); } catch (_) {}
      }
      return updated;
    });

    // 3. Update active quiz questions state if currently in a quiz or results page
    if (quiz) {
      setQuiz(prev => {
        if (!prev || !prev.questions) return prev;
        const newQs = prev.questions.map(item => {
          const idMatch = targetQId && item.id && (String(item.id) === String(targetQId));
          const textMatch = targetQTextClean && item.question && (item.question.trim().toLowerCase() === targetQTextClean);
          if (idMatch || textMatch) {
            return { ...item, explanation: newExplanation, explanationEnglish: newExplanation };
          }
          return item;
        });
        return { ...prev, questions: newQs };
      });
    }

    setSuccessMessage('✓ AI Explanation auto-saved to question permanently!');
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const transferQuizCategory = async (id: string, newCategoryId: string, newSubCategoryId: string = '') => {
    const cleanCatId = newCategoryId || '';
    const cleanSubCatId = newSubCategoryId || '';

    // 1. Update library in state and offline storage immediately
    setLibrary(prev => {
      const updated = prev.map(q => q.id === id ? { 
        ...q, 
        categoryId: cleanCatId || undefined, 
        subCategoryId: cleanSubCatId || undefined,
        updatedAt: Date.now()
      } : q);
      phoneStorageService.saveItem('qf_lib_v4', updated);
      localStorage.setItem('qf_lib_v4', JSON.stringify(updated));
      return updated;
    });

    // 2. Sync to backend MongoDB server
    try {
      await fetch(`/api/quizzes/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          categoryId: cleanCatId, 
          subCategoryId: cleanSubCatId,
          updatedAt: Date.now()
        })
      });
    } catch(err) {
      console.error('Server sync error on transfer:', err);
    }

    setTransferModalQuiz(null);
    setSuccessMessage('✓ Test successfully moved to destination folder!');
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const handleCreateFolder = async () => {
    if (!isAdmin) {
      setError("Only Admins can create folders!");
      setTimeout(() => setError(null), 3500);
      return;
    }
    if (!newFolderName.trim()) return;
    try {
      const folderId = 'cat_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
      const newCat: Category = {
        id: folderId,
        name: newFolderName.trim(),
        parentId: newFolderParentId || null,
        icon: newFolderIcon || '📁',
        createdAt: Date.now()
      };

      // Add to local state immediately
      const updatedCats = [...categories, newCat];
      setCategories(updatedCats);
      localStorage.setItem('qf_categories', JSON.stringify(updatedCats));

      // Post to MongoDB backend so any user can see/access it
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newCat)
      });

      if (res.ok) {
        const savedCat = await res.json();
        // Update local state if needed (optional)
      }

      setSuccessMessage(`✓ Folder "${newFolderName.trim()}" created and synced to Database!`);
      setTimeout(() => setSuccessMessage(null), 4000);

      // Reset form & close
      setNewFolderName('');
      setNewFolderParentId('');
      setNewFolderIcon('📁');
      setShowCreateFolderModal(false);
    } catch (e) {
      console.error("Failed to create folder:", e);
    }
  };

  const handleUpdateFolder = async () => {
    if (!isAdmin) {
      setSuccessMessage("Only admins can rename folders!");
      setTimeout(() => setSuccessMessage(null), 3000);
      return;
    }
    if (!folderToEdit || !editFolderName.trim()) return;
    const folderId = folderToEdit.id;
    const updatedName = editFolderName.trim();
    const updatedIcon = editFolderIcon || folderToEdit.icon || '📁';
    try {
      const updatedCats = categories.map(c => c.id === folderId ? { ...c, name: updatedName, icon: updatedIcon } : c);
      setCategories(updatedCats);
      localStorage.setItem('qf_categories', JSON.stringify(updatedCats));

      await fetch(`/api/categories/${folderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: updatedName, icon: updatedIcon })
      });

      setSuccessMessage(`✓ Folder renamed to "${updatedName}"`);
      setTimeout(() => setSuccessMessage(null), 3000);
      setFolderToEdit(null);
    } catch (e) {
      console.error("Failed to update folder:", e);
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    if (!isAdmin) {
      setSuccessMessage("Only admins can delete folders!");
      setTimeout(() => setSuccessMessage(null), 3000);
      return;
    }
    try {
      const target = categories.find(c => c.id === folderId);
      
      const getAllDescendantsLocally = (parentId: string): string[] => {
        const children = categories.filter(c => c.parentId === parentId).map(c => c.id);
        let descendants = [...children];
        for (const childId of children) {
          descendants = descendants.concat(getAllDescendantsLocally(childId));
        }
        return descendants;
      };

      const allFolderIds = Array.from(new Set([folderId, ...getAllDescendantsLocally(folderId)]));

      const deletedFolderIds = JSON.parse(localStorage.getItem('qf_deleted_folder_ids') || '[]');
      allFolderIds.forEach(fId => {
        if (!deletedFolderIds.includes(fId)) deletedFolderIds.push(fId);
      });
      localStorage.setItem('qf_deleted_folder_ids', JSON.stringify(deletedFolderIds));

      const deletedQuizIds = JSON.parse(localStorage.getItem('qf_deleted_quiz_ids') || '[]');
      const quizzesToDelete = library.filter(q => 
        (q.categoryId && allFolderIds.includes(q.categoryId)) ||
        (q.subCategoryId && allFolderIds.includes(q.subCategoryId))
      );
      quizzesToDelete.forEach(q => {
        if (!deletedQuizIds.includes(q.id)) deletedQuizIds.push(q.id);
      });
      localStorage.setItem('qf_deleted_quiz_ids', JSON.stringify(deletedQuizIds));

      const updatedCats = categories.filter(c => !allFolderIds.includes(c.id));
      setCategories(updatedCats);
      localStorage.setItem('qf_categories', JSON.stringify(updatedCats));
      phoneStorageService.saveItem('qf_categories', updatedCats);

      // Permanently remove quizzes belonging to this folder/subfolders from state & local storage
      const updatedLib = library.filter(q => 
        (!q.categoryId || !allFolderIds.includes(q.categoryId)) &&
        (!q.subCategoryId || !allFolderIds.includes(q.subCategoryId))
      );
      setLibrary(updatedLib);
      phoneStorageService.saveItem('qf_lib_v4', updatedLib);

      // Permanently delete folder and all tests inside from MongoDB backend
      await fetch(`/api/categories/${folderId}`, { method: 'DELETE' });

      // If active filter was this folder or subfolder, reset to ALL
      if (allFolderIds.includes(selectedCategoryFilter) || allFolderIds.includes(selectedSubCategoryFilter)) {
        setSelectedCategoryFilter('ALL');
        setSelectedSubCategoryFilter('ALL');
      }

      setSuccessMessage(`✓ Folder "${target?.name || 'Folder'}" & all tests inside permanently deleted!`);
      setTimeout(() => setSuccessMessage(null), 3500);
      setFolderToDelete(null);
      setActiveFolderMenuId(null);
    } catch (e) {
      console.error("Failed to delete folder:", e);
    }
  };

  const handleAddQuizzesToFolder = (targetFolderId: string, quizIds: string[]) => {
    if (!targetFolderId || quizIds.length === 0) return;
    const targetFolder = categories.find(c => c.id === targetFolderId);
    const isSub = Boolean(targetFolder?.parentId);
    const catId = isSub ? (targetFolder?.parentId || targetFolderId) : targetFolderId;
    const subCatId = isSub ? targetFolderId : null;

    const updatedLib = library.map(q => {
      if (quizIds.includes(q.id)) {
        return { ...q, categoryId: catId, subCategoryId: subCatId };
      }
      return q;
    });
    setLibrary(updatedLib);
    phoneStorageService.saveItem('qf_lib_v4', updatedLib);

    // Sync to MongoDB in background
    fetch('/api/mongodb/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quizzes: updatedLib })
    }).catch(e => console.warn("Add quizzes to folder sync:", e));

    setSuccessMessage(`✓ Moved ${quizIds.length} ${quizIds.length === 1 ? 'quiz' : 'quizzes'} into "${targetFolder?.name}"`);
    setTimeout(() => setSuccessMessage(null), 3500);
    setSelectedQuizIdsToAdd([]);
    setShowAddQuizzesToFolderModal(false);
  };

  const navigateTo = (newTab: TabState, newState: AppState = 'IDLE') => {
    window.history.pushState({ tab: newTab, appState: newState }, "");
    setTab(newTab);
    setAppState(newState);
  };

  // State references for popstate event listener
  const appStateRef = useRef(appState);
  const tabRef = useRef(tab);
  const selectedCategoryFilterRef = useRef(selectedCategoryFilter);
  const selectedSubCategoryFilterRef = useRef(selectedSubCategoryFilter);
  const showAiExplainModalRef = useRef(showAiExplainModal);
  const pendingQuizToStartRef = useRef(pendingQuizToStart);
  const resumeModalSessionRef = useRef(resumeModalSession);
  const transferModalQuizRef = useRef(transferModalQuiz);
  const showPhoneStorageModalRef = useRef(showPhoneStorageModal);
  const showDownloadAppModalRef = useRef(showDownloadAppModal);
  const showLogoutConfirmRef = useRef(showLogoutConfirm);
  const quizToDeleteRef = useRef(quizToDelete);
  const showPasteAreaRef = useRef(showPasteArea);
  const showJsonInfoRef = useRef(showJsonInfo);
  const showTopMenuRef = useRef(showTopMenu);
  const activeMenuQuizIdRef = useRef(activeMenuQuizId);
  const editingQuizIdRef = useRef(editingQuizId);
  const showPresentationStudioRef = useRef(showPresentationStudio);
  const lastBackPressTime = useRef<number>(0);
  const generationCancelledRef = useRef<boolean>(false);

  useEffect(() => { appStateRef.current = appState; }, [appState]);
  useEffect(() => { tabRef.current = tab; }, [tab]);
  useEffect(() => { selectedCategoryFilterRef.current = selectedCategoryFilter; }, [selectedCategoryFilter]);
  useEffect(() => { selectedSubCategoryFilterRef.current = selectedSubCategoryFilter; }, [selectedSubCategoryFilter]);
  useEffect(() => { showAiExplainModalRef.current = showAiExplainModal; }, [showAiExplainModal]);
  useEffect(() => { pendingQuizToStartRef.current = pendingQuizToStart; }, [pendingQuizToStart]);
  useEffect(() => { resumeModalSessionRef.current = resumeModalSession; }, [resumeModalSession]);
  useEffect(() => { transferModalQuizRef.current = transferModalQuiz; }, [transferModalQuiz]);
  useEffect(() => { showPhoneStorageModalRef.current = showPhoneStorageModal; }, [showPhoneStorageModal]);
  useEffect(() => { showDownloadAppModalRef.current = showDownloadAppModal; }, [showDownloadAppModal]);
  useEffect(() => { showLogoutConfirmRef.current = showLogoutConfirm; }, [showLogoutConfirm]);
  useEffect(() => { quizToDeleteRef.current = quizToDelete; }, [quizToDelete]);
  useEffect(() => { showPasteAreaRef.current = showPasteArea; }, [showPasteArea]);
  useEffect(() => { showJsonInfoRef.current = showJsonInfo; }, [showJsonInfo]);
  useEffect(() => { showTopMenuRef.current = showTopMenu; }, [showTopMenu]);
  useEffect(() => { activeMenuQuizIdRef.current = activeMenuQuizId; }, [activeMenuQuizId]);
  useEffect(() => { editingQuizIdRef.current = editingQuizId; }, [editingQuizId]);
  useEffect(() => { showPresentationStudioRef.current = showPresentationStudio; }, [showPresentationStudio]);

  // Push history state whenever any modal or overlay opens so system back closes it
  useEffect(() => {
    if (
      showAiExplainModal ||
      pendingQuizToStart ||
      resumeModalSession ||
      transferModalQuiz ||
      showPhoneStorageModal ||
      showDownloadAppModal ||
      showLogoutConfirm ||
      quizToDelete ||
      showPasteArea ||
      showJsonInfo ||
      showTopMenu ||
      activeMenuQuizId ||
      showPresentationStudio
    ) {
      window.history.pushState({ app: 'quizflash', modal: true }, '');
    }
  }, [
    showAiExplainModal,
    pendingQuizToStart,
    resumeModalSession,
    transferModalQuiz,
    showPhoneStorageModal,
    showDownloadAppModal,
    showLogoutConfirm,
    quizToDelete,
    showPasteArea,
    showJsonInfo,
    showTopMenu,
    activeMenuQuizId,
    showPresentationStudio
  ]);

  // Push history state when category filter is selected
  useEffect(() => {
    if (selectedSubCategoryFilter !== 'ALL' || selectedCategoryFilter !== 'ALL') {
      window.history.pushState({ app: 'quizflash', filter: true }, '');
    }
  }, [selectedCategoryFilter, selectedSubCategoryFilter]);

  // Push history state when entering results screen
  useEffect(() => {
    if (appState === 'RESULTS') {
      window.history.pushState({ app: 'quizflash', screen: 'RESULTS' }, '');
    }
  }, [appState]);

  // System Back button listener
  useEffect(() => {
    // Initial root history state
    if (!window.history.state) {
      window.history.replaceState({ app: 'quizflash', level: 0 }, '');
    }

    const handlePopState = (e: PopStateEvent) => {
      // 1. If currently inside active Quiz progress, Quiz.tsx handles its internal back dialog
      if (appStateRef.current === 'QUIZ_IN_PROGRESS') {
        return;
      }

      // 2. Check and close any open modals/overlays first
      if (showAiExplainModalRef.current) {
        setShowAiExplainModal(false);
        return;
      }
      if (pendingQuizToStartRef.current) {
        setPendingQuizToStart(null);
        return;
      }
      if (resumeModalSessionRef.current) {
        setResumeModalSession(null);
        return;
      }
      if (transferModalQuizRef.current) {
        setTransferModalQuiz(null);
        return;
      }
      if (showPhoneStorageModalRef.current) {
        setShowPhoneStorageModal(false);
        return;
      }
      if (showDownloadAppModalRef.current) {
        setShowDownloadAppModal(false);
        return;
      }
      if (showLogoutConfirmRef.current) {
        setShowLogoutConfirm(false);
        return;
      }
      if (quizToDeleteRef.current) {
        setQuizToDelete(null);
        return;
      }
      if (showPasteAreaRef.current) {
        setShowPasteArea(false);
        return;
      }
      if (showJsonInfoRef.current) {
        setShowJsonInfo(false);
        return;
      }
      if (showTopMenuRef.current) {
        setShowTopMenu(false);
        return;
      }
      if (activeMenuQuizIdRef.current) {
        setActiveMenuQuizId(null);
        return;
      }
      if (editingQuizIdRef.current) {
        setEditingQuizId(null);
        return;
      }
      if (showPresentationStudioRef.current) {
        setShowPresentationStudio(false);
        return;
      }

      // 3. If on RESULTS screen (Test Summary), return to HOME
      if (appStateRef.current === 'RESULTS') {
        restart();
        setTab('HOME');
        return;
      }

      // 4. If in processing/generating screen, return to IDLE
      if (appStateRef.current === 'PROCESSING_PDF' || appStateRef.current === 'GENERATING_QUIZ') {
        handleCancelGeneration();
        return;
      }

      // 5. If in Subcategory filter, return to Category
      if (selectedSubCategoryFilterRef.current !== 'ALL') {
        setSelectedSubCategoryFilter('ALL');
        return;
      }

      // 6. If in Category filter, return to All Categories
      if (selectedCategoryFilterRef.current !== 'ALL') {
        setSelectedCategoryFilter('ALL');
        return;
      }

      // 7. If in another tab (Library, Vault, Rank, Forge, Admin, Settings), return to Home tab
      if (tabRef.current !== 'HOME') {
        setTab('HOME');
        return;
      }

      // 8. If already on Home tab with nothing open: Double-back to exit prevention
      const now = Date.now();
      if (now - lastBackPressTime.current > 2000) {
        lastBackPressTime.current = now;
        window.history.pushState({ app: 'quizflash', level: 0 }, '');
        setSuccessMessage('Press back again to exit');
        setTimeout(() => setSuccessMessage(null), 2000);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const savedBookmarks = localStorage.getItem('qf_bookmarks_v4');
    const savedTheme = localStorage.getItem('qf_theme');
    if (savedBookmarks) setBookmarks(JSON.parse(savedBookmarks));
    if (savedTheme === 'dark') setIsDarkMode(true);

    const handleFullscreenChange = () => {
      setIsFullBrowser(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    // 0. Automatically request and activate persistent phone storage for offline use
    phoneStorageService.requestPermission().catch(() => {});

    // Asynchronously load from IndexedDB (unlimited storage) to ensure all tests are recovered
    idbService.get<StoredQuiz[]>('qf_lib_v4').then(idbQuizzes => {
      if (Array.isArray(idbQuizzes) && idbQuizzes.length > 0) {
        setLibrary(prev => {
          if (prev.length === 0 || idbQuizzes.length > prev.length) {
            return deduplicateLibrary([...idbQuizzes, ...prev]);
          }
          return prev;
        });
      }
    }).catch(() => {});

    // 1. Immediate Local Load (for low internet/offline speed)
    const savedLib = localStorage.getItem('qf_lib_v4');
    const savedCats = localStorage.getItem('qf_categories');
    
    let localQuizzes: StoredQuiz[] = [];
    let localCats: Category[] = [];

    if (savedLib) {
      try {
        const parsed = JSON.parse(savedLib);
        localQuizzes = deduplicateLibrary(parsed);
        setLibrary(localQuizzes);
        phoneStorageService.saveItem('qf_lib_v4', localQuizzes);
      } catch (e) {}
    }
    if (savedCats) {
      try {
        localCats = JSON.parse(savedCats);
        setCategories(localCats);
      } catch (e) {}
    }

    // 2. Perform background auto-sync of local data to MongoDB on startup
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      console.log("[QuizFlash PWA] Running in Offline Mode. Tests & categories loaded instantly from phone storage.");
    } else if (localQuizzes.length > 0 || localCats.length > 0) {
      fetch('/api/mongodb/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quizzes: localQuizzes,
          categories: localCats
        })
      })
      .then(res => res.json())
      .then(data => {
        console.log("Startup MongoDB Auto-Sync completed:", data);
        // After syncing, fetch latest state to sync back any changes
        fetchQuizzes();
        fetchCategories();
        fetchMongoStatus();
      })
      .catch(err => {
        console.warn("Startup MongoDB Auto-Sync failed, fetching directly:", err);
        fetchQuizzes();
        fetchCategories();
        fetchMongoStatus();
      });
    } else {
      // 3. Fetch fresh data from Cloud
      fetchQuizzes();
      fetchCategories();
      fetchMongoStatus();
    }
  }, []);

  const fetchMongoStatus = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const res = await fetch('/api/mongodb/status');
      if (res.ok) {
        const data = await res.json();
        setMongoDbStatus(data);
      }
    } catch (e) {}
  };

  const fetchCategories = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const res = await fetch('/api/categories');
      if (res.ok) {
        const storageMode = res.headers.get('X-Storage-Mode');
        const dbCats = await res.json();
        if (storageMode !== 'mongodb' && (!Array.isArray(dbCats) || dbCats.length === 0)) {
          return;
        }
        const userCats = Array.isArray(dbCats) ? dbCats.filter((c: any) => 
          !c.id?.startsWith('cat_gk') && !c.id?.startsWith('sub_gk_') && 
          !c.id?.startsWith('cat_sci') && !c.id?.startsWith('sub_sci_') && 
          !c.id?.startsWith('cat_apt') && !c.id?.startsWith('sub_apt_') && 
          !c.id?.startsWith('cat_exam') && !c.id?.startsWith('sub_exam_') &&
          !c.id?.startsWith('cat_178922515')
        ) : [];
        setCategories(userCats);
        localStorage.setItem('qf_categories', JSON.stringify(userCats));
      }
    } catch (e) {
      console.warn("Categories fetch failed, using local cache", e);
    }
  };

  useEffect(() => {
    localStorage.setItem('qf_theme', isDarkMode ? 'dark' : 'light');
    if (isDarkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [isDarkMode]);

  const saveUserSettingsToMongo = async (updates: { isDarkMode?: boolean; aiLanguage?: string; quizDifficulty?: string }) => {
    if (!user || !user.uid) return;
    try {
      await fetch(`/api/users/${user.uid}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preferences: {
            isDarkMode: updates.isDarkMode !== undefined ? updates.isDarkMode : isDarkMode,
            aiLanguage: updates.aiLanguage !== undefined ? updates.aiLanguage : aiLanguage,
            quizDifficulty: updates.quizDifficulty !== undefined ? updates.quizDifficulty : quizDifficulty
          }
        })
      });
    } catch (e) {
      console.warn("Failed to sync settings to MongoDB:", e);
    }
  };

  // Load preferences from MongoDB on mount or when user changes
  useEffect(() => {
    if (user && user.uid) {
      const fetchProfileAndSettings = async () => {
        try {
          const res = await fetch(`/api/users/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: user.uid, email: user.email })
          });
          if (res.ok) {
            const dbUser = await res.json();
            if (dbUser && dbUser.preferences) {
              const prefs = dbUser.preferences;
              if (prefs.isDarkMode !== undefined) {
                setIsDarkMode(prefs.isDarkMode);
              }
              if (prefs.aiLanguage) {
                setAiLanguage(prefs.aiLanguage);
              }
              if (prefs.quizDifficulty) {
                setQuizDifficulty(prefs.quizDifficulty);
              }
            }
          }
        } catch (e) {
          console.warn("Could not sync profile settings on load", e);
        }
      };
      fetchProfileAndSettings();
    }
  }, [user]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // Client-side deduplication utility to ensure no duplicate quizzes in state or storage
  const deduplicateLibrary = (quizzes: StoredQuiz[]): StoredQuiz[] => {
    if (!Array.isArray(quizzes)) return [];
    const deletedQuizIds = JSON.parse(localStorage.getItem('qf_deleted_quiz_ids') || '[]');
    const deletedFolderIds = JSON.parse(localStorage.getItem('qf_deleted_folder_ids') || '[]');
    const seenIds = new Set<string>();
    const seenFingerprints = new Set<string>();
    const result: StoredQuiz[] = [];

    for (const q of quizzes) {
      if (!q) continue;
      const id = (q.id || '').toString().trim();
      if (!id || seenIds.has(id) || deletedQuizIds.includes(id)) continue;

      let catId = q.categoryId;
      let subCatId = q.subCategoryId;
      if (catId && deletedFolderIds.includes(catId)) catId = undefined;
      if (subCatId && deletedFolderIds.includes(subCatId)) subCatId = undefined;

      const cleanedQ = { ...q, categoryId: catId, subCategoryId: subCatId };

      const titleNorm = (cleanedQ.title || '').toString().trim().toLowerCase();
      const qCount = Array.isArray(cleanedQ.questions) ? cleanedQ.questions.length : 0;
      const firstQText = (Array.isArray(cleanedQ.questions) && cleanedQ.questions[0]?.question)
        ? cleanedQ.questions[0].question.toString().trim().toLowerCase().slice(0, 50)
        : '';
      const fingerprint = `${titleNorm}___${qCount}___${firstQText}`;

      if (fingerprint && fingerprint !== '___0___' && seenFingerprints.has(fingerprint)) {
        continue;
      }

      seenIds.add(id);
      if (fingerprint && fingerprint !== '___0___') seenFingerprints.add(fingerprint);
      result.push(cleanedQ);
    }
    return result;
  };

  const fetchQuizzes = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const savedLib = localStorage.getItem('qf_lib_v4');
      if (savedLib) {
        try {
          const cleanQuizzes = deduplicateLibrary(JSON.parse(savedLib));
          setLibrary(cleanQuizzes);
        } catch (_) {}
      }
      return;
    }
    try {
      const res = await fetch('/api/quizzes');
      if (res.ok) {
        const storageMode = res.headers.get('X-Storage-Mode');
        const dbQuizzes = await res.json();
        if (storageMode !== 'mongodb' && (!Array.isArray(dbQuizzes) || dbQuizzes.length === 0)) {
          return;
        }
        const cleanQuizzes = deduplicateLibrary(dbQuizzes);
        // Persist deduplicated list safely to phone storage & IndexedDB
        phoneStorageService.saveItem('qf_lib_v4', cleanQuizzes);
        setLibrary(cleanQuizzes);
      }
    } catch (e) {
      console.warn("Quizzes fetch failed, using local phone storage cache", e);
      const savedLib = localStorage.getItem('qf_lib_v4');
      if (savedLib) {
        const cleanQuizzes = deduplicateLibrary(JSON.parse(savedLib));
        setLibrary(cleanQuizzes);
      }
    }
  };

  const saveToLibrary = async (newQuiz: QuizType, isAi: boolean = false) => {
    if (isAi || newQuiz.isAiGenerated) {
      newQuiz.isAiGenerated = true;
      
      // Bypass folder selection for AI quizzes, save to 'AI Quizzes' folder unless deleted
      const deletedFolderIds = JSON.parse(localStorage.getItem('qf_deleted_folder_ids') || '[]');
      const isAiFolderDeleted = deletedFolderIds.includes('cat_ai_quizzes');
      let aiFolderId = isAiFolderDeleted ? undefined : categories.find(c => c.name?.toLowerCase().includes("ai quiz") || c.id === 'cat_ai_quizzes')?.id;
      
      if (!aiFolderId && !isAiFolderDeleted) {
        const newAiFolder = {
          id: "cat_ai_quizzes",
          name: "AI Quizzes",
          parentId: null,
          icon: "🤖",
          createdAt: Date.now()
        };
        setCategories(prev => {
          const next = [newAiFolder, ...prev];
          localStorage.setItem("qf_categories", JSON.stringify(next));
          phoneStorageService.saveItem("qf_categories", next);
          return next;
        });
        aiFolderId = newAiFolder.id;
      }
      
      newQuiz.categoryId = aiFolderId;
      newQuiz.subCategoryId = undefined;
      
      await handleFinalizeUpload(newQuiz);
      return;
    }
    setPendingUploadQuiz(newQuiz);
  };

  const handleFinalizeUpload = async (newQuiz: QuizType) => {
    setPendingUploadQuiz(null);
    try {
      setAppState('PROCESSING_PDF');
      
      const quizId = newQuiz.id || crypto.randomUUID();
      const localStoredQuiz: StoredQuiz = {
        ...newQuiz,
        id: quizId,
        createdAt: newQuiz.createdAt || Date.now(),
        order: 0
      };

      // 1. Immediately save to local phone storage & deduplicate
      setLibrary(prev => {
        const withoutDuplicates = prev.filter(q => {
          if (q.id === quizId) return false;
          if (
            newQuiz.title &&
            q.title?.trim().toLowerCase() === newQuiz.title.trim().toLowerCase() &&
            Array.isArray(q.questions) &&
            Array.isArray(newQuiz.questions) &&
            q.questions.length === newQuiz.questions.length
          ) {
            return false;
          }
          return true;
        });
        const nextLib = deduplicateLibrary([localStoredQuiz, ...withoutDuplicates]);
        phoneStorageService.saveItem('qf_lib_v4', nextLib);
        return nextLib;
      });

      // 2. Post ONLY ONCE to /api/quizzes IF ADMIN (and not AI generated)
      const shouldUploadToMongo = isAdmin && isOnline && !newQuiz.isAiGenerated;
      
      if (shouldUploadToMongo) {
        try {
          const res = await fetch('/api/quizzes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(localStoredQuiz)
          });

          if (res.ok) {
            const savedDoc = await res.json();
            setLibrary(prev => {
              const nextLib = deduplicateLibrary(prev.map(q => q.id === quizId ? { ...q, ...savedDoc } : q));
              phoneStorageService.saveItem('qf_lib_v4', nextLib);
              return nextLib;
            });
            setSuccessMessage("✓ Test saved directly to Mobile Storage & MongoDB Cloud!");
            setTimeout(() => setSuccessMessage(null), 4000);
            fetchMongoStatus();
          } else {
            setSuccessMessage("✓ Test saved securely in Mobile Device Storage!");
            setTimeout(() => setSuccessMessage(null), 4000);
          }
        } catch (postErr) {
          setSuccessMessage("✓ Test saved in Mobile Offline Storage!");
          setTimeout(() => setSuccessMessage(null), 4000);
        }
      } else {
        setSuccessMessage(`✓ Test "${newQuiz.title}" saved securely in Mobile Offline Storage!`);
        setTimeout(() => setSuccessMessage(null), 4000);
      }

      setAppState('IDLE');
    } catch (e) {
      console.error("Error saving quiz to library", e);
      setAppState('IDLE');
      setSuccessMessage("✓ Quiz saved to Mobile Phone Storage!");
      setTimeout(() => setSuccessMessage(null), 4000);
    }
  };

  // --- MULTI-SELECT & REORDERING HELPERS ---
  const touchHoldTimerRef = useRef<{ [key: string]: NodeJS.Timeout }>({});

  const handleQuizTouchStart = (quizId: string) => {
    if (touchHoldTimerRef.current[quizId]) {
      clearTimeout(touchHoldTimerRef.current[quizId]);
    }
    touchHoldTimerRef.current[quizId] = setTimeout(() => {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(50); } catch (e) {}
      }
      setIsBulkSelectMode(true);
      setSelectedQuizIds(prev => 
        prev.includes(quizId) ? prev : [...prev, quizId]
      );
      setSuccessMessage("✓ Multi-Select activated after holding for 5 seconds! Tap tests to select or change rank.");
      setTimeout(() => setSuccessMessage(null), 3000);
    }, 5000);
  };

  const handleQuizTouchEnd = (quizId: string) => {
    if (touchHoldTimerRef.current[quizId]) {
      clearTimeout(touchHoldTimerRef.current[quizId]);
      delete touchHoldTimerRef.current[quizId];
    }
  };

  const toggleSelectQuiz = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedQuizIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllQuizzes = (filteredIds: string[]) => {
    if (selectedQuizIds.length === filteredIds.length) {
      setSelectedQuizIds([]);
    } else {
      setSelectedQuizIds([...filteredIds]);
    }
  };

  const handleBulkMoveQuizzes = async () => {
    if (selectedQuizIds.length === 0) return;
    const targetCatId = bulkMoveTargetCatId || '';
    const targetSubCatId = bulkMoveTargetSubCatId || '';

    // 1. Update state & phone storage immediately
    setLibrary(prev => {
      const updated = prev.map(q => {
        if (selectedQuizIds.includes(q.id)) {
          return {
            ...q,
            categoryId: targetCatId || undefined,
            subCategoryId: targetSubCatId || undefined,
            updatedAt: Date.now()
          };
        }
        return q;
      });
      phoneStorageService.saveItem('qf_lib_v4', updated);
      return updated;
    });

    // 2. Call backend bulk move
    try {
      await fetch('/api/quizzes/bulk-move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quizIds: selectedQuizIds,
          categoryId: targetCatId,
          subCategoryId: targetSubCatId
        })
      });
    } catch (err) {
      console.warn('Backend bulk move error:', err);
    }

    const count = selectedQuizIds.length;
    setSuccessMessage(`✓ Successfully moved ${count} quizzes to destination folder!`);
    setTimeout(() => setSuccessMessage(null), 4000);
    setSelectedQuizIds([]);
    setShowBulkMoveModal(false);
    setIsBulkSelectMode(false);
  };

  const handleBulkDeleteQuizzes = async () => {
    if (selectedQuizIds.length === 0) return;
    const count = selectedQuizIds.length;
    const updated = library.filter(q => !selectedQuizIds.includes(q.id));
    setLibrary(updated);
    phoneStorageService.saveItem('qf_lib_v4', updated);

    for (const id of selectedQuizIds) {
      fetch(`/api/quizzes/${id}`, { method: 'DELETE' }).catch(() => {});
    }

    setSuccessMessage(`✓ Deleted ${count} quizzes from library!`);
    setTimeout(() => setSuccessMessage(null), 4000);
    setSelectedQuizIds([]);
    setIsBulkSelectMode(false);
  };

  const moveQuizPosition = async (quizId: string, direction: 'UP' | 'DOWN', e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const currentIndex = library.findIndex(q => q.id === quizId);
    if (currentIndex === -1) return;
    const targetIndex = direction === 'UP' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= library.length) return;

    const newLib = [...library];
    const [moved] = newLib.splice(currentIndex, 1);
    newLib.splice(targetIndex, 0, moved);

    const orderedLib = newLib.map((q, idx) => ({ ...q, order: idx }));
    setLibrary(orderedLib);
    phoneStorageService.saveItem('qf_lib_v4', orderedLib);

    try {
      await fetch('/api/quizzes/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedQuizIds: orderedLib.map(q => q.id) })
      });
    } catch (err) {
      console.warn('Reorder sync delayed:', err);
    }
  };

  const setExactQuizPosition = async (quizId: string, new1BasedPosition: number) => {
    const currentIndex = library.findIndex(q => q.id === quizId);
    if (currentIndex === -1) return;
    const targetIndex = Math.max(0, Math.min(library.length - 1, new1BasedPosition - 1));
    if (currentIndex === targetIndex) {
      setPositionTargetQuiz(null);
      return;
    }

    const newLib = [...library];
    const [moved] = newLib.splice(currentIndex, 1);
    newLib.splice(targetIndex, 0, moved);

    const orderedLib = newLib.map((q, idx) => ({ ...q, order: idx }));
    setLibrary(orderedLib);
    phoneStorageService.saveItem('qf_lib_v4', orderedLib);

    try {
      await fetch('/api/quizzes/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedQuizIds: orderedLib.map(q => q.id) })
      });
    } catch (err) {
      console.warn('Reorder sync delayed:', err);
    }

    setSuccessMessage(`✓ Quiz moved to position #${targetIndex + 1}!`);
    setTimeout(() => setSuccessMessage(null), 3000);
    setPositionTargetQuiz(null);
  };

  const handleUpdateQuiz = (updatedQuiz: StoredQuiz) => {
    setQuiz(updatedQuiz);
    setLibrary(prev => {
      const exists = prev.some(q => q.id === updatedQuiz.id);
      let updatedLib: StoredQuiz[];
      if (exists) {
        updatedLib = prev.map(q => q.id === updatedQuiz.id ? { ...q, ...updatedQuiz, questions: updatedQuiz.questions } : q);
      } else {
        const newStored: StoredQuiz = {
          ...updatedQuiz,
          createdAt: updatedQuiz.createdAt || Date.now()
        };
        updatedLib = [newStored, ...prev];
      }
      phoneStorageService.saveItem('qf_lib_v4', updatedLib);
      return updatedLib;
    });

    // Sync updated quiz to backend if online
    fetch(`/api/quizzes/${updatedQuiz.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedQuiz)
    }).catch(() => {});
  };

  const handleBookmark = (bq: BookmarkedQuestion) => {
    const exists = bookmarks.some(b => b.question.id === bq.question.id);
    let updated = exists 
      ? bookmarks.filter(b => b.question.id !== bq.question.id)
      : [bq, ...bookmarks];
    setBookmarks(updated);
    phoneStorageService.saveItem('qf_bookmarks_v4', updated);
    if (!exists) {
      try {
        GamificationService.recordBookmarkAdded();
      } catch (e) {}
    }
  };

  const deleteQuiz = async (id: string) => {
    if (!isAdmin) {
      setError("Only Admins can delete quizzes!");
      setTimeout(() => setError(null), 3500);
      return;
    }
    const deletedQuizIds = JSON.parse(localStorage.getItem('qf_deleted_quiz_ids') || '[]');
    if (!deletedQuizIds.includes(id)) {
      deletedQuizIds.push(id);
      localStorage.setItem('qf_deleted_quiz_ids', JSON.stringify(deletedQuizIds));
    }
    clearQuizHistory(id);

    // update local state and localStorage IMMEDIATELY for instant feedback
    const savedLib = localStorage.getItem('qf_lib_v4');
    if (savedLib) {
      try {
        const lib = JSON.parse(savedLib);
        const updated = lib.filter((q: StoredQuiz) => q.id !== id);
        phoneStorageService.saveItem('qf_lib_v4', updated);
      } catch (e) {}
    }
    setLibrary(prev => {
      const nextLib = prev.filter(q => q.id !== id);
      phoneStorageService.saveItem('qf_lib_v4', nextLib);
      return nextLib;
    });
    setQuizToDelete(null);

    try {
      await fetch(`/api/quizzes/${id}`, { method: 'DELETE' });
      setSuccessMessage("✓ Test permanently deleted from MongoDB & Storage");
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch(err) {
      console.error("Error deleting from backend:", err);
    }
  };

  const publishQuizToCloud = async (q: StoredQuiz) => {
    if (!isAdmin) {
      setError("Only Admins can publish quizzes to the cloud!");
      setTimeout(() => setError(null), 3500);
      return;
    }
    try {
      setSuccessMessage("Publishing to MongoDB Cloud...");
      // Strip local markers for backend storage
      const { id, isAiGenerated, isLocalOnly, ...payload } = q;
      const res = await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          id: q.id,
          isAiGenerated: false,
          isPublic: true
        })
      });
      if (res.ok) {
        const savedDoc = await res.json();
        // Update local state and cache
        setLibrary(prev => {
          const updated = prev.map(item => item.id === q.id ? { ...item, ...savedDoc, isAiGenerated: false, isPublic: true } : item);
          phoneStorageService.saveItem('qf_lib_v4', updated);
          return updated;
        });
        setSuccessMessage("✓ Published successfully! This quiz is now available for all users.");
        setTimeout(() => setSuccessMessage(null), 4000);
        fetchMongoStatus();
      } else {
        throw new Error("Failed to publish");
      }
    } catch (e) {
      console.error(e);
      setSuccessMessage("✗ Failed to publish quiz to Cloud.");
      setTimeout(() => setSuccessMessage(null), 3000);
    }
  };

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profilingName.trim()) return;
    try {
      const uniqueNum = Math.floor(100000 + Math.random() * 900000);
      const devId = `DEV-${uniqueNum}`;
      localStorage.setItem('qf_device_id', devId);
      localStorage.setItem('qf_device_user_name', profilingName.trim());
      
      const guestUser = {
        uid: `guest_${devId}`,
        email: 'guest@quizflash.app',
        displayName: profilingName.trim(),
        photoURL: ''
      };
      localStorage.setItem('qf_auth_user', JSON.stringify(guestUser));
      updateUserProfile(profilingName.trim(), '');
      
      setShowProfilingModal(false);
      setSuccessMessage(`✓ Welcome, ${profilingName.trim()}! Device ID ${devId} registered.`);
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err) {
      console.warn(err);
    }
  };

  const handleAdminLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoginError(null);
    const success = loginAsAdmin(adminEmailInput, adminPasswordInput);
    if (success) {
      setShowAdminLoginModal(false);
      setAdminEmailInput('');
      setAdminPasswordInput('');
      setSuccessMessage("✓ Logged in as System Admin successfully!");
      setTimeout(() => setSuccessMessage(null), 3000);
    } else {
      setAdminLoginError("Invalid admin credentials. Please use Rohit@2026 / 821067.");
    }
  };

  const processJsonQuiz = async (jsonData: any, sourceName: string) => {
    if (jsonData.questions && Array.isArray(jsonData.questions)) {
      const normalizedQuestions = jsonData.questions.map((q: any) => {
        const qHi = q.questionHindi || q.question_hi || q.question_hindi || q.questionHi || q.question_in_hindi || null;
        const optsHi = q.optionsHindi || q.options_hi || q.options_hindi || q.optionsHi || null;
        const expHi = q.explanationHindi || q.explanation_hi || q.explanation_hindi || q.explanationHi || null;
        
        const qEn = q.questionEnglish || q.question_en || q.question_english || q.question || '';
        const optsEn = q.optionsEnglish || q.options_en || q.options_english || q.options || [];
        const expEn = q.explanationEnglish || q.explanation_en || q.explanation_english || q.explanation || '';

        const finalOpts = Array.isArray(q.options) && q.options.length > 0
          ? q.options
          : (Array.isArray(optsEn) && optsEn.length > 0 ? optsEn : (Array.isArray(optsHi) ? optsHi : []));

        const correctIdx = normalizeQuestionCorrectIndex({
          ...q,
          options: finalOpts,
          optionsHindi: optsHi,
          optionsEnglish: optsEn
        });
        
        return {
          ...q,
          id: q.id || crypto.randomUUID(),
          question: q.question || qEn || qHi || '',
          options: finalOpts,
          correctAnswerIndex: correctIdx,
          explanation: q.explanation || expEn || expHi || '',
          questionHindi: qHi,
          optionsHindi: Array.isArray(optsHi) && optsHi.length === finalOpts.length ? optsHi : undefined,
          explanationHindi: expHi,
          questionEnglish: qEn,
          optionsEnglish: Array.isArray(optsEn) && optsEn.length === finalOpts.length ? optsEn : undefined,
          explanationEnglish: expEn
        };
      });

      const finalQuiz: QuizType = {
        id: jsonData.id || crypto.randomUUID(),
        title: jsonData.title || sourceName,
        questions: normalizedQuestions,
        createdAt: Date.now()
      };

      await saveToLibrary(finalQuiz);
      setAppState('IDLE');

      setSuccessMessage(`✓ Imported "${finalQuiz.title}" (${finalQuiz.questions.length} Qs) - Auto Bilingual Ready!`);
      setTimeout(() => setSuccessMessage(null), 3500);
      return true;
    }
    return false;
  };

  const handleAuditAndFixPastedJson = async () => {
    const trimmed = pastedText.trim();
    if (!trimmed) {
      setError("Please paste your Quiz JSON first.");
      return;
    }

    try {
      setIsAuditingPastedJson(true);
      setError(null);
      const parsed = JSON.parse(trimmed);
      if (!parsed.questions || !Array.isArray(parsed.questions)) {
        throw new Error("Invalid Quiz JSON format. Missing 'questions' array.");
      }

      const tempQuiz: QuizType = {
        id: parsed.id || crypto.randomUUID(),
        title: parsed.title || "Audited Quiz",
        questions: parsed.questions.map((q: any) => {
          const finalOpts = Array.isArray(q.options) && q.options.length > 0
            ? q.options
            : (Array.isArray(q.optionsEnglish) && q.optionsEnglish.length > 0 ? q.optionsEnglish : (Array.isArray(q.optionsHindi) ? q.optionsHindi : []));
          const correctIdx = normalizeQuestionCorrectIndex({
            ...q,
            options: finalOpts
          });
          return {
            ...q,
            id: q.id || crypto.randomUUID(),
            options: finalOpts,
            correctAnswerIndex: correctIdx
          };
        }),
        createdAt: Date.now()
      };

      // Open AI Audit Modal for visual feedback and confirmation
      setAuditTargetQuiz(tempQuiz);
      setShowAiAuditModal(true);
      setPastedText('');
      setShowPasteArea(false);
    } catch (err: any) {
      setError(err.message || "Failed to parse JSON. Please check formatting.");
    } finally {
      setIsAuditingPastedJson(false);
    }
  };

  const handleFileSelect = async (file: File) => {
    try {
      setError(null);
      if (file.type === 'application/json' || file.name.endsWith('.json')) {
        const text = await file.text();
        const imported = JSON.parse(text);
        
        // Log & backup file to MongoDB (only if admin)
        if (isAdmin) {
          fetch('/api/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fileName: file.name,
              fileType: 'application/json',
              rawContent: text
            })
          }).catch(() => {});
        }

        if (!processJsonQuiz(imported, file.name.replace('.json', ''))) {
          throw new Error("Invalid Quiz JSON format. Missing 'questions' array.");
        }
      } else {
        setAppState('PROCESSING_PDF');
        const text = await extractTextFromPDF(file);
        if (!text || text.length < 50) throw new Error("File content too short to analyze.");

        // Log & backup PDF file extraction to MongoDB (only if admin)
        if (isAdmin) {
          fetch('/api/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fileName: file.name,
              fileType: 'application/pdf',
              rawContent: text.slice(0, 50000)
            })
          }).catch(() => {});
        }

        processExtractedText(text);
      }
    } catch (err: any) {
      setError(err.message || "Failed to process file.");
      setAppState('IDLE');
    }
  };

  const processExtractedText = (text: string) => {
    setTempText(text);
    setScanInfo({ pages: Math.ceil(text.length / 2500), words: text.split(/\s+/).length });
    setAppState('CONFIGURING_QUIZ');
  };

  const handlePasteProcess = () => {
    const trimmed = pastedText.trim();
    if (!trimmed) {
      setError("Please paste some content first.");
      return;
    }

    // Try to detect if it's a JSON quiz first (No API Call)
    try {
      const maybeJson = JSON.parse(trimmed);
      if (processJsonQuiz(maybeJson, "Pasted JSON Quiz")) {
        setPastedText('');
        setShowPasteArea(false);
        return;
      }
    } catch (e) {
      // Not JSON, continue to AI processing
    }

    // If not JSON, process as raw text for AI (API Call)
    if (trimmed.length < 50) {
      setError("Please paste a more substantial amount of text (at least 50 chars) for AI analysis.");
      return;
    }
    processExtractedText(trimmed);
    setPastedText('');
    setShowPasteArea(false);
  };

  const handleCancelGeneration = () => {
    generationCancelledRef.current = true;
    setAppState('IDLE');
    setTempText('');
    setError(null);
  };

  const startPdfGeneration = async () => {
    try {
      setError(null);
      generationCancelledRef.current = false;
      setAppState('GENERATING_QUIZ');
      const generatedQuiz = await generateQuizFromText(tempText, pdfQuestionCount, aiLanguage, quizDifficulty);
      if (generationCancelledRef.current) return;
      saveToLibrary(generatedQuiz, true);
      setTempText('');
      setAppState('IDLE');
      handleInitiateQuiz(generatedQuiz);
    } catch (err: any) {
      if (generationCancelledRef.current) return;
      setError(err.message || "Generation failed.");
      setAppState('IDLE');
    }
  };

  const handleAiQuizGenerate = async () => {
    if (!aiPrompt.trim() && !aiImageBase64) return;
    try {
      setError(null);
      generationCancelledRef.current = false;
      setAppState('GENERATING_QUIZ');
      const isPromptHindi = /[\u0900-\u097F]/.test(aiPrompt) || /in hindi|हिंदी में|हिन्दी में/i.test(aiPrompt);
      const effectiveLanguage = (isPromptHindi && aiLanguage === 'English') ? 'Bilingual (Hindi + English)' : aiLanguage;
      // Fast start: generate 3 questions immediately, then continuously stream backup questions in background
      const targetCount = 3;
      
      let generatedQuiz: QuizType;
      const promptHistory = getPromptQuestionHistory(aiPrompt);

      if (aiImageBase64) {
         generatedQuiz = await generateQuizFromImage(aiImageBase64, aiImageMimeType, aiPrompt, targetCount, effectiveLanguage, quizDifficulty);
      } else {
         generatedQuiz = await generateQuizFromPrompt(aiPrompt, targetCount, effectiveLanguage, quizDifficulty, promptHistory); 
      }
      
      if (generationCancelledRef.current) return;
      
      // Strict deduplication by normalized question text
      const seenTextKeys = new Set<string>();
      const uniqueQuestions: Question[] = [];
      for (const q of (generatedQuiz.questions || [])) {
        const k = normalizeQuestionKey(q.question);
        if (!k || seenTextKeys.has(k)) continue;
        seenTextKeys.add(k);
        uniqueQuestions.push({ ...q, id: crypto.randomUUID() });
      }

      // If deduplication resulted in fewer questions than targetCount, fetch additional unique questions
      if (uniqueQuestions.length < targetCount && !generationCancelledRef.current) {
        try {
          const needed = targetCount - uniqueQuestions.length;
          const currentHist = [...promptHistory, ...uniqueQuestions.flatMap(q => [q.question, q.questionHindi, q.questionEnglish].filter(Boolean) as string[])];
          const extra = await generateBatchQuestions(aiPrompt, currentHist, needed, effectiveLanguage, quizDifficulty);
          for (const eq of extra) {
            const ek = normalizeQuestionKey(eq.question);
            if (!ek || seenTextKeys.has(ek)) continue;
            seenTextKeys.add(ek);
            uniqueQuestions.push({ ...eq, id: crypto.randomUUID() });
            if (uniqueQuestions.length >= targetCount) break;
          }
        } catch (_) {}
      }

      const parsedPrompt = parsePromptInstructions(aiPrompt);
      const sanitizedQuiz: QuizType = {
        ...generatedQuiz,
        title: parsedPrompt.cleanTopic || generatedQuiz.title || `Quiz on ${aiPrompt}`,
        isInfinite: true,
        originalPrompt: aiPrompt,
        questions: uniqueQuestions
      };

      // Record in per-quiz history (last 200 questions of THIS quiz, completely isolated)
      appendQuizHistory(sanitizedQuiz.id, uniqueQuestions);
      // Append to the global prompt history to avoid repeating questions in the next new quiz on this topic
      appendPromptQuestionHistory(aiPrompt, uniqueQuestions.map(q => q.question));

      saveToLibrary(sanitizedQuiz, true);
      setAppState('IDLE');
      handleInitiateQuiz(sanitizedQuiz);
    } catch (err: any) {
      if (generationCancelledRef.current) return;
      setError(err.message || "AI Prompt failed.");
      setAppState('IDLE');
    }
  };

  const handleGenerateWeaknessQuiz = async (incorrectQs: Question[]) => {
    if (incorrectQs.length === 0) return;
    try {
      setError(null);
      generationCancelledRef.current = false;
      setAppState('GENERATING_QUIZ');
      const weakTopics = incorrectQs.slice(0, 5).map(q => q.question).join(" | ");
      const prompt = `Remedial practice focusing on concepts similar to these questions: ${weakTopics}`;
      
      const targetCount = Math.max(5, incorrectQs.length);
      const generatedQuiz = await generateQuizFromPrompt(prompt, targetCount, aiLanguage, quizDifficulty, []);
      if (generationCancelledRef.current) return;
      
      const retryQuiz: QuizType = {
        ...generatedQuiz,
        id: 'remedial-' + Date.now(),
        title: `Remedial: ${quiz?.title || 'Weak Spots'}`,
      };
      
      saveToLibrary(retryQuiz, true);
      setAppState('IDLE');
      handleInitiateQuiz(retryQuiz);
    } catch (err: any) {
      if (generationCancelledRef.current) return;
      setError(err.message || "Failed to generate remedial quiz.");
      setAppState('IDLE');
    }
  };

  const handleFetchNextQuestion = async () => {
    if (!quiz || !quiz.isInfinite || !quiz.originalPrompt) return;
    try {
      // Isolate history strictly to THIS quiz (up to last 200 questions)
      const currentQuizHist = getQuizHistory(quiz.id);
      const globalPromptHist = getPromptQuestionHistory(quiz.originalPrompt);
      const existingInQuiz = quiz.questions.flatMap(q => [q.question, q.questionHindi, q.questionEnglish].filter(Boolean) as string[]);
      const combinedHistory = Array.from(new Set([...currentQuizHist, ...globalPromptHist, ...existingInQuiz])).slice(-300);
      
      // Adaptive Difficulty: Monitor recent performance
      let diff = quiz.difficulty || quizDifficulty || 'medium';
      if (quizSessionService) {
        const session = quizSessionService.getActiveSession();
        if (session && session.userAnswers && session.userAnswers.length >= 3) {
           const recent = session.userAnswers.slice(-3);
           const correctCount = recent.filter(a => {
              const q = quiz.questions.find(q => q.id === a.questionId);
              return q && a.selectedOptionIndex === q.correctAnswerIndex;
           }).length;
           if (correctCount === 3) diff = 'hard';
           else if (correctCount === 0) diff = 'easy';
        }
      }

      const newQuestions = await generateBatchQuestions(quiz.originalPrompt, combinedHistory, 6, quiz.language || 'English', diff);
      if (newQuestions && newQuestions.length > 0) {
        setQuiz(prev => {
          if (!prev) return null;
          const existingTextSet = new Set(
            prev.questions.flatMap(q => [
              normalizeQuestionKey(q.question),
              normalizeQuestionKey(q.questionHindi),
              normalizeQuestionKey(q.questionEnglish)
            ]).filter(Boolean)
          );
          
          const trulyUnique: Question[] = [];
          for (const q of newQuestions) {
            const k = normalizeQuestionKey(q.question);
            if (!k || existingTextSet.has(k)) continue;
            existingTextSet.add(k);
            trulyUnique.push({ ...q, id: crypto.randomUUID() });
          }

          if (trulyUnique.length === 0) {
            return prev;
          }

          // Append strictly to this quiz's history (last 200 max)
          appendQuizHistory(prev.id, trulyUnique);
          // Append to global prompt history for deduplication across sessions
          if (prev.originalPrompt) {
            appendPromptQuestionHistory(prev.originalPrompt, trulyUnique.map(q => q.question));
          }

          const updatedQuiz = {
            ...prev,
            questions: [...prev.questions, ...trulyUnique]
          };

          // Automatically save newly generated questions to library & local storage
          setLibrary(prevLib => {
            const exists = prevLib.some(lq => lq.id === updatedQuiz.id);
            let updatedLib: StoredQuiz[];
            if (exists) {
              updatedLib = prevLib.map(lq => lq.id === updatedQuiz.id ? { ...lq, ...updatedQuiz, questions: updatedQuiz.questions } : lq);
            } else {
              const newStored: StoredQuiz = {
                ...updatedQuiz,
                createdAt: updatedQuiz.createdAt || Date.now()
              };
              updatedLib = [newStored, ...prevLib];
            }
            phoneStorageService.saveItem('qf_lib_v4', updatedLib);
            return updatedLib;
          });

          // Sync updated quiz questions with database
          fetch(`/api/quizzes/${updatedQuiz.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedQuiz)
          }).catch(err => console.warn("Failed to sync infinite quiz progress to database", err));

          return updatedQuiz;
        });
      }
    } catch (err: any) {
      console.error("Failed to generate backup questions", err);
    }
  };

  const startBookmarkPractice = () => {
    if (bookmarks.length === 0) return;
    const practiceQuiz: QuizType = {
      id: 'practice-' + Date.now(),
      title: 'Practice: Bookmarked Questions',
      questions: bookmarks.filter(b => b && b.question).map(b => b.question),
      createdAt: Date.now()
    };
    handleInitiateQuiz(practiceQuiz);
  };

  const calculateScoreData = (currentResults?: UserAnswer[]) => {
    const res = currentResults || results;
    if (!res) return { 
      points: 0, 
      accuracy: 0, 
      correct: 0, 
      incorrect: 0, 
      attempted: 0, 
      skipped: 0,
      totalQuestions: 0,
      totalTime: 0, 
      positiveEarned: 0, 
      negativeDeducted: 0, 
      finalMarks: 0, 
      totalPossibleMarks: 0,
      posMarks: 1,
      negMarks: 0.25
    };

    const attempted = res.length;
    const correct = res.filter(a => a.isCorrect).length;
    const incorrect = res.filter(a => a.selectedOptionIndex !== null && !a.isCorrect).length;
    const skipped = res.filter(a => a.selectedOptionIndex === null).length;
    const totalQuestions = quiz?.questions.length || attempted;
    const totalTime = res.reduce((acc, curr) => acc + (curr.timeSpent || 0), 0);

    const posMarks = quizConfig.positiveMarks ?? 1;
    const negMarks = quizConfig.negativeMarks ?? 0.25;

    const positiveEarned = correct * posMarks;
    const negativeDeducted = incorrect * negMarks;
    const finalMarks = Math.max(0, positiveEarned - negativeDeducted);
    const totalPossibleMarks = totalQuestions * posMarks;

    // Points rule: 1 mark (+1 PTS) per correct answer for rank calculation
    const points = correct * 1;
    const accuracy = attempted > 0 ? (correct / attempted) * 100 : 0;

    return { 
      points, 
      accuracy: Math.round(accuracy), 
      correct, 
      incorrect, 
      attempted, 
      skipped,
      totalQuestions,
      totalTime,
      posMarks,
      negMarks,
      positiveEarned: Number(positiveEarned.toFixed(2)),
      negativeDeducted: Number(negativeDeducted.toFixed(2)),
      finalMarks: Number(finalMarks.toFixed(2)),
      totalPossibleMarks: Number(totalPossibleMarks.toFixed(2))
    };
  };

  const syncPointsToDatabase = async (ans: UserAnswer[]) => {
    if (!ans || ans.length === 0 || !user) return;
    const attemptedCount = ans.length;
    const correctCount = ans.filter(a => a.isCorrect).length;
    const totalTime = ans.reduce((acc, curr) => acc + (curr.timeSpent || 0), 0);
    // 1 mark per correct answer for rank points
    const pointsEarned = correctCount * 1;

    // Update local cache first
    try {
      const savedCache = localStorage.getItem('qf_cached_leaderboard');
      let cachedUsers: any[] = savedCache ? JSON.parse(savedCache) : [];
      const userIdx = cachedUsers.findIndex(u => u.id === user.uid || u.email === user.email);
      const userName = user.displayName || user.email?.split('@')[0] || 'User';
      
      if (userIdx >= 0) {
        cachedUsers[userIdx] = {
          ...cachedUsers[userIdx],
          totalPoints: (cachedUsers[userIdx].totalPoints || 0) + pointsEarned,
          questionsAttempted: (cachedUsers[userIdx].questionsAttempted || 0) + attemptedCount,
          correctAnswers: (cachedUsers[userIdx].correctAnswers || 0) + correctCount,
          totalTimeSpent: (cachedUsers[userIdx].totalTimeSpent || 0) + totalTime,
          name: userName
        };
      } else {
        cachedUsers.push({
          id: user.uid,
          email: user.email || '',
          name: userName,
          totalPoints: pointsEarned,
          questionsAttempted: attemptedCount,
          correctAnswers: correctCount,
          totalTimeSpent: totalTime,
          role: isAdmin ? 'admin' : 'user'
        });
      }
      cachedUsers.sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
      localStorage.setItem('qf_cached_leaderboard', JSON.stringify(cachedUsers));
    } catch (cacheErr) {
      console.warn("Failed updating local leaderboard cache:", cacheErr);
    }

    try {
      await fetch('/api/users/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: user.uid,
          email: user.email,
          name: user.displayName || user.email?.split('@')[0] || 'User',
          pointsEarned,
          questionsAttempted: attemptedCount,
          correctAnswers: correctCount,
          totalTimeSpent: totalTime,
          role: isAdmin ? 'admin' : 'user'
        })
      });
    } catch (e) {
      console.warn("Server sync PTS offline fallback used:", e);
    }
  };

  const handleFinishQuiz = async (ans: UserAnswer[]) => {
    setResults(ans);
    setAppState('RESULTS');
    if (quiz) {
      quizSessionService.clearSessionForQuiz(quiz.id || quiz.title);
      setPausedSession(quizSessionService.getActiveSession());
    }
    await syncPointsToDatabase(ans);

    // Gamification & Badges trigger
    try {
      const correctCount = ans.filter(a => a.isCorrect).length;
      const totalCount = ans.length;
      const totalTimeSpent = ans.reduce((acc, curr) => acc + (curr.timeSpent || 0), 0);
      const isPerfect = totalCount > 0 && correctCount === totalCount;
      const accuracy = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
      const isBilingual = Boolean(quiz && (quiz.title?.toLowerCase().includes('hindi') || quiz.title?.toLowerCase().includes('bilingual') || quiz.questions?.some(q => /[\u0900-\u097F]/.test(q.question))));
      const { newlyUnlocked } = GamificationService.recordQuizFinished({
        totalQuestions: totalCount,
        correctCount,
        accuracy,
        durationSeconds: totalTimeSpent,
        isBilingual
      });

      if (newlyUnlocked && newlyUnlocked.length > 0) {
        setSuccessMessage(`🏆 Achievement Unlocked: ${newlyUnlocked.map(b => b.title).join(', ')}! +${newlyUnlocked.length * 100} XP`);
        setTimeout(() => setSuccessMessage(null), 5000);
      }
    } catch (gamifyErr) {
      console.warn("Gamification tracking error:", gamifyErr);
    }
  };

  const handleAbortQuiz = async (ans?: UserAnswer[]) => {
    if (quiz) {
      quizSessionService.clearSessionForQuiz(quiz.id || quiz.title);
      setPausedSession(quizSessionService.getActiveSession());
    }
    if (ans && ans.length > 0) {
      await syncPointsToDatabase(ans);
    }
    restart();
  };

  const restart = () => {
    setAppState('IDLE');
    setQuiz(null);
    setResults(null);
    setPausedQuizState(null);
    setError(null);
    setScanInfo(null);
    setAiPrompt('');
    setAiImageBase64('');
    setAiImageMimeType('');
    setTempText('');
    setPastedText('');
    setSelectedCategoryFilter('ALL');
    setSelectedSubCategoryFilter('ALL');
  };

  const jsonTemplate = `{
  "title": "My Bilingual Quiz / मेरी द्विभाषी क्विज",
  "questions": [
    {
      "question": "What is the capital of Japan?",
      "options": ["Osaka", "Kyoto", "Tokyo", "Nara"],
      "correctAnswerIndex": 2,
      "explanation": "Tokyo is the political and economic center of Japan.",
      
      "// Optional Bilingual Support (वैकल्पिक द्विभाषी हिंदी फ़ील्ड्स)": "Add these properties for Hindi translation",
      "questionHindi": "जापान की राजधानी क्या है?",
      "optionsHindi": ["ओसाका", "क्योटो", "टोक्यो", "नारा"],
      "explanationHindi": "टोक्यो जापान का राजनीतिक और आर्थिक केंद्र है।"
    }
  ]
}`;

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-300 ${isDarkMode ? 'bg-[#090a0f] text-zinc-100' : 'bg-slate-50 text-slate-900'} antialiased overflow-x-hidden ${appState !== 'QUIZ_IN_PROGRESS' ? 'pt-14 lg:pl-64 xl:pl-72' : ''}`}>
      {appState !== 'QUIZ_IN_PROGRESS' && (
        <DesktopSidebar
          tab={tab}
          navigateTo={navigateTo}
          user={user}
          isAdmin={isAdmin}
          library={library}
          categories={categories}
          savedCount={bookmarks.length}
          mongoDbStatus={mongoDbStatus}
          storagePermissionGranted={storagePermissionGranted}
          isDarkMode={isDarkMode}
          onToggleTheme={() => { const next = !isDarkMode; setIsDarkMode(next); saveUserSettingsToMongo({ isDarkMode: next }); }}
          onToggleFullscreen={toggleFullscreen}
          onOpenMongoModal={() => { if (isAdmin) setShowMongoModal(true); }}
          onOpenPhoneStorageModal={() => setShowPhoneStorageModal(true)}
          onOpenJsonGuide={() => setShowJsonInfo(true)}
          onOpenCreateFolder={() => { setNewFolderParentId(''); setShowCreateFolderModal(true); }}
          onOpenPasteJson={() => setShowPasteArea(true)}
          onInstallApp={handleInstallApp}
          onLogout={logout}
          onLogin={() => setShowAuthModal(true)}
          isOnline={isOnline}
          onOpenAdminLogin={() => setShowAuthModal(true)}
          onAdminLogout={logout}
          onOpenPresentationStudio={() => openPresentationStudio('ai')}
        />
      )}
      {appState !== 'QUIZ_IN_PROGRESS' && (
        <header className={`fixed top-0 left-0 lg:left-64 xl:left-72 right-0 z-[60] h-14 border-b px-4 sm:px-6 flex items-center justify-between gap-2 backdrop-blur-md transition-colors ${
          isDarkMode
            ? 'bg-slate-950/95 border-slate-800 text-slate-100'
            : 'bg-white/95 border-slate-200 text-slate-900'
        }`}>
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowTopMenu(!showTopMenu)}
                className={`lg:hidden p-2 rounded-xl transition-colors border ${
                  isDarkMode ? 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
                }`}
                title="Menu"
              >
                <Menu size={18} />
              </button>
              <div className="lg:hidden flex items-center gap-2 cursor-pointer" onClick={restart}>
                <img src="/icon.jpg" alt="Quiz Flash Logo" className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg shadow-xs object-cover border border-slate-200 dark:border-slate-700" referrerPolicy="no-referrer" />
                <h1 className="text-sm sm:text-base font-black uppercase tracking-tighter whitespace-nowrap">Quiz <span className="text-blue-600 dark:text-blue-400">Flash</span></h1>
              </div>
              {/* Desktop Breadcrumb Header */}
              <div className="hidden lg:flex items-center gap-2 text-sm">
                <span className="font-semibold text-slate-500 dark:text-slate-400">Quiz Flash</span>
                <span className="text-slate-300 dark:text-slate-700">/</span>
                <span className="font-bold tracking-tight text-slate-900 dark:text-white">
                  {tab === 'HOME' ? 'Home Hub' : tab === 'AI_PROMPT' ? 'AI Quiz Forge Studio' : tab === 'LIBRARY' ? 'Library & Tests' : tab === 'SAVED' ? 'Saved Questions Vault' : tab === 'LEADERBOARD' ? 'Rank & Leaderboard' : tab === 'ACHIEVEMENTS' ? 'Achievements & Badges' : tab === 'SETTINGS' ? 'Settings' : 'Admin Panel'}
                </span>
              </div>
          </div>
          
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
             {/* Offline Mode Badge */}
             {!isOnline && (
               <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30" title="Offline Mode: Running from local cache">
                 <WifiOff size={13} />
                 <span className="hidden xs:inline">Offline</span>
               </div>
             )}

             {/* MongoDB Status Pill - Admin Only */}
             {isAdmin && (
               <button
                 type="button"
                 onClick={() => setShowMongoModal(true)}
                 className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                   mongoDbStatus?.connected 
                     ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20' 
                     : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                 }`}
                 title="Admin Console: Cloud Database Sync Status"
               >
                 <Database size={13} className={mongoDbStatus?.connected ? 'text-emerald-500' : 'text-amber-500'} />
                 <span>{mongoDbStatus?.connected ? 'MongoDB Live' : 'Local DB Mode'}</span>
               </button>
             )}

             {authLoading ? (
               <div className="h-4 w-4 rounded-full border-2 border-blue-500 border-t-transparent animate-spin mr-1"></div>
             ) : user ? (
               <div className="flex items-center gap-1.5">
                 <div className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                   isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-slate-100 border-slate-200 text-slate-800'
                 }`}>
                   <span>{user.displayName || 'Learner'}</span>
                   {(isAdmin && isRohit) && (
                     <span className="inline-flex items-center gap-1 bg-blue-600 text-white px-1.5 py-0.5 rounded text-[10px] font-bold">
                       <Zap size={10} className="text-amber-300" /> Admin
                     </span>
                   )}
                 </div>
                 <button
                   type="button"
                   onClick={logout}
                   className={`px-2.5 py-1.5 rounded-lg font-semibold text-xs border transition-colors cursor-pointer ${
                     isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                   }`}
                 >
                   Logout
                 </button>
               </div>
             ) : (
               <button
                 type="button"
                 onClick={() => setShowAuthModal(true)}
                 className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors shrink-0 shadow-xs cursor-pointer whitespace-nowrap"
               >
                 Sign In
               </button>
             )}
             <button
               type="button"
               onClick={() => { const next = !isDarkMode; setIsDarkMode(next); saveUserSettingsToMongo({ isDarkMode: next }); }}
               className={`hidden lg:flex p-2 rounded-lg border transition-colors cursor-pointer ${
                 isDarkMode ? 'bg-slate-900 text-amber-400 hover:bg-slate-800 border-slate-800' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
               }`}
               title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
             >
               {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
             </button>
             <button
               type="button"
               onClick={toggleFullscreen}
               className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                 isDarkMode ? 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border-slate-800' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
               }`}
               title="Fullscreen (F11)"
             >
               <Maximize2 size={16} />
             </button>
             <button
               type="button"
               onClick={() => setShowNotificationModal(true)}
               className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                 isDarkMode ? 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border-slate-800' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-200'
               }`}
               title="Notifications"
             >
               <BellIcon size={16} />
             </button>
          </div>
        </header>
      )}

      {/* Offline Connectivity Banner */}
      {!isOnline && appState !== 'QUIZ_IN_PROGRESS' && (
        <div className="fixed top-12 sm:top-14 left-0 lg:left-64 xl:left-72 right-0 z-[55] bg-amber-500 text-slate-950 font-bold px-3 py-1.5 text-[11px] sm:text-xs flex items-center justify-center gap-2 shadow-md">
          <WifiOff size={13} className="shrink-0 text-slate-950" />
          <span>Aap Offline hain — Phone Memory se saved tests bina internet ke continue karein!</span>
        </div>
      )}



      {/* 3-Line Dropdown Menu Modal - Half Screen Slide-in */}
      {showTopMenu && (
        <div className="fixed inset-0 z-[1000] flex animate-in fade-in duration-300">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowTopMenu(false)}></div>
          
          {/* Half screen slide-in panel */}
          <div className={`relative w-1/2 min-w-[240px] max-w-xs h-full shadow-2xl p-4 sm:p-5 flex flex-col justify-between animate-in slide-in-from-left duration-300 ${isDarkMode ? 'bg-slate-900 border-r border-slate-800 text-white' : 'bg-white border-r border-slate-100 text-slate-900'}`}>
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-2.5">
                  <img src="/logo.jpg" alt="Quiz Flash Logo" className="w-7 h-7 rounded-lg shadow-sm object-cover border border-slate-200 dark:border-slate-800" />
                  <h3 className="text-xs font-black uppercase tracking-tighter">Quiz <span className="text-blue-600">Flash</span></h3>
                </div>
                <button onClick={() => setShowTopMenu(false)} className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"><X size={16} /></button>
              </div>

              <div className="space-y-1">
                <button onClick={() => { const next = !isDarkMode; setIsDarkMode(next); saveUserSettingsToMongo({ isDarkMode: next }); setShowTopMenu(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider transition-all ${isDarkMode ? 'text-yellow-400' : 'text-slate-600'} hover:bg-slate-100 dark:hover:bg-slate-800`}>
                  {isDarkMode ? <Sun size={15} /> : <Moon size={15} />} Theme Toggle
                </button>
                
                <button onClick={() => { navigateTo('HOME'); setShowTopMenu(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider transition-all ${tab === 'HOME' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  <Home size={15} /> Hub
                </button>
                <button onClick={() => { navigateTo('AI_PROMPT'); setShowTopMenu(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider transition-all ${tab === 'AI_PROMPT' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  <Sparkles size={15} /> Forge
                </button>
                <button onClick={() => { openPresentationStudio('ai'); setShowTopMenu(false); }} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider transition-all text-amber-600 dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40">
                  <Presentation size={15} /> AI PPT &amp; PDF Studio
                </button>
                <button onClick={() => { navigateTo('LIBRARY'); setShowTopMenu(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider transition-all ${tab === 'LIBRARY' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  <LayoutGrid size={15} /> Library
                </button>
                <button onClick={() => { navigateTo('SAVED'); setShowTopMenu(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider transition-all ${tab === 'SAVED' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  <Bookmark size={15} /> Vault
                </button>
                <button onClick={() => { navigateTo('LEADERBOARD'); setShowTopMenu(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider transition-all ${tab === 'LEADERBOARD' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  <Trophy size={15} /> Rank
                </button>
                <button onClick={() => { navigateTo('ACHIEVEMENTS'); setShowTopMenu(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider transition-all ${tab === 'ACHIEVEMENTS' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  <Award size={15} className="text-amber-500" /> Badges
                </button>
                {isAdmin && (
                  <button onClick={() => { setShowMongoModal(true); setShowTopMenu(false); }} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[10.5px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 transition-all">
                    <Database size={15} className="text-emerald-500" /> MongoDB Sync
                  </button>
                )}
                <button onClick={() => { setShowPhoneStorageModal(true); setShowTopMenu(false); }} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[10.5px] uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all">
                  <Smartphone size={15} className="text-blue-500" /> Phone Storage
                </button>
                <button onClick={() => { setShowJsonInfo(true); setShowTopMenu(false); }} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[10.5px] uppercase tracking-wider text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all">
                  <Brackets size={15} className="text-indigo-500" /> JSON Format
                </button>
                <button onClick={() => { navigateTo('SETTINGS'); setShowTopMenu(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider transition-all ${tab === 'SETTINGS' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  <Settings size={15} /> Settings
                </button>
                {isAdmin && (
                  <button onClick={() => { navigateTo('ADMIN'); setShowTopMenu(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[11px] uppercase tracking-wider transition-all ${tab === 'ADMIN' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                    <Shield size={15} /> Admin Panel
                  </button>
                )}
                
                {/* Mobile Admin Portal Login / Logout */}
                <button
                  onClick={() => {
                    setShowTopMenu(false);
                    if (isAdmin) {
                      logout();
                    } else {
                      setShowAdminLoginModal(true);
                    }
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[10.5px] uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-50/50 dark:bg-rose-950/20 hover:bg-rose-100 transition-all border border-dashed border-rose-200 dark:border-rose-900/30 cursor-pointer"
                >
                  <Shield size={15} className="text-rose-500 shrink-0" />
                  <span>{isAdmin ? "Admin Logout" : "Admin Sign-In"}</span>
                </button>

                <div className="h-px bg-slate-100 dark:bg-slate-800 my-1.5"></div>
                <button 
                  onClick={() => { handleInstallApp(); setShowTopMenu(false); }} 
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[10.5px] uppercase tracking-wider text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 transition-all group"
                >
                  <div className="p-1 rounded-lg bg-blue-600 text-white shadow-sm group-hover:scale-110 transition-transform">
                    <Download size={13} />
                  </div>
                  <div className="text-left">
                    <div className="font-extrabold text-[10px]">Install App</div>
                  </div>
                </button>
                {user && (
                  <button onClick={() => { setShowLogoutConfirm(true); setShowTopMenu(false); }} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl font-extrabold text-[10.5px] uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 transition-all">
                    <LogOut size={15} /> Logout
                  </button>
                )}
              </div>
            </div>

            <div className="pt-6 border-t border-slate-100 dark:border-slate-800 text-center">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Quiz Flash v2.4 • Offline Ready</p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[1000] w-full max-w-sm px-4">
           <div className="bg-red-600 text-white p-5 rounded-3xl shadow-2xl flex items-center gap-4 animate-in slide-in-from-top-4">
              <AlertCircle size={22} className="shrink-0" />
              <p className="text-xs font-bold flex-1 leading-relaxed">{error}</p>
              <button onClick={() => setError(null)} className="p-1 hover:bg-white/20 rounded-lg"><X size={18} /></button>
           </div>
        </div>
      )}

      {successMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[1000] w-full max-w-sm px-4">
           <div className="bg-emerald-600 text-white p-5 rounded-3xl shadow-2xl flex items-center gap-4 animate-in slide-in-from-top-4">
              <CheckCircle2 size={22} className="shrink-0" />
              <p className="text-xs font-bold flex-1 leading-relaxed">{successMessage}</p>
              <button onClick={() => setSuccessMessage(null)} className="p-1 hover:bg-white/20 rounded-lg"><X size={18} /></button>
           </div>
        </div>
      )}

      <main className={`flex-1 ${appState === 'QUIZ_IN_PROGRESS' ? 'w-full max-w-none p-0 m-0' : 'w-full max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-10'}`}>
         {/* Logout Confirmation Modal */}
       {showLogoutConfirm && (
         <div className="fixed inset-0 z-[1000] bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300">
            <div className="bg-white dark:bg-slate-900 w-full max-w-xs p-6 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 text-center animate-in zoom-in-95 duration-300">
               <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Shield size={24} />
               </div>
               <h4 className="text-sm font-black mb-1 text-slate-900 dark:text-white">Log Out Confirmation</h4>
               <p className="text-slate-400 text-[10px] mb-6">Are you sure you want to log out of your account?</p>
               
               <div className="flex flex-col gap-2">
                  <button 
                     onClick={() => {
                       logout();
                       setShowLogoutConfirm(false);
                     }}
                     className="w-full py-3 bg-rose-600 text-white rounded-xl font-black text-[9px] uppercase tracking-widest shadow-md active:scale-95 transition-all"
                  >
                     Yes, Log Out
                  </button>
                  <button 
                     onClick={() => setShowLogoutConfirm(false)}
                     className="w-full py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-black text-[9px] uppercase tracking-widest hover:bg-slate-200 transition-all"
                  >
                     Cancel
                  </button>
               </div>
            </div>
         </div>
       )}

       {/* Quiz Delete Confirmation Modal */}
       {quizToDelete && (
         <div className="fixed inset-0 z-[1000] bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300">
            <div className="bg-white dark:bg-slate-900 w-full max-w-xs p-6 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 text-center animate-in zoom-in-95 duration-300">
               <div className="w-12 h-12 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Trash2 size={24} />
               </div>
               <h4 className="text-sm font-black mb-1 text-slate-900 dark:text-white">Delete Quiz?</h4>
               <p className="text-slate-400 text-[10px] mb-6">Are you sure you want to delete this quiz? This action cannot be undone.</p>
               
               <div className="flex flex-col gap-2">
                  <button 
                     onClick={() => deleteQuiz(quizToDelete)}
                     className="w-full py-3 bg-red-600 text-white rounded-xl font-black text-[9px] uppercase tracking-widest shadow-md active:scale-95 transition-all"
                  >
                     Yes, Delete
                  </button>
                  <button 
                     onClick={() => setQuizToDelete(null)}
                     className="w-full py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-black text-[9px] uppercase tracking-widest hover:bg-slate-200 transition-all"
                  >
                     Cancel
                  </button>
               </div>
            </div>
         </div>
       )}

       {/* Download / Install App Modal */}
       {showDownloadAppModal && (
         <div className="fixed inset-0 z-[1000] bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300">
            <div className="bg-white dark:bg-slate-900 w-full max-w-md p-6 sm:p-7 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 animate-in zoom-in-95 duration-300 text-left">
               <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
                  <div className="flex items-center gap-3">
                     <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md">
                        <Smartphone size={22} />
                     </div>
                     <div>
                        <h4 className="text-base font-black text-slate-900 dark:text-white">Download & Install App</h4>
                        <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-widest">Mobile App & APK Options</p>
                     </div>
                  </div>
                  <button onClick={() => setShowDownloadAppModal(false)} className="p-2 text-slate-400 hover:text-red-500 rounded-xl transition-all">
                     <X size={18} />
                  </button>
               </div>

               <div className="space-y-4 text-xs">
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-slate-900 border border-blue-200 dark:border-blue-900/60">
                     <div className="font-bold text-blue-700 dark:text-blue-300 mb-1 flex items-center gap-1.5">
                        <Zap size={15} /> Native Mobile App Experience
                     </div>
                     <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                        Aap is app ko apne Android ya iPhone me <strong>Mobile App</strong> ki tarah install kar sakte hain. Isse Home screen par app icon ban jaati hai aur full screen me bina browser bar ke chalta hai!
                     </p>
                  </div>

                  {deferredPrompt ? (
                    <button 
                      onClick={handleInstallApp}
                      className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-xs uppercase tracking-widest rounded-2xl shadow-lg shadow-blue-500/25 active:scale-95 transition-all flex items-center justify-center gap-2"
                    >
                      <Download size={18} /> Install App Now (1-Click PWA)
                    </button>
                  ) : (
                    <div className="grid grid-cols-1 gap-2">
                       <a 
                         href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(window.location.href)}`}
                         target="_blank"
                         rel="noopener noreferrer"
                         className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-md flex items-center justify-center gap-2 transition-all"
                       >
                         <Download size={16} /> Generate & Download APK Package (.apk)
                       </a>
                    </div>
                  )}

                  <div className="space-y-2.5 pt-1">
                     <h5 className="font-black text-[10px] uppercase tracking-widest text-slate-400">Chrome / Mobile me Kaise Install karein:</h5>
                     
                     <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-start gap-3">
                        <span className="w-6 h-6 rounded-lg bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-400 font-bold flex items-center justify-center text-xs shrink-0">1</span>
                        <div>
                           <div className="font-bold text-slate-800 dark:text-white">Android Chrome</div>
                           <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Top-right menu <strong>(3 dots ⋮)</strong> par click karein &rarr; Select <strong>"Install app"</strong> ya <strong>"Add to Home screen"</strong>.</p>
                        </div>
                     </div>

                     <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-start gap-3">
                        <span className="w-6 h-6 rounded-lg bg-pink-100 dark:bg-pink-900/60 text-pink-600 dark:text-pink-400 font-bold flex items-center justify-center text-xs shrink-0">2</span>
                        <div>
                           <div className="font-bold text-slate-800 dark:text-white">iPhone Safari</div>
                           <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Share button <strong>[&#x2191;]</strong> dabayein &rarr; Select <strong>"Add to Home Screen"</strong>.</p>
                        </div>
                     </div>
                  </div>

                  <button 
                     onClick={() => setShowDownloadAppModal(false)}
                     className="w-full mt-2 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-black text-[10px] uppercase tracking-widest rounded-xl hover:bg-slate-200 transition-all text-center"
                  >
                     Close
                  </button>
               </div>
            </div>
         </div>
       )}

             {adminQuestionToEdit && (
        <QuestionEditorModal
          isOpen={!!adminQuestionToEdit}
          onClose={() => setAdminQuestionToEdit(null)}
          question={adminQuestionToEdit.question}
          questionIndex={adminQuestionToEdit.index}
          quizId={adminQuestionToEdit.quizId}
          quizTitle={adminQuestionToEdit.quizTitle}
          onSave={(updatedQ) => {
            handleUpdateQuizQuestion(adminQuestionToEdit.quizId, adminQuestionToEdit.index, updatedQ);
          }}
          isDarkMode={isDarkMode}
        />
      )}

      {appState === 'IDLE' && (
          <div className="animate-in fade-in duration-500">
            {tab === 'HOME' && (
              <div className="relative space-y-6">
                <div className="space-y-5 lg:space-y-6">
                  {/* Windows Desktop Welcome Bar */}
                  <div className={`rounded-2xl p-5 sm:p-6 border shadow-xs transition-colors ${
                    isDarkMode
                      ? 'bg-slate-900 border-slate-800 text-white'
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                          Welcome back, {user?.displayName || 'Learner'}
                        </h2>
                        <p className={`text-xs sm:text-sm ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                          Generate bilingual quizzes, study offline tests, or create YouTube-ready lecture slides.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <div className={`flex items-center gap-4 px-4 py-2 rounded-xl border text-xs ${
                          isDarkMode ? 'bg-slate-950/70 border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}>
                          <div>
                            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Tests</div>
                            <div className="text-base font-extrabold tabular-nums">{library.length}</div>
                          </div>
                          <div className="w-px h-7 bg-slate-200 dark:bg-slate-800" />
                          <div>
                            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Questions</div>
                            <div className="text-base font-extrabold tabular-nums">
                              {library.reduce((sum, q) => sum + (q.questions?.length || 0), 0)}
                            </div>
                          </div>
                          <div className="w-px h-7 bg-slate-200 dark:bg-slate-800" />
                          <div>
                            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Saved</div>
                            <div className="text-base font-extrabold tabular-nums">{bookmarks.length}</div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => navigateTo('AI_PROMPT')}
                          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Sparkles size={14} className="text-amber-300" />
                          <span>New AI Quiz</span>
                        </button>
                      </div>
                    </div>
                  </div>


                  {/* Compact Single-Row Quick Action Features (4 buttons in 1 line) */}
                  <div className="grid grid-cols-4 gap-2 sm:gap-3 py-1">
                    {/* Action 1: AI Forge */}
                    <button
                      onClick={() => navigateTo('AI_PROMPT')}
                      className={`p-2.5 sm:p-3 rounded-2xl backdrop-blur-xl shadow-md transition-all duration-300 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 text-center sm:text-left group active:scale-95 border ${isDarkMode ? 'bg-zinc-900/90 hover:bg-zinc-800/90 border-zinc-800 text-white' : 'bg-white hover:bg-indigo-50/80 border-indigo-200 text-slate-900 shadow-sm'}`}
                    >
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-110 transition-transform">
                        <Sparkles size={15} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] sm:text-xs font-black tracking-tight truncate">AI Forge</div>
                        <div className="text-[8px] text-indigo-400 font-semibold hidden md:block">Instant Quiz</div>
                      </div>
                    </button>

                    {/* Action 2: PDF & Docs */}
                    <button
                      onClick={() => {
                        const el = document.getElementById('qf_upload_section');
                        if (el) el.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className={`p-2.5 sm:p-3 rounded-2xl backdrop-blur-xl shadow-md transition-all duration-300 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 text-center sm:text-left group active:scale-95 border ${isDarkMode ? 'bg-zinc-900/90 hover:bg-zinc-800/90 border-zinc-800 text-white' : 'bg-white hover:bg-cyan-50/80 border-cyan-200 text-slate-900 shadow-sm'}`}
                    >
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-110 transition-transform">
                        <FileType size={15} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] sm:text-xs font-black tracking-tight truncate">PDF & Scan</div>
                        <div className="text-[8px] text-cyan-400 font-semibold hidden md:block">Doc to MCQ</div>
                      </div>
                    </button>

                    {/* Action 3: JSON Paste */}
                    <button
                      onClick={() => setShowPasteArea(true)}
                      className={`p-2.5 sm:p-3 rounded-2xl backdrop-blur-xl shadow-md transition-all duration-300 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 text-center sm:text-left group active:scale-95 border ${isDarkMode ? 'bg-zinc-900/90 hover:bg-zinc-800/90 border-zinc-800 text-white' : 'bg-white hover:bg-emerald-50/80 border-emerald-200 text-slate-900 shadow-sm'}`}
                    >
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-110 transition-transform">
                        <ClipboardList size={15} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] sm:text-xs font-black tracking-tight truncate">Paste JSON</div>
                        <div className="text-[8px] text-emerald-400 font-semibold hidden md:block">Upload JSON</div>
                      </div>
                    </button>

                    {/* Action 4: Mobile Storage Center */}
                    <button
                      onClick={() => setShowPhoneStorageModal(true)}
                      className={`p-2.5 sm:p-3 rounded-2xl backdrop-blur-xl shadow-md transition-all duration-300 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 text-center sm:text-left group active:scale-95 border ${isDarkMode ? 'bg-zinc-900/90 hover:bg-zinc-800/90 border-zinc-800 text-white' : 'bg-white hover:bg-amber-50/80 border-amber-200 text-slate-900 shadow-sm'}`}
                    >
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-tr from-amber-600 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-110 transition-transform">
                        <HardDrive size={15} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] sm:text-xs font-black tracking-tight truncate">Phone Vault</div>
                        <div className="text-[8px] text-amber-400 font-semibold hidden md:block">Offline Storage</div>
                      </div>
                    </button>
                  </div>

                  {/* AI PPT & PDF Lecture Maker Launch Card on Home Page */}
                  <div
                    className={`rounded-2xl p-4 sm:p-5 border shadow-md transition-all ${
                      isDarkMode
                        ? 'bg-gradient-to-r from-slate-900 via-[#1b1610] to-slate-900 border-amber-500/30 text-white'
                        : 'bg-gradient-to-r from-amber-50 via-[#fcf6ea] to-orange-50 border-amber-300/80 text-slate-900'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-600 via-orange-600 to-rose-600 text-white flex items-center justify-center shrink-0 shadow-md">
                          <Presentation size={22} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm sm:text-base font-black tracking-tight">
                              AI PPT &amp; Lecture PDF Studio
                            </h3>
                            <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white text-[9px] font-black uppercase tracking-wider">
                              Lecture Notes + PYQ Deck
                            </span>
                          </div>
                          <p
                            className={`text-xs mt-1 leading-relaxed ${
                              isDarkMode ? 'text-slate-300' : 'text-slate-600'
                            }`}
                          >
                            Build full coaching-style PPTX &amp; PDF decks with Cover Slides, Bilingual Flowcharts, Timeline Cards, Previous Year MCQs, Answer Key Grids, Watermark &amp; Custom Header/Footer.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                        <button
                          onClick={() => openPresentationStudio('ai')}
                          className="px-3.5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black tracking-tight shadow-sm whitespace-nowrap flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                        >
                          <Sparkles size={14} />
                          <span>Create with AI</span>
                        </button>
                        <button
                          onClick={() => openPresentationStudio('pdf')}
                          className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                            isDarkMode
                              ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-100'
                              : 'bg-white border-amber-300 hover:bg-amber-100/60 text-slate-800'
                          }`}
                        >
                          <FileType size={14} className="text-rose-500" />
                          <span>Notes PDF &rarr; PPT</span>
                        </button>
                        <button
                          onClick={() => openPresentationStudio('library', library[0] || null)}
                          className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                            isDarkMode
                              ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-100'
                              : 'bg-white border-amber-300 hover:bg-amber-100/60 text-slate-800'
                          }`}
                        >
                          <Layers size={14} className="text-indigo-500" />
                          <span>Quiz &rarr; Slides</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 12-Column Responsive Layout for Desktop */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left Column (8 cols on lg+): Practice Tests, Categories & Upload */}
                    <div className="lg:col-span-8 space-y-6">

                  {/* Paused Session Resume Banner */}
                  {pausedSession && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-500 via-orange-600 to-rose-600 text-white shadow-lg border border-white/25 relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-40 h-40 bg-white/10 rounded-full blur-3xl -mr-12 -mt-12 pointer-events-none" />
                      
                      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2.5 mb-1">
                             <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider bg-white/25 px-2.5 py-0.5 rounded-full border border-white/30">
                                IN PROGRESS
                             </span>
                             <h4 className="font-black text-sm sm:text-base tracking-tight drop-shadow-sm truncate max-w-[240px]">{pausedSession.quiz.title}</h4>
                          </div>
                          <p className="text-[11px] text-orange-100 font-semibold drop-shadow-sm">Question {pausedSession.currentQuestionIndex + 1} of {pausedSession.quiz.questions.length} • Elapsed: {formatDuration(pausedSession.timer)}</p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button 
                            onClick={() => resumePausedSession(pausedSession)}
                            className="flex-1 sm:flex-none px-5 py-2.5 bg-white text-orange-600 hover:bg-orange-50 font-black text-[10px] uppercase tracking-widest rounded-2xl shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2"
                          >
                            <Play size={13} fill="currentColor" /> RESUME QUIZ
                          </button>
                          <button 
                            onClick={() => startFreshFromPausedSession(pausedSession)}
                            className="px-3.5 py-2.5 bg-transparent border border-white/40 hover:bg-white/15 text-white font-black text-[10px] uppercase tracking-widest rounded-2xl transition-all flex items-center justify-center gap-1.5"
                            title="Start this test from beginning"
                          >
                            <RotateCcw size={13} /> Restart
                          </button>
                          <button 
                            onClick={discardPausedSession}
                            className="w-10 h-10 bg-transparent border border-white/40 hover:bg-white/15 text-white rounded-2xl transition-all flex items-center justify-center shrink-0"
                            title="Discard Paused Session"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Phone Storage Permission Request Banner */}
                  {showStoragePromptBanner && !storagePermissionGranted && (
                    <div className="p-4 rounded-[1.5rem] bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-700 text-white shadow-xl animate-in fade-in slide-in-from-top-4 duration-500 flex flex-col sm:flex-row items-center justify-between gap-4 border border-white/25">
                      <div className="flex items-center gap-3.5">
                        <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0 shadow-inner">
                          <Smartphone size={20} className="text-white" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                             <span className="text-[8px] font-black uppercase tracking-widest bg-white/25 px-2 py-0.5 rounded-full">Device</span>
                             <h4 className="font-black text-xs sm:text-sm tracking-tight">Offline Persistence Active</h4>
                          </div>
                          <p className="text-[10px] text-blue-100 font-medium leading-snug mt-0.5">
                            Quizzes will stay permanently saved and load instantly offline on your device.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 w-full sm:w-auto shrink-0">
                        <button 
                          onClick={handleGrantPhoneStorage}
                          className="flex-1 sm:flex-none px-4 py-2 bg-white text-blue-700 hover:bg-blue-50 font-black text-[9px] uppercase tracking-widest rounded-xl shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5"
                        >
                          <ShieldCheck size={13} /> Allow
                        </button>
                        <button 
                          onClick={handleDismissStoragePrompt}
                          className="p-2 bg-white/15 hover:bg-white/25 text-white rounded-xl transition-all"
                          title="Dismiss"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 1. VIBRANT CATEGORIES SECTION WITH STUNNING COLOR THEMES */}
                  <div className="text-left mt-6">
                    {/* Header Row: Guaranteed 1 Single Clean Line */}
                    <div className="flex items-center justify-between gap-2 mb-3 px-1 flex-nowrap overflow-x-auto no-scrollbar">
                      <h3 className={`text-xs sm:text-sm font-black uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap shrink-0 ${isDarkMode ? 'text-zinc-100' : 'text-slate-900'}`}>
                        <Sparkles size={14} className="text-blue-500 shrink-0" />
                        <span>Explore Categories</span>
                      </h3>
                      <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
                        <button 
                          onClick={() => {
                            setNewFolderParentId('');
                            setShowCreateFolderModal(true);
                          }} 
                          className={`text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider px-2.5 sm:px-3 py-1.5 rounded-xl border flex items-center gap-1 transition-all whitespace-nowrap active:scale-95 shadow-xs ${
                            isDarkMode 
                              ? 'text-emerald-400 hover:text-white bg-emerald-950/40 hover:bg-emerald-900/60 border-emerald-500/30' 
                              : 'text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border-emerald-300'
                          }`}
                        >
                          <FolderPlus size={11} /> + Folder
                        </button>
                        <button 
                          onClick={() => navigateTo('LIBRARY')} 
                          className={`text-[9.5px] sm:text-[10px] font-black uppercase tracking-wider px-2.5 sm:px-3 py-1.5 rounded-xl border flex items-center gap-1 transition-all whitespace-nowrap active:scale-95 shadow-xs ${
                            isDarkMode 
                              ? 'text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border-zinc-700' 
                              : 'text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border-slate-200'
                          }`}
                        >
                          View All <ArrowRight size={11} />
                        </button>
                      </div>
                    </div>

                    {/* Horizontal Side-Slide System with 100% Equal Box Dimensions */}
                    <div className="flex items-center gap-3 overflow-x-auto pb-3 pt-1 px-1 snap-x snap-mandatory no-scrollbar scroll-smooth">
                      {categories.filter(c => !c.parentId).map((cat, index) => {
                        const subCats = categories.filter(c => c.parentId === cat.id);
                        const catQuizCount = library.filter(q => q.categoryId === cat.id).length;

                        // Distinct ultra-vibrant, premium color themes for categories with full light & dark mode support
                        const cardTone = {
                          bg: isDarkMode
                            ? 'from-slate-900 to-slate-950 border-slate-800'
                            : 'from-white to-slate-50 border-slate-200',
                          iconBg: 'from-slate-800 via-slate-900 to-black',
                          titleColor: isDarkMode ? 'text-white group-hover:text-slate-300' : 'text-slate-900 group-hover:text-slate-700',
                          badge: isDarkMode ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-800 border-slate-200',
                          chipBg: isDarkMode ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200' : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                        };
                        const themeGradients = [cardTone];

                        const theme = themeGradients[index % themeGradients.length];

                        const iconMap: Record<string, string> = {
                           'General Knowledge': '🌍',
                           'Science': '⚛️',
                           'History': '📜',
                           'Polity': '⚖️',
                           'Geography': '📍',
                           'Physics': '🔬',
                           'Chemistry': '🧪',
                           'Computer Science': '💻'
                        };
                        
                        const getIcon = (name: string) => {
                            const key = Object.keys(iconMap).find(k => name.includes(k));
                            return key ? iconMap[key] : '📁';
                        };

                        const folderIcon = cat.icon || getIcon(cat.name);
                        return (
                            <div 
                              key={cat.id}
                              className={`w-[260px] sm:w-[280px] h-[155px] shrink-0 snap-start relative p-4 rounded-2xl ${isDarkMode ? 'bg-gradient-to-br from-zinc-900 via-zinc-900/90 to-zinc-950/80 border-zinc-800 hover:border-zinc-700' : 'bg-gradient-to-br from-white via-white to-slate-50 border-slate-200/90 hover:border-blue-300'} border overflow-hidden flex flex-col justify-between transition-all duration-200 hover:scale-[1.02] hover:shadow-lg group cursor-pointer shadow-sm backdrop-blur-md`}
                              onClick={() => {
                                setSelectedCategoryFilter(cat.id);
                                setSelectedSubCategoryFilter('ALL');
                                navigateTo('LIBRARY');
                              }}
                            >
                              {/* Background Watermark Icon safely clipped */}
                              <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
                                <div className="absolute -right-3 -bottom-3 text-7xl opacity-10 dark:opacity-15 select-none group-hover:scale-110 group-hover:opacity-20 transition-all">
                                  {folderIcon}
                                </div>
                              </div>

                              {/* Top Part: Icon Badge + Folder Name + Arrow */}
                              <div className="relative z-10">
                                <div className="flex items-center gap-3">
                                  <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-blue-500/15 via-indigo-500/10 to-transparent dark:from-blue-500/25 dark:via-indigo-500/15 border border-blue-500/20 dark:border-blue-400/20 flex items-center justify-center shrink-0 text-2xl shadow-xs group-hover:scale-105 transition-transform overflow-hidden">
                                    <span className="leading-none select-none">{folderIcon}</span>
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <h4 className={`font-black text-sm sm:text-base leading-tight truncate transition-colors group-hover:text-blue-500 ${isDarkMode ? 'text-zinc-100' : 'text-slate-900'}`}>
                                      {cat.name}
                                    </h4>
                                    <div className="flex items-center gap-1.5 mt-1">
                                      <span className="inline-flex px-2 py-0.5 rounded-md text-[8.5px] font-black uppercase tracking-wider border bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20">
                                        {subCats.length > 0 ? `${subCats.length} Subfolders` : 'Practice Folder'}
                                      </span>
                                    </div>
                                  </div>
                                  <ChevronRight size={15} className="text-slate-400 group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                                </div>
                              </div>

                              {/* Bottom Part: Subfolder Chips in 1 neat clamped row */}
                              <div className="relative z-10 pt-2 border-t border-slate-200/50 dark:border-zinc-800/80">
                                {subCats.length > 0 ? (
                                  <div className="flex items-center gap-1 overflow-hidden no-scrollbar">
                                    {subCats.slice(0, 3).map(sub => (
                                      <span 
                                        key={sub.id} 
                                        className={`px-2 py-0.5 rounded-lg text-[9px] font-bold ${isDarkMode ? 'bg-zinc-800 text-zinc-200 border-zinc-700/60' : 'bg-slate-100 text-slate-700 border-slate-200'} border truncate max-w-[85px] shrink-0`}
                                      >
                                        {sub.name}
                                      </span>
                                    ))}
                                    {subCats.length > 3 && (
                                      <span className={`text-[8.5px] font-bold shrink-0 ${isDarkMode ? 'text-zinc-500' : 'text-slate-400'}`}>
                                        +{subCats.length - 3}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className={`text-[9.5px] font-bold flex items-center gap-1 ${isDarkMode ? 'text-zinc-500' : 'text-slate-400'}`}>
                                    <span>Tap to open tests</span> &rarr;
                                  </span>
                                )}
                              </div>
                            </div>
                        );
                      })}

                      {categories.filter(c => !c.parentId).length === 0 && (
                        <div className="col-span-full p-6 text-center rounded-[2rem] bg-white/5 backdrop-blur-md border border-dashed border-white/20 text-white/60 text-xs font-bold">
                          <p>No categories found. Click "Create Folder" above to add your first topic!</p>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {/* RECENT PRACTICE TESTS (INSTANT 1-CLICK PLAY) */}
                  {library.length > 0 && (
                    <div className="mt-4 pt-1">
                      <div className="flex items-center justify-between mb-3 px-1">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-md shadow-emerald-500/30">
                            <Play size={13} fill="currentColor" />
                          </div>
                          <h3 className={`text-xs sm:text-sm font-black uppercase tracking-widest ${isDarkMode ? 'text-white/95' : 'text-slate-900'}`}>
                            RECENT PRACTICE TESTS
                          </h3>
                        </div>
                        <button
                          onClick={() => navigateTo('LIBRARY')}
                          className={`text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full border transition-all flex items-center gap-1.5 ${
                            isDarkMode
                              ? 'text-emerald-300 border-emerald-500/40 bg-emerald-950/40 hover:bg-emerald-900/60 shadow-emerald-950/30'
                              : 'text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100 shadow-sm'
                          }`}
                        >
                          View All ({library.length}) <ArrowRight size={11} />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {(() => {
                          const recentQuizzes = recentTestIds
                            .map(id => library.find(q => q.id === id))
                            .filter((q): q is StoredQuiz => !!q)
                            .slice(0, 3);
                          
                          // Fallback to library slice if no recent tests yet
                          const displayQuizzes = recentQuizzes.length > 0 ? recentQuizzes : library.slice(0, 3);
                          
                          return displayQuizzes.map((q, idx) => {
                            const cat = categories.find(c => c.id === q.categoryId);
                            return (
                              <div
                                key={q.id}
                                className={`p-3.5 rounded-2xl border shadow-sm transition-all flex flex-col justify-between gap-3 group hover:scale-[1.01] ${
                                  isDarkMode
                                    ? 'bg-zinc-900/95 border-zinc-800 hover:border-zinc-700 shadow-black/40'
                                    : 'bg-white border-slate-200/90 hover:border-slate-300 shadow-sm'
                                }`}
                              >
                                <div className="flex items-start gap-3 min-w-0">
                                  <span className={`w-7 h-7 shrink-0 rounded-xl text-[11px] font-black flex items-center justify-center shadow-sm ${
                                    isDarkMode ? 'bg-zinc-800 text-zinc-200 border border-zinc-700' : 'bg-slate-100 text-indigo-700 border border-slate-200'
                                  }`}>
                                    #{idx + 1}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <h4 className={`text-xs sm:text-sm font-black truncate leading-tight ${isDarkMode ? 'text-zinc-100' : 'text-slate-900'}`}>
                                      {q.title}
                                    </h4>
                                    <div className="flex items-center gap-2 mt-1.5">
                                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                        {q.questions.length} MCQs
                                      </span>
                                      {cat && (
                                        <span className={`text-[8.5px] font-bold px-2 py-0.5 rounded-md truncate max-w-[110px] ${
                                          isDarkMode ? 'bg-zinc-800 text-zinc-300 border border-zinc-700' : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                        }`}>
                                          {cat.name}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleInitiateQuiz(q)}
                                    className="flex-1 py-2 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-white text-[10px] font-black uppercase tracking-wider shadow-md shadow-emerald-500/25 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                                  >
                                    <Play size={12} fill="currentColor" /> START QUIZ
                                  </button>
                                  <button
                                    onClick={() => {
                                      setFlashcardDeck(q.questions);
                                      setFlashcardTitle(q.title);
                                      setFlashcardSubtitle(`${q.questions.length} Flashcards`);
                                      setShowFlashcardModal(true);
                                    }}
                                    className="px-2.5 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/50 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800 text-[10px] font-black uppercase tracking-wider active:scale-95 transition-all flex items-center justify-center gap-1 shrink-0"
                                    title="Revise quiz as interactive flashcards"
                                  >
                                    <Layers size={12} />
                                    <span className="hidden xs:inline">Cards</span>
                                  </button>
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  )}

                  {/* 2. FILE UPLOAD & IMPORT AREA */}
                  <div id="qf_upload_section" className="mt-8 pt-2">
                    {/* Header Bar */}
                    <div className="flex items-center justify-between mb-3.5 px-1">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-xl bg-gradient-to-tr from-cyan-500 via-teal-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/30">
                          <Zap size={14} fill="currentColor" />
                        </div>
                        <h3 className={`text-xs sm:text-sm font-black uppercase tracking-widest drop-shadow-xs ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                          CREATE & IMPORT QUIZZES
                        </h3>
                      </div>

                      {/* Mode Toggle Switch */}
                      <div className={`flex items-center p-1 rounded-2xl backdrop-blur-2xl shadow-md border ${isDarkMode ? 'bg-black/60 border-white/15' : 'bg-slate-200/80 border-slate-300'}`}>
                        <button
                          onClick={() => setShowPasteArea(false)}
                          className={`px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                            !showPasteArea
                              ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-md shadow-cyan-500/30'
                              : isDarkMode ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Upload size={12} /> File Upload
                        </button>
                        <button
                          onClick={() => setShowPasteArea(true)}
                          className={`px-3 py-1 rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                            showPasteArea
                              ? 'bg-gradient-to-r from-indigo-500 to-fuchsia-600 text-white shadow-md shadow-fuchsia-500/25'
                              : isDarkMode ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <ClipboardList size={11} /> Paste Text/JSON
                        </button>
                      </div>
                    </div>
                    
                    {showPasteArea ? (
                      <div className="animate-in zoom-in-95 duration-300">
                         <div className="p-4 sm:p-5 rounded-[2rem] bg-gradient-to-br from-slate-900/95 via-indigo-950/80 to-[#070914] backdrop-blur-2xl border border-indigo-500/30 shadow-[0_0_35px_rgba(99,102,241,0.25)] relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-48 h-48 bg-fuchsia-500/15 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none" />
                            <div className="absolute bottom-0 left-0 w-48 h-48 bg-cyan-500/15 rounded-full blur-3xl -ml-16 -mb-16 pointer-events-none" />
                            
                            <div className="relative z-10 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-white/10">
                                 <div className="flex items-center gap-2">
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[9px] font-black uppercase tracking-widest">
                                      <Brackets size={10} /> Smart-Detection Editor
                                    </span>
                                    <span className="text-[9px] text-slate-400 font-medium hidden sm:inline">
                                      Paste JSON Quiz or raw notes
                                    </span>
                                 </div>
                                 <div className="flex items-center gap-1.5">
                                   <button
                                     onClick={() => {
                                       setPastedText(JSON.stringify({
                                         title: "Sample General Science Test",
                                         category: "Science",
                                         subCategory: "Physics",
                                         questions: [
                                           {
                                             question: "What is the speed of light in vacuum?",
                                             options: ["3 x 10^8 m/s", "3 x 10^6 m/s", "1.5 x 10^8 m/s", "3 x 10^5 m/s"],
                                             correctAnswer: "3 x 10^8 m/s",
                                             explanation: "The speed of light in vacuum is exactly 299,792,458 m/s (~3 x 10^8 m/s)."
                                           }
                                         ]
                                       }, null, 2));
                                     }}
                                     className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 text-[8.5px] font-bold uppercase transition-all flex items-center gap-1"
                                     title="Insert sample JSON template"
                                   >
                                     <Sparkles size={10} className="text-amber-400" /> Insert Sample
                                   </button>
                                   {pastedText && (
                                     <button 
                                       onClick={() => setPastedText('')} 
                                       className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[8.5px] font-bold uppercase transition-all"
                                     >
                                       Clear
                                     </button>
                                   )}
                                 </div>
                              </div>

                              <div className="relative rounded-2xl overflow-hidden border border-indigo-500/30 focus-within:border-cyan-400/80 transition-colors shadow-inner">
                                <textarea 
                                  value={pastedText}
                                  onChange={(e) => setPastedText(e.target.value)}
                                  placeholder={`Paste JSON quiz array or raw study notes here...\n\nExample:\n{\n  "title": "Chemistry Quiz",\n  "questions": [...]\n}`}
                                  className="w-full h-44 p-4 bg-black/60 text-xs sm:text-sm text-cyan-200 font-mono placeholder:text-slate-500 outline-none resize-none leading-relaxed selection:bg-indigo-600 selection:text-white"
                                />
                                <div className="absolute bottom-2 right-3 text-[9px] font-mono text-slate-500 pointer-events-none">
                                  {pastedText.length} characters
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                <button 
                                  onClick={handlePasteProcess}
                                  disabled={!pastedText.trim()}
                                  className="py-3 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl font-black text-[10px] uppercase tracking-wider shadow-lg shadow-emerald-950/40 active:scale-95 transition-all flex items-center justify-center gap-2 border border-emerald-400/30 disabled:opacity-40 disabled:pointer-events-none"
                                >
                                  <Zap size={14} fill="currentColor" className="text-emerald-200" /> Load & Parse Directly
                                </button>
                                <button 
                                  onClick={handleAuditAndFixPastedJson}
                                  disabled={!pastedText.trim() || isAuditingPastedJson}
                                  className="py-3 px-4 bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 hover:from-indigo-500 hover:to-fuchsia-500 text-white rounded-xl font-black text-[10px] uppercase tracking-wider shadow-lg shadow-purple-950/40 active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none border border-fuchsia-400/30"
                                >
                                  {isAuditingPastedJson ? (
                                    <>
                                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                      AI Verifying Format...
                                    </>
                                  ) : (
                                    <>
                                      <ShieldCheck size={14} className="text-emerald-300" /> AI Auto-Audit & Fix
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                         </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Upgraded Modern File Upload Box */}
                        <div className="p-1 rounded-[2.25rem] bg-gradient-to-br from-cyan-500/20 via-indigo-500/15 to-fuchsia-500/20 backdrop-blur-2xl border border-indigo-500/30 shadow-[0_0_35px_rgba(99,102,241,0.25)]">
                           <FileUpload onFileSelect={handleFileSelect} isLoading={false} />
                        </div>
                        
                        {/* Quick Action Buttons with High-Contrast Colors */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pb-6">
                           <button 
                             onClick={() => setShowPasteArea(true)}
                             className="flex items-center justify-center gap-2 px-3.5 py-3 rounded-2xl font-black text-[10px] uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer bg-gradient-to-r from-cyan-500/15 via-blue-500/15 to-indigo-500/15 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25 border border-cyan-500/40 dark:bg-cyan-950/40"
                           >
                             <ClipboardList size={15} className="text-cyan-600 dark:text-cyan-400 shrink-0" />
                             <span>Direct Text Paste</span>
                           </button>
                           <button 
                             onClick={loadDemoJson}
                             className="flex items-center justify-center gap-2 px-3.5 py-3 rounded-2xl font-black text-[10px] uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer bg-gradient-to-r from-amber-500/15 via-orange-500/15 to-yellow-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 border border-amber-500/40 dark:bg-amber-950/40"
                           >
                             <Zap size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
                             <span>Load Demo Quiz</span>
                           </button>
                           <button 
                             onClick={() => setShowJsonInfo(true)}
                             className="flex items-center justify-center gap-2 px-3.5 py-3 rounded-2xl font-black text-[10px] uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer bg-gradient-to-r from-purple-500/15 via-fuchsia-500/15 to-pink-500/15 text-purple-800 dark:text-fuchsia-300 hover:bg-purple-500/25 border border-purple-500/40 dark:bg-purple-950/40"
                           >
                             <Brackets size={15} className="text-purple-600 dark:text-fuchsia-400 shrink-0" />
                             <span>JSON Format Guide</span>
                           </button>
                           <button 
                             onClick={() => setShowMongoModal(true)}
                             className="flex items-center justify-center gap-2 px-3.5 py-3 rounded-2xl font-black text-[10px] uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer bg-gradient-to-r from-emerald-500/15 via-teal-500/15 to-green-500/15 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/40 dark:bg-emerald-950/40"
                           >
                             <Database size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                             <span>MongoDB Sync</span>
                           </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column (4 cols): Quick AI Forge, Target Stats, Vault Preview */}
                <div className="hidden lg:flex flex-col lg:col-span-4 space-y-5">
                   {/* 1. Quick AI Rapid Forge Widget */}
                   <div className={`p-5 rounded-[2rem] border shadow-xl relative overflow-hidden ${
                     isDarkMode ? 'bg-gradient-to-br from-slate-900/90 via-indigo-950/40 to-slate-900/90 border-indigo-500/30' : 'bg-white border-indigo-100 shadow-indigo-100'
                   }`}>
                      <div className="flex items-center justify-between mb-3">
                         <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/30">
                               <Sparkles size={16} />
                            </div>
                            <div>
                               <h4 className="text-xs font-black uppercase tracking-wider">Quick AI Forge</h4>
                               <p className="text-[10px] text-slate-400">Generate MCQs instantly</p>
                            </div>
                         </div>
                         <button
                           onClick={() => navigateTo('AI_PROMPT')}
                           className="text-[10px] font-black text-blue-500 hover:text-blue-400 uppercase tracking-wider flex items-center gap-0.5"
                         >
                           Open Studio <ArrowRight size={10} />
                         </button>
                      </div>

                      <div className="space-y-3">
                         <textarea
                            value={aiPrompt}
                            onChange={(e) => setAiPrompt(e.target.value)}
                            placeholder="Enter any exam topic (e.g. Modern Indian History, Newton Laws, React Hooks)..."
                            className={`w-full h-24 p-3 rounded-xl border text-xs font-medium resize-none outline-none focus:ring-2 focus:ring-blue-500/30 transition-all ${
                              isDarkMode ? 'bg-slate-950/80 border-slate-800 text-white placeholder-slate-600' : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                            }`}
                         />

                         {/* Language quick toggle */}
                         <div className="flex items-center gap-1.5">
                            {['English', 'Hindi', 'Mixed (Hinglish)'].map(l => (
                               <button
                                 key={l}
                                 onClick={() => { setAiLanguage(l); saveUserSettingsToMongo({ aiLanguage: l }); }}
                                 className={`flex-1 py-1 px-1.5 rounded-lg text-[9px] font-bold border transition-all text-center ${
                                   aiLanguage === l
                                     ? 'bg-blue-500 text-white border-blue-500 shadow-xs'
                                     : isDarkMode ? 'bg-slate-800/80 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-600'
                                 }`}
                               >
                                 {l === 'Mixed (Hinglish)' ? 'Hinglish' : l}
                               </button>
                            ))}
                         </div>

                         {/* Quick prompt tags */}
                         <div className="flex flex-wrap gap-1 pt-0.5">
                            {['SSC CGL GS', 'NCERT Physics', 'Constitution Articles', 'JavaScript Core'].map(t => (
                               <button
                                 key={t}
                                 onClick={() => setAiPrompt(t)}
                                 className={`text-[9px] px-2 py-0.5 rounded-md border transition-all ${
                                   isDarkMode ? 'bg-slate-800/60 hover:bg-slate-700 border-slate-700 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-600'
                                 }`}
                               >
                                 + {t}
                               </button>
                            ))}
                         </div>

                         <button
                            onClick={handleAiQuizGenerate}
                            disabled={!aiPrompt.trim()}
                            className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg shadow-blue-500/20 active:scale-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                         >
                            <Zap size={14} fill="currentColor" className="text-amber-300" />
                            Start AI Practice Quiz / क्विज़ शुरू करें
                         </button>
                      </div>
                   </div>

                   {/* 2. Saved Tough Questions Vault Quick Access */}
                   <div className={`p-5 rounded-[2rem] border shadow-md ${
                     isDarkMode ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200'
                   }`}>
                      <div className="flex items-center justify-between mb-3">
                         <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-md shadow-amber-500/30">
                               <Bookmark size={15} />
                            </div>
                            <div>
                               <h4 className="text-xs font-black uppercase tracking-wider">Saved Vault</h4>
                               <p className="text-[10px] text-slate-400">{bookmarks.length} tricky questions bookmarked</p>
                            </div>
                         </div>
                         <button
                           onClick={() => navigateTo('SAVED')}
                           className="text-[10px] font-black text-amber-500 hover:text-amber-400 uppercase tracking-wider flex items-center gap-0.5"
                         >
                           View <ArrowRight size={10} />
                         </button>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        Practice and master high-yield questions you marked during test sessions for rapid last-minute revision.
                      </p>
                      <button
                        onClick={() => navigateTo('SAVED')}
                        className={`mt-3 w-full py-2 rounded-xl border font-black text-[10px] uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
                          isDarkMode ? 'bg-slate-800/80 hover:bg-slate-700 text-slate-200 border-slate-700' : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                        }`}
                      >
                        <BookmarkCheck size={13} className="text-amber-500" /> Open Revision Vault
                      </button>
                   </div>

                   {/* 3. Storage & Offline Sync Health Card */}
                   <div className={`p-5 rounded-[2rem] border shadow-md ${
                     isDarkMode ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200'
                   }`}>
                      <div className="flex items-center justify-between mb-3">
                         <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/30">
                               <HardDrive size={15} />
                            </div>
                            <div>
                               <h4 className="text-xs font-black uppercase tracking-wider">Device & Sync</h4>
                               <p className="text-[10px] text-slate-400">Offline caching & Cloud</p>
                            </div>
                         </div>
                         <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                      </div>
                      
                      <div className="space-y-2 text-xs">
                         <div className="flex items-center justify-between p-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/50">
                            <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                              <Smartphone size={12} className="text-blue-400" /> Phone Cache
                            </span>
                            <span className="text-[10px] font-black text-emerald-400">
                              {storagePermissionGranted ? 'Offline Active' : 'Cache Ready'}
                            </span>
                         </div>
                         <div className="flex items-center justify-between p-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/50">
                            <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                              <Database size={12} className="text-emerald-400" /> MongoDB Sync
                            </span>
                            <span className={`text-[10px] font-black ${mongoDbStatus?.connected ? 'text-emerald-400' : 'text-amber-400'}`}>
                              {mongoDbStatus?.connected ? 'Live Online' : 'Local Mode'}
                            </span>
                         </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 mt-3">
                         <button
                           onClick={() => setShowPhoneStorageModal(true)}
                           className="py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[9px] uppercase tracking-wider border border-slate-200 dark:border-slate-700 text-center"
                         >
                           Manage Cache
                         </button>
                         {isAdmin && <button
                           onClick={() => setShowMongoModal(true)}
                           className="py-1.5 px-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-bold text-[9px] uppercase tracking-wider border border-emerald-300 dark:border-emerald-700/50 text-center"
                         >
                           Sync Cloud
                         </button>}
                      </div>
                   </div>
                </div>
             </div>

            </div>
          </div>
        )}

        {tab === 'AI_PROMPT' && (
          <div className="animate-in fade-in slide-in-from-bottom-3 space-y-4 sm:space-y-6 w-full max-w-7xl mx-auto pt-1 sm:pt-3 px-3 sm:px-6 lg:px-8 pb-20">
             {/* Studio Header - Minimal & Clean */}
             <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-slate-900 border border-slate-800 text-white p-4 sm:p-5 shadow-xl">
                <div className="relative z-10 flex items-center gap-3">
                   <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-tr from-indigo-600 via-blue-600 to-emerald-500 text-white flex items-center justify-center shadow-md shadow-indigo-500/20 shrink-0">
                      <Sparkles size={20} className="text-amber-300" />
                   </div>
                   <div>
                      <h2 className="text-base sm:text-xl font-black tracking-tight text-white uppercase">AI Quiz Forge</h2>
                      <p className="text-[11px] text-slate-400">Generate custom MCQs instantly with Gemini AI</p>
                   </div>
                </div>
             </div>

             {/* Studio 2-Column Responsive Layout */}
             <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
                {/* Left Column (lg:col-span-7): Generation Controls */}
                <div className="lg:col-span-7 space-y-4 sm:space-y-6">
                   <div className={`p-4 sm:p-6 rounded-2xl sm:rounded-3xl border shadow-sm transition-colors ${isDarkMode ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200/90'}`}>
                      <div className="space-y-4 sm:space-y-5">
                         {/* Language Selection */}
                         <div className="space-y-2">
                            <div className="flex items-center justify-between">
                               <label className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                                 <Globe size={15} className="text-indigo-500" /> Language / भाषा
                               </label>
                               <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800">
                                 Recommended: Bilingual
                               </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                               {[
                                 { id: 'Bilingual (Hindi + English)', label: 'Bilingual', sub: 'हिंदी + English', icon: '🌐' },
                                 { id: 'Hindi', label: 'Hindi Only', sub: 'केवल हिंदी', icon: '🇮🇳' },
                                 { id: 'English', label: 'English Only', sub: 'Pure English', icon: '🇬🇧' },
                                 { id: 'Mixed (Hinglish)', label: 'Hinglish', sub: 'Mixed Explanations', icon: '🗣️' }
                               ].map(lang => (
                                  <button
                                     key={lang.id}
                                     type="button"
                                     onClick={() => { setAiLanguage(lang.id); saveUserSettingsToMongo({ aiLanguage: lang.id }); }}
                                     className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all border flex flex-col justify-between ${
                                       aiLanguage === lang.id 
                                         ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-100 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs' 
                                         : isDarkMode 
                                           ? 'bg-slate-950/40 text-slate-400 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40' 
                                           : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-100/70'
                                     }`}
                                  >
                                     <div className="flex items-center justify-between">
                                       <span className="text-sm">{lang.icon}</span>
                                       {aiLanguage === lang.id && (
                                         <span className="w-2 h-2 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                                       )}
                                     </div>
                                     <div className="mt-1">
                                       <div className="text-xs font-bold leading-tight">{lang.label}</div>
                                       <div className="text-[10px] text-slate-400 dark:text-slate-400 leading-tight mt-0.5">{lang.sub}</div>
                                     </div>
                                  </button>
                               ))}
                            </div>
                         </div>

                         {/* Difficulty Level */}
                         <div className="space-y-2">
                            <label className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                              <ShieldCheck size={15} className="text-emerald-500" /> Difficulty Level / स्तर
                            </label>
                            <div className="grid grid-cols-3 gap-2">
                               {[
                                 { id: 'easy', label: 'Easy', desc: 'Direct recall' },
                                 { id: 'medium', label: 'Medium', desc: 'Standard exam' },
                                 { id: 'hard', label: 'Hard', desc: 'Analytical & tricky' }
                               ].map(diff => (
                                  <button
                                     key={diff.id}
                                     type="button"
                                     onClick={() => { setQuizDifficulty(diff.id as any); saveUserSettingsToMongo({ quizDifficulty: diff.id }); }}
                                     className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all border ${
                                       quizDifficulty === diff.id 
                                         ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs' 
                                         : isDarkMode 
                                           ? 'bg-slate-950/40 text-slate-400 border-slate-800 hover:border-slate-700' 
                                           : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-300'
                                     }`}
                                  >
                                     <div className="text-xs font-black uppercase tracking-wider mb-0.5">{diff.label}</div>
                                     <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">{diff.desc}</div>
                                  </button>
                               ))}
                            </div>
                         </div>

                         {/* Fast Start Streaming Mode Badge (3 Initial Qs + Auto Background Backup) */}
                         <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                           isDarkMode ? 'bg-indigo-950/40 border-indigo-800/40 text-indigo-300' : 'bg-indigo-50/90 border-indigo-200 text-indigo-900'
                         }`}>
                            <div className="flex items-center gap-2.5">
                               <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                                  <Zap size={16} className="text-amber-500 fill-amber-500" />
                               </div>
                               <div>
                                  <div className="text-xs font-black">Fast Start: 3 Initial Questions</div>
                                  <div className="text-[10px] text-slate-400 dark:text-slate-400">Continuous backup questions generate automatically in background</div>
                               </div>
                            </div>
                            <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 shrink-0 border border-indigo-500/30">
                               Auto Stream
                            </span>
                         </div>

                         {/* Topic Input Textarea */}
                         <div className="space-y-2">
                            <div className="flex items-center justify-between">
                               <label className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                                  <Sparkles size={15} className="text-indigo-500" /> Topic or Study Prompt
                               </label>
                               {aiPrompt && (
                                 <button 
                                   type="button"
                                   onClick={() => setAiPrompt('')}
                                   className="text-[10px] font-bold text-slate-400 hover:text-rose-500 uppercase transition-colors"
                                 >
                                   Clear
                                 </button>
                               )}
                            </div>
                            <div className="relative">
                               {aiImageBase64 && (
                                  <div className="absolute top-2 right-2 flex items-center gap-2 bg-white/90 dark:bg-slate-900/90 p-1.5 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 z-10 backdrop-blur-md">
                                     <img src={`data:${aiImageMimeType};base64,${aiImageBase64}`} alt="Uploaded context" className="h-10 w-10 object-cover rounded shadow-sm border border-slate-200/50" />
                                     <button onClick={() => { setAiImageBase64(''); setAiImageMimeType(''); }} className="p-1 hover:bg-rose-100 hover:text-rose-600 rounded-md transition-colors"><X size={14}/></button>
                                  </div>
                               )}
                               <textarea 
                                  value={aiPrompt} 
                                  onChange={(e) => setAiPrompt(e.target.value)} 
                                  placeholder="e.g. SSC CGL 2024 Ancient History Gupta Empire, Class 10 Physics Electricity... Or upload an image!" 
                                  className={`w-full h-28 sm:h-32 p-3 sm:p-4 border rounded-xl sm:rounded-2xl focus:ring-4 focus:ring-indigo-500/20 outline-none text-xs sm:text-sm font-medium transition-all resize-none pb-10 ${
                                    isDarkMode 
                                      ? 'bg-slate-950 border-slate-800 text-white focus:border-indigo-500 placeholder-slate-600' 
                                      : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-indigo-500 placeholder-slate-400'
                                  }`} 
                               />
                               <div className="absolute bottom-2.5 left-3 flex items-center">
                                  <label className="cursor-pointer group flex items-center justify-center p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-900/30 transition-all border border-transparent hover:border-indigo-200 dark:hover:border-indigo-500/30">
                                     <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                           const reader = new FileReader();
                                           reader.onload = (ev) => {
                                              const b64 = (ev.target?.result as string).split(',')[1];
                                              setAiImageBase64(b64);
                                              setAiImageMimeType(file.type);
                                           };
                                           reader.readAsDataURL(file);
                                        }
                                     }} />
                                     <Sparkles size={14} className="text-slate-400 group-hover:text-indigo-500 transition-colors" />
                                     <span className="ml-1 text-[10px] font-bold text-slate-500 group-hover:text-indigo-600">Attach Image</span>
                                  </label>
                               </div>
                               <div className="absolute bottom-2.5 right-3 text-[10px] font-mono text-slate-400 pointer-events-none">
                                 {aiPrompt.length} chars
                               </div>
                            </div>

                            {/* Smart Hindi Prompt Detection Toast */}
                            {(/[\u0900-\u097F]/.test(aiPrompt) || /in hindi|हिंदी में|हिन्दी में/i.test(aiPrompt)) && (
                              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center gap-2 text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                                <span className="text-sm">🇮🇳</span>
                                <span>
                                  <strong>हिंदी प्रॉम्प्ट डिटेक्ट हुआ:</strong> क्विज द्विभाषी (हिंदी व अंग्रेजी) में निर्मित होगा ताकि आप दोनों भाषाओं में प्रश्न व समाधान देख सकें।
                                </span>
                              </div>
                            )}

                            {/* Quick Topic Suggestion Chips */}
                            <div className="space-y-1.5 pt-1">
                               <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                 Quick Suggestions (Click to Fill):
                               </div>
                               <div className="flex flex-wrap gap-1.5">
                                 {[
                                   { label: 'SSC CGL: Modern Freedom Struggle', lang: 'Bilingual (Hindi + English)' },
                                   { label: 'Indian Polity: Fundamental Rights Articles', lang: 'Bilingual (Hindi + English)' },
                                   { label: 'Railway NTPC: Human Biology & Diseases', lang: 'Hindi' },
                                   { label: 'Physics: Newton Laws & Gravity Numerical', lang: 'Bilingual (Hindi + English)' },
                                   { label: 'Banking: RBI Monetary Policy & Repo Rate', lang: 'English' },
                                   { label: 'Geography: Indian Rivers & Dams', lang: 'Bilingual (Hindi + English)' }
                                 ].map(topic => (
                                   <button
                                     key={topic.label}
                                     type="button"
                                     onClick={() => {
                                       setAiPrompt(topic.label);
                                       if (topic.lang) setAiLanguage(topic.lang);
                                     }}
                                     className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all border ${
                                       isDarkMode 
                                         ? 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-slate-700' 
                                         : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                                     }`}
                                   >
                                     + {topic.label}
                                   </button>
                                 ))}
                               </div>
                            </div>
                         </div>

                         {/* Launch Forge Session Button */}
                         <button 
                            type="button"
                            onClick={handleAiQuizGenerate} 
                            disabled={!aiPrompt.trim()} 
                            className="w-full py-3.5 sm:py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 text-white rounded-xl sm:rounded-2xl font-black text-xs sm:text-sm uppercase tracking-wider shadow-lg shadow-indigo-500/20 active:scale-98 transition-all disabled:opacity-50 disabled:shadow-none flex items-center justify-center gap-2 cursor-pointer"
                         >
                            <Zap size={16} fill="currentColor" className={aiPrompt.trim() ? "text-amber-300" : ""} />
                            <span>Start AI Quiz / क्विज़ शुरू करें</span>
                         </button>
                      </div>
                   </div>
                </div>

                {/* Right Column (lg:col-span-5): Exam Presets & AI Assistant */}
                <div className="lg:col-span-5 space-y-6">
                   {/* Preset Exam Templates */}
                   <div className={`p-5 sm:p-6 rounded-2xl border shadow-sm ${isDarkMode ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'}`}>
                      <div className="flex items-center gap-2 mb-4">
                         <div className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold">
                            📚
                         </div>
                         <div>
                            <h3 className="text-sm font-black uppercase tracking-tight">Popular Exam Packs</h3>
                            <p className="text-[10px] text-slate-400">1-click to auto-fill syllabus & difficulty</p>
                         </div>
                      </div>

                      <div className="space-y-2.5">
                         {[
                           {
                             icon: '🏛️',
                             title: 'SSC CGL & CHSL',
                             desc: 'General Intelligence, Reasoning & Quant',
                             prompt: 'SSC CGL Previous Year Exam Questions: Mixed Reasoning, General Awareness, and Quantitative Aptitude with full Hindi-English explanations',
                             lang: 'Mixed (Hinglish)',
                             diff: 'medium',
                             count: 15
                            },
                           {
                             icon: '🚆',
                             title: 'Railway NTPC & Group D',
                             desc: 'General Science, Physics, Chemistry & Biology',
                             prompt: 'Railway RRB NTPC General Science: Physics formulas, Chemistry reactions, and Human Biology NCERT level questions',
                             lang: 'Hindi',
                             diff: 'medium',
                             count: 10
                           },
                           {
                             icon: '🏦',
                             title: 'Banking & IBPS PO',
                             desc: 'Banking Awareness, Financial Terms & Economy',
                             prompt: 'Banking Exam PO & Clerk: Monetary Policy, RBI guidelines, Inflation, Financial Awareness and Economic terms',
                             lang: 'English',
                             diff: 'hard',
                             count: 10
                           },
                           {
                             icon: '💻',
                             title: 'CS & Web Engineering',
                             desc: 'Data Structures, JavaScript & Database SQL',
                             prompt: 'Computer Science Core: Data Structures (Arrays, Trees, Graphs), SQL queries, and JavaScript Event Loop interview MCQs',
                             lang: 'English',
                             diff: 'medium',
                             count: 10
                           }
                         ].map((preset, pIdx) => (
                           <div
                             key={pIdx}
                             onClick={() => {
                               setAiPrompt(preset.prompt);
                               setAiLanguage(preset.lang as any);
                               setQuizDifficulty(preset.diff as any);
                               setAiQuestionCount(preset.count);
                             }}
                             className={`p-3 rounded-xl border transition-all cursor-pointer group hover:scale-[1.01] ${
                               isDarkMode
                                 ? 'bg-slate-950/60 border-slate-800 hover:border-indigo-500/50 hover:bg-slate-800/40'
                                 : 'bg-slate-50 border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40'
                             }`}
                           >
                             <div className="flex items-center justify-between gap-2">
                               <div className="flex items-center gap-2.5">
                                 <span className="text-xl group-hover:scale-110 transition-transform">{preset.icon}</span>
                                 <div>
                                   <div className="text-xs font-black group-hover:text-blue-500 transition-colors">{preset.title}</div>
                                   <div className="text-[10px] text-slate-400">{preset.desc}</div>
                                 </div>
                               </div>
                               <span className="px-2 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider bg-blue-500/10 text-blue-500 border border-blue-500/20 shrink-0">
                                 Load
                               </span>
                             </div>
                           </div>
                         ))}
                      </div>
                   </div>

                   {/* Pro Prompting Tips */}
                   <div className={`p-5 rounded-[2rem] border ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-blue-50/50 border-blue-200'}`}>
                      <h4 className="text-xs font-black uppercase tracking-wider text-blue-500 mb-2 flex items-center gap-1.5">
                        <Sparkles size={14} /> AI Forge Pro Tips
                      </h4>
                      <ul className="text-[11px] text-slate-500 dark:text-slate-400 space-y-1.5 leading-relaxed list-disc list-inside">
                        <li>Mention the exact exam name (e.g. <em>"UPSC Prelims 2024"</em>) for standard PYP patterns.</li>
                        <li>Request step-by-step mathematical solutions by including <em>"with numerical formulas"</em>.</li>
                        <li>Select <strong>Mixed (Hinglish)</strong> for natural bilingual question-and-explanation formats.</li>
                      </ul>
                   </div>

                   {/* Document Dropzone Shortcut */}
                   <div className={`p-4 rounded-[2rem] border border-dashed text-center ${isDarkMode ? 'border-slate-800 bg-slate-950/40' : 'border-slate-300 bg-slate-50'}`}>
                      <FileType size={22} className="mx-auto text-cyan-500 mb-1.5" />
                      <div className="text-xs font-black">Have a PDF or Textbook Chapter?</div>
                      <p className="text-[10px] text-slate-400 mb-3">Upload your PDF or notes directly to extract MCQs automatically.</p>
                      <button
                        onClick={() => {
                          navigateTo('HOME');
                          setTimeout(() => {
                            const el = document.getElementById('qf_upload_section');
                            if (el) el.scrollIntoView({ behavior: 'smooth' });
                          }, 150);
                        }}
                        className="px-4 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-[10px] uppercase tracking-wider transition-all shadow-sm"
                      >
                        Go to PDF Scanner
                      </button>
                   </div>
                </div>
             </div>
          </div>
        )}

            {tab === 'LIBRARY' && (
               <div 
                 className="pt-0"
                 onClick={(e) => {
                   if (isBulkSelectMode && e.target === e.currentTarget) {
                     setIsBulkSelectMode(false);
                     setSelectedQuizIds([]);
                   }
                 }}
               >
                  {selectedCategoryFilter === 'ALL' && (
                     <>
                        <div className="flex flex-col gap-2.5 mb-3">
                    {/* Header Bar with Multi-select Toggle and New Folder */}
                    <div className="flex items-center justify-between gap-2 flex-nowrap overflow-x-auto pb-1 sm:pb-0">
                      <div className="min-w-0">
                        <h2 className="text-[11px] sm:text-sm font-black uppercase tracking-tight flex items-center gap-1.5 flex-nowrap whitespace-nowrap">
                          <span className="p-1 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-sm shrink-0">
                            <LayoutGrid size={13} />
                          </span>
                          <span className="truncate">Practice Vault & Library</span>
                          <span className="text-[9px] text-slate-400 font-bold tracking-normal normal-case ml-1 truncate">
                            ({library.length} Tests Saved &bull; {storagePermissionGranted ? 'Phone Storage Active' : 'Offline Ready'})
                          </span>
                        </h2>
                      </div>

                      {isBulkSelectMode && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => {
                              setIsBulkSelectMode(false);
                              setSelectedQuizIds([]);
                            }}
                            className="px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-xs"
                          >
                            Done ({selectedQuizIds.length})
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Bulk Selection Action Toolbar */}
                    {isBulkSelectMode && (
                      <div className="p-2.5 rounded-2xl bg-gradient-to-r from-emerald-950/80 via-teal-950/80 to-slate-900 border border-emerald-500/40 shadow-lg animate-in fade-in slide-in-from-top-2 flex flex-wrap items-center justify-between gap-2 text-white">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-lg bg-emerald-500 text-white font-black text-xs flex items-center justify-center shadow-xs">
                            {selectedQuizIds.length}
                          </span>
                          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-200">
                            {selectedQuizIds.length === 1 ? '1 Quiz Selected' : `${selectedQuizIds.length} Quizzes Selected`}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            onClick={() => {
                              const allIds = library.map(q => q.id);
                              handleSelectAllQuizzes(allIds);
                            }}
                            className="px-2.5 py-1 rounded-lg text-[8.5px] font-black uppercase tracking-wider bg-white/10 hover:bg-white/20 transition-all border border-white/10"
                          >
                            {selectedQuizIds.length === library.length ? 'Deselect All' : 'Select All'}
                          </button>

                          <button
                            onClick={() => {
                              if (selectedQuizIds.length === 0) {
                                setSuccessMessage("Please select at least 1 quiz to move.");
                                setTimeout(() => setSuccessMessage(null), 2500);
                                return;
                              }
                              setShowBulkMoveModal(true);
                            }}
                            disabled={selectedQuizIds.length === 0}
                            className="px-3 py-1 rounded-lg text-[8.5px] font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition-all shadow-sm flex items-center gap-1"
                          >
                            <FolderPlus size={10} /> Move to Folder
                          </button>

                          {confirmBulkDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmBulkDelete(false);
                                  handleBulkDeleteQuizzes();
                                }}
                                className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider bg-red-600 hover:bg-red-500 text-white transition-all flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 size={10} /> Confirm ({selectedQuizIds.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmBulkDelete(false)}
                                className="px-2 py-1 rounded-lg text-[9px] font-bold bg-slate-700 hover:bg-slate-600 text-white cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (selectedQuizIds.length === 0) return;
                                setConfirmBulkDelete(true);
                              }}
                              disabled={selectedQuizIds.length === 0}
                              className="px-2.5 py-1 rounded-lg text-[8.5px] font-black uppercase tracking-wider bg-red-600/80 hover:bg-red-600 disabled:opacity-40 text-white transition-all flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 size={10} /> Delete
                            </button>
                          )}

                          <button
                            onClick={() => {
                              setIsBulkSelectMode(false);
                              setSelectedQuizIds([]);
                            }}
                            className="px-2 py-1 rounded-lg text-[8.5px] font-black uppercase tracking-wider bg-slate-800 text-slate-300 hover:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Dynamic Real-time Test Search Bar */}
                    <div className="relative w-full">
                      <input
                        type="text"
                        value={librarySearchQuery}
                        onChange={(e) => setLibrarySearchQuery(e.target.value)}
                        placeholder="Search tests by name..."
                        className={`w-full pl-10 pr-8 py-2 rounded-xl text-xs font-bold outline-none border backdrop-blur-md shadow-xs transition-all ${
                          isDarkMode 
                            ? 'bg-slate-900 border-slate-800 text-white placeholder-slate-500 focus:border-blue-500/80 focus:ring-1 focus:ring-blue-500/20' 
                            : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/10'
                        }`}
                      />
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none">
                        <Search size={13} />
                      </div>
                      {librarySearchQuery && (
                        <button
                          onClick={() => setLibrarySearchQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                        >
                          <X size={10} />
                        </button>
                      )}
                    </div>

                    {/* Main Category Filter Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto w-full pb-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                      <button 
                        onClick={() => { setSelectedCategoryFilter('ALL'); setSelectedSubCategoryFilter('ALL'); }} 
                        className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap ${selectedCategoryFilter === 'ALL' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs border-transparent' : isDarkMode ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                      >
                        📂 All Folders
                      </button>
                      {categories.filter(c => !c.parentId).map(c => {
                        return (
                          <button 
                            key={c.id} 
                            onClick={() => { setSelectedCategoryFilter(c.id); setSelectedSubCategoryFilter('ALL'); }} 
                            className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap flex items-center gap-1.5 ${selectedCategoryFilter === c.id ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs border-transparent' : isDarkMode ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                          >
                            <span>{c.icon || '📁'}</span>
                            <span>{c.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* FOLDERS SECTION: Show beautifully when All Categories is selected */}
                  {selectedCategoryFilter === 'ALL' && !librarySearchQuery.trim() && (
                    <div className="mb-4 animate-in fade-in duration-200">
                      {categories.filter(c => !c.parentId).length === 0 ? (
                        <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                          isDarkMode ? 'bg-slate-900/70 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'
                        }`}>
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center text-xl shrink-0">
                              📁
                            </div>
                            <div>
                              <h4 className="text-xs font-black uppercase tracking-tight">No Folders Created Yet</h4>
                              <p className="text-[10px] text-slate-400 font-medium">Create folders (e.g. Science, Maths, Jtet, Revision) to organize your practice tests.</p>
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              setNewFolderParentId('');
                              setShowCreateFolderModal(true);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 shadow-sm transition-all active:scale-95 cursor-pointer"
                          >
                            <FolderPlus size={13} /> + Create Folder
                          </button>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                              <Folder size={12} className="text-blue-500" />
                              My Folders ({categories.filter(c => !c.parentId).length})
                            </h4>
                            <button
                              onClick={() => {
                                setNewFolderParentId('');
                                setShowCreateFolderModal(true);
                              }}
                              className="text-[9.5px] font-extrabold text-emerald-600 dark:text-emerald-400 hover:underline uppercase tracking-wider flex items-center gap-1"
                            >
                              <Plus size={11} /> New Folder
                            </button>
                          </div>

                          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3">
                            {/* Render all custom folders */}
                            {categories.filter(c => !c.parentId).map((c, idx) => {
                              const folderQuizzes = library.filter(q => q.categoryId === c.id);
                              const subCats = categories.filter(sub => sub.parentId === c.id);
                              const folderThemes = [
                                { 
                                  border: isDarkMode ? 'border-violet-500/40 hover:border-violet-400/80 bg-violet-950/20 hover:bg-violet-900/30' : 'border-violet-200/90 hover:border-violet-400 bg-gradient-to-br from-violet-50/70 via-white/80 to-purple-50/50', 
                                  badgeBg: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/20',
                                  iconGlow: 'bg-violet-500/10 text-violet-500'
                                },
                                { 
                                  border: isDarkMode ? 'border-blue-500/40 hover:border-blue-400/80 bg-blue-950/20 hover:bg-blue-900/30' : 'border-blue-200/90 hover:border-blue-400 bg-gradient-to-br from-blue-50/70 via-white/80 to-sky-50/50', 
                                  badgeBg: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20',
                                  iconGlow: 'bg-blue-500/10 text-blue-500'
                                },
                                { 
                                  border: isDarkMode ? 'border-emerald-500/40 hover:border-emerald-400/80 bg-emerald-950/20 hover:bg-emerald-900/30' : 'border-emerald-200/90 hover:border-emerald-400 bg-gradient-to-br from-emerald-50/70 via-white/80 to-teal-50/50', 
                                  badgeBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
                                  iconGlow: 'bg-emerald-500/10 text-emerald-500'
                                },
                                { 
                                  border: isDarkMode ? 'border-amber-500/40 hover:border-amber-400/80 bg-amber-950/20 hover:bg-amber-900/30' : 'border-amber-200/90 hover:border-amber-400 bg-gradient-to-br from-amber-50/70 via-white/80 to-orange-50/50', 
                                  badgeBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20',
                                  iconGlow: 'bg-amber-500/10 text-amber-500'
                                },
                                { 
                                  border: isDarkMode ? 'border-rose-500/40 hover:border-rose-400/80 bg-rose-950/20 hover:bg-rose-900/30' : 'border-rose-200/90 hover:border-rose-400 bg-gradient-to-br from-rose-50/70 via-white/80 to-pink-50/50', 
                                  badgeBg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20',
                                  iconGlow: 'bg-rose-500/10 text-rose-500'
                                }
                              ];
                              const theme = folderThemes[idx % folderThemes.length];

                              return (
                                <div
                                  key={c.id}
                                  onClick={() => {
                                    setSelectedCategoryFilter(c.id);
                                    setSelectedSubCategoryFilter('ALL');
                                  }}
                                  className={`p-3.5 sm:p-4 rounded-2xl border flex flex-col justify-between cursor-pointer group active:scale-[0.98] transition-all min-h-[108px] relative shadow-sm overflow-visible backdrop-blur-sm ${
                                    activeFolderMenuId === c.id ? 'z-50' : 'z-10'
                                  } ${
                                    isDarkMode
                                      ? `${theme.border} text-white`
                                      : `${theme.border} text-slate-900 shadow-3xs`
                                  }`}
                                >
                                  {/* Safely Clipped Background Watermark Icon - Never overflows the box */}
                                  <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
                                    <div className="absolute -right-2 -bottom-2 text-5xl sm:text-6xl opacity-10 dark:opacity-15 select-none group-hover:scale-110 transition-transform">
                                      {c.icon || '📁'}
                                    </div>
                                  </div>

                                  <div className="flex items-start justify-between w-full relative z-10">
                                    {/* Icon Container with internal overflow-hidden to prevent icon overflow */}
                                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/70 dark:bg-slate-800/80 backdrop-blur-md border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-center text-xl sm:text-2xl shrink-0 shadow-inner group-hover:scale-105 transition-transform overflow-hidden select-none">
                                      <span className="leading-none">{c.icon || '📁'}</span>
                                    </div>

                                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                                      {isAdmin && (
                                        <button
                                          onClick={() => setActiveFolderMenuId(activeFolderMenuId === c.id ? null : c.id)}
                                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/80 transition-colors"
                                          title="Folder Options"
                                        >
                                          <MoreVertical size={14} />
                                        </button>
                                      )}
                                      {activeFolderMenuId === c.id && (
                                        <div className="absolute right-0 top-full mt-1 w-40 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-[1000] animate-in fade-in zoom-in-95 duration-150">
                                          <button
                                            onClick={() => {
                                              setActiveFolderMenuId(null);
                                              setSelectedCategoryFilter(c.id);
                                              setSelectedSubCategoryFilter('ALL');
                                            }}
                                            className="w-full text-left px-3.5 py-1.5 text-[11px] font-bold text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 flex items-center gap-2"
                                          >
                                            <Folder size={13} /> Open Folder
                                          </button>
                                          <button
                                            onClick={() => {
                                              setActiveFolderMenuId(null);
                                              setNewFolderParentId(c.id);
                                              setShowCreateFolderModal(true);
                                            }}
                                            className="w-full text-left px-3.5 py-1.5 text-[11px] font-bold text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 flex items-center gap-2"
                                          >
                                            <Plus size={13} /> Add Subfolder
                                          </button>
                                          <button
                                            onClick={() => {
                                              setActiveFolderMenuId(null);
                                              setFolderToEdit(c);
                                              setEditFolderName(c.name);
                                              setEditFolderIcon(c.icon || '📁');
                                            }}
                                            className="w-full text-left px-3.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                                          >
                                            <Edit2 size={13} /> Rename
                                          </button>
                                          <div className="h-px bg-slate-100 dark:bg-slate-800 my-1" />
                                          <button
                                            onClick={() => {
                                              setActiveFolderMenuId(null);
                                              setFolderToDelete(c);
                                            }}
                                            className="w-full text-left px-3.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2"
                                          >
                                            <Trash2 size={13} /> Delete
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Folder Name & Info */}
                                  <div className="mt-3 min-w-0 relative z-10">
                                    <h5 className="text-[13px] sm:text-[14px] font-black tracking-tight leading-snug truncate group-hover:text-blue-500 transition-colors">
                                      {c.name}
                                    </h5>
                                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                      {subCats.length > 0 ? (
                                        <span className={`text-[8.5px] sm:text-[9px] font-black px-2 py-0.5 rounded-lg ${theme.badgeBg} flex items-center gap-1`}>
                                          <Folder size={10} /> {subCats.length} {subCats.length === 1 ? 'Subfolder' : 'Subfolders'}
                                        </span>
                                      ) : (
                                        <span className={`text-[8.5px] sm:text-[9px] font-black px-2 py-0.5 rounded-lg ${theme.badgeBg} flex items-center gap-1`}>
                                          <Folder size={10} /> Folder
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* In folder view, only show search results if user actively searches */}
                  {librarySearchQuery.trim() !== '' && (
                    <>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                          Search Results
                        </h4>
                        <span className="text-[9px] font-bold text-slate-400">
                          Use ↑↓ or rank badge to reorder
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-2.5">
                    {library
                      .filter(q => {
                        const matchesMainCat = selectedCategoryFilter === 'ALL' || q.categoryId === selectedCategoryFilter;
                        const matchesSubCat = selectedSubCategoryFilter === 'ALL' || q.subCategoryId === selectedSubCategoryFilter;
                        const matchesSearch = !librarySearchQuery.trim() || q.title.toLowerCase().includes(librarySearchQuery.toLowerCase());
                        
                        // If we are at root level (ALL), we only show quizzes if there is a search query, OR if the quiz is paused!
                        if (selectedCategoryFilter === 'ALL') {
                          if (librarySearchQuery.trim() !== '') {
                            return matchesSearch;
                          }
                          // Only show if paused
                          return hasPausedSession(q.id, q.title);
                        }
                        
                        return matchesMainCat && matchesSubCat && matchesSearch;
                      })
                      .map((q) => {
                        const catObj = categories.find(c => c.id === q.categoryId);
                        const subCatObj = categories.find(c => c.id === q.subCategoryId);
                        const fullLibraryIndex = library.findIndex(item => item.id === q.id);
                        const isSelected = selectedQuizIds.includes(q.id);
                        
                        // Pick theme based on category index for colorful library boxes
                        const rootCats = categories.filter(c => !c.parentId);
                        const catIndex = rootCats.findIndex(c => c.id === q.categoryId);
                        const tIndex = catIndex >= 0 ? catIndex : 0;
                        const libThemes = [
                          {
                            bg: isDarkMode ? 'bg-indigo-950/30 shadow-indigo-900/20 hover:bg-indigo-900/40' : 'bg-indigo-50 shadow-indigo-200/50 hover:bg-indigo-100/80',
                            border: isDarkMode ? 'border-indigo-800/50 hover:border-indigo-700' : 'border-indigo-200 hover:border-indigo-300',
                          },
                          {
                            bg: isDarkMode ? 'bg-emerald-950/30 shadow-emerald-900/20 hover:bg-emerald-900/40' : 'bg-emerald-50 shadow-emerald-200/50 hover:bg-emerald-100/80',
                            border: isDarkMode ? 'border-emerald-800/50 hover:border-emerald-700' : 'border-emerald-200 hover:border-emerald-300',
                          },
                          {
                            bg: isDarkMode ? 'bg-rose-950/30 shadow-rose-900/20 hover:bg-rose-900/40' : 'bg-rose-50 shadow-rose-200/50 hover:bg-rose-100/80',
                            border: isDarkMode ? 'border-rose-800/50 hover:border-rose-700' : 'border-rose-200 hover:border-rose-300',
                          },
                          {
                            bg: isDarkMode ? 'bg-amber-950/30 shadow-amber-900/20 hover:bg-amber-900/40' : 'bg-amber-50 shadow-amber-200/50 hover:bg-amber-100/80',
                            border: isDarkMode ? 'border-amber-800/50 hover:border-amber-700' : 'border-amber-200 hover:border-amber-300',
                          },
                          {
                            bg: isDarkMode ? 'bg-violet-950/30 shadow-violet-900/20 hover:bg-violet-900/40' : 'bg-violet-50 shadow-violet-200/50 hover:bg-violet-100/80',
                            border: isDarkMode ? 'border-violet-800/50 hover:border-violet-700' : 'border-violet-200 hover:border-violet-300',
                          }
                        ];
                        const lTheme = libThemes[tIndex % libThemes.length];

                        return (
                          <div 
                            key={q.id} 
                            onClick={(e) => {
                              if (isBulkSelectMode) {
                                toggleSelectQuiz(q.id, e);
                              }
                            }}
                            onTouchStart={() => handleQuizTouchStart(q.id)}
                            onTouchEnd={() => handleQuizTouchEnd(q.id)}
                            onTouchCancel={() => handleQuizTouchEnd(q.id)}
                            onMouseDown={() => handleQuizTouchStart(q.id)}
                            onMouseUp={() => handleQuizTouchEnd(q.id)}
                            onMouseLeave={() => handleQuizTouchEnd(q.id)}
                            className={`group p-2 rounded-xl border shadow-xs hover:shadow-sm hover:scale-[1.005] transition-all flex items-center gap-2 ${
                              isSelected
                                ? isDarkMode
                                  ? 'bg-emerald-950/60 border-emerald-500/60 ring-2 ring-emerald-500/30'
                                  : 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-400/30'
                                : `${lTheme.bg} ${lTheme.border}`
                            } ${isBulkSelectMode ? 'cursor-pointer' : ''}`}
                          >
                            {/* Checkbox when in Multi-Select Mode */}
                            {isBulkSelectMode && (
                              <button
                                onClick={(e) => toggleSelectQuiz(q.id, e)}
                                className={`w-5 h-5 shrink-0 rounded-md flex items-center justify-center transition-all ${
                                  isSelected
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : isDarkMode
                                      ? 'border border-slate-700 bg-slate-900/80 text-transparent'
                                      : 'border border-slate-300 bg-white text-transparent'
                                }`}
                              >
                                <Check size={13} strokeWidth={3} />
                              </button>
                            )}

                            

                            <TopicImage 
                              title={q.title} 
                              categoryName={catObj?.name}
                              subCategoryName={subCatObj?.name}
                              customUrl={q.thumbnailUrl || catObj?.thumbnailUrl}
                              className="w-10 h-10 rounded-xl shrink-0"
                            />
                            
                            <div className="flex-1 min-w-0">
                               {editingQuizId === q.id ? (
                                 <div className="flex items-center gap-1 my-0.5" onClick={e => e.stopPropagation()}>
                                   <input 
                                     type="text" 
                                     value={editingTitleText} 
                                     onChange={e => setEditingTitleText(e.target.value)} 
                                     className={`w-full px-2 py-0.5 text-[10px] font-bold border rounded outline-none focus:ring-1 focus:ring-blue-500 ${isDarkMode ? 'bg-slate-800 text-white border-slate-700' : 'bg-slate-50 text-slate-900 border-slate-200'}`}
                                   />
                                   <button onClick={(e) => saveRenameQuiz(q.id, e)} className="px-2 py-0.5 bg-blue-600 text-white rounded text-[8px] font-black uppercase tracking-wider shrink-0">Save</button>
                                 </div>
                               ) : (
                                 <div>
                                   <h4 className={`font-black text-[11px] sm:text-[12px] leading-tight ${isDarkMode ? 'text-slate-100' : 'text-slate-800'} group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate`} title={q.title}>{q.title}</h4>
                                   <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                      <span className="text-[7px] font-black text-slate-400 uppercase tracking-wider">{q.questions.length} Qs</span>
                                      {catObj && (
                                        <span className={`text-[6.5px] font-bold px-1 py-0.2 rounded border ${isDarkMode ? 'bg-blue-950/60 text-blue-300 border-blue-900/50' : 'bg-blue-50 text-blue-600 border-blue-100'}`}>
                                          {catObj.name}
                                        </span>
                                      )}
                                      {subCatObj && (
                                        <span className={`text-[6.5px] font-bold px-1 py-0.2 rounded border ${isDarkMode ? 'bg-emerald-950/60 text-emerald-300 border-emerald-900/50' : 'bg-emerald-50 text-emerald-600 border-emerald-100'}`}>
                                          {subCatObj.name}
                                        </span>
                                      )}
                                   </div>
                                 </div>
                               )}
                            </div>

                             <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                               <button
                                 onClick={(e) => {
                                   e.stopPropagation();
                                   setFlashcardDeck(q.questions);
                                   setFlashcardTitle(q.title);
                                   setFlashcardSubtitle(`${q.questions.length} Flashcards`);
                                   setShowFlashcardModal(true);
                                 }}
                                 className="px-2 py-1 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/50 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800 rounded-xl font-black text-[9px] uppercase tracking-wider transition-all shadow-xs active:scale-95 flex items-center gap-1"
                                 title="Revise quiz as interactive flashcards"
                               >
                                 <Layers size={10} /> CARDS
                               </button>
                               <button 
                                 onClick={() => handleInitiateQuiz(q)}
                                 className="px-3 py-1 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl font-black text-[9px] uppercase tracking-widest hover:from-emerald-400 hover:to-teal-400 transition-all shadow-md shadow-emerald-500/30 active:scale-95 flex items-center gap-1">
                                 <Play size={10} fill="currentColor" /> START
                               </button>
                               {isAdmin && (
                                 <div className="relative">
                                   <button 
                                     onClick={(e) => { e.stopPropagation(); setActiveMenuQuizId(activeMenuQuizId === q.id ? null : q.id); }}
                                     className="p-1 text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-all"
                                     title="More Options"
                                   >
                                     <MoreVertical size={12} />
                                   </button>

                                   {activeMenuQuizId === q.id && (
                                     <div className="absolute right-0 top-full mt-1 w-44 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150">
                                       {(q.isAiGenerated || !q._id) && (
                                         <>
                                           <button 
                                             onClick={(e) => { 
                                               e.stopPropagation();
                                               setActiveMenuQuizId(null); 
                                               publishQuizToCloud(q);
                                             }}
                                             className="w-full text-left px-2.5 py-1.5 text-[9.5px] font-black text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-1.5"
                                           >
                                             <Globe size={11} className="text-amber-500" /> Publish to Cloud (Make Public)
                                           </button>
                                           <div className="h-px bg-slate-100 dark:bg-slate-800 my-0.5 mx-1.5" />
                                         </>
                                       )}
                                       <button 
                                         onClick={(e) => { 
                                           e.stopPropagation();
                                           setActiveMenuQuizId(null); 
                                           setTransferModalQuiz(q);
                                           setTransferCatId(q.categoryId || '');
                                           setTransferSubCatId(q.subCategoryId || '');
                                         }}
                                         className="w-full text-left px-2.5 py-1.5 text-[9.5px] font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 flex items-center gap-1.5"
                                     >
                                       <FolderPlus size={11} /> Move to Folder / Subfolder
                                     </button>
                                     <button 
                                       onClick={(e) => { 
                                         e.stopPropagation();
                                         setActiveMenuQuizId(null); 
                                         setPositionTargetQuiz(q);
                                         setPositionInputValue(fullLibraryIndex + 1);
                                       }}
                                       className="w-full text-left px-2.5 py-1.5 text-[9.5px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 flex items-center gap-1.5"
                                     >
                                       <ArrowUpDown size={11} /> Change Position (Rank)
                                     </button>
                                     <button 
                                       onClick={(e) => { 
                                         e.stopPropagation();
                                         setActiveMenuQuizId(null); 
                                         setAuditTargetQuiz(q);
                                         setShowAiAuditModal(true);
                                       }}
                                       className="w-full text-left px-2.5 py-1.5 text-[9.5px] font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-1.5"
                                     >
                                       <ShieldCheck size={11} /> AI Audit & Fix Keys
                                     </button>
                                     <button 
                                       onClick={(e) => { 
                                         e.stopPropagation();
                                         setActiveMenuQuizId(null); 
                                         setTranslateTargetQuiz(q);
                                         setShowAiTranslateModal(true);
                                       }}
                                       className="w-full text-left px-2.5 py-1.5 text-[9.5px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 flex items-center gap-1.5"
                                     >
                                       <Languages size={11} /> AI Translate (भाषा बदलें)
                                     </button>
                                     <button 
                                       onClick={(e) => { setActiveMenuQuizId(null); startRenameQuiz(q, e); }}
                                       className="w-full text-left px-2.5 py-1.5 text-[9.5px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                                     >
                                       <Edit2 size={11} /> Rename
                                     </button>
                                     <div className="h-px bg-slate-100 dark:bg-slate-800 my-0.5 mx-1.5" />
                                     <button 
                                       onClick={(e) => {
                                         e.stopPropagation();
                                         setActiveMenuQuizId(null); 
                                         setQuizToDelete(q.id);
                                       }} 
                                       className="w-full text-left px-2.5 py-1.5 text-[9.5px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-1.5"
                                     >
                                       <Trash2 size={11} /> Delete Quiz
                                     </button>
                                   </div>
                                 )}
                               </div>
                              )}
                             </div>
                          </div>
                        );
                      })}
                    {library.filter(q => {
                      const matchesMainCat = selectedCategoryFilter === 'ALL' || q.categoryId === selectedCategoryFilter;
                      const matchesSubCat = selectedSubCategoryFilter === 'ALL' || q.subCategoryId === selectedSubCategoryFilter;
                      const matchesSearch = !librarySearchQuery.trim() || q.title.toLowerCase().includes(librarySearchQuery.toLowerCase());
                      return matchesMainCat && matchesSubCat && matchesSearch;
                    }).length === 0 && (
                      <div className="col-span-full py-12 text-center opacity-40 text-[10px] font-bold uppercase tracking-widest">No quizzes found matching your search...</div>
                    )}
                  </div>
                </>
              )}
            </>
          )}

                  {/* IMMERSIVE FOLDER WORKSPACE (ADAPTIVE: MOBILE & DESKTOP) */}
                  {typeof document !== 'undefined' && createPortal(
                    <AnimatePresence>
                      {renderImmersiveFolderWorkspace()}
                    </AnimatePresence>,
                    document.body
                  )}
                </div>
            )}

            {tab === 'SAVED' && (
               <div className="animate-in slide-in-from-bottom-4 pt-2">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Mastery Pins</h3>
                    {bookmarks.length > 0 && (
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={() => {
                            setFlashcardDeck(bookmarks.filter(b => b && b.question).map(b => b.question));
                            setFlashcardTitle("Saved Questions Vault");
                            setFlashcardSubtitle(`${bookmarks.length} Bookmarked Questions`);
                            setShowFlashcardModal(true);
                          }} 
                          className="px-3 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl font-bold text-[8.5px] uppercase tracking-widest flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                          title="Revise saved questions with interactive flip flashcards"
                        >
                          <Layers size={11} className="text-amber-300" /> Flashcards ({bookmarks.length})
                        </button>
                        <button onClick={startBookmarkPractice} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-[8.5px] uppercase tracking-widest flex items-center gap-1 shadow-sm active:scale-95 transition-all"><Play size={11} fill="currentColor" /> Practice Session ({bookmarks.length})</button>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2.5">
                    {bookmarks.filter(b => b && b.question).map((b, i) => (
                      <div key={i} className={`p-3 sm:p-4 rounded-xl border ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'}`}>
                         <div className="flex items-start justify-between gap-2 mb-2">
                           <h4 className="text-xs font-bold leading-snug">{b.question.question}</h4>
                           <button
                             onClick={() => {
                               setExplainModalQuestion(b.question);
                               setExplainModalUserSelected(null);
                               setShowAiExplainModal(true);
                             }}
                             className="px-2 py-0.5 rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-[8px] font-black uppercase tracking-wider flex items-center gap-1 shadow-2xs active:scale-95 transition-all shrink-0"
                           >
                             <Sparkles size={10} className="text-amber-300" /> AI Explain
                           </button>
                         </div>
                         
                         {b.question.options && (
                           <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 my-2">
                             {b.question.options.map((opt, optIdx) => (
                               <div 
                                 key={optIdx} 
                                 className={`p-1.5 rounded-lg text-[9.5px] flex items-center gap-1.5 border ${optIdx === b.question.correctAnswerIndex ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold' : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}
                               >
                                 <span className="w-4 h-4 rounded flex items-center justify-center text-[7.5px] font-black bg-white dark:bg-slate-700 border shrink-0">
                                   {String.fromCharCode(65 + optIdx)}
                                 </span>
                                 <span className="truncate">{opt}</span>
                                 {optIdx === b.question.correctAnswerIndex && (
                                   <span className="ml-auto text-[7px] font-black uppercase text-emerald-600">Correct</span>
                                 )}
                               </div>
                             ))}
                           </div>
                         )}

                         {b.question.explanation && (
                           <p className="text-[9.5px] text-slate-500 dark:text-slate-400 italic border-l-2 border-blue-500 pl-2 py-0.5 leading-relaxed mt-1.5">{b.question.explanation}</p>
                         )}
                      </div>
                    ))}
                  </div>
               </div>
            )}
          </div>
        )}

        {appState === 'CONFIGURING_QUIZ' && (
           <div className="max-w-xl mx-auto animate-in slide-in-from-bottom-8">
              <div className={`p-10 md:p-14 rounded-[4rem] border shadow-2xl ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-50'}`}>
                 <div className="flex items-center gap-5 mb-12">
                    <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 rounded-[2rem] flex items-center justify-center shadow-inner"><ShieldCheck size={32} /></div>
                    <div>
                       <h3 className="text-2xl font-black uppercase tracking-tight italic">AI Ready</h3>
                       <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Configuration required</p>
                    </div>
                 </div>
                 <div className="grid grid-cols-2 gap-6 mb-12">
                    <div className={`p-8 rounded-[2.5rem] border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-white shadow-inner'}`}>
                       <p className="text-4xl font-black text-blue-600">{scanInfo?.pages || 1}</p>
                       <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Units</p>
                    </div>
                    <div className={`p-8 rounded-[2.5rem] border ${isDarkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-white shadow-inner'}`}>
                       <p className="text-4xl font-black text-blue-600">~{scanInfo?.words || 0}</p>
                       <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Words</p>
                    </div>
                 </div>
                 <div className="space-y-4 mb-14">
                    <div className="flex justify-between items-center text-[10px] font-black text-slate-400 uppercase tracking-widest">
                       <label>AI Batch Size</label>
                       <span className="text-blue-600 font-black bg-blue-50 dark:bg-blue-900/20 px-3 py-1 rounded-lg">{pdfQuestionCount} Items</span>
                    </div>
                    <input type="range" min="5" max="500" step="5" value={pdfQuestionCount} onChange={(e) => setPdfQuestionCount(parseInt(e.target.value))} className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full appearance-none accent-blue-600 cursor-pointer" />
                 </div>
                 
                 {isAdmin && (
                   <div className="mb-14 p-6 border border-blue-500 rounded-3xl bg-blue-50/50 dark:bg-blue-900/20">
                      <h4 className="font-bold mb-4 flex items-center gap-2 text-xs uppercase tracking-wider"><Shield size={18}/> Admin Publishing</h4>
                      <input 
                        type="text" 
                        placeholder="Custom Test Name" 
                        value={adminQuizTitle}
                        onChange={e => setAdminQuizTitle(e.target.value)}
                        className="w-full p-4 mb-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                      />
                      <select 
                        value={adminCategoryId} 
                        onChange={e => { setAdminCategoryId(e.target.value); setAdminSubCategoryId(''); }}
                        className="w-full p-4 mb-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                      >
                        <option value="">-- No Official Category (Local Only) --</option>
                        {categories.filter(c => !c.parentId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>

                      {adminCategoryId && categories.filter(c => c.parentId === adminCategoryId).length > 0 && (
                        <select 
                          value={adminSubCategoryId} 
                          onChange={e => setAdminSubCategoryId(e.target.value)}
                          className="w-full p-4 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                        >
                          <option value="">-- Main Category Only --</option>
                          {categories.filter(c => c.parentId === adminCategoryId).map(sub => <option key={sub.id} value={sub.id}>{sub.name}</option>)}
                        </select>
                      )}
                      <p className="text-xs text-slate-500 mt-3">If a category is selected, this test will be published to all users.</p>
                   </div>
                 )}

                 <div className="flex gap-4">
                    <button onClick={restart} className="flex-1 py-6 rounded-[2rem] font-black text-[10px] uppercase tracking-widest bg-slate-100 dark:bg-slate-800 text-slate-400">Discard</button>
                    <button onClick={startPdfGeneration} className="flex-[2] py-6 bg-blue-600 text-white rounded-[2rem] font-black text-[10px] uppercase tracking-widest shadow-2xl shadow-blue-500/30 active:scale-95 transition-all">Generate AI Batch</button>
                 </div>
              </div>
           </div>
        )}

        {/* Resume or Start Fresh Modal */}
        {resumeModalSession && (
          <ResumeOrRestartModal
            session={resumeModalSession}
            onResume={() => resumePausedSession(resumeModalSession)}
            onStartFresh={() => startFreshFromPausedSession(resumeModalSession)}
            onClose={() => setResumeModalSession(null)}
            isDarkMode={isDarkMode}
          />
        )}

        {pendingQuizToStart && (
          <QuizConfigModal
            quizTitle={pendingQuizToStart.title}
            totalQuestions={pendingQuizToStart.questions.length}
            initialConfig={quizConfig}
            onStart={(config) => {
              setQuizConfig(config);
              let finalQuiz = pendingQuizToStart;
              const rawQuestions = Array.isArray(finalQuiz.questions) ? finalQuiz.questions.filter(Boolean) : [];
              if (config.shuffleQuestions && rawQuestions.length > 0) {
                // Robustly randomize options while synchronizing options, optionsHindi, optionsEnglish, and mapping correctAnswerIndex
                const shuffledQuestions = rawQuestions.map(q => randomizeQuestionOptions(q));

                // Shuffle questions order using Fisher-Yates
                for (let i = shuffledQuestions.length - 1; i > 0; i--) {
                  const j = Math.floor(Math.random() * (i + 1));
                  [shuffledQuestions[i], shuffledQuestions[j]] = [shuffledQuestions[j], shuffledQuestions[i]];
                }
                
                finalQuiz = { ...finalQuiz, questions: shuffledQuestions };
              }
              const seenIds = new Set<string>();
              const safeList = (finalQuiz.questions || rawQuestions).map((q, idx) => {
                let id = q?.id;
                if (!id || seenIds.has(id)) {
                  id = `q_${Date.now()}_${idx}_${crypto.randomUUID().slice(0, 8)}`;
                }
                seenIds.add(id);
                return { 
                  ...q, 
                  id,
                  options: Array.isArray(q.options) ? q.options : ['A', 'B', 'C', 'D'],
                  correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0
                };
              });
              setQuiz({ ...finalQuiz, id: finalQuiz.id || crypto.randomUUID(), questions: safeList });
              setPendingQuizToStart(null);
              setAppState('QUIZ_IN_PROGRESS');
            }}
            onClose={() => setPendingQuizToStart(null)}
            isDarkMode={isDarkMode}
          />
        )}

        {(appState === 'PROCESSING_PDF' || appState === 'GENERATING_QUIZ') && (
          <LoadingScreen 
            stage={appState as any} 
            onCancel={handleCancelGeneration} 
          />
        )}

        {appState === 'QUIZ_IN_PROGRESS' && quiz && (
          <div id="active-quiz-container" className="allow-select w-full">
            <Quiz 
              quiz={quiz}
              quizConfig={quizConfig}
              isAdmin={isAdmin}
              onEditQuestion={(qIdx, qObj) => {
                setAdminQuestionToEdit({
                  question: qObj,
                  index: qIdx,
                  quizId: quiz.id,
                  quizTitle: quiz.title
                });
              }}
              onFinish={handleFinishQuiz} 
              onAbort={handleAbortQuiz} 
              onSaveAndExit={handleSaveAndExit}
              onSaveQuestion={handleBookmark}
              onUpdateQuiz={handleUpdateQuiz}
              onFetchNext={quiz.isInfinite ? handleFetchNextQuestion : undefined} 
              savedIds={new Set(bookmarks.filter(b => b?.question?.id).map(b => b.question.id))} 
              timePerQuestion={quizConfig.timePerQuestion}
              initialQuestionIndex={Math.min(pausedQuizState?.index || 0, Math.max(0, (quiz.questions?.length || 1) - 1))}
              initialAnswers={pausedQuizState?.answers || []}
              initialTimer={pausedQuizState?.timer || 0}
              userName={user?.displayName || user?.email?.split('@')[0] || 'Rohit'}
            />
          </div>
        )}

        {appState === 'RESULTS' && results && quiz && (
          <div id="active-quiz-container" className="allow-select w-full">
            {showDetailedSolutions ? (
              <TestSolutionsPage
                quiz={quiz}
                results={results}
                score={calculateScoreData()}
                isDarkMode={isDarkMode}
                isAdmin={isAdmin}
                onEditQuestion={(qIdx, qObj) => {
                  setAdminQuestionToEdit({
                    question: qObj,
                    index: qIdx,
                    quizId: quiz.id,
                    quizTitle: quiz.title
                  });
                }}
                onBack={() => setShowDetailedSolutions(false)}
                onRetake={() => {
                  setShowDetailedSolutions(false);
                  handleInitiateQuiz(quiz);
                }}
                onBookmark={handleBookmark}
                savedIds={new Set(bookmarks.filter(b => b?.question?.id).map(b => b.question.id))}
                onExplain={(q, selectedIdx) => {
                  setExplainModalQuestion(q);
                  setExplainModalUserSelected(selectedIdx);
                  setShowAiExplainModal(true);
                }}
              />
            ) : (
              <TestSummary
                quiz={quiz}
                quizConfig={quizConfig}
                results={results}
                score={calculateScoreData()}
                isDarkMode={isDarkMode}
                onRestart={restart}
                onRetake={() => handleInitiateQuiz(quiz)}
                onRetakeIncorrect={(incorrectQs) => handleGenerateWeaknessQuiz(incorrectQs)}
                onBookmark={handleBookmark}
                savedIds={new Set(bookmarks.filter(b => b?.question?.id).map(b => b.question.id))}
                onExplain={(q, selectedIdx) => {
                  setExplainModalQuestion(q);
                  setExplainModalUserSelected(selectedIdx);
                  setShowAiExplainModal(true);
                }}
              />
            )}
          </div>
        )}

        {tab === 'LEADERBOARD' && appState === 'IDLE' && (
          <Leaderboard />
        )}

        {tab === 'ACHIEVEMENTS' && appState === 'IDLE' && (
          <AchievementsDashboard
            isDarkMode={isDarkMode}
            onNavigateToQuiz={() => navigateTo('LIBRARY')}
            onNavigateToFlashcards={() => {
              const cardQuestions = bookmarks.filter(b => b && b.question).map(b => b.question);
              if (cardQuestions.length > 0) {
                setFlashcardDeck(cardQuestions);
                setFlashcardTitle("Saved Questions Vault");
                setFlashcardSubtitle(`${cardQuestions.length} Flashcards`);
                setShowFlashcardModal(true);
              } else {
                navigateTo('LIBRARY');
              }
            }}
          />
        )}

        {tab === 'SETTINGS' && appState === 'IDLE' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 space-y-8 max-w-2xl mx-auto">
            <div className="text-center space-y-2">
               <div className="w-16 h-16 rounded-[1.5rem] bg-blue-600 text-white flex items-center justify-center mx-auto shadow-xl shadow-blue-500/20 mb-4">
                  <Settings size={32} />
               </div>
               <h2 className="text-2xl font-black tracking-tight dark:text-white uppercase">User Settings</h2>
               <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest bg-blue-50 dark:bg-blue-900/30 px-3 py-1 rounded-full inline-block">Account & API Configuration</p>
            </div>

            <UserProfileSettings 
              user={user} 
              updateUserProfile={updateUserProfile} 
              isDarkMode={isDarkMode} 
            />

            <div className={`p-6 sm:p-8 rounded-2xl border shadow-sm ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
               <div className="space-y-6">
                  <div>
                     <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                        <Zap size={12} className="text-amber-400" /> Multi-Key API Rotation & Verification
                     </label>
                     <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
                        Add your <b>Google Gemini API Key</b> below. The app will automatically <b>test and verify</b> the key with Gemini AI models, fetch model connectivity info, and <b>rotate</b> keys to prevent rate limits during Infinity quiz generation.
                     </p>
                     
                     <div className="flex flex-col sm:flex-row gap-2 mb-3">
                        <input 
                           type="text" 
                           value={newKeyInput}
                           onChange={(e) => setNewKeyInput(e.target.value)}
                           placeholder="Paste Gemini API Key (AIzaSy...)"
                           className={`flex-1 px-5 py-4 rounded-2xl text-xs font-bold border transition-all ${isDarkMode ? 'bg-slate-800 border-slate-700 text-white focus:border-blue-500' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-500'}`}
                        />
                        <div className="flex gap-2">
                           <button 
                              onClick={handleVerifyAndAddKey}
                              disabled={isVerifyingKey || !newKeyInput.trim()}
                              className="flex-1 sm:flex-initial px-5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-blue-500/25 active:scale-95 transition-all h-[52px] flex items-center justify-center gap-2 cursor-pointer"
                           >
                              {isVerifyingKey ? (
                                 <>
                                    <Loader2 size={14} className="animate-spin" />
                                    <span>Verifying...</span>
                                 </>
                              ) : (
                                 <>
                                    <Sparkles size={14} />
                                    <span>Verify & Add</span>
                                 </>
                              )}
                           </button>
                           <button 
                              onClick={addApiKey}
                              disabled={!newKeyInput.trim()}
                              className={`px-4 rounded-2xl font-black text-[10px] uppercase tracking-widest border transition-all h-[52px] cursor-pointer ${isDarkMode ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'}`}
                           >
                              Quick Add
                           </button>
                        </div>
                     </div>

                     {/* Real-time Verification Feedback Banner */}
                     {keyVerificationFeedback && (
                        <div className={`p-4 rounded-2xl border mb-4 transition-all flex items-start justify-between gap-3 ${
                           keyVerificationFeedback.success 
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300' 
                              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                        }`}>
                           <div className="flex items-start gap-3">
                              {keyVerificationFeedback.success ? (
                                 <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-md shadow-emerald-500/20">
                                    <CheckCircle2 size={16} />
                                 </div>
                              ) : (
                                 <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-md shadow-rose-500/20">
                                    <AlertTriangle size={16} />
                                 </div>
                              )}
                              <div>
                                 <h5 className="text-xs font-black uppercase tracking-tight">
                                    {keyVerificationFeedback.success ? "API Key Verified & Connected" : "API Key Verification Failed"}
                                 </h5>
                                 <p className="text-[11px] font-medium mt-0.5 opacity-90">
                                    {keyVerificationFeedback.message}
                                 </p>
                                 {keyVerificationFeedback.error && (
                                    <p className="text-[10px] font-mono mt-1 p-2 rounded-lg bg-rose-950/10 dark:bg-rose-950/40 border border-rose-500/20 text-rose-600 dark:text-rose-400">
                                       {keyVerificationFeedback.error}
                                    </p>
                                 )}
                                 {keyVerificationFeedback.model && (
                                    <div className="flex items-center gap-2 mt-2">
                                       <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-[9px] font-black tracking-wider uppercase">
                                          Model: {keyVerificationFeedback.model}
                                       </span>
                                       {keyVerificationFeedback.latencyMs && (
                                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-[9px] font-black tracking-wider uppercase">
                                             Latency: {keyVerificationFeedback.latencyMs}ms
                                          </span>
                                       )}
                                    </div>
                                 )}
                              </div>
                           </div>
                           <button 
                              onClick={() => setKeyVerificationFeedback(null)}
                              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 opacity-60 hover:opacity-100 transition-all"
                           >
                              <X size={14} />
                           </button>
                        </div>
                     )}

                     <div className="space-y-3">
                        <div className="flex items-center justify-between px-2">
                           <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Active Keys ({userApiKeys.length})</h4>
                           <a 
                              href="https://aistudio.google.com/app/apikey" 
                              target="_blank" 
                              rel="noreferrer" 
                              className="text-[9px] font-black text-blue-600 dark:text-blue-400 uppercase tracking-wider hover:underline flex items-center gap-1"
                           >
                              <span>Get Free API Key</span>
                              <ExternalLink size={10} />
                           </a>
                        </div>
                        {userApiKeys.length === 0 ? (
                           <div className="p-8 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 text-center">
                              <p className="text-[11px] text-slate-400 font-bold italic">No custom keys added. Using system default keys.</p>
                           </div>
                        ) : (
                           <div className="grid grid-cols-1 gap-2">
                              {userApiKeys.map((key, idx) => {
                                 const status = keyStatusMap[idx];
                                 const isTesting = testingKeyIndex === idx;
                                 return (
                                    <div key={idx} className={`p-3.5 rounded-2xl border transition-all ${isDarkMode ? 'bg-slate-800/50 border-slate-700' : 'bg-slate-50 border-slate-100'}`}>
                                       <div className="flex items-center justify-between gap-3">
                                          <div className="flex items-center gap-3 min-w-0">
                                             <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                                status?.success 
                                                   ? 'bg-emerald-500/10 text-emerald-500' 
                                                   : status?.error 
                                                      ? 'bg-rose-500/10 text-rose-500' 
                                                      : 'bg-green-500/10 text-green-500'
                                             }`}>
                                                <ShieldCheck size={16} />
                                             </div>
                                             <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                   <code className="text-[10px] font-mono text-slate-600 dark:text-slate-300 font-bold">
                                                      {key.substring(0, 8)}••••••••{key.substring(key.length - 4)}
                                                   </code>
                                                   <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/50">
                                                      Key #{idx + 1}
                                                   </span>
                                                </div>
                                                {status && (
                                                   <div className="mt-1">
                                                      {status.success ? (
                                                         <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                                                            <Check size={10} className="stroke-[3]" /> Verified ({status.model} • {status.latencyMs}ms)
                                                         </span>
                                                      ) : (
                                                         <span className="inline-flex items-center gap-1 text-[9px] font-bold text-rose-600 dark:text-rose-400">
                                                            <AlertCircle size={10} /> {status.error || 'Failed'}
                                                         </span>
                                                      )}
                                                   </div>
                                                )}
                                             </div>
                                          </div>
                                          <div className="flex items-center gap-1 shrink-0">
                                             <button 
                                                onClick={() => handleTestSpecificKey(key, idx)}
                                                disabled={isTesting}
                                                title="Test API Key Connectivity"
                                                className={`p-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                                                   isDarkMode 
                                                      ? 'bg-slate-700/60 hover:bg-slate-700 text-slate-300' 
                                                      : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                                                }`}
                                             >
                                                {isTesting ? (
                                                   <Loader2 size={13} className="animate-spin text-blue-500" />
                                                ) : (
                                                   <RotateCcw size={13} />
                                                )}
                                                <span className="text-[9px] uppercase tracking-wider font-black">
                                                   {isTesting ? 'Testing' : 'Verify'}
                                                </span>
                                             </button>
                                             <button 
                                                onClick={() => removeApiKey(idx)}
                                                title="Remove Key"
                                                className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-all cursor-pointer"
                                             >
                                                <Trash2 size={15} />
                                             </button>
                                          </div>
                                       </div>
                                    </div>
                                 );
                              })}
                           </div>
                        )}
                     </div>
                  </div>

                  {/* GOOGLE DRIVE CLOUD SYNC & OFFLINE BACKUP CARD */}
                  <div className="pt-6 border-t border-slate-100 dark:border-slate-800">
                     <div className="p-6 rounded-[2.5rem] bg-gradient-to-br from-blue-600/10 via-indigo-600/5 to-blue-600/10 border border-blue-500/30">
                        <div className="flex items-center justify-between mb-4">
                           <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/30">
                                 <Cloud size={24} />
                              </div>
                              <div>
                                 <h4 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                                    Google Drive Cloud Sync & Database
                                 </h4>
                                 <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                                    {isDriveConnected ? '🟢 Connected to Google Drive' : '⚪ Not Connected'}
                                 </p>
                              </div>
                           </div>
                           <span className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 text-[9px] font-black uppercase tracking-widest border border-emerald-500/20">
                              Offline Available
                           </span>
                        </div>

                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
                           Backup all your quizzes, test questions, mastery bookmarks, and settings directly to your <b>Google Drive</b> (`QuizFlash_Drive_Database.json`). Your data is synced to the cloud and stored locally for instant offline access.
                        </p>

                        {driveSyncMessage && (
                           <div className="mb-4 p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-[11px] font-bold text-blue-700 dark:text-blue-300 animate-in fade-in">
                              {driveSyncMessage}
                           </div>
                        )}

                        <div className="flex flex-wrap items-center gap-3">
                           {!isDriveConnected ? (
                              <button 
                                 onClick={handleConnectDrive}
                                 disabled={isDriveSyncing}
                                 className="flex-1 px-6 py-4 bg-blue-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl shadow-blue-500/30 hover:bg-blue-700 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                              >
                                 <Cloud size={16} /> {isDriveSyncing ? 'Connecting...' : 'Connect Google Drive'}
                              </button>
                           ) : (
                              <>
                                 <button 
                                    onClick={handleBackupToDrive}
                                    disabled={isDriveSyncing}
                                    className="flex-1 px-5 py-3.5 bg-blue-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-blue-500/20 hover:bg-blue-700 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                                 >
                                    <CloudUpload size={16} /> {isDriveSyncing ? 'Syncing...' : 'Backup to Drive'}
                                 </button>
                                 <button 
                                    onClick={handleRestoreFromDrive}
                                    disabled={isDriveSyncing}
                                    className="flex-1 px-5 py-3.5 bg-emerald-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-emerald-500/20 hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                                 >
                                    <CloudDownload size={16} /> {isDriveSyncing ? 'Syncing...' : 'Restore from Drive'}
                                 </button>
                              </>
                           )}
                        </div>
                     </div>
                  </div>

                  {/* DUAL PERSISTENCE: PHONE STORAGE & MONGODB SYNC CARD */}
                  <div className="pt-6 border-t border-slate-100 dark:border-slate-800">
                     <div className="p-6 rounded-[2.5rem] bg-gradient-to-br from-indigo-600/10 via-purple-600/5 to-blue-600/10 border border-indigo-500/30">
                        <div className="flex items-center justify-between mb-4">
                           <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/30">
                                 <Smartphone size={24} />
                              </div>
                              <div>
                                 <h4 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                                    Phone Storage & MongoDB Dual-Sync
                                 </h4>
                                 <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
                                    {storagePermissionGranted ? '🟢 Phone Storage Active' : '⚪ Permission Pending'}
                                 </p>
                              </div>
                           </div>
                           <span className="px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-600 text-[9px] font-black uppercase tracking-widest border border-indigo-500/20">
                              Offline First
                           </span>
                        </div>

                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
                           Aapka data dono jagah safe rehta hai: <b>Phone Storage</b> (instant offline tests) aur <b>MongoDB Cloud Database</b> (safe cloud backup). Phone storage permission allow karne par device memory me high-speed caching activate ho jaati hai.
                        </p>

                        <button 
                           onClick={() => setShowPhoneStorageModal(true)}
                           className="w-full py-4 bg-gradient-to-r from-indigo-600 to-blue-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl shadow-indigo-500/25 hover:from-indigo-700 hover:to-blue-700 transition-all flex items-center justify-center gap-2 active:scale-95"
                        >
                           <Database size={16} /> Open Phone Storage & Sync Manager
                        </button>
                     </div>
                  </div>

                   <div className="pt-6 border-t border-slate-100 dark:border-slate-800">
                     <div className="flex items-start gap-4 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40">
                        <AlertCircle size={20} className="text-amber-500 shrink-0 mt-0.5" />
                        <div>
                           <h5 className="text-xs font-black text-amber-700 dark:text-amber-400 uppercase tracking-tight mb-1">Privacy & Security</h5>
                           <p className="text-[10px] text-amber-600/80 dark:text-amber-500/80 leading-relaxed">
                              Your API keys are stored <b>locally</b> on your device. They are never sent to our servers. Keys are only used to make requests directly to Google Gemini.
                           </p>
                        </div>
                     </div>
                  </div>
               </div>
            </div>
          </div>
        )}

        {tab === 'ADMIN' && appState === 'IDLE' && (
          <div className="animate-in fade-in slide-in-from-bottom-4">
            <AdminPanel 
              categories={categories}
              onCategoriesUpdated={(updatedCats) => {
                setCategories(updatedCats);
                localStorage.setItem('qf_categories', JSON.stringify(updatedCats));
              }}
              onQuizzesUpdated={(updatedQuizzes) => {
                setLibrary(updatedQuizzes);
                phoneStorageService.saveItem('qf_lib_v4', updatedQuizzes);
                localStorage.setItem('qf_lib_v4', JSON.stringify(updatedQuizzes));
              }}
            />
          </div>
        )}
      </main>

      {/* ZERO-API JSON FORMAT GUIDE MODAL */}
      <JsonGuideModal
        isOpen={showJsonInfo}
        onClose={() => setShowJsonInfo(false)}
        jsonTemplate={jsonTemplate}
        onUseTemplate={(template) => {
          setPastedText(template);
          setShowPasteArea(true);
          setShowJsonInfo(false);
          setSuccessMessage("✓ Sample JSON loaded into Quiz Maker!");
          setTimeout(() => setSuccessMessage(null), 3000);
        }}
        isDarkMode={isDarkMode}
      />

      {/* UNIFIED AUTH / LOGIN MODAL */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        currentUser={user}
        isAdmin={isAdmin}
        onLoginWithId={loginWithId}
        onGoogleLogin={login}
        onGuestLogin={loginAsGuest}
        onLogout={logout}
        isDarkMode={isDarkMode}
      />

      {/* TRANSFER CATEGORY MODAL */}
      {transferModalQuiz && (
        <div className="fixed inset-0 z-[1000] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-300">
           <div className="bg-white dark:bg-slate-900 w-full max-w-md p-8 rounded-[3rem] shadow-2xl border border-slate-100 dark:border-slate-800 relative animate-in zoom-in-95 duration-300">
              <button onClick={() => setTransferModalQuiz(null)} className="absolute top-6 right-6 text-slate-400 hover:text-red-500 p-2"><X size={20} /></button>
              
              <div className="flex items-center gap-3 mb-6">
                 <div className="p-3 bg-blue-50 dark:bg-blue-900/30 text-blue-600 rounded-2xl"><FolderPlus size={22} /></div>
                 <div>
                    <h4 className="text-lg font-black text-slate-900 dark:text-white">Transfer Category</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase truncate max-w-[220px]">{transferModalQuiz.title}</p>
                 </div>
              </div>

              <div className="space-y-4 mb-6">
                 <div>
                    <div className="flex items-center justify-between mb-1.5">
                       <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Main Category</label>
                       <button
                         onClick={() => {
                           setNewFolderParentId('');
                           setShowCreateFolderModal(true);
                         }}
                         className="text-[9px] font-extrabold text-emerald-600 dark:text-emerald-400 hover:underline uppercase tracking-wider flex items-center gap-0.5"
                       >
                         <Plus size={9} /> New Folder
                       </button>
                    </div>
                    <select 
                      value={transferCatId} 
                      onChange={e => { setTransferCatId(e.target.value); setTransferSubCatId(''); }}
                      className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">-- Unassigned (No Category) --</option>
                      {categories.filter(c => !c.parentId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                 </div>

                 {transferCatId && (
                   <div>
                      <div className="flex items-center justify-between mb-1.5">
                         <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Sub-Category</label>
                         <button
                           onClick={() => {
                             setNewFolderParentId(transferCatId);
                             setShowCreateFolderModal(true);
                           }}
                           className="text-[9px] font-extrabold text-emerald-600 dark:text-emerald-400 hover:underline uppercase tracking-wider flex items-center gap-0.5"
                         >
                           <Plus size={9} /> New Sub-folder
                         </button>
                      </div>
                      <select 
                        value={transferSubCatId} 
                        onChange={e => setTransferSubCatId(e.target.value)}
                        className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">-- Main Category Only --</option>
                        {categories.filter(c => c.parentId === transferCatId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                   </div>
                 )}
              </div>

              <div className="flex gap-3">
                 <button 
                   onClick={() => setTransferModalQuiz(null)} 
                   className="flex-1 py-3.5 rounded-2xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200"
                 >
                   Cancel
                 </button>
                 <button 
                   onClick={() => transferQuizCategory(transferModalQuiz.id, transferCatId, transferSubCatId)} 
                   className="flex-1 py-3.5 rounded-2xl text-xs font-bold bg-blue-600 text-white shadow-lg hover:bg-blue-700"
                 >
                   Save Transfer
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* PHONE STORAGE & PERSISTENCE MODAL */}
      {showPhoneStorageModal && (
        <PhoneStorageModal
          isOpen={showPhoneStorageModal}
          onClose={() => setShowPhoneStorageModal(false)}
          isDarkMode={isDarkMode}
          library={library}
          bookmarks={bookmarks}
          categories={categories}
          onPermissionChanged={(granted) => {
            setStoragePermissionGranted(granted);
            if (granted) {
              setSuccessMessage("✓ Phone Storage Permission Active! Quizzes will load instantly offline.");
              setTimeout(() => setSuccessMessage(null), 4000);
            }
          }}
          onDataImported={handleDataImported}
          onForceSync={async () => {
            await fetchQuizzes();
            await fetchCategories();
            await fetchMongoStatus();
            setSuccessMessage("✓ Dual-Sync completed with MongoDB & Local Storage!");
            setTimeout(() => setSuccessMessage(null), 4000);
          }}
        />
      )}

      <NotificationModal 
        isOpen={showNotificationModal} 
        onClose={() => setShowNotificationModal(false)}
        notifications={notifications}
        userId={user?.uid || ''}
        onMarkAsRead={handleMarkAsRead}
      />

      {/* MONGODB CLOUD DATABASE MODAL */}
            {pendingUploadQuiz && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[1000] flex items-center justify-center p-4 animate-in fade-in zoom-in duration-300">
          <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2rem] p-6 shadow-2xl">
            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">Select Folder for Quiz</h3>
            <p className="text-xs text-slate-500 mb-4">Where do you want to save "{pendingUploadQuiz.title}"?</p>
            
            <div className="max-h-60 overflow-y-auto space-y-2 mb-6 p-1">
              <button
                onClick={() => {
                  const quizToSave = { ...pendingUploadQuiz };
                  quizToSave.categoryId = undefined;
                  handleFinalizeUpload(quizToSave);
                }}
                className="w-full text-left px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 transition-all active:scale-95"
              >
                🏠 Main Library (Root)
              </button>
              {categories.filter(c => !c.parentId).map(folder => {
                const subFolders = categories.filter(c => c.parentId === folder.id);
                return (
                  <div key={folder.id} className="space-y-1.5">
                    <button
                      onClick={() => {
                        const quizToSave = { ...pendingUploadQuiz };
                        quizToSave.categoryId = folder.id;
                        quizToSave.subCategoryId = undefined;
                        handleFinalizeUpload(quizToSave);
                      }}
                      className="w-full text-left px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 transition-all flex items-center justify-between active:scale-95"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="text-base">{folder.icon || '📁'}</span>
                        <span className="truncate">{folder.name}</span>
                      </div>
                      <span className="text-[9px] uppercase tracking-wider px-2 py-0.5 bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300 rounded-full font-black">Main Folder</span>
                    </button>
                    {subFolders.map(sub => (
                      <button
                        key={sub.id}
                        onClick={() => {
                          const quizToSave = { ...pendingUploadQuiz };
                          quizToSave.categoryId = folder.id;
                          quizToSave.subCategoryId = sub.id;
                          handleFinalizeUpload(quizToSave);
                        }}
                        className="w-full text-left pl-8 pr-4 py-2 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 border border-indigo-100 dark:border-indigo-900/30 text-xs font-bold text-indigo-700 dark:text-indigo-300 transition-all flex items-center justify-between active:scale-95"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span className="text-sm">{sub.icon || '📂'}</span>
                          <span className="truncate">↳ {sub.name}</span>
                        </div>
                        <span className="text-[9px] uppercase tracking-wider px-2 py-0.5 bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 rounded-full font-black">Sub-folder</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
            
            <button
              onClick={() => setPendingUploadQuiz(null)}
              className="w-full py-3 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs uppercase tracking-wider transition-all active:scale-95"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {showMongoModal && (
        <MongoDbModal
          isOpen={showMongoModal}
          onClose={() => setShowMongoModal(false)}
          isDarkMode={isDarkMode}
          onSyncComplete={async () => {
            await fetchQuizzes();
            await fetchCategories();
            await fetchMongoStatus();
          }}
        />
      )}

      {/* USER PROFILE ONBOARDING MODAL */}
      {showProfilingModal && (
        <div className="fixed inset-0 z-[1000] bg-slate-950/85 backdrop-blur-lg flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-300" id="profiling-modal-container">
           <div className="bg-white dark:bg-slate-900 w-full max-w-md p-8 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 relative animate-in zoom-in-95 duration-300" id="profiling-modal-body">
              <div className="text-center space-y-3 mb-6">
                 <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-blue-500/20 mb-2">
                    <Smartphone size={28} />
                 </div>
                 <h4 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight">Setup Onboarding Profile</h4>
                 <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                    Please provide your name to register your device. This creates a secure isolated namespace (Unique Device ID) to save your custom quizzes and paused sessions.
                 </p>
              </div>

              <form onSubmit={handleProfileSubmit} className="space-y-4">
                 <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Your Name / आपका नाम</label>
                    <input 
                      type="text"
                      value={profilingName}
                      onChange={e => setProfilingName(e.target.value)}
                      placeholder="e.g. Rahul Sharma"
                      className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500/50"
                      required
                      autoFocus
                    />
                 </div>

                 <button
                   type="submit"
                   disabled={!profilingName.trim()}
                   className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-blue-500/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                 >
                   <span>Create Isolated Profile</span>
                   <Sparkles size={13} />
                 </button>
              </form>
           </div>
        </div>
      )}

      {/* ADMIN LOGIN MODAL */}
      {showAdminLoginModal && (
        <div className="fixed inset-0 z-[1000] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-300" id="admin-login-modal-container">
           <div className="bg-white dark:bg-slate-900 w-full max-w-md p-8 rounded-[2.5rem] shadow-2xl border border-slate-100 dark:border-slate-800 relative animate-in zoom-in-95 duration-300" id="admin-login-modal-body">
              <button 
                onClick={() => {
                  setShowAdminLoginModal(false);
                  setAdminEmailInput('');
                  setAdminPasswordInput('');
                  setAdminLoginError(null);
                }} 
                className="absolute top-6 right-6 text-slate-400 hover:text-red-500 p-2 transition-colors"
                id="close-admin-login-modal"
              >
                <X size={20} />
              </button>

              <div className="flex items-center gap-3 mb-6">
                 <div className="p-3 bg-blue-50 dark:bg-blue-900/30 text-blue-600 rounded-2xl">
                   <Shield size={22} />
                 </div>
                 <div>
                    <h4 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">Admin Control Portal</h4>
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Sign in to manage folders & publish quizzes</p>
                 </div>
              </div>

              {adminLoginError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl text-red-600 dark:text-red-400 text-xs font-bold mb-4" id="admin-login-error">
                  {adminLoginError}
                </div>
              )}

              <form onSubmit={handleAdminLoginSubmit} className="space-y-4">
                 <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Admin Email</label>
                    <input 
                      type="email"
                      value={adminEmailInput}
                      onChange={e => setAdminEmailInput(e.target.value)}
                      placeholder="admin@quizflash.com"
                      className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500/50"
                      required
                    />
                 </div>

                 <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Admin Password</label>
                    <input 
                      type="password"
                      value={adminPasswordInput}
                      onChange={e => setAdminPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500/50"
                      required
                    />
                 </div>

                 <button
                   type="submit"
                   className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-blue-500/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                 >
                   <span>Sign In as Admin</span>
                   <Shield size={13} />
                 </button>
              </form>
           </div>
        </div>
      )}

      {/* AI AUDIT & FIX MODAL */}
      {showAiAuditModal && auditTargetQuiz && (
        <AiAuditModal
          isOpen={showAiAuditModal}
          onClose={() => {
            setShowAiAuditModal(false);
            setAuditTargetQuiz(null);
          }}
          quiz={auditTargetQuiz}
          isDarkMode={isDarkMode}
          onApplyFixedQuiz={(updatedQuiz) => {
            // If quiz exists in library, update it
            const existingIdx = library.findIndex(l => l.id === updatedQuiz.id);
            if (existingIdx !== -1) {
              const updatedLib = [...library];
              updatedLib[existingIdx] = {
                ...updatedLib[existingIdx],
                ...updatedQuiz
              };
              setLibrary(updatedLib);
              phoneStorageService.saveItem('qf_lib_v4', updatedLib);
            } else {
              // If it's a newly audited quiz (e.g. from pasted JSON), add it to library
              const newStored: StoredQuiz = {
                ...updatedQuiz,
              };
              const updatedLib = [newStored, ...library];
              setLibrary(updatedLib);
              phoneStorageService.saveItem('qf_lib_v4', updatedLib);
            }

            if (quiz && quiz.id === updatedQuiz.id) {
              setQuiz(updatedQuiz);
            }
            setSuccessMessage(`✓ AI Audit applied! ${updatedQuiz.questions.length} questions verified & updated.`);
            setTimeout(() => setSuccessMessage(null), 4000);
          }}
        />
      )}

      {/* AI TRANSLATE MODAL */}
      {showAiTranslateModal && translateTargetQuiz && (
        <AiTranslateModal
          isOpen={showAiTranslateModal}
          onClose={() => {
            setShowAiTranslateModal(false);
            setTranslateTargetQuiz(null);
          }}
          quiz={translateTargetQuiz}
          isDarkMode={isDarkMode}
          onQuizTranslated={(updatedQuiz, isComplete = true) => {
            handleUpdateQuiz(updatedQuiz);
            if (isComplete) {
              setSuccessMessage(`✓ AI Translation complete! "${updatedQuiz.title}" is now bilingual.`);
              setTimeout(() => setSuccessMessage(null), 4000);
            }
          }}
        />
      )}

      {/* AI INSTANT EXPLANATION MODAL */}
      {showAiExplainModal && explainModalQuestion && (
        <AiExplainModal
          isOpen={showAiExplainModal}
          onClose={() => {
            setShowAiExplainModal(false);
            setExplainModalQuestion(null);
            setExplainModalUserSelected(null);
          }}
          question={explainModalQuestion}
          quizId={quiz?.id}
          quizTitle={quiz?.title}
          userSelectedOption={explainModalUserSelected}
          isDarkMode={isDarkMode}
          onAutoSaveExplanation={(exp, qId) => {
            handleAutoSaveExplanation(exp, qId);
          }}
        />
      )}

      {/* FLASHCARD SWIPE REVISION MODAL */}
      {showFlashcardModal && (
        <FlashcardModal
          isOpen={showFlashcardModal}
          onClose={() => setShowFlashcardModal(false)}
          title={flashcardTitle}
          subtitle={flashcardSubtitle}
          questions={flashcardDeck}
          savedIds={new Set(bookmarks.filter(b => b?.question?.id).map(b => b.question.id))}
          onBookmark={handleBookmark}
          onAiExplain={(q) => {
            setExplainModalQuestion(q);
            setExplainModalUserSelected(null);
            setShowAiExplainModal(true);
          }}
          isDarkMode={isDarkMode}
        />
      )}

      {showPptModal && pptExportQuiz && (
        <PptExportModal
          isOpen={showPptModal}
          onClose={() => {
            setShowPptModal(false);
            setPptExportQuiz(null);
          }}
          quiz={pptExportQuiz}
          isDarkMode={isDarkMode}
        />
      )}

      {showPresentationStudio && (
        <AiPresentationStudioModal
          isOpen={showPresentationStudio}
          onClose={() => {
            setShowPresentationStudio(false);
            setPresentationStudioQuiz(null);
          }}
          isDarkMode={isDarkMode}
          library={library}
          initialTab={presentationStudioInitialTab}
          initialQuiz={presentationStudioQuiz}
          onSaveQuizToLibrary={async (newQuiz) => {
            await saveToLibrary(newQuiz, true);
          }}
        />
      )}

      {appState === 'IDLE' && (
        <nav 
          aria-label="Mobile Navigation Dock"
          className={`lg:hidden fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 backdrop-blur-2xl border px-1.5 sm:px-2 py-1 rounded-2xl sm:rounded-3xl shadow-2xl flex items-center justify-around gap-0.5 sm:gap-1 z-[90] w-[calc(100vw-1.5rem)] max-w-md ${isDarkMode ? 'bg-slate-950/95 border-slate-800/90 text-zinc-100 shadow-black/80' : 'bg-white/95 border-slate-200/90 text-slate-800 shadow-slate-300/40'}`}
        >
          <TabButton active={tab === 'HOME'} onClick={() => navigateTo('HOME')} icon={<Home />} label="Home" isDarkMode={isDarkMode} />
          <TabButton active={tab === 'AI_PROMPT'} onClick={() => navigateTo('AI_PROMPT')} icon={<Sparkles />} label="Forge" isDarkMode={isDarkMode} />
          <TabButton active={tab === 'LIBRARY'} onClick={() => navigateTo('LIBRARY')} icon={<LayoutGrid />} label="Library" isDarkMode={isDarkMode} />
          <TabButton active={tab === 'SAVED'} onClick={() => navigateTo('SAVED')} icon={<Bookmark />} label="Vault" isDarkMode={isDarkMode} />
          <TabButton active={tab === 'LEADERBOARD'} onClick={() => navigateTo('LEADERBOARD')} icon={<Trophy />} label="Rank" isDarkMode={isDarkMode} />
          {isAdmin && (
            <TabButton active={tab === 'ADMIN'} onClick={() => navigateTo('ADMIN')} icon={<Shield />} label="Admin" isDarkMode={isDarkMode} />
          )}
        </nav>
      )}

      {showCreateFolderModal && (
        <div className="fixed inset-0 z-[1000] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in duration-300">
           <div className="bg-white dark:bg-slate-900 w-full max-w-md p-8 rounded-[3rem] shadow-2xl border border-slate-100 dark:border-slate-800 relative animate-in zoom-in-95 duration-300">
              <button 
                onClick={() => {
                  setNewFolderName('');
                  setNewFolderParentId('');
                  setShowCreateFolderModal(false);
                }} 
                className="absolute top-6 right-6 text-slate-400 hover:text-red-500 p-2 transition-colors"
              >
                <X size={20} />
              </button>
              
              <div className="flex items-center gap-3 mb-6">
                 <div className="p-3 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 rounded-2xl">
                   <FolderPlus size={22} />
                 </div>
                 <div>
                    <h4 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight">Create Folder</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Group and organize your quizzes</p>
                 </div>
              </div>

              <div className="space-y-4 mb-6">
                 <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Folder Name</label>
                    <input 
                      type="text"
                      value={newFolderName}
                      onChange={e => setNewFolderName(e.target.value)}
                      placeholder="e.g. Science, Mathematics, GK"
                      className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/50"
                      autoFocus
                    />
                 </div>

                 <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Icon / Emoji</label>
                    <div className="grid grid-cols-7 gap-1.5 max-h-24 overflow-y-auto p-1 border rounded-2xl dark:border-slate-800">
                      {['📁', '🌍', '⚛️', '📜', '⚖️', '📍', '🔬', '🧪', '💻', '📐', '🧬', '🚀', '🎨', '🎶', '🧠', '📈', '🏥', '⚽', '🌱', '⚙️', '📚'].map(emoji => (
                        <button
                          key={emoji}
                          onClick={() => setNewFolderIcon(emoji)}
                          type="button"
                          className={`p-2 rounded-xl text-base transition-all ${newFolderIcon === emoji ? 'bg-emerald-500/20 ring-2 ring-emerald-500' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                 </div>

                 <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Parent Folder (Optional)</label>
                    <select 
                      value={newFolderParentId} 
                      onChange={e => setNewFolderParentId(e.target.value)}
                      className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/50"
                    >
                      <option value="">-- Main Folder (Top Level) --</option>
                      {categories.filter(c => !c.parentId).map(c => (
                        <option key={c.id} value={c.id}>{c.icon || '📁'} {c.name}</option>
                      ))}
                    </select>
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 mt-1">Select a main folder to create a sub-folder under it.</p>
                 </div>
              </div>

              <div className="flex gap-3">
                 <button 
                   onClick={() => {
                     setNewFolderName('');
                     setNewFolderParentId('');
                     setShowCreateFolderModal(false);
                   }} 
                   className="flex-1 py-3.5 rounded-2xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200"
                 >
                   Cancel
                 </button>
                 <button 
                   onClick={handleCreateFolder} 
                   disabled={!newFolderName.trim()}
                   className="flex-1 py-3.5 rounded-2xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg disabled:opacity-50 transition-all"
                 >
                   Create
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* BULK MOVE TO FOLDER MODAL */}
      {showBulkMoveModal && (
        <div className="fixed inset-0 z-[1000] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
           <div className="bg-white dark:bg-slate-900 w-full max-w-md p-6 sm:p-7 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 relative animate-in zoom-in-95 duration-200">
              <button 
                onClick={() => setShowBulkMoveModal(false)} 
                className="absolute top-5 right-5 text-slate-400 hover:text-red-500 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                 <X size={18} />
              </button>

              <div className="flex items-center gap-3 mb-5">
                 <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <FolderPlus size={20} />
                 </div>
                 <div>
                    <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">Move Quizzes</h3>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                       Moving {selectedQuizIds.length} selected {selectedQuizIds.length === 1 ? 'quiz' : 'quizzes'}
                    </p>
                 </div>
              </div>

              <div className="space-y-4 mb-6">
                 <div>
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1.5">Target Main Folder</label>
                    <select
                      value={bulkMoveTargetCatId}
                      onChange={(e) => {
                        setBulkMoveTargetCatId(e.target.value);
                        setBulkMoveTargetSubCatId('');
                      }}
                      className={`w-full p-3 rounded-xl border text-xs font-bold outline-none transition-all ${
                        isDarkMode
                          ? 'bg-slate-800 border-slate-700 text-white focus:border-emerald-500'
                          : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-500'
                      }`}
                    >
                      <option value="">📂 All Folders / Root (No Folder)</option>
                      {categories.filter(c => !c.parentId).map(c => (
                        <option key={c.id} value={c.id}>{c.icon || '📁'} {c.name}</option>
                      ))}
                    </select>
                 </div>

                 {bulkMoveTargetCatId && categories.filter(c => c.parentId === bulkMoveTargetCatId).length > 0 && (
                   <div>
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1.5">Target Sub-folder (Optional)</label>
                      <select
                        value={bulkMoveTargetSubCatId}
                        onChange={(e) => setBulkMoveTargetSubCatId(e.target.value)}
                        className={`w-full p-3 rounded-xl border text-xs font-bold outline-none transition-all ${
                          isDarkMode
                            ? 'bg-slate-800 border-slate-700 text-white focus:border-emerald-500'
                            : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-emerald-500'
                        }`}
                      >
                        <option value="">None (Place in main folder)</option>
                        {categories.filter(c => c.parentId === bulkMoveTargetCatId).map(sub => (
                          <option key={sub.id} value={sub.id}>{sub.icon || '📁'} {sub.name}</option>
                        ))}
                      </select>
                   </div>
                 )}
              </div>

              <div className="flex items-center gap-2">
                 <button
                   onClick={() => setShowBulkMoveModal(false)}
                   className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                 >
                   Cancel
                 </button>
                 <button
                   onClick={handleBulkMoveQuizzes}
                   className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-500/20 transition-all flex items-center justify-center gap-1.5"
                 >
                   <FolderPlus size={14} /> Move Here
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* POSITION REORDERING MODAL */}
      {positionTargetQuiz && (
        <div className="fixed inset-0 z-[1000] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
           <div className="bg-white dark:bg-slate-900 w-full max-w-sm p-6 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 relative animate-in zoom-in-95 duration-200">
              <button 
                onClick={() => setPositionTargetQuiz(null)} 
                className="absolute top-5 right-5 text-slate-400 hover:text-red-500 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                 <X size={18} />
              </button>

              <div className="flex items-center gap-3 mb-4">
                 <div className="w-10 h-10 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-black text-sm">
                    <ArrowUpDown size={18} />
                 </div>
                 <div className="min-w-0">
                    <h3 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white truncate">Change Quiz Position</h3>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                       Current Rank: #{library.findIndex(item => item.id === positionTargetQuiz.id) + 1} of {library.length}
                    </p>
                 </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 mb-4">
                 <h4 className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">{positionTargetQuiz.title}</h4>
              </div>

              <div className="mb-5">
                 <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1.5">New Position Rank (1 to {library.length})</label>
                 <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPositionInputValue(prev => Math.max(1, prev - 1))}
                      className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-sm flex items-center justify-center transition-colors"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={library.length}
                      value={positionInputValue}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        if (!isNaN(val)) setPositionInputValue(val);
                      }}
                      className={`flex-1 text-center py-2 px-3 rounded-xl border text-sm font-black outline-none transition-all ${
                        isDarkMode
                          ? 'bg-slate-800 border-slate-700 text-white focus:border-blue-500'
                          : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-500'
                      }`}
                    />
                    <button
                      onClick={() => setPositionInputValue(prev => Math.min(library.length, prev + 1))}
                      className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-sm flex items-center justify-center transition-colors"
                    >
                      +
                    </button>
                 </div>

                 {/* Quick Jump Buttons */}
                 <div className="flex items-center justify-between gap-2 mt-2">
                    <button
                      onClick={() => setPositionInputValue(1)}
                      className="px-2.5 py-1 rounded-lg text-[8.5px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                    >
                      Top (#1)
                    </button>
                    <button
                      onClick={() => setPositionInputValue(Math.round(library.length / 2))}
                      className="px-2.5 py-1 rounded-lg text-[8.5px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                    >
                      Middle (#{Math.round(library.length / 2)})
                    </button>
                    <button
                      onClick={() => setPositionInputValue(library.length)}
                      className="px-2.5 py-1 rounded-lg text-[8.5px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                    >
                      Bottom (#{library.length})
                    </button>
                 </div>
              </div>

              <div className="flex items-center gap-2">
                 <button
                   onClick={() => setPositionTargetQuiz(null)}
                   className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                 >
                   Cancel
                 </button>
                 <button
                   onClick={() => setExactQuizPosition(positionTargetQuiz.id, positionInputValue)}
                   className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-1"
                 >
                   Apply Position
                 </button>
              </div>
           </div>
        </div>
      )}
      {/* RENAME / EDIT FOLDER MODAL */}
      {folderToEdit && (
        <div className="fixed inset-0 z-[1000] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md p-6 sm:p-7 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 relative animate-in zoom-in-95 duration-200">
            <button 
              onClick={() => setFolderToEdit(null)} 
              className="absolute top-5 right-5 text-slate-400 hover:text-red-500 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Edit2 size={20} />
              </div>
              <div>
                <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">Rename Folder</h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Update folder title and emoji
                </p>
              </div>
            </div>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Folder Name</label>
                <input 
                  type="text"
                  value={editFolderName}
                  onChange={e => setEditFolderName(e.target.value)}
                  placeholder="Folder name"
                  className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500/50"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Icon / Emoji</label>
                <div className="grid grid-cols-7 gap-1.5 max-h-24 overflow-y-auto p-1 border rounded-2xl dark:border-slate-800">
                  {['📁', '🌍', '⚛️', '📜', '⚖️', '📍', '🔬', '🧪', '💻', '📐', '🧬', '🚀', '🎨', '🎶', '🧠', '📈', '🏥', '⚽', '🌱', '⚙️', '📚'].map(emoji => (
                    <button
                      key={emoji}
                      onClick={() => setEditFolderIcon(emoji)}
                      type="button"
                      className={`p-2 rounded-xl text-base transition-all ${editFolderIcon === emoji ? 'bg-blue-500/20 ring-2 ring-blue-500' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setFolderToEdit(null)}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateFolder}
                disabled={!editFolderName.trim()}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-500/20 disabled:opacity-50 transition-all flex items-center justify-center gap-1 cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE FOLDER CONFIRMATION MODAL */}
      {folderToDelete && (
        <div className="fixed inset-0 z-[1000] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-sm p-6 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 relative animate-in zoom-in-95 duration-200">
            <button 
              onClick={() => setFolderToDelete(null)} 
              className="absolute top-5 right-5 text-slate-400 hover:text-red-500 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center shrink-0">
                <Trash2 size={22} />
              </div>
              <div>
                <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">Delete Folder?</h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {folderToDelete.icon || '📁'} {folderToDelete.name}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-5">
              Are you sure you want to delete this folder? This folder and all tests inside will be <strong>permanently deleted</strong> from MongoDB and device storage.
            </p>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setFolderToDelete(null)}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteFolder(folderToDelete.id)}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white shadow-md shadow-red-500/20 transition-all flex items-center justify-center gap-1 cursor-pointer"
              >
                <Trash2 size={13} /> Delete Folder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD QUIZZES TO FOLDER MODAL */}
      {showAddQuizzesToFolderModal && (
        <div className="fixed inset-0 z-[1000] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg p-6 sm:p-7 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 relative animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]">
            <button 
              onClick={() => {
                setShowAddQuizzesToFolderModal(false);
                setSelectedQuizIdsToAdd([]);
              }} 
              className="absolute top-5 right-5 text-slate-400 hover:text-red-500 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-4 shrink-0">
              <div className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <FolderPlus size={22} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white truncate">
                  Add to "{categories.find(c => c.id === selectedCategoryFilter)?.name || 'Folder'}"
                </h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Select quizzes to move into this folder
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                {selectedQuizIdsToAdd.length} selected
              </span>
              <button
                onClick={() => {
                  const availableQuizzes = library.filter(q => q.categoryId !== selectedCategoryFilter);
                  if (selectedQuizIdsToAdd.length === availableQuizzes.length) {
                    setSelectedQuizIdsToAdd([]);
                  } else {
                    setSelectedQuizIdsToAdd(availableQuizzes.map(q => q.id));
                  }
                }}
                className="text-[10px] font-bold text-blue-500 hover:underline cursor-pointer"
              >
                {selectedQuizIdsToAdd.length === library.filter(q => q.categoryId !== selectedCategoryFilter).length ? 'Deselect All' : 'Select All'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0">
              {library.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 font-bold uppercase tracking-wider">
                  No quizzes in library
                </div>
              ) : (
                library.map(q => {
                  const isAlreadyIn = q.categoryId === selectedCategoryFilter;
                  const isChecked = selectedQuizIdsToAdd.includes(q.id);

  return (
                    <div
                      key={q.id}
                      onClick={() => {
                        if (isChecked) {
                          setSelectedQuizIdsToAdd(prev => prev.filter(id => id !== q.id));
                        } else {
                          setSelectedQuizIdsToAdd(prev => [...prev, q.id]);
                        }
                      }}
                      className={`p-3 rounded-2xl border cursor-pointer flex items-center justify-between gap-3 transition-all ${
                        isChecked
                          ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400/80 shadow-xs'
                          : isDarkMode
                            ? 'bg-slate-800/60 border-slate-700/60 hover:bg-slate-800'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
                          isChecked ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 dark:border-slate-600'
                        }`}>
                          {isChecked && <Check size={12} />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                            {q.title || 'Untitled Quiz'}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                            {q.questions?.length || 0} Questions {isAlreadyIn ? '• Currently in this folder' : ''}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-center gap-2 mt-4 pt-3 border-t dark:border-slate-800 shrink-0">
              <button
                onClick={() => {
                  setShowAddQuizzesToFolderModal(false);
                  setSelectedQuizIdsToAdd([]);
                }}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                Cancel
              </button>
              <button
                disabled={selectedQuizIdsToAdd.length === 0}
                onClick={() => handleAddQuizzesToFolder(selectedCategoryFilter, selectedQuizIdsToAdd)}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-500/20 disabled:opacity-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FolderPlus size={14} /> Add ({selectedQuizIdsToAdd.length})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const TabButton = ({ active, onClick, icon, label, isDarkMode }: any) => (
  <button 
    onClick={onClick} 
    className={`flex flex-col items-center justify-center py-1.5 px-2 sm:px-2.5 rounded-xl sm:rounded-2xl transition-all relative shrink-0 flex-1 max-w-[72px] active:scale-90 cursor-pointer ${
      active 
        ? 'text-blue-600 dark:text-blue-400 font-black' 
        : isDarkMode 
          ? 'text-slate-400 hover:text-slate-200' 
          : 'text-slate-500 hover:text-slate-900'
    }`}
  >
    <div className={`p-1 rounded-xl transition-transform ${active ? 'bg-blue-600/15 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 scale-110 shadow-xs' : 'text-current'}`}>
      {React.cloneElement(icon, { size: 17, strokeWidth: active ? 2.5 : 2, fill: active ? "currentColor" : "none" })}
    </div>
    <span className={`text-[9px] uppercase tracking-wider font-extrabold mt-0.5 leading-none transition-colors ${active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'}`}>
      {label}
    </span>
    {active && (
      <div className="absolute -bottom-1 w-3.5 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400 shadow-sm" />
    )}
  </button>
);

export default App;
