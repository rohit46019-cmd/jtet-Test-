import React, { useState, useEffect } from 'react';
import { Category, Quiz } from '../types';
import { 
  Trash2, Plus, Edit2, Check, X, Users, BookOpen, Shield, Trophy, 
  FolderPlus, FolderMinus, Tag, Image as ImageIcon, Timer, Target, Save, 
  CheckCircle2, AlertTriangle, MessageSquare, Sparkles,
  ChevronLeft, ChevronRight, HelpCircle, Bell as BellIcon, RefreshCcw, Send,
  Star, Eye, EyeOff, Copy, Download, FileUp, Database, Sliders, UserPlus, Ban, RotateCcw, ListFilter, Play, Search
} from 'lucide-react';
import { getTopicThumbnail, TopicImage } from '../lib/thumbnailHelper';
import { phoneStorageService } from '../services/phoneStorageService';
import { QuestionEditorModal } from './QuestionEditorModal';

interface AdminPanelProps {
  categories?: Category[];
  onCategoriesUpdated?: (cats: Category[]) => void;
  onQuizzesUpdated?: (quizzes: any[]) => void;
}

export default function AdminPanel({ categories: externalCategories, onCategoriesUpdated, onQuizzesUpdated }: AdminPanelProps = {}) {
  const [categories, setCategories] = useState<Category[]>(externalCategories && externalCategories.length > 0 ? externalCategories : []);
  const [users, setUsers] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'categories' | 'users' | 'quizzes' | 'settings' | 'reports' | 'notifications' | 'analytics'>('categories');
  const [newCatName, setNewCatName] = useState('');
  const [newCatThumbnail, setNewCatThumbnail] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('📁');
  const [parentCategoryId, setParentCategoryId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editThumbnail, setEditThumbnail] = useState('');
  const [editIcon, setEditIcon] = useState('📁');
  const [editingUserPts, setEditingUserPts] = useState<{ id: string; points: number } | null>(null);

  const predefinedIcons = ['📁', '🌍', '⚛️', '📜', '⚖️', '📍', '🔬', '🧪', '💻', '📐', '🧬', '🚀', '🎨', '🎶', '🧠', '📈', '🏥', '⚽', '🌱', '⚙️', '📚'];

  // Inline Subcategory Creation state
  const [addingSubToCatId, setAddingSubToCatId] = useState<string | null>(null);
  const [newSubCatName, setNewSubCatName] = useState('');
  const [newSubCatThumbnail, setNewSubCatThumbnail] = useState('');

  // Category Search & Filter
  const [categorySearchQuery, setCategorySearchQuery] = useState('');
  const [seedingLoading, setSeedingLoading] = useState(false);

  // Editing a reported question states
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [editQText, setEditQText] = useState('');
  const [editQOptions, setEditQOptions] = useState<string[]>(['', '', '', '']);
  const [editQCorrectIndex, setEditQCorrectIndex] = useState<number>(0);
  const [editQExplanation, setEditQExplanation] = useState('');
  const [isSavingReportEdit, setIsSavingReportEdit] = useState(false);

  // Quiz Rules Settings (Admin Only)
  const [positiveMarks, setPositiveMarks] = useState<number>(1);
  const [negativeMarks, setNegativeMarks] = useState<number>(0.25);
  const [timePerQuestion, setTimePerQuestion] = useState<number>(0); // seconds
  const [savingSettings, setSavingSettings] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Notifications state
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifType, setNotifType] = useState<'info' | 'warning' | 'success' | 'global'>('info');
  const [notifTarget, setNotifTarget] = useState('all');
  const [isSendingNotif, setIsSendingNotif] = useState(false);

  // Pagination States
  const [categoriesPage, setCategoriesPage] = useState(1);
  const [usersPage, setUsersPage] = useState(1);
  const [quizzesPage, setQuizzesPage] = useState(1);
  const [reportsPage, setReportsPage] = useState(1);
  const ITEMS_PER_PAGE = 6; // Compact list length

  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [selectedQuizzes, setSelectedQuizzes] = useState<string[]>([]);

  // Advanced Admin Rights States
  const [quizSearchQuery, setQuizSearchQuery] = useState('');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  
  // Modals for editing quiz and inspecting questions
  const [editingQuizModal, setEditingQuizModal] = useState<any | null>(null);
  const [inspectingQuizQuestions, setInspectingQuizQuestions] = useState<any | null>(null);
  const [editingQuestionModalData, setEditingQuestionModalData] = useState<{ question: any; index: number; quiz: any } | null>(null);
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(null);
  
  // Modals for user management
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newUserId, setNewUserId] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<'user' | 'admin'>('user');
  const [newUserPoints, setNewUserPoints] = useState(100);
  const [editingUserModal, setEditingUserModal] = useState<any | null>(null);

  // Backup & Restore
  const [backupExportSuccess, setBackupExportSuccess] = useState(false);

  // In-app Toast & Confirmation Modal (replaces native alert/confirm for Windows Desktop)
  const [adminToast, setAdminToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    isDanger?: boolean;
    onConfirm: () => void | Promise<void>;
  } | null>(null);

  const showAdminToast = (type: 'success' | 'error', text: string) => {
    setAdminToast({ type, text });
    setTimeout(() => {
      setAdminToast(prev => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const handleBulkDeleteUsers = () => {
    if (!selectedUsers.length) return;
    setPendingConfirm({
      title: 'Delete Selected Users',
      message: `Delete ${selectedUsers.length} selected users? This action cannot be undone.`,
      confirmLabel: 'Delete Users',
      isDanger: true,
      onConfirm: async () => {
        setLoading(true);
        try {
          for (const id of selectedUsers) {
            await fetch(`/api/users/${id}`, { method: 'DELETE' });
          }
          setUsers(prev => prev.filter(u => !selectedUsers.includes(u.id)));
          setSelectedUsers([]);
          showAdminToast('success', 'Selected users deleted.');
        } catch (e) {
          console.error(e);
          showAdminToast('error', 'Failed to delete selected users.');
        }
        setLoading(false);
      }
    });
  };

  const handleBulkDeleteQuizzes = () => {
    if (!selectedQuizzes.length) return;
    setPendingConfirm({
      title: 'Delete Selected Quizzes',
      message: `Delete ${selectedQuizzes.length} selected quizzes from cloud?`,
      confirmLabel: 'Delete Quizzes',
      isDanger: true,
      onConfirm: async () => {
        setLoading(true);
        try {
          for (const id of selectedQuizzes) {
            await fetch(`/api/quizzes/${id}`, { method: 'DELETE' });
          }
          const updated = quizzes.filter(q => !selectedQuizzes.includes(q.id));
          setQuizzes(updated);
          phoneStorageService.saveItem('qf_lib_v4', updated);
          setSelectedQuizzes([]);
          showAdminToast('success', 'Selected quizzes deleted.');
        } catch (e) {
          console.error(e);
          showAdminToast('error', 'Failed to delete selected quizzes.');
        }
        setLoading(false);
      }
    });
  };

  const generateSafeId = (prefix = 'cat') => {
    if (typeof crypto !== 'undefined' && crypto?.randomUUID) {
      return crypto.randomUUID();
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  };

  useEffect(() => {
    if (externalCategories && externalCategories.length > 0) {
      setCategories(externalCategories);
    }
  }, [externalCategories]);

  useEffect(() => {
    fetchAll();
    fetchQuizConfig();
  }, []);

  const syncCategories = (updatedCats: Category[]) => {
    setCategories(updatedCats);
    localStorage.setItem('qf_categories', JSON.stringify(updatedCats));
    if (onCategoriesUpdated) {
      onCategoriesUpdated(updatedCats);
    }
  };

  const fetchQuizConfig = async () => {
    try {
      const res = await fetch('/api/settings/quiz_config');
      if (res.ok) {
        const data = await res.json();
        if (data.positiveMarks !== undefined) setPositiveMarks(Number(data.positiveMarks));
        if (data.negativeMarks !== undefined) setNegativeMarks(Number(data.negativeMarks));
        if (data.timePerQuestion !== undefined) setTimePerQuestion(Number(data.timePerQuestion));
      }
    } catch (e) {
      console.error("Failed to load quiz config", e);
    }
  };

  const handleSaveQuizConfig = async () => {
    setSavingSettings(true);
    setSaveSuccess(false);
    try {
      await fetch('/api/settings/quiz_config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          positiveMarks: Number(positiveMarks),
          negativeMarks: Number(negativeMarks),
          timePerQuestion: Number(timePerQuestion),
        })
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (e) {
      console.error("Failed to save quiz config", e);
    }
    setSavingSettings(false);
  };

  const fetchAll = async () => {
    try {
      const [catRes, userRes, quizRes, reportRes] = await Promise.all([
        fetch('/api/categories'),
        fetch('/api/users'),
        fetch('/api/quizzes'),
        fetch('/api/reports')
      ]);

      if (catRes.ok) {
        const catData = await catRes.json();
        if (catData && Array.isArray(catData) && catData.length > 0) {
          syncCategories(catData);
        } else {
          // Check local storage if empty
          const savedCats = localStorage.getItem('qf_categories');
          if (savedCats) {
            const parsed = JSON.parse(savedCats);
            if (parsed.length > 0) syncCategories(parsed);
          }
        }
      }
      if (userRes.ok) {
        const userData = await userRes.json();
        setUsers(userData);
      }
      if (quizRes.ok) {
        const quizData = await quizRes.json();
        setQuizzes(quizData);
        phoneStorageService.saveItem('qf_lib_v4', quizData);
      }
      if (reportRes && reportRes.ok) {
        const reportData = await reportRes.json();
        setReports(reportData);
      }
    } catch (e) {
      console.error("Admin fetch error, checking local fallback:", e);
      const savedCats = localStorage.getItem('qf_categories');
      if (savedCats) syncCategories(JSON.parse(savedCats));
      const savedLib = localStorage.getItem('qf_lib_v4');
      if (savedLib) setQuizzes(JSON.parse(savedLib));
    }
  };

  const handleCreateCategory = async () => {
    if (!newCatName.trim()) return;
    setLoading(true);
    const thumb = newCatThumbnail.trim() || getTopicThumbnail(newCatName.trim());
    const newCat = {
      id: generateSafeId(parentCategoryId ? 'sub' : 'cat'),
      name: newCatName.trim(),
      parentId: parentCategoryId ? String(parentCategoryId).trim() : null,
      thumbnailUrl: thumb,
      icon: newCatIcon,
      color: '#' + Math.floor(Math.random()*16777215).toString(16),
      createdAt: Date.now()
    };

    // Instant local UI
    const updated = [...categories, newCat];
    syncCategories(updated);

    try {
      await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newCat)
      });
      setNewCatName('');
      setNewCatThumbnail('');
      setNewCatIcon('📁');
      setParentCategoryId('');
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const handleCreateSubCategory = async (parentId: string) => {
    if (!newSubCatName.trim()) return;
    setLoading(true);
    const thumb = newSubCatThumbnail.trim() || getTopicThumbnail(newSubCatName.trim());
    const newSubCat = {
      id: generateSafeId('sub'),
      name: newSubCatName.trim(),
      parentId: String(parentId).trim(),
      thumbnailUrl: thumb,
      color: '#' + Math.floor(Math.random()*16777215).toString(16),
      createdAt: Date.now()
    };

    const updated = [...categories, newSubCat];
    syncCategories(updated);

    try {
      await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSubCat)
      });
      setNewSubCatName('');
      setNewSubCatThumbnail('');
      setAddingSubToCatId(null);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const handleSeedDefaultCategories = async () => {
    setSeedingLoading(true);
    const starterCategories: Category[] = [
      { id: 'cat_gk', name: 'General Knowledge', parentId: null, icon: '🌍', createdAt: Date.now() },
      { id: 'cat_sci', name: 'Science', parentId: null, icon: '⚛️', createdAt: Date.now() },
      { id: 'cat_hist', name: 'History', parentId: null, icon: '📜', createdAt: Date.now() },
      { id: 'cat_geo', name: 'Geography', parentId: null, icon: '📍', createdAt: Date.now() },
      { id: 'cat_tech', name: 'Technology', parentId: null, icon: '💻', createdAt: Date.now() }
    ];

    try {
      // First try to fetch existing
      const res = await fetch('/api/categories');
      if (res.ok) {
        const data = await res.json();
        if (data && data.length > 0) {
          syncCategories(data);
          setSeedingLoading(false);
          return;
        }
      }

      // If empty, seed from starter
      for (const cat of starterCategories) {
        await fetch('/api/categories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cat)
        });
      }
      syncCategories(starterCategories);
      showAdminToast('success', 'Starter categories seeded successfully.');
    } catch (e) {
      console.error('Failed to reload starter categories:', e);
      showAdminToast('error', 'Failed to seed starter categories.');
    }
    setSeedingLoading(false);
  };

  const handleClearAllCategories = () => {
    setPendingConfirm({
      title: 'Clear All Categories',
      message: 'CRITICAL ACTION: Delete ALL categories from Cloud Database? This cannot be undone.',
      confirmLabel: 'Delete All',
      isDanger: true,
      onConfirm: async () => {
        setLoading(true);
        try {
          for (const cat of categories) {
            await fetch(`/api/categories/${cat.id}`, { method: 'DELETE' });
          }
          syncCategories([]);
          showAdminToast('success', 'All categories cleared.');
        } catch (e) {
          console.error(e);
          showAdminToast('error', 'Failed to clear categories.');
        }
        setLoading(false);
      }
    });
  };

  const handleClearAllQuizzes = () => {
    setPendingConfirm({
      title: 'Clear All Cloud Quizzes',
      message: 'CRITICAL ACTION: Delete ALL cloud quizzes? This cannot be undone.',
      confirmLabel: 'Delete All',
      isDanger: true,
      onConfirm: async () => {
        setLoading(true);
        try {
          for (const quiz of quizzes) {
            await fetch(`/api/quizzes/${quiz.id}`, { method: 'DELETE' });
          }
          setQuizzes([]);
          phoneStorageService.saveItem('qf_lib_v4', []);
          showAdminToast('success', 'All cloud quizzes cleared.');
        } catch (e) {
          console.error(e);
          showAdminToast('error', 'Failed to clear cloud quizzes.');
        }
        setLoading(false);
      }
    });
  };

  const handleDeleteCategory = (id: string) => {
    setPendingConfirm({
      title: 'Delete Category',
      message: 'Delete this category? All subcategories will also be affected.',
      confirmLabel: 'Delete',
      isDanger: true,
      onConfirm: async () => {
        const updated = categories.filter(c => c.id !== id && c.parentId !== id);
        syncCategories(updated);

        try {
          await fetch(`/api/categories/${id}`, { method: 'DELETE' });
          showAdminToast('success', 'Category deleted.');
        } catch (e) {
          console.error(e);
        }
      }
    });
  };

  const handleUpdateCategory = async (id: string) => {
    if (!editName.trim()) return;
    const updated = categories.map(c => c.id === id ? {
      ...c,
      name: editName.trim(),
      thumbnailUrl: editThumbnail.trim() || getTopicThumbnail(editName.trim()),
      icon: editIcon
    } : c);
    syncCategories(updated);
    setEditingId(null);

    try {
      await fetch(`/api/categories/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName.trim(),
          thumbnailUrl: editThumbnail.trim() || getTopicThumbnail(editName.trim()),
          icon: editIcon
        })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleAssignQuizCategory = async (quizId: string, categoryId: string, subCategoryId: string = '') => {
    setQuizzes(prev => prev.map(q => q.id === quizId ? { ...q, categoryId, subCategoryId } : q));
    const savedLib = localStorage.getItem('qf_lib_v4');
    if (savedLib) {
      const lib = JSON.parse(savedLib);
      const updated = lib.map((q: any) => q.id === quizId ? { ...q, categoryId, subCategoryId } : q);
      phoneStorageService.saveItem('qf_lib_v4', updated);
    }

    try {
      await fetch(`/api/quizzes/${quizId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId: categoryId || '', subCategoryId: subCategoryId || '' })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteQuiz = (id: string) => {
    setPendingConfirm({
      title: 'Delete Cloud Quiz',
      message: 'Delete this public quiz from MongoDB cloud?',
      confirmLabel: 'Delete Quiz',
      isDanger: true,
      onConfirm: async () => {
        const updated = quizzes.filter(q => q.id !== id);
        setQuizzes(updated);
        phoneStorageService.saveItem('qf_lib_v4', updated);

        try {
          await fetch(`/api/quizzes/${id}`, { method: 'DELETE' });
          showAdminToast('success', 'Quiz deleted from cloud.');
        } catch (e) {
          console.error(e);
        }
      }
    });
  };

  const handleToggleAdmin = async (userId: string, currentRole: string) => {
    const newRole = currentRole === 'admin' ? 'user' : 'admin';
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
    try {
      await fetch(`/api/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleUpdatePoints = async (userId: string, pts: number) => {
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, totalPoints: Number(pts) } : u));
    setEditingUserPts(null);
    try {
      await fetch(`/api/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ totalPoints: Number(pts) })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteUser = (userId: string) => {
    setPendingConfirm({
      title: 'Delete User Profile',
      message: 'Delete this user profile permanently?',
      confirmLabel: 'Delete User',
      isDanger: true,
      onConfirm: async () => {
        setUsers(prev => prev.filter(u => u.id !== userId));
        try {
          await fetch(`/api/users/${userId}`, { method: 'DELETE' });
          showAdminToast('success', 'User profile deleted.');
        } catch (e) {
          console.error(e);
        }
      }
    });
  };

  // --- ADVANCED ADMIN CONTROLS FOR QUIZZES ---
  const handleToggleFeaturedQuiz = async (quizId: string, currentFeatured: boolean) => {
    const nextVal = !currentFeatured;
    const updated = quizzes.map(q => q.id === quizId ? { ...q, isFeatured: nextVal } : q);
    setQuizzes(updated);
    phoneStorageService.saveItem('qf_lib_v4', updated);

    try {
      await fetch(`/api/quizzes/${quizId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isFeatured: nextVal })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleTogglePublishQuiz = async (quizId: string, currentPublished: boolean) => {
    const nextVal = !currentPublished;
    const updated = quizzes.map(q => q.id === quizId ? { ...q, isPublished: nextVal } : q);
    setQuizzes(updated);
    phoneStorageService.saveItem('qf_lib_v4', updated);

    try {
      await fetch(`/api/quizzes/${quizId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublished: nextVal })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveQuizModal = async () => {
    if (!editingQuizModal || !editingQuizModal.title?.trim()) return;
    const qId = editingQuizModal.id;
    const updatedQuiz = {
      ...editingQuizModal,
      title: editingQuizModal.title.trim(),
      description: editingQuizModal.description?.trim() || '',
      categoryId: editingQuizModal.categoryId || '',
      subCategoryId: editingQuizModal.subCategoryId || '',
      timePerQuestion: Number(editingQuizModal.timePerQuestion || 0),
      positiveMarks: Number(editingQuizModal.positiveMarks || 1),
      negativeMarks: Number(editingQuizModal.negativeMarks || 0.25),
      updatedAt: Date.now()
    };

    const updated = quizzes.map(q => q.id === qId ? updatedQuiz : q);
    setQuizzes(updated);
    phoneStorageService.saveItem('qf_lib_v4', updated);
    setEditingQuizModal(null);

    try {
      await fetch(`/api/quizzes/${qId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedQuiz)
      });
      showAdminToast('success', 'Quiz details updated successfully.');
    } catch (e) {
      console.error(e);
      showAdminToast('error', 'Failed to save quiz updates to server.');
    }
  };

  const handleDuplicateQuiz = async (sourceQuiz: any) => {
    const newId = generateSafeId('quiz');
    const cloned = {
      ...sourceQuiz,
      id: newId,
      title: `${sourceQuiz.title} (Copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    delete cloned._id;

    const updated = [cloned, ...quizzes];
    setQuizzes(updated);
    phoneStorageService.saveItem('qf_lib_v4', updated);

    try {
      await fetch('/api/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cloned)
      });
      showAdminToast('success', 'Quiz cloned successfully.');
    } catch (e) {
      console.error(e);
      showAdminToast('error', 'Failed to clone quiz to server.');
    }
  };

  const handleExportQuizJson = (quiz: any) => {
    const cleanQuiz = {
      title: quiz.title,
      description: quiz.description || '',
      timePerQuestion: quiz.timePerQuestion || 0,
      positiveMarks: quiz.positiveMarks || 1,
      negativeMarks: quiz.negativeMarks || 0.25,
      questions: quiz.questions || []
    };
    const blob = new Blob([JSON.stringify(cleanQuiz, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(quiz.title || 'quiz').replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

    const handleAddNewQuestionToInspectedQuiz = async () => {
    if (!inspectingQuizQuestions) return;
    const quizId = inspectingQuizQuestions.id;
    const newQuestionObj = {
      id: 'q_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      question: 'New Question Statement',
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctAnswerIndex: 0,
      explanation: 'Detailed solution explanation here.'
    };
    const questions = [...(inspectingQuizQuestions.questions || []), newQuestionObj];
    const updatedQuiz = { ...inspectingQuizQuestions, questions, updatedAt: Date.now() };
    setInspectingQuizQuestions(updatedQuiz);
    const updated = quizzes.map(q => q.id === quizId ? updatedQuiz : q);
    setQuizzes(updated);
    phoneStorageService.saveItem('qf_lib_v4', updated);
    onQuizzesUpdated?.(updated);

    try {
      await fetch(`/api/quizzes/${quizId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questions, updatedAt: Date.now() })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteQuestionFromInspectedQuiz = (qIndex: number) => {
    if (!inspectingQuizQuestions) return;
    if ((inspectingQuizQuestions.questions || []).length <= 1) {
      showAdminToast('error', 'A quiz must have at least 1 question.');
      return;
    }
    setPendingConfirm({
      title: 'Delete Question',
      message: `Delete question #${qIndex + 1} from this quiz?`,
      confirmLabel: 'Delete Question',
      isDanger: true,
      onConfirm: async () => {
        const quizId = inspectingQuizQuestions.id;
        const questions = inspectingQuizQuestions.questions.filter((_: any, i: number) => i !== qIndex);
        const updatedQuiz = { ...inspectingQuizQuestions, questions, updatedAt: Date.now() };
        setInspectingQuizQuestions(updatedQuiz);
        const updated = quizzes.map(q => q.id === quizId ? updatedQuiz : q);
        setQuizzes(updated);
        phoneStorageService.saveItem('qf_lib_v4', updated);
        onQuizzesUpdated?.(updated);

        try {
          await fetch(`/api/quizzes/${quizId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ questions, updatedAt: Date.now() })
          });
          showAdminToast('success', `Question #${qIndex + 1} deleted.`);
        } catch (e) {
          console.error(e);
        }
      }
    });
  };

  const handleSaveInspectedQuestion = async (qIndex: number, newQuestionObj: any) => {
    if (!inspectingQuizQuestions) return;
    const quizId = inspectingQuizQuestions.id;
    const questions = [...(inspectingQuizQuestions.questions || [])];
    questions[qIndex] = newQuestionObj;

    const updatedQuiz = {
      ...inspectingQuizQuestions,
      questions,
      updatedAt: Date.now()
    };

    setInspectingQuizQuestions(updatedQuiz);
    const updated = quizzes.map(q => q.id === quizId ? updatedQuiz : q);
    setQuizzes(updated);
    phoneStorageService.saveItem('qf_lib_v4', updated);
    onQuizzesUpdated?.(updated);
    setEditingQuestionIdx(null);
    setEditingQuestionModalData(null);

    try {
      await fetch(`/api/quizzes/${quizId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questions })
      });
    } catch (e) {
      console.error(e);
    }
  };

  // --- ADVANCED ADMIN CONTROLS FOR USERS ---
  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserId.trim()) return;
    const cleanId = newUserId.trim().replace(/\s+/g, '_');
    const email = newUserEmail.trim() || `${cleanId}@quizflash.app`;
    const name = newUserName.trim() || cleanId;

    const newUserObj = {
      id: cleanId,
      name,
      email,
      role: newUserRole,
      totalPoints: Number(newUserPoints) || 0,
      questionsAttempted: 0,
      correctAnswers: 0,
      createdAt: Date.now(),
      lastActive: Date.now()
    };

    setUsers(prev => [newUserObj, ...prev.filter(u => u.id !== cleanId)]);
    setShowCreateUserModal(false);
    setNewUserId('');
    setNewUserName('');
    setNewUserEmail('');
    setNewUserPoints(100);

    try {
      await fetch('/api/users/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUserObj)
      });
      showAdminToast('success', `User "${name}" (ID: ${cleanId}) created successfully.`);
    } catch (e) {
      console.error(e);
      showAdminToast('error', 'Failed to register user in backend.');
    }
  };

  const handleSaveUserModal = async () => {
    if (!editingUserModal) return;
    const uId = editingUserModal.id;
    const updated = users.map(u => u.id === uId ? editingUserModal : u);
    setUsers(updated);
    setEditingUserModal(null);

    try {
      await fetch(`/api/users/${uId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editingUserModal.name,
          email: editingUserModal.email,
          role: editingUserModal.role,
          totalPoints: Number(editingUserModal.totalPoints) || 0,
          isBanned: editingUserModal.isBanned || false
        })
      });
      showAdminToast('success', 'User details saved.');
    } catch (e) {
      console.error(e);
      showAdminToast('error', 'Failed to save user details.');
    }
  };

  const handleToggleBanUser = async (user: any) => {
    const nextBan = !user.isBanned;
    setUsers(prev => prev.map(u => u.id === user.id ? { ...u, isBanned: nextBan } : u));
    try {
      await fetch(`/api/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isBanned: nextBan })
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleResetUserStats = (userId: string) => {
    setPendingConfirm({
      title: 'Reset User Stats',
      message: 'Reset this user points, test attempts, and scores to 0?',
      confirmLabel: 'Reset to Zero',
      isDanger: true,
      onConfirm: async () => {
        setUsers(prev => prev.map(u => u.id === userId ? { ...u, totalPoints: 0, questionsAttempted: 0, correctAnswers: 0 } : u));
        try {
          await fetch(`/api/users/${userId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ totalPoints: 0, questionsAttempted: 0, correctAnswers: 0 })
          });
          showAdminToast('success', 'User stats reset to zero.');
        } catch (e) {
          console.error(e);
        }
      }
    });
  };

  // --- SYSTEM BACKUP & RESTORE ---
  const handleExportDatabaseBackup = () => {
    const backupData = {
      version: '4.0',
      exportedAt: new Date().toISOString(),
      categories,
      quizzes,
      users,
      config: {
        positiveMarks,
        negativeMarks,
        timePerQuestion
      }
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quizflash_complete_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupExportSuccess(true);
    setTimeout(() => setBackupExportSuccess(false), 3000);
  };

  const handleImportDatabaseBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        setPendingConfirm({
          title: 'Restore Backup',
          message: `Restore backup containing ${parsed.quizzes?.length || 0} quizzes and ${parsed.categories?.length || 0} categories?`,
          confirmLabel: 'Restore Now',
          isDanger: false,
          onConfirm: async () => {
            if (Array.isArray(parsed.categories) && parsed.categories.length > 0) {
              syncCategories(parsed.categories);
              for (const cat of parsed.categories) {
                await fetch('/api/categories', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(cat)
                }).catch(() => {});
              }
            }

            if (Array.isArray(parsed.quizzes) && parsed.quizzes.length > 0) {
              setQuizzes(parsed.quizzes);
              phoneStorageService.saveItem('qf_lib_v4', parsed.quizzes);
              for (const q of parsed.quizzes) {
                await fetch('/api/quizzes', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(q)
                }).catch(() => {});
              }
            }

            showAdminToast('success', 'Backup restored successfully into database.');
          }
        });
      } catch (err: any) {
        showAdminToast('error', 'Invalid backup JSON format: ' + err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const startEditingReport = (report: any) => {
    setEditingReportId(report.id);
    setEditQText(report.questionText);
    setEditQOptions(report.options && report.options.length ? [...report.options] : ['', '', '', '']);
    setEditQCorrectIndex(report.correctAnswerIndex ?? 0);
    setEditQExplanation(report.explanation || '');
  };

  const cancelEditingReport = () => {
    setEditingReportId(null);
    setEditQText('');
    setEditQOptions(['', '', '', '']);
    setEditQCorrectIndex(0);
    setEditQExplanation('');
  };

  const handleSaveReportEdit = async (report: any) => {
    setIsSavingReportEdit(true);
    try {
      const quizToEdit = quizzes.find(q => q.id === report.quizId);
      if (!quizToEdit) {
        showAdminToast('error', 'Quiz not found. It might have been deleted.');
        setIsSavingReportEdit(false);
        return;
      }

      const updatedQuestions = quizToEdit.questions.map((q: any) => {
        if (q.id === report.questionId || q.question === report.questionText) {
          return {
            ...q,
            question: editQText,
            options: editQOptions,
            correctAnswerIndex: editQCorrectIndex,
            explanation: editQExplanation
          };
        }
        return q;
      });

      const updatedQuiz = {
        ...quizToEdit,
        questions: updatedQuestions,
        updatedAt: Date.now()
      };

      const saveRes = await fetch(`/api/quizzes/${report.quizId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedQuiz)
      });

      if (saveRes.ok) {
        await fetch(`/api/reports/${report.id}`, {
          method: 'DELETE'
        });

        const savedLib = localStorage.getItem('qf_lib_v4');
        if (savedLib) {
          const lib = JSON.parse(savedLib);
          const updatedLib = lib.map((q: any) => q.id === report.quizId ? updatedQuiz : q);
          phoneStorageService.saveItem('qf_lib_v4', updatedLib);
        }

        await fetchAll();
        setEditingReportId(null);
        showAdminToast('success', 'Question updated and report resolved.');
      } else {
        showAdminToast('error', 'Failed to save updated quiz.');
      }
    } catch (err) {
      console.error(err);
      showAdminToast('error', 'Failed to save changes.');
    } finally {
      setIsSavingReportEdit(false);
    }
  };

  const handleDeleteReport = (reportId: string) => {
    setPendingConfirm({
      title: 'Dismiss Report',
      message: 'Resolve and dismiss this user report?',
      confirmLabel: 'Dismiss Report',
      isDanger: false,
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/reports/${reportId}`, {
            method: 'DELETE'
          });
          if (res.ok) {
            setReports(prev => prev.filter(r => r.id !== reportId));
            showAdminToast('success', 'Report dismissed.');
          }
        } catch (e) {
          console.error(e);
        }
      }
    });
  };

  const handleSendNotification = async () => {
    if (!notifTitle.trim() || !notifMessage.trim()) return;
    setIsSendingNotif(true);
    try {
      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: notifTitle,
          message: notifMessage,
          type: notifType,
          targetUserId: notifTarget
        })
      });
      if (res.ok) {
        showAdminToast('success', 'Notification sent successfully.');
        setNotifTitle('');
        setNotifMessage('');
      } else {
        showAdminToast('error', 'Failed to send notification.');
      }
    } catch (e) {
      console.error(e);
      showAdminToast('error', 'Error sending notification.');
    } finally {
      setIsSendingNotif(false);
    }
  };

  // Robust category hierarchy detection
  const isMainCat = (c: any) => !c.parentId || c.parentId === '' || c.parentId === 'null' || c.parentId === null || c.parentId === undefined;
  const mainCategories = categories.filter(isMainCat);
  const getSubCategories = (catId: string) => categories.filter((c: any) => c.parentId && String(c.parentId).trim() === String(catId).trim());
  const orphanedSubCategories = categories.filter((c: any) => !isMainCat(c) && !mainCategories.some(m => String(m.id).trim() === String(c.parentId).trim()));
  const totalSubCategoriesCount = categories.length - mainCategories.length;

  // Filtered by search query if any
  const filteredMainCategories = categorySearchQuery.trim()
    ? mainCategories.filter(cat => {
        const q = categorySearchQuery.toLowerCase();
        const subs = getSubCategories(cat.id);
        return cat.name.toLowerCase().includes(q) || subs.some(s => s.name.toLowerCase().includes(q));
      })
    : mainCategories;

  // Dynamic Pagination Computing
  const activeCategoriesPage = Math.min(categoriesPage, Math.max(1, Math.ceil(filteredMainCategories.length / ITEMS_PER_PAGE)));
  const paginatedMainCategories = filteredMainCategories.slice((activeCategoriesPage - 1) * ITEMS_PER_PAGE, activeCategoriesPage * ITEMS_PER_PAGE);

  // Filtered Users with Search
  const filteredUsers = userSearchQuery.trim()
    ? users.filter(u => {
        const q = userSearchQuery.toLowerCase();
        return (u.name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q) || (u.id || '').toLowerCase().includes(q);
      })
    : users;
  const activeUsersPage = Math.min(usersPage, Math.max(1, Math.ceil(filteredUsers.length / ITEMS_PER_PAGE)));
  const paginatedUsers = filteredUsers.slice((activeUsersPage - 1) * ITEMS_PER_PAGE, activeUsersPage * ITEMS_PER_PAGE);

  // Filtered Quizzes with Search
  const filteredQuizzes = quizSearchQuery.trim()
    ? quizzes.filter(q => {
        const query = quizSearchQuery.toLowerCase();
        return (q.title || '').toLowerCase().includes(query) || (q.id || '').toLowerCase().includes(query) || (q.description || '').toLowerCase().includes(query);
      })
    : quizzes;
  const activeQuizzesPage = Math.min(quizzesPage, Math.max(1, Math.ceil(filteredQuizzes.length / ITEMS_PER_PAGE)));
  const paginatedQuizzes = filteredQuizzes.slice((activeQuizzesPage - 1) * ITEMS_PER_PAGE, activeQuizzesPage * ITEMS_PER_PAGE);

  const activeReportsPage = Math.min(reportsPage, Math.max(1, Math.ceil(reports.length / 4)));
  const paginatedReports = reports.slice((activeReportsPage - 1) * 4, activeReportsPage * 4);

  // Elegant Mini Paginator UI Component
  const renderPagination = (currentPage: number, totalItems: number, onPageChange: (p: number) => void, itemsPerPage = ITEMS_PER_PAGE) => {
    const totalPages = Math.ceil(totalItems / itemsPerPage);
    if (totalPages <= 1) return null;

    return (
      <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[10px] select-text">
        <span className="text-slate-400 font-bold uppercase tracking-wider">
          Page {currentPage} of {totalPages} ({totalItems} total)
        </span>
        <div className="flex items-center gap-1">
          <button
            disabled={currentPage === 1}
            onClick={() => onPageChange(currentPage - 1)}
            className="p-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            title="Previous Page"
          >
            <ChevronLeft size={12} />
          </button>
          
          <div className="flex items-center gap-0.5">
            {Array.from({ length: totalPages }).map((_, idx) => {
              const pNum = idx + 1;
              if (totalPages > 5 && Math.abs(pNum - currentPage) > 1 && pNum !== 1 && pNum !== totalPages) {
                if (pNum === 2 || pNum === totalPages - 1) {
                  return <span key={pNum} className="px-0.5 text-slate-400 font-bold">.</span>;
                }
                return null;
              }
              return (
                <button
                  key={pNum}
                  onClick={() => onPageChange(pNum)}
                  className={`w-4.5 h-4.5 rounded text-[9px] font-black flex items-center justify-center transition-all ${currentPage === pNum ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-500 dark:text-slate-400'}`}
                >
                  {pNum}
                </button>
              );
            })}
          </div>

          <button
            disabled={currentPage === totalPages}
            onClick={() => onPageChange(currentPage + 1)}
            className="p-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            title="Next Page"
          >
            <ChevronRight size={12} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto p-3 sm:p-5 animate-in fade-in duration-200 pb-16 select-text text-slate-800 dark:text-slate-200">
      {/* Floating Admin Toast */}
      {adminToast && (
        <div
          className={`fixed top-16 right-4 z-[1250] px-4 py-2.5 rounded-xl border shadow-lg text-xs font-bold flex items-center gap-2.5 animate-in fade-in slide-in-from-top-2 ${
            adminToast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {adminToast.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          <span>{adminToast.text}</span>
          <button
            type="button"
            onClick={() => setAdminToast(null)}
            className="ml-1 p-0.5 rounded hover:bg-white/20"
            aria-label="Dismiss notification"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Vibrant Colorful Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-purple-950 p-4 sm:p-6 text-white shadow-xl border border-indigo-500/30 mb-5">
        <div className="absolute -right-10 -bottom-10 w-48 h-48 rounded-full bg-blue-500/20 blur-3xl pointer-events-none" />
        <div className="absolute right-32 -top-10 w-40 h-40 rounded-full bg-purple-500/20 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="p-2 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/30">
                <Shield size={20} />
              </span>
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white flex items-center gap-2">
                Admin Control Center
              </h2>
              <span className="px-2.5 py-0.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[9px] font-black uppercase tracking-widest rounded-full shadow-xs">
                Verified Admin
              </span>
            </div>
            <p className="text-slate-300 text-[10px] sm:text-xs font-medium max-w-lg leading-relaxed">
              Manage live database, multi-tier categories, student users, test rules, AI audit logs & notifications.
            </p>
          </div>

          {/* Colorful Navigation Tabs Bar */}
          <div className="w-full md:w-auto flex bg-slate-900/90 backdrop-blur-md p-1.5 rounded-2xl border border-white/10 gap-1 overflow-x-auto no-scrollbar shadow-inner self-stretch md:self-auto">
            {(['categories', 'users', 'quizzes', 'reports', 'settings', 'notifications', 'analytics'] as const).map((tab) => {
              const isActive = activeTab === tab;
              
              const tabThemes: Record<string, { active: string; idle: string; icon: React.ReactNode }> = {
                categories: {
                  active: 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/30 ring-1 ring-blue-400/30',
                  idle: 'text-blue-300 hover:bg-blue-950/40 hover:text-white',
                  icon: <FolderPlus size={12} />
                },
                users: {
                  active: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-500/30 ring-1 ring-emerald-400/30',
                  idle: 'text-emerald-300 hover:bg-emerald-950/40 hover:text-white',
                  icon: <Users size={12} />
                },
                quizzes: {
                  active: 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-md shadow-purple-500/30 ring-1 ring-purple-400/30',
                  idle: 'text-purple-300 hover:bg-purple-950/40 hover:text-white',
                  icon: <BookOpen size={12} />
                },
                reports: {
                  active: 'bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-md shadow-rose-500/30 ring-1 ring-rose-400/30',
                  idle: 'text-rose-300 hover:bg-rose-950/40 hover:text-white',
                  icon: <AlertTriangle size={12} />
                },
                settings: {
                  active: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md shadow-amber-500/30 ring-1 ring-amber-400/30',
                  idle: 'text-amber-300 hover:bg-amber-950/40 hover:text-white',
                  icon: <Sliders size={12} />
                },
                notifications: {
                  active: 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-500/30 ring-1 ring-cyan-400/30',
                  idle: 'text-cyan-300 hover:bg-cyan-950/40 hover:text-white',
                  icon: <BellIcon size={12} />
                },
                analytics: {
                  active: 'bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white shadow-md shadow-fuchsia-500/30 ring-1 ring-fuchsia-400/30',
                  idle: 'text-fuchsia-300 hover:bg-fuchsia-950/40 hover:text-white',
                  icon: <Trophy size={12} />
                }
              };

              const theme = tabThemes[tab];
              let countBadge = null;
              if (tab === 'categories') countBadge = categories.length;
              if (tab === 'users') countBadge = users.length;
              if (tab === 'quizzes') countBadge = quizzes.length;
              if (tab === 'reports') countBadge = reports.length;

              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                    isActive ? theme.active : theme.idle
                  }`}
                >
                  {theme.icon}
                  <span>{tab}</span>
                  {countBadge !== null && (
                    <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                      isActive ? 'bg-white/25 text-white' : 'bg-white/10 text-slate-300'
                    }`}>
                      {countBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Vibrant Colorful Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {/* Card 1: Users */}
        <div className="bg-gradient-to-br from-blue-500/10 via-indigo-500/5 to-transparent dark:from-blue-950/40 dark:via-indigo-950/20 dark:to-transparent border border-blue-500/30 dark:border-blue-800/50 p-3.5 rounded-2xl shadow-sm flex items-center gap-3 relative overflow-hidden group hover:border-blue-400 transition-all">
          <div className="w-10 h-10 bg-gradient-to-tr from-blue-600 to-indigo-600 text-white rounded-xl flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20 group-hover:scale-110 transition-transform">
            <Users size={18} />
          </div>
          <div>
            <div className="text-base font-black text-slate-900 dark:text-white leading-none mb-0.5">{users.length}</div>
            <div className="text-[9px] uppercase tracking-widest text-blue-600 dark:text-blue-400 font-extrabold">Registered Users</div>
          </div>
        </div>

        {/* Card 2: Quizzes */}
        <div className="bg-gradient-to-br from-purple-500/10 via-violet-500/5 to-transparent dark:from-purple-950/40 dark:via-violet-950/20 dark:to-transparent border border-purple-500/30 dark:border-purple-800/50 p-3.5 rounded-2xl shadow-sm flex items-center gap-3 relative overflow-hidden group hover:border-purple-400 transition-all">
          <div className="w-10 h-10 bg-gradient-to-tr from-purple-600 to-violet-600 text-white rounded-xl flex items-center justify-center shrink-0 shadow-md shadow-purple-500/20 group-hover:scale-110 transition-transform">
            <BookOpen size={18} />
          </div>
          <div>
            <div className="text-base font-black text-slate-900 dark:text-white leading-none mb-0.5">{quizzes.length}</div>
            <div className="text-[9px] uppercase tracking-widest text-purple-600 dark:text-purple-400 font-extrabold">Cloud Tests</div>
          </div>
        </div>

        {/* Card 3: Categories */}
        <div className="bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-transparent dark:from-emerald-950/40 dark:via-teal-950/20 dark:to-transparent border border-emerald-500/30 dark:border-emerald-800/50 p-3.5 rounded-2xl shadow-sm flex items-center gap-3 relative overflow-hidden group hover:border-emerald-400 transition-all">
          <div className="w-10 h-10 bg-gradient-to-tr from-emerald-600 to-teal-600 text-white rounded-xl flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/20 group-hover:scale-110 transition-transform">
            <Trophy size={18} />
          </div>
          <div>
            <div className="text-base font-black text-slate-900 dark:text-white leading-none mb-0.5">{categories.length}</div>
            <div className="text-[9px] uppercase tracking-widest text-emerald-600 dark:text-emerald-400 font-extrabold">Categories</div>
          </div>
        </div>

        {/* Card 4: Reports */}
        <div className="bg-gradient-to-br from-rose-500/10 via-pink-500/5 to-transparent dark:from-rose-950/40 dark:via-pink-950/20 dark:to-transparent border border-rose-500/30 dark:border-rose-800/50 p-3.5 rounded-2xl shadow-sm flex items-center gap-3 relative overflow-hidden group hover:border-rose-400 transition-all">
          <div className="w-10 h-10 bg-gradient-to-tr from-rose-600 to-pink-600 text-white rounded-xl flex items-center justify-center shrink-0 shadow-md shadow-rose-500/20 group-hover:scale-110 transition-transform">
            <AlertTriangle size={18} />
          </div>
          <div>
            <div className="text-base font-black text-slate-900 dark:text-white leading-none mb-0.5">{reports.length}</div>
            <div className="text-[9px] uppercase tracking-widest text-rose-600 dark:text-rose-400 font-extrabold">Audits & Reports</div>
          </div>
        </div>
      </div>

      {/* TAB CONTENT: CATEGORIES */}
      {activeTab === 'categories' && (
        <div className="space-y-3.5">
          {/* Create category box */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-2xs">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <FolderPlus size={13} className="text-blue-500" /> Create Category / Sub-Category
              </h3>
              <span className="text-[9px] font-bold text-slate-400">
                {mainCategories.length} Main • {totalSubCategoriesCount} Sub-Categories
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-5 flex gap-2">
                <select
                  value={newCatIcon}
                  onChange={(e) => setNewCatIcon(e.target.value)}
                  className="w-12 px-1 text-center text-lg rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:border-blue-500 cursor-pointer"
                  title="Select Icon"
                >
                  {predefinedIcons.map(icon => (
                    <option key={icon} value={icon}>{icon}</option>
                  ))}
                </select>
                <input 
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Category Name (e.g. Science)"
                  className="flex-1 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <select
                value={parentCategoryId}
                onChange={(e) => setParentCategoryId(e.target.value)}
                className="sm:col-span-5 px-3 py-2 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="">Main Category (Top Level)</option>
                {mainCategories.map(cat => (
                  <option key={cat.id} value={cat.id}>↳ Sub-category of: {cat.name}</option>
                ))}
              </select>
              <button 
                onClick={handleCreateCategory}
                disabled={loading || !newCatName.trim()}
                className="sm:col-span-2 px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-lg font-bold text-[10px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-xs"
              >
                <Plus size={13} /> Create
              </button>
            </div>
          </div>

          {/* Categories Grid List with Controls */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-2xs">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <BookOpen size={13} className="text-blue-500" /> Manage Category Architecture
                </h3>
                <p className="text-[9px] text-slate-400 font-medium mt-0.5">
                  Organize quiz categories and create nested subcategories for focused practice.
                </p>
              </div>

              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <input
                  type="text"
                  value={categorySearchQuery}
                  onChange={(e) => { setCategorySearchQuery(e.target.value); setCategoriesPage(1); }}
                  placeholder="Filter categories..."
                  className="px-2.5 py-1 text-[10px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex-1 sm:w-40 focus:outline-none focus:border-blue-500"
                />
                <button
                  onClick={handleSeedDefaultCategories}
                  disabled={seedingLoading}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 shrink-0 transition-colors"
                  title="Reload starter categories if list is empty"
                >
                  <Sparkles size={11} className="text-amber-500" /> {seedingLoading ? 'Loading...' : 'Seed Starter Cats'}
                </button>
              </div>
            </div>

            {/* Categories List */}
            <div className="space-y-2.5">
              {paginatedMainCategories.map(cat => {
                const subs = getSubCategories(cat.id);
                const isAddingSub = addingSubToCatId === cat.id;

                return (
                  <div key={cat.id} className="p-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/40 dark:bg-slate-800/20 space-y-2.5 transition-all hover:border-slate-300 dark:hover:border-slate-700">
                    {/* Category Header */}
                    <div className="flex items-center justify-between gap-2">
                      {editingId === cat.id ? (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 flex-1 mr-2">
                          <select
                            value={editIcon}
                            onChange={(e) => setEditIcon(e.target.value)}
                            className="w-12 px-1 text-center text-lg rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:border-blue-500 cursor-pointer"
                          >
                            {predefinedIcons.map(icon => (
                              <option key={icon} value={icon}>{icon}</option>
                            ))}
                          </select>
                          <input 
                            type="text" 
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-blue-500 bg-white dark:bg-slate-800 font-bold text-slate-900 dark:text-white"
                            placeholder="Category name"
                            autoFocus
                          />
                          <input 
                            type="text" 
                            value={editThumbnail}
                            onChange={(e) => setEditThumbnail(e.target.value)}
                            className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                            placeholder="Thumbnail URL (Optional)"
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <button onClick={() => handleUpdateCategory(cat.id)} className="text-green-600 bg-green-50 dark:bg-green-950/40 p-1.5 hover:bg-green-100 rounded-lg"><Check size={14} /></button>
                            <button onClick={() => setEditingId(null)} className="text-red-500 bg-red-50 dark:bg-red-950/40 p-1.5 hover:bg-red-100 rounded-lg"><X size={14} /></button>
                          </div>
                        </div>
                      ) : (
                        <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2.5 min-w-0">
                          <TopicImage 
                            title={cat.name}
                            customUrl={cat.thumbnailUrl} 
                            className="w-7 h-7 rounded-lg shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 truncate">
                              <span className="font-bold text-slate-900 dark:text-white truncate">{cat.name}</span>
                              <span className="text-[8px] uppercase tracking-wider font-black px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40 shrink-0">
                                {subs.length} Sub-Cat{subs.length === 1 ? '' : 's'}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                      
                      {editingId !== cat.id && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => {
                              if (isAddingSub) {
                                setAddingSubToCatId(null);
                                setNewSubCatName('');
                              } else {
                                setAddingSubToCatId(cat.id);
                                setNewSubCatName('');
                              }
                            }}
                            className={`px-2 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all ${
                              isAddingSub 
                                ? 'bg-blue-600 text-white shadow-xs' 
                                : 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100 border border-blue-100 dark:border-blue-900/40'
                            }`}
                            title="Add a subcategory directly under this category"
                          >
                            <Plus size={11} /> Sub-Category
                          </button>
                          <button 
                            onClick={() => { setEditingId(cat.id); setEditName(cat.name); setEditThumbnail(cat.thumbnailUrl || ''); setEditIcon(cat.icon || '📁'); }} 
                            className="p-1 text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/20 rounded-lg transition-colors"
                            title="Edit Category"
                          ><Edit2 size={12} /></button>
                          <button 
                            onClick={() => handleDeleteCategory(cat.id)} 
                            className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition-colors"
                            title="Delete Category"
                          ><Trash2 size={12} /></button>
                        </div>
                      )}
                    </div>

                    {/* Inline Quick Add Subcategory Form */}
                    {isAddingSub && (
                      <div className="flex flex-col sm:flex-row items-center gap-1.5 p-2 bg-blue-50/70 dark:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-800/60 animate-in fade-in duration-150">
                        <input
                          type="text"
                          value={newSubCatName}
                          onChange={(e) => setNewSubCatName(e.target.value)}
                          placeholder={`Enter sub-category name under ${cat.name}...`}
                          className="flex-1 w-full px-2.5 py-1 text-xs font-semibold rounded-md border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleCreateSubCategory(cat.id);
                          }}
                        />
                        <div className="flex items-center gap-1 w-full sm:w-auto justify-end">
                          <button
                            onClick={() => handleCreateSubCategory(cat.id)}
                            disabled={loading || !newSubCatName.trim()}
                            className="px-3 py-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-md text-[10px] font-bold uppercase tracking-wider flex items-center gap-1"
                          >
                            <Plus size={11} /> Add Sub
                          </button>
                          <button
                            onClick={() => { setAddingSubToCatId(null); setNewSubCatName(''); }}
                            className="px-2 py-1 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 text-[10px] font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Subcategories List */}
                    {subs.length > 0 && (
                      <div className="pl-4 space-y-1.5 pt-2 border-t border-slate-200/50 dark:border-slate-700/40">
                        {subs.map(sub => (
                          <div key={sub.id} className="flex items-center justify-between py-1 px-2 rounded-lg bg-white/70 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 text-xs">
                            {editingId === sub.id ? (
                              <div className="flex items-center gap-1.5 flex-1 mr-2">
                                <input 
                                  type="text" 
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  className="flex-1 px-2 py-0.5 text-xs rounded border border-blue-500 bg-transparent font-medium"
                                  autoFocus
                                />
                                <button onClick={() => handleUpdateCategory(sub.id)} className="text-green-500 p-0.5"><Check size={13} /></button>
                                <button onClick={() => setEditingId(null)} className="text-red-500 p-0.5"><X size={13} /></button>
                              </div>
                            ) : (
                              <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2 truncate">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></span> 
                                <span className="truncate">{sub.name}</span>
                                <span className="text-[8px] text-slate-400 uppercase font-black tracking-widest shrink-0">(Sub)</span>
                              </div>
                            )}

                            {editingId !== sub.id && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button onClick={() => { setEditingId(sub.id); setEditName(sub.name); }} className="p-1 text-slate-400 hover:text-blue-500"><Edit2 size={11} /></button>
                                <button onClick={() => handleDeleteCategory(sub.id)} className="p-1 text-slate-400 hover:text-red-500"><Trash2 size={11} /></button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Orphaned subcategories section if any */}
              {orphanedSubCategories.length > 0 && (
                <div className="p-3 border border-amber-200 dark:border-amber-900/50 rounded-xl bg-amber-50/30 dark:bg-amber-950/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                      <AlertTriangle size={12} /> Unassigned Sub-Categories ({orphanedSubCategories.length})
                    </span>
                  </div>
                  <div className="space-y-1">
                    {orphanedSubCategories.map(sub => (
                      <div key={sub.id} className="flex items-center justify-between py-1 px-2 bg-white dark:bg-slate-900 rounded-lg border border-amber-100 dark:border-amber-900/30 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">{sub.name}</span>
                        <div className="flex items-center gap-1">
                          <button onClick={() => handleDeleteCategory(sub.id)} className="p-1 text-slate-400 hover:text-red-500"><Trash2 size={11} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Empty state */}
              {filteredMainCategories.length === 0 && (
                <div className="text-center py-8 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
                    <BookOpen size={24} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {categorySearchQuery ? 'No categories matching search' : 'No Categories Created Yet'}
                    </h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Create your first category above, or seed default categories instantly.
                    </p>
                  </div>
                  <button
                    onClick={handleSeedDefaultCategories}
                    disabled={seedingLoading}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-all shadow-xs"
                  >
                    <Sparkles size={13} /> {seedingLoading ? 'Setting up...' : 'Seed Starter Categories'}
                  </button>
                </div>
              )}
            </div>

            {/* Pagination Controls */}
            {renderPagination(activeCategoriesPage, filteredMainCategories.length, setCategoriesPage)}
          </div>
        </div>
      )}

      {/* TAB CONTENT: USERS (ADMIN EXPANDED RIGHTS) */}
      {activeTab === 'users' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-2xs space-y-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Users size={14} className="text-blue-500" /> User & Student Control (व्यवस्थापक अधिकार)
              </h3>
              <p className="text-[10px] text-slate-400 font-medium">Create IDs, edit scores, grant admin roles, or restrict access.</p>
            </div>
            
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={() => setShowCreateUserModal(true)}
                className="px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
              >
                <UserPlus size={12} /> Register / Add User (नया जोड़ें)
              </button>
              {selectedUsers.length > 0 && (
                <button 
                  onClick={handleBulkDeleteUsers}
                  className="px-2.5 py-1.5 bg-rose-500 text-white rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center gap-1 shadow-sm transition-all"
                >
                  <Trash2 size={11} /> Delete ({selectedUsers.length})
                </button>
              )}
            </div>
          </div>

          {/* User Search Input */}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={userSearchQuery}
              onChange={e => { setUserSearchQuery(e.target.value); setUsersPage(1); }}
              placeholder="Search user by name, email, or Student ID..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-white outline-none focus:border-blue-500 font-medium"
            />
          </div>

          <div className="space-y-1.5">
            {paginatedUsers.map(u => (
              <div key={u.id} className={`flex flex-col sm:flex-row items-start sm:items-center justify-between p-2.5 border rounded-xl transition-all gap-2 ${u.isBanned ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900/60' : selectedUsers.includes(u.id) ? 'bg-blue-50/50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800' : 'border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/15'}`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <input 
                    type="checkbox"
                    checked={selectedUsers.includes(u.id)}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedUsers(prev => [...prev, u.id]);
                      else setSelectedUsers(prev => prev.filter(id => id !== u.id));
                    }}
                    className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-xs flex items-center gap-1.5">
                      <span className="text-slate-900 dark:text-slate-100 truncate">{u.name || u.email?.split('@')[0] || 'User'}</span>
                      {u.role === 'admin' ? (
                        <span className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[8px] px-1.5 py-0.2 rounded-full uppercase tracking-wider font-black">
                          Admin
                        </span>
                      ) : (
                        <span className="bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[8px] px-1.5 py-0.2 rounded uppercase tracking-wider font-bold">
                          Student
                        </span>
                      )}
                      {u.isBanned && (
                        <span className="bg-rose-500 text-white text-[8px] px-1.5 py-0.2 rounded font-black uppercase tracking-wider">
                          Banned
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono truncate flex items-center gap-1.5 mt-0.5">
                      <span>ID: <strong className="text-blue-600 dark:text-blue-400 font-bold">{u.id}</strong></span>
                      {u.email && u.email !== `${u.id}@quizflash.app` && <span>• {u.email}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end shrink-0">
                  {/* Points Edit */}
                  <div className="text-right">
                    {editingUserPts?.id === u.id ? (
                      <div className="flex items-center gap-1">
                        <input 
                          type="number"
                          value={editingUserPts.points}
                          onChange={(e) => setEditingUserPts({ id: u.id, points: Number(e.target.value) })}
                          className="w-14 p-0.5 text-xs rounded border border-blue-500 bg-transparent font-black text-center"
                        />
                        <button onClick={() => handleUpdatePoints(u.id, editingUserPts.points)} className="text-emerald-500 hover:bg-emerald-50 p-1 rounded"><Check size={12} /></button>
                        <button onClick={() => setEditingUserPts(null)} className="text-rose-500 hover:bg-rose-50 p-1 rounded"><X size={12} /></button>
                      </div>
                    ) : (
                      <div className="cursor-pointer group flex items-center gap-1 justify-end" onClick={() => setEditingUserPts({ id: u.id, points: u.totalPoints || 0 })} title="Click to edit score">
                        <span className="font-black text-blue-600 dark:text-blue-400 text-xs">{u.totalPoints || 0} pts</span>
                        <Edit2 size={9} className="opacity-0 group-hover:opacity-100 text-slate-400 transition-opacity" />
                      </div>
                    )}
                    <div className="text-[7px] uppercase tracking-widest text-slate-400">XP Points</div>
                  </div>

                  {/* Actions for User */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button 
                      onClick={() => setEditingUserModal(u)}
                      className="px-2 py-1 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-600 dark:text-blue-400 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                      title="Edit User Profile"
                    >
                      <Edit2 size={10} /> Edit
                    </button>
                    <button 
                      onClick={() => handleToggleAdmin(u.id, u.role)} 
                      className={`px-2 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all border ${u.role === 'admin' ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 border-amber-200' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/50'}`}
                      title={u.role === 'admin' ? 'Remove Admin rights' : 'Promote to Admin'}
                    >
                      {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                    </button>
                    <button 
                      onClick={() => handleToggleBanUser(u)}
                      className={`p-1.5 rounded-lg text-[9px] transition-all ${u.isBanned ? 'bg-rose-500 text-white' : 'text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30'}`}
                      title={u.isBanned ? 'Unban User' : 'Ban / Restrict User'}
                    >
                      <Ban size={12} />
                    </button>
                    <button 
                      onClick={() => handleResetUserStats(u.id)}
                      className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/20 rounded-lg transition-all"
                      title="Reset Score & Attempts"
                    >
                      <RotateCcw size={12} />
                    </button>
                    <button 
                      onClick={() => handleDeleteUser(u.id)}
                      className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-lg transition-all"
                      title="Delete User"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {filteredUsers.length === 0 && <p className="text-slate-400 italic py-6 text-center text-xs">No registered users matched the search.</p>}
          </div>

          {/* Pagination */}
          {renderPagination(activeUsersPage, filteredUsers.length, setUsersPage)}
        </div>
      )}

      {/* TAB CONTENT: QUIZZES (ADMIN EXPANDED RIGHTS) */}
      {activeTab === 'quizzes' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-2xs space-y-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <BookOpen size={14} className="text-blue-500" /> Full Quiz & Test Management (क्विज संपादन अधिकार)
              </h3>
              <p className="text-[10px] text-slate-400 font-medium">Edit title, questions, timer, marks, feature quizzes, or export JSON.</p>
            </div>
            {selectedQuizzes.length > 0 && (
              <button 
                onClick={handleBulkDeleteQuizzes}
                className="px-2.5 py-1.5 bg-rose-500 text-white rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center gap-1 shadow-sm transition-all"
              >
                <Trash2 size={11} /> Delete Selected ({selectedQuizzes.length})
              </button>
            )}
          </div>

          {/* Quiz Search Input */}
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={quizSearchQuery}
              onChange={e => { setQuizSearchQuery(e.target.value); setQuizzesPage(1); }}
              placeholder="Search quiz by title or ID..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-white outline-none focus:border-blue-500 font-medium"
            />
          </div>

          <div className="space-y-2">
            {paginatedQuizzes.map(q => {
              const availableSubCats = categories.filter(c => c.parentId === q.categoryId);
              return (
                <div key={q.id} className={`flex flex-col p-3 border rounded-xl transition-all gap-2.5 ${selectedQuizzes.includes(q.id) ? 'bg-blue-50/50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800' : 'border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/15'}`}>
                  
                  {/* Top Row: Title, Badges, Category */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2.5 flex-1">
                      <input 
                        type="checkbox"
                        checked={selectedQuizzes.includes(q.id)}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedQuizzes(prev => [...prev, q.id]);
                          else setSelectedQuizzes(prev => prev.filter(id => id !== q.id));
                        }}
                        className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate max-w-sm">{q.title}</h4>
                          {q.isFeatured && (
                            <span className="px-1.5 py-0.2 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[8px] font-black rounded uppercase flex items-center gap-0.5">
                              <Star size={9} fill="currentColor" /> Featured
                            </span>
                          )}
                          <span className={`px-1.5 py-0.2 rounded text-[8px] font-black uppercase ${q.isPublished === false ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400' : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-300/40'}`}>
                            {q.isPublished === false ? 'Draft' : 'Live'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {q.questions?.length || 0} Questions • Time: {q.timePerQuestion || 0}s/Q • Marks: +{q.positiveMarks || 1}/-{q.negativeMarks || 0.25}
                        </p>
                      </div>
                    </div>

                    {/* Category selectors */}
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                      <select
                        value={q.categoryId || ''}
                        onChange={(e) => handleAssignQuizCategory(q.id, e.target.value, '')}
                        className="px-2 py-1 text-[10px] font-bold rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-blue-500"
                      >
                        <option value="">-- Main Folder --</option>
                        {mainCategories.map(c => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>

                      {availableSubCats.length > 0 && (
                        <select
                          value={q.subCategoryId || ''}
                          onChange={(e) => handleAssignQuizCategory(q.id, q.categoryId || '', e.target.value)}
                          className="px-2 py-1 text-[10px] font-bold rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 border border-blue-200/40 focus:outline-none focus:border-blue-500"
                        >
                          <option value="">-- Sub Folder --</option>
                          {availableSubCats.map(sub => (
                            <option key={sub.id} value={sub.id}>{sub.name}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {/* Bottom Row: Full Admin Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 justify-end">
                    {/* Edit Details */}
                    <button
                      onClick={() => setEditingQuizModal(q)}
                      className="px-2.5 py-1 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-600 dark:text-blue-400 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                      title="Edit Quiz title, rules, and categories"
                    >
                      <Edit2 size={10} /> Edit Details
                    </button>

                    {/* Inspect Questions */}
                    <button
                      onClick={() => setInspectingQuizQuestions(q)}
                      className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                      title="Inspect and edit questions inside this quiz"
                    >
                      <HelpCircle size={10} /> Questions ({q.questions?.length || 0})
                    </button>

                    {/* Toggle Featured */}
                    <button
                      onClick={() => handleToggleFeaturedQuiz(q.id, q.isFeatured)}
                      className={`px-2 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all flex items-center gap-1 border ${q.isFeatured ? 'bg-amber-500 text-white border-amber-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}
                      title={q.isFeatured ? 'Unpin from Featured' : 'Pin to Featured Section'}
                    >
                      <Star size={10} fill={q.isFeatured ? 'currentColor' : 'none'} />
                      <span>{q.isFeatured ? 'Featured' : 'Pin'}</span>
                    </button>

                    {/* Toggle Status (Live / Draft) */}
                    <button
                      onClick={() => handleTogglePublishQuiz(q.id, q.isPublished !== false)}
                      className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                      title={q.isPublished === false ? 'Publish Quiz' : 'Set to Draft'}
                    >
                      {q.isPublished === false ? <Eye size={10} /> : <EyeOff size={10} />}
                      <span>{q.isPublished === false ? 'Publish' : 'Hide'}</span>
                    </button>

                    {/* Clone / Duplicate */}
                    <button
                      onClick={() => handleDuplicateQuiz(q)}
                      className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                      title="Duplicate this Quiz"
                    >
                      <Copy size={10} /> Clone
                    </button>

                    {/* Export JSON */}
                    <button
                      onClick={() => handleExportQuizJson(q)}
                      className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                      title="Download Quiz JSON"
                    >
                      <Download size={10} /> JSON
                    </button>

                    {/* Delete Quiz */}
                    <button 
                      onClick={() => handleDeleteQuiz(q.id)}
                      className="p-1 text-slate-400 hover:text-red-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-lg transition-colors"
                      title="Delete Quiz"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredQuizzes.length === 0 && <p className="text-slate-400 italic py-6 text-center text-xs">No cloud quizzes matched the search.</p>}
          </div>

          {/* Pagination */}
          {renderPagination(activeQuizzesPage, filteredQuizzes.length, setQuizzesPage)}
        </div>
      )}

      {/* TAB CONTENT: SETTINGS (QUIZ RULES) */}
      {activeTab === 'settings' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider flex items-center gap-1 text-slate-900 dark:text-white">
                <Target size={14} className="text-blue-600" /> Admin Quiz Rules & Marks Configuration
              </h3>
              <p className="text-[10px] text-slate-400 font-medium">Set global rules for positive marks, penalty indices, and limits.</p>
            </div>
            {saveSuccess && (
              <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-bold text-[9px] border border-emerald-250">
                <CheckCircle2 size={10} /> Saved!
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Positive Marks per Question */}
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-650 dark:text-slate-200 flex items-center gap-1">
                <Target size={11} className="text-emerald-500" /> Correct Ans (+ Marks)
              </label>
              <p className="text-[9px] text-slate-400 font-semibold leading-tight">Marks per right choice (e.g. 1, 2, 4)</p>
              <input 
                type="number"
                step="0.25"
                min="0"
                value={positiveMarks}
                onChange={(e) => setPositiveMarks(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-705 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-black text-xs outline-none focus:border-blue-500"
              />
            </div>

            {/* Negative Marks per Wrong Question */}
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-650 dark:text-slate-200 flex items-center gap-1">
                <X size={11} className="text-rose-500" /> Incorrect Ans (- Penalty)
              </label>
              <p className="text-[9px] text-slate-400 font-semibold leading-tight">Marks cut for wrong choice (e.g. 0.25, 0.5)</p>
              <input 
                type="number"
                step="0.25"
                min="0"
                value={negativeMarks}
                onChange={(e) => setNegativeMarks(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-705 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-black text-xs outline-none focus:border-blue-500"
              />
            </div>

            {/* Time Limit per Question */}
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-650 dark:text-slate-200 flex items-center gap-1">
                <Timer size={11} className="text-blue-500" /> Timer limit (Seconds)
              </label>
              <p className="text-[9px] text-slate-400 font-semibold leading-tight">Max seconds per question (0 = No limit)</p>
              <input 
                type="number"
                min="0"
                step="5"
                value={timePerQuestion}
                onChange={(e) => setTimePerQuestion(Math.max(0, parseInt(e.target.value) || 0))}
                className="w-full px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-705 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-black text-xs outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button 
              onClick={handleSaveQuizConfig}
              disabled={savingSettings}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 shadow transition-all shrink-0 active:scale-95"
            >
              <Save size={12} /> {savingSettings ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>

          <div className="mt-8 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div>
              <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1.5">
                <Trash2 size={13} className="text-rose-500" /> Database Cleanup Tools (Pro Rights)
              </h3>
              <p className="text-[9px] text-slate-400 font-medium">Use these only if you want to wipe cloud data. This will not affect your phone memory unless you sync.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              <button 
                onClick={handleClearAllCategories}
                className="py-3 bg-rose-50 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-900/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shadow-sm flex items-center justify-center gap-2"
              >
                <FolderMinus size={14} /> Clear All Categories
              </button>
              <button 
                onClick={handleClearAllQuizzes}
                className="py-3 bg-rose-50 dark:bg-rose-950/20 hover:bg-rose-100 dark:hover:bg-rose-900/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shadow-sm flex items-center justify-center gap-2"
              >
                <Trash2 size={14} /> Clear All Cloud Quizzes
              </button>
            </div>

            {/* FULL SYSTEM BACKUP & RESTORE */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Database size={13} className="text-emerald-500" /> Full System Backup & Restore (बैकअप व रिस्टोर)
                  </h4>
                  <p className="text-[9px] text-slate-400 font-medium">Download complete snapshot of quizzes, categories, and users.</p>
                </div>
                {backupExportSuccess && (
                  <span className="text-[9px] font-bold text-emerald-500">Backup Saved</span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  onClick={handleExportDatabaseBackup}
                  className="py-2.5 bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shadow-sm flex items-center justify-center gap-2"
                >
                  <Download size={13} /> Export Backup (.json)
                </button>
                <label className="py-2.5 bg-blue-50 dark:bg-blue-950/30 hover:bg-blue-100 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer">
                  <FileUp size={13} /> Restore Backup (.json)
                  <input type="file" accept=".json" onChange={handleImportDatabaseBackup} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-2xs space-y-4">
          <div>
            <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1.5">
              <BellIcon size={13} className="text-blue-500" /> Send Notification to Users
            </h3>
            <p className="text-[9px] text-slate-400 font-medium">Broadcast announcements, updates, or specific alerts.</p>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[9px] font-bold uppercase tracking-widest text-slate-400 ml-1">Notification Title</label>
                <input 
                  type="text" 
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold focus:border-blue-500 outline-none"
                  placeholder="e.g. New Quiz Added!"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[9px] font-bold uppercase tracking-widest text-slate-400 ml-1">Type</label>
                <select 
                  value={notifType}
                  onChange={(e) => setNotifType(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold focus:border-blue-500 outline-none"
                >
                  <option value="info">Information (Blue)</option>
                  <option value="success">Success (Green)</option>
                  <option value="warning">Warning (Yellow)</option>
                  <option value="global">Global Alert (Red)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[9px] font-bold uppercase tracking-widest text-slate-400 ml-1">Target Audience</label>
              <select 
                value={notifTarget}
                onChange={(e) => setNotifTarget(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold focus:border-blue-500 outline-none"
              >
                <option value="all">All Registered Users</option>
                {users.map(u => (
                  <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[9px] font-bold uppercase tracking-widest text-slate-400 ml-1">Message Content</label>
              <textarea 
                value={notifMessage}
                onChange={(e) => setNotifMessage(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold focus:border-blue-500 outline-none resize-none"
                placeholder="Type your message here..."
              ></textarea>
            </div>

            <button 
              onClick={handleSendNotification}
              disabled={isSendingNotif || !notifTitle.trim() || !notifMessage.trim()}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 shadow-sm transition-all active:scale-98"
            >
              {isSendingNotif ? <RefreshCcw size={14} className="animate-spin" /> : <Send size={14} />}
              SEND NOTIFICATION
            </button>
          </div>
        </div>
      )}

      {/* TAB CONTENT: ANALYTICS (ONLINE USERS) */}
      {activeTab === 'analytics' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-2xs space-y-4">
          <div>
            <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1.5">
              <Users size={13} className="text-emerald-500" /> User Presence & Engagement
            </h3>
            <p className="text-[9px] text-slate-400 font-medium">Real-time view of users who were active recently.</p>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-2">
              {users.sort((a, b) => (b.lastActive || 0) - (a.lastActive || 0)).map(u => {
                const isActiveNow = (Date.now() - (u.lastActive || 0)) < 300000; // 5 mins
                return (
                  <div key={u.id} className="flex items-center justify-between p-2.5 border border-slate-100 dark:border-slate-800 rounded-lg bg-slate-50/40 dark:bg-slate-800/20">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-black text-slate-500">
                          {u.name?.charAt(0).toUpperCase() || 'U'}
                        </div>
                        {isActiveNow && (
                          <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full"></div>
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {u.name}
                          {isActiveNow && <span className="text-[7px] bg-emerald-500 text-white px-1 rounded-full uppercase tracking-tighter">Live</span>}
                        </div>
                        <div className="text-[8px] text-slate-400 font-bold uppercase tracking-wider">{u.email}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[9px] font-black text-slate-600 dark:text-slate-400 uppercase">
                        Last Active: {u.lastActive ? new Date(u.lastActive).toLocaleTimeString() : 'Never'}
                      </div>
                      <div className="text-[8px] text-slate-400 font-bold uppercase tracking-tighter">
                        {u.totalPoints || 0} XP Earned
                      </div>
                    </div>
                  </div>
                );
              })}
              {users.length === 0 && (
                <div className="text-center py-6 text-[10px] text-slate-400 font-bold uppercase italic">No users found in database</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-3">
          <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl p-2.5 flex gap-2 items-start">
            <AlertTriangle className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" size={16} />
            <div>
              <h3 className="text-xs font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wider">User Flags & Quality Auditing</h3>
              <p className="text-[10px] text-amber-700/80 dark:text-amber-400/80 mt-0.5 leading-relaxed">
                Review flagged questions for wrong keys or typos. Editing a question updates the live database instantly and dismisses the report.
              </p>
            </div>
          </div>

          {reports.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center shadow-2xs">
              <div className="w-10 h-10 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 size={20} />
              </div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-white">All Questions Clean!</h4>
              <p className="text-slate-400 text-[9px] uppercase tracking-wider mt-0.5">No pending reports found in MongoDB database.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {paginatedReports.map((report) => (
                <div 
                  key={report.id} 
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-2xs relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 w-1 h-full bg-rose-500"></div>

                  {editingReportId === report.id ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5 mb-1">
                        <div>
                          <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded">
                            Quiz: {report.quizTitle}
                          </span>
                        </div>
                        <button 
                          onClick={cancelEditingReport}
                          className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded text-slate-400 hover:text-slate-600 transition-all"
                        >
                          <X size={14} />
                        </button>
                      </div>

                      {/* Question Text */}
                      <div className="space-y-1">
                        <label className="block text-[9px] font-black uppercase tracking-wider text-slate-400">Question Text</label>
                        <textarea
                          rows={2}
                          value={editQText}
                          onChange={(e) => setEditQText(e.target.value)}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs outline-none focus:border-blue-500 whitespace-pre-wrap font-medium"
                          placeholder="Type question text here..."
                        />
                      </div>

                      {/* Options */}
                      <div className="space-y-1">
                        <label className="block text-[9px] font-black uppercase tracking-wider text-slate-400">Options</label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {editQOptions.map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center gap-1.5">
                              <span className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[9px] font-black text-slate-500 shrink-0">
                                {String.fromCharCode(65 + oIdx)}
                              </span>
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => {
                                  const updated = [...editQOptions];
                                  updated[oIdx] = e.target.value;
                                  setEditQOptions(updated);
                                }}
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-[11px] outline-none focus:border-blue-500"
                                placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Correct Answer select */}
                      <div className="space-y-1">
                        <label className="block text-[9px] font-black uppercase tracking-wider text-slate-400">Correct Answer Key</label>
                        <select
                          value={editQCorrectIndex}
                          onChange={(e) => setEditQCorrectIndex(Number(e.target.value))}
                          className="w-full sm:w-48 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs"
                        >
                          {editQOptions.map((opt, oIdx) => (
                            <option key={oIdx} value={oIdx}>
                              Option {String.fromCharCode(65 + oIdx)}: {opt.substring(0, 30)}{opt.length > 30 ? '...' : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Explanation */}
                      <div className="space-y-1">
                        <label className="block text-[9px] font-black uppercase tracking-wider text-slate-400">Explanation & Insights</label>
                        <textarea
                          rows={2}
                          value={editQExplanation}
                          onChange={(e) => setEditQExplanation(e.target.value)}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-[11px] outline-none focus:border-blue-500 whitespace-pre-wrap font-medium"
                          placeholder="Provide correct explanation..."
                        />
                      </div>

                      {/* Actions */}
                      <div className="flex justify-end gap-2 pt-1.5">
                        <button
                          type="button"
                          onClick={cancelEditingReport}
                          className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-350 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSavingReportEdit}
                          onClick={() => handleSaveReportEdit(report)}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all shadow-xs"
                        >
                          <Save size={11} />
                          {isSavingReportEdit ? 'Saving...' : 'Save & Resolve'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      {/* View Flag Info */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 mb-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded">
                              Quiz: {report.quizTitle}
                            </span>
                            <span className="bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded flex items-center gap-1">
                              <AlertTriangle size={9} /> Flag: {report.reason}
                            </span>
                          </div>
                          <p className="text-[8px] text-slate-400 font-bold uppercase tracking-widest leading-none">
                            Date: {new Date(report.timestamp).toLocaleDateString()}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => startEditingReport(report)}
                            className="px-2 py-1 bg-blue-50 dark:bg-blue-950/45 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                          >
                            <Edit2 size={10} /> Edit & Resolve
                          </button>
                          <button
                            onClick={() => handleDeleteReport(report.id)}
                            className="px-2 py-1 bg-rose-50 dark:bg-rose-950/45 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                          >
                            <Trash2 size={10} /> Dismiss
                          </button>
                        </div>
                      </div>

                      {/* Flagged Question */}
                      <div className="bg-slate-50 dark:bg-slate-800/20 border border-slate-100 dark:border-slate-800/80 rounded-lg p-2.5 mb-2">
                        <p className="text-slate-900 dark:text-white text-xs font-bold whitespace-pre-wrap break-words">
                          {report.questionText}
                        </p>
                      </div>

                      {/* Answer Options list */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mb-2">
                        {report.options && report.options.map((opt: string, optIdx: number) => {
                          const isCorrect = optIdx === report.correctAnswerIndex;
                          return (
                            <div 
                              key={optIdx} 
                              className={`p-2 rounded-lg border text-[11px] flex items-start gap-1.5 ${isCorrect ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500/40 text-emerald-800 dark:text-emerald-300 font-semibold' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}
                            >
                              <span className={`w-4.5 h-4.5 rounded flex items-center justify-center text-[9px] font-black shrink-0 ${isCorrect ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                                {String.fromCharCode(65 + optIdx)}
                              </span>
                              <span className="break-words">{opt}</span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Explanation box */}
                      {report.explanation && (
                        <div className="bg-slate-50 dark:bg-slate-800/10 border border-slate-200 dark:border-slate-800/50 rounded-lg p-2 text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[8px] block mb-0.5">Explanation:</span>
                          <p className="whitespace-pre-wrap break-words">{report.explanation}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {renderPagination(activeReportsPage, reports.length, setReportsPage, 4)}
        </div>
      )}
      {/* MODAL 1: EDIT QUIZ DETAILS */}
      {editingQuizModal && (
        <div className="fixed inset-0 z-[1100] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 p-6 relative animate-in zoom-in-95 duration-200 space-y-4 max-h-[90vh] overflow-y-auto custom-scrollbar">
            <button onClick={() => setEditingQuizModal(null)} className="absolute top-5 right-5 text-slate-400 hover:text-rose-500 p-1">
              <X size={18} />
            </button>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-50 dark:bg-blue-950/40 text-blue-600 rounded-xl">
                <Edit2 size={18} />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">Edit Quiz Details</h3>
                <p className="text-[10px] text-slate-400 font-mono">ID: {editingQuizModal.id}</p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Quiz Title</label>
                <input 
                  type="text" 
                  value={editingQuizModal.title || ''} 
                  onChange={e => setEditingQuizModal({ ...editingQuizModal, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Description / Topic Details</label>
                <textarea 
                  rows={2}
                  value={editingQuizModal.description || ''} 
                  onChange={e => setEditingQuizModal({ ...editingQuizModal, description: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-medium text-slate-900 dark:text-white outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Main Category</label>
                  <select 
                    value={editingQuizModal.categoryId || ''} 
                    onChange={e => setEditingQuizModal({ ...editingQuizModal, categoryId: e.target.value, subCategoryId: '' })}
                    className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 outline-none focus:border-blue-500"
                  >
                    <option value="">-- No Category --</option>
                    {mainCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Sub-Category</label>
                  <select 
                    value={editingQuizModal.subCategoryId || ''} 
                    onChange={e => setEditingQuizModal({ ...editingQuizModal, subCategoryId: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 outline-none focus:border-blue-500"
                  >
                    <option value="">-- No Subcategory --</option>
                    {categories.filter(c => c.parentId === editingQuizModal.categoryId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[9px] font-black uppercase tracking-wider text-slate-400 mb-1">Time Limit (Sec)</label>
                  <input 
                    type="number" 
                    value={editingQuizModal.timePerQuestion || 0} 
                    onChange={e => setEditingQuizModal({ ...editingQuizModal, timePerQuestion: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-black text-center"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-black uppercase tracking-wider text-slate-400 mb-1">Correct (+ Marks)</label>
                  <input 
                    type="number" 
                    step="0.25"
                    value={editingQuizModal.positiveMarks || 1} 
                    onChange={e => setEditingQuizModal({ ...editingQuizModal, positiveMarks: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-black text-center text-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-black uppercase tracking-wider text-slate-400 mb-1">Penalty (- Penalty)</label>
                  <input 
                    type="number" 
                    step="0.25"
                    value={editingQuizModal.negativeMarks || 0.25} 
                    onChange={e => setEditingQuizModal({ ...editingQuizModal, negativeMarks: Number(e.target.value) })}
                    className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-black text-center text-rose-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
                  <input 
                    type="checkbox" 
                    checked={editingQuizModal.isFeatured || false} 
                    onChange={e => setEditingQuizModal({ ...editingQuizModal, isFeatured: e.target.checked })}
                    className="w-4 h-4 rounded text-amber-500"
                  />
                  <span>Pin as Featured Quiz</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
                  <input 
                    type="checkbox" 
                    checked={editingQuizModal.isPublished !== false} 
                    onChange={e => setEditingQuizModal({ ...editingQuizModal, isPublished: e.target.checked })}
                    className="w-4 h-4 rounded text-blue-500"
                  />
                  <span>Published / Live</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => setEditingQuizModal(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold uppercase tracking-wider"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveQuizModal}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-sm flex items-center gap-1.5"
                >
                  <Save size={13} /> Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: INSPECT & EDIT ALL QUESTIONS OF A QUIZ */}
      {inspectingQuizQuestions && (
        <div className="fixed inset-0 z-[1100] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-3xl rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 p-6 relative animate-in zoom-in-95 duration-200 space-y-4 max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800 shrink-0 gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight flex items-center gap-2 truncate">
                  <HelpCircle size={18} className="text-indigo-500 shrink-0" />
                  <span>Question Manager ({inspectingQuizQuestions.questions?.length || 0} Questions)</span>
                </h3>
                <p className="text-[10px] text-slate-400 font-bold uppercase truncate max-w-md">{inspectingQuizQuestions.title}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleAddNewQuestionToInspectedQuiz}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs transition-all active:scale-95"
                >
                  <Plus size={13} /> + Add Question
                </button>
                <button onClick={() => { setInspectingQuizQuestions(null); setEditingQuestionIdx(null); }} className="text-slate-400 hover:text-rose-500 p-1">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto space-y-3 flex-1 pr-1 custom-scrollbar">
              {inspectingQuizQuestions.questions?.map((q: any, idx: number) => {
                return (
                  <div key={idx} className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-blue-600 text-white font-black text-[9px] uppercase tracking-wider">
                          Q{idx + 1}
                        </span>
                        {q.questionHindi && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 font-black text-[8px] uppercase tracking-wider border border-amber-500/20">
                            Bilingual (Hindi + English)
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingQuestionModalData({ question: q, index: idx, quiz: inspectingQuizQuestions })}
                          className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-black text-blue-600 dark:text-blue-400 flex items-center gap-1 transition-all shadow-2xs"
                        >
                          <Edit2 size={11} /> Edit Question & Options
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestionFromInspectedQuiz(idx)}
                          className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                          title="Delete Question"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{q.question}</p>
                      {q.questionHindi && (
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">{q.questionHindi}</p>
                      )}
                      <div className="grid grid-cols-2 gap-1.5 mt-2 text-[10.5px]">
                        {q.options?.map((opt: string, optI: number) => {
                          const isCorrect = optI === (q.correctAnswerIndex ?? 0);
                          return (
                            <div 
                              key={optI} 
                              className={`p-1.5 rounded-lg border flex items-center gap-1.5 truncate ${
                                isCorrect 
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold' 
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              <span className="font-black text-[9px] uppercase">{String.fromCharCode(65 + optI)}.</span>
                              <span className="truncate">{opt}</span>
                              {isCorrect && <Check size={11} className="ml-auto text-emerald-600 shrink-0" />}
                            </div>
                          );
                        })}
                      </div>
                      {q.explanation && (
                        <div className="mt-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2">
                          <span className="font-bold text-purple-600 dark:text-purple-400">Explanation: </span>
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: REGISTER / ADD NEW USER */}
      {showCreateUserModal && (
        <div className="fixed inset-0 z-[1100] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
          <form onSubmit={handleCreateUserSubmit} className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 p-6 relative animate-in zoom-in-95 duration-200 space-y-4">
            <button type="button" onClick={() => setShowCreateUserModal(false)} className="absolute top-5 right-5 text-slate-400 hover:text-rose-500 p-1">
              <X size={18} />
            </button>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-50 dark:bg-blue-950/40 text-blue-600 rounded-xl">
                <UserPlus size={18} />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">Register New User / Student</h3>
                <p className="text-[10px] text-slate-400 font-medium">Create a custom ID for student same-ID login.</p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">User / Student ID (Required)</label>
                <input 
                  type="text" 
                  value={newUserId} 
                  onChange={e => setNewUserId(e.target.value)}
                  placeholder="e.g. STUDENT_101 or 9876543210"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Student Full Name</label>
                <input 
                  type="text" 
                  value={newUserName} 
                  onChange={e => setNewUserName(e.target.value)}
                  placeholder="e.g. Rahul Verma"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">System Role</label>
                  <select 
                    value={newUserRole} 
                    onChange={e => setNewUserRole(e.target.value as any)}
                    className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold"
                  >
                    <option value="user">Student (User)</option>
                    <option value="admin">System Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Starting Points</label>
                  <input 
                    type="number" 
                    value={newUserPoints} 
                    onChange={e => setNewUserPoints(Number(e.target.value))}
                    className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold text-center"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateUserModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold uppercase tracking-wider"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-sm"
                >
                  Create & Register User
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: EDIT USER MODAL */}
      {editingUserModal && (
        <div className="fixed inset-0 z-[1100] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 p-6 relative animate-in zoom-in-95 duration-200 space-y-4">
            <button onClick={() => setEditingUserModal(null)} className="absolute top-5 right-5 text-slate-400 hover:text-rose-500 p-1">
              <X size={18} />
            </button>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-blue-50 dark:bg-blue-950/40 text-blue-600 rounded-xl">
                <Edit2 size={18} />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">Edit User Profile</h3>
                <p className="text-[10px] text-slate-400 font-mono">ID: {editingUserModal.id}</p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Display Name</label>
                <input 
                  type="text" 
                  value={editingUserModal.name || ''} 
                  onChange={e => setEditingUserModal({ ...editingUserModal, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Email / Alias</label>
                <input 
                  type="text" 
                  value={editingUserModal.email || ''} 
                  onChange={e => setEditingUserModal({ ...editingUserModal, email: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Role</label>
                  <select 
                    value={editingUserModal.role || 'user'} 
                    onChange={e => setEditingUserModal({ ...editingUserModal, role: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold"
                  >
                    <option value="user">Student (User)</option>
                    <option value="admin">System Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Points (XP)</label>
                  <input 
                    type="number" 
                    value={editingUserModal.totalPoints || 0} 
                    onChange={e => setEditingUserModal({ ...editingUserModal, totalPoints: Number(e.target.value) })}
                    className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl text-xs font-bold text-center"
                  />
                </div>
              </div>

              <div className="pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-rose-600 dark:text-rose-400">
                  <input 
                    type="checkbox" 
                    checked={editingUserModal.isBanned || false} 
                    onChange={e => setEditingUserModal({ ...editingUserModal, isBanned: e.target.checked })}
                    className="w-4 h-4 rounded text-rose-600"
                  />
                  <span>Ban / Restrict this user account</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingUserModal(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold uppercase tracking-wider"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveUserModal}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-sm flex items-center gap-1.5"
                >
                  <Save size={13} /> Save User
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* QUESTION & OPTIONS RICH MODAL */}
      {editingQuestionModalData && (
        <QuestionEditorModal
          isOpen={!!editingQuestionModalData}
          onClose={() => setEditingQuestionModalData(null)}
          question={editingQuestionModalData.question}
          questionIndex={editingQuestionModalData.index}
          quizId={editingQuestionModalData.quiz?.id}
          quizTitle={editingQuestionModalData.quiz?.title}
          onSave={(updatedQ) => {
            handleSaveInspectedQuestion(editingQuestionModalData.index, updatedQ);
          }}
          isDarkMode={false}
        />
      )}

      {/* IN-APP CONFIRMATION DIALOG (Replaces browser confirm popups) */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-[1200] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                pendingConfirm.isDanger
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
              }`}>
                <AlertTriangle size={18} />
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-black text-slate-900 dark:text-white">{pendingConfirm.title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {pendingConfirm.message}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = pendingConfirm.onConfirm;
                  setPendingConfirm(null);
                  await fn();
                }}
                className={`px-4 py-2 rounded-xl text-white text-xs font-black shadow-sm transition-colors ${
                  pendingConfirm.isDanger
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-blue-600 hover:bg-blue-500'
                }`}
              >
                {pendingConfirm.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
