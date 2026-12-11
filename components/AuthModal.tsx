import React, { useState } from 'react';
import { 
  X, User, Shield, Check, Copy, LogIn, Sparkles, Smartphone, 
  KeyRound, RefreshCw, AlertCircle, ArrowRight
} from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: any;
  isAdmin: boolean;
  onLoginWithId: (id: string, name?: string, passwordOrPin?: string) => Promise<{ success: boolean; isAdmin: boolean; error?: string }>;
  onGoogleLogin: () => Promise<void>;
  onGuestLogin: () => void;
  onLogout: () => void;
  isDarkMode?: boolean;
}

export default function AuthModal({
  isOpen,
  onClose,
  currentUser,
  isAdmin,
  onLoginWithId,
  onGoogleLogin,
  onGuestLogin,
  onLogout,
  isDarkMode = false
}: AuthModalProps) {
  const [tab, setTab] = useState<'id' | 'admin' | 'google'>('id');
  
  // User ID Tab states
  const [userIdInput, setUserIdInput] = useState(() => {
    return localStorage.getItem('qf_saved_user_id') || localStorage.getItem('qf_device_id') || '';
  });
  const [nameInput, setNameInput] = useState(() => {
    return localStorage.getItem('qf_device_user_name') || '';
  });
  
  // Admin Tab states
  const [adminIdInput, setAdminIdInput] = useState('Rohit@2026');
  const [adminPasswordInput, setAdminPasswordInput] = useState('');

  // Status & feedback
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  if (!isOpen) return null;

  const handleCopyId = (idToCopy: string) => {
    if (!idToCopy) return;
    navigator.clipboard.writeText(idToCopy).then(() => {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2500);
    }).catch(() => {});
  };

  const handleIdLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!userIdInput.trim()) {
      setErrorMsg('Please enter a User ID, Student ID, Mobile, or Email.');
      return;
    }
    setLoading(true);
    try {
      const res = await onLoginWithId(userIdInput.trim(), nameInput.trim());
      if (res.success) {
        setSuccessMsg(`✓ Logged in as ${nameInput.trim() || userIdInput.trim()}! Same ID active on this device.`);
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        setErrorMsg(res.error || 'Failed to login with this ID.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error logging in.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!adminIdInput.trim() || !adminPasswordInput) {
      setErrorMsg('Please enter Admin ID and Password.');
      return;
    }
    setLoading(true);
    try {
      const res = await onLoginWithId(adminIdInput.trim(), 'Rohit (Master Admin)', adminPasswordInput);
      if (res.success && res.isAdmin) {
        setSuccessMsg('✓ Verified Master Admin logged in successfully!');
        setTimeout(() => {
          onClose();
        }, 1000);
      } else {
        setErrorMsg('Invalid admin credentials. PIN is 821067.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Admin authentication error.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleClick = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await onGoogleLogin();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Google login failed. You can use User ID login instead.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-[2.2rem] shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden relative animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/25">
              <KeyRound size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                QuizFlash Account Access
              </h3>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                Same ID Login & Multi-Device Sync
              </p>
            </div>
          </div>
          
          <button 
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Current Active Account Card (if logged in) */}
        {currentUser && (
          <div className="mx-6 mt-4 p-3 bg-blue-50/70 dark:bg-blue-950/30 rounded-2xl border border-blue-200/60 dark:border-blue-900/40 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {currentUser.displayName ? currentUser.displayName.charAt(0).toUpperCase() : 'U'}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                  <span>{currentUser.displayName || 'Current User'}</span>
                  {isAdmin && (
                    <span className="px-1.5 py-0.2 bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[8px] font-black rounded-full uppercase">
                      Admin
                    </span>
                  )}
                </div>
                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                  <span>ID: <strong className="text-blue-600 dark:text-blue-400">{currentUser.uid}</strong></span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyId(currentUser.uid)}
                className="px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-700 dark:text-slate-300 rounded-lg text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all"
                title="Copy your User ID to use on another device"
              >
                {copiedId ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                <span>{copiedId ? 'Copied!' : 'Copy ID'}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="px-2 py-1 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-600 dark:text-rose-400 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-all"
              >
                Logout
              </button>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="px-6 mt-4">
          <div className="flex bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl gap-1">
            <button
              onClick={() => { setTab('id'); setErrorMsg(null); }}
              className={`flex-1 py-2 text-center rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${tab === 'id' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
            >
              <User size={13} /> User / Student ID
            </button>
            <button
              onClick={() => { setTab('admin'); setErrorMsg(null); }}
              className={`flex-1 py-2 text-center rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${tab === 'admin' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
            >
              <Shield size={13} /> Admin Portal
            </button>
            <button
              onClick={() => { setTab('google'); setErrorMsg(null); }}
              className={`flex-1 py-2 text-center rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${tab === 'google' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
            >
              <Sparkles size={13} /> Google
            </button>
          </div>
        </div>

        {/* Feedback Messages */}
        <div className="px-6 pt-3">
          {errorMsg && (
            <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2 animate-in fade-in">
              <AlertCircle size={15} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-xl text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2 animate-in fade-in">
              <Check size={15} className="shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        {/* Tab 1: User ID Login */}
        {tab === 'id' && (
          <form onSubmit={handleIdLoginSubmit} className="p-6 pt-3 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
                  User ID / Student ID / Roll No / Phone (समान ID)
                </label>
                <span className="text-[9px] font-extrabold text-blue-600 dark:text-blue-400">
                  Universal ID Sync
                </span>
              </div>
              <input
                type="text"
                value={userIdInput}
                onChange={e => setUserIdInput(e.target.value)}
                placeholder="e.g. ROHIT101, 9876543210, rahul@gmail.com"
                className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500"
                required
                autoFocus
              />
              <p className="text-[10px] text-slate-400 mt-1.5 leading-relaxed font-medium">
                💡 <strong>Same ID Login:</strong> You can enter this <em>exact same ID</em> on another phone or computer to continue with your saved quizzes, bookmarks, and quiz scores!
              </p>
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Your Full Name / आपका नाम (Optional)
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={e => setNameInput(e.target.value)}
                placeholder="e.g. Rahul Sharma"
                className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !userIdInput.trim()}
              className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-blue-500/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <RefreshCw size={14} className="animate-spin" /> : <LogIn size={14} />}
              <span>Login with this User ID (इस ID से लॉगिन करें)</span>
            </button>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px]">
              <span className="text-slate-400">Need quick test mode?</span>
              <button
                type="button"
                onClick={() => {
                  onGuestLogin();
                  onClose();
                }}
                className="text-blue-600 dark:text-blue-400 font-bold hover:underline"
              >
                Continue as Guest User →
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Admin Login */}
        {tab === 'admin' && (
          <form onSubmit={handleAdminLoginSubmit} className="p-6 pt-3 space-y-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Admin ID / Email
              </label>
              <input
                type="text"
                value={adminIdInput}
                onChange={e => setAdminIdInput(e.target.value)}
                placeholder="Rohit@2026 or rohit37816@gmail.com"
                className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Admin Password / PIN
              </label>
              <input
                type="password"
                value={adminPasswordInput}
                onChange={e => setAdminPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full p-3.5 border rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 bg-gradient-to-r from-amber-600 via-orange-600 to-indigo-600 hover:from-amber-500 hover:to-indigo-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-orange-500/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <RefreshCw size={14} className="animate-spin" /> : <Shield size={14} />}
              <span>Verify & Enter Admin Portal (व्यवस्थापक प्रवेश)</span>
            </button>
          </form>
        )}

        {/* Tab 3: Google Login */}
        {tab === 'google' && (
          <div className="p-6 pt-3 space-y-4 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
              Sign in with your verified Google account to automatically link and backup your quizzes and leaderboard scores.
            </p>

            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={loading}
              className="w-full py-3.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white rounded-2xl font-black text-xs uppercase tracking-wider shadow-sm active:scale-95 transition-all flex items-center justify-center gap-3 cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
              <span>Continue with Google Account</span>
            </button>

            <div className="pt-2 text-[10px] text-slate-400">
              Note: If Google sign-in is restricted by your browser, switch to the <strong>User ID</strong> tab above to sign in instantly with any ID.
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
