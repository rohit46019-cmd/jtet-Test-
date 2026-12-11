import React, { useState, useEffect } from 'react';
import { Trophy, Medal, Award, User, Target, Sparkles, CheckCircle2, RefreshCw, Clock, Search, Filter, ShieldCheck, Flame } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { formatDuration } from '../types';

export default function Leaderboard() {
  const [users, setUsers] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('qf_cached_leaderboard');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'top10' | 'near_me'>('all');
  const { user: currentUser } = useAuth();

  const fetchLeaderboard = async (showRefreshSpinner = false) => {
    if (showRefreshSpinner) setRefreshing(true);
    try {
      const res = await fetch('/api/users');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          // Sort descending by totalPoints
          const sorted = data.sort((a: any, b: any) => (b.totalPoints || 0) - (a.totalPoints || 0));
          setUsers(sorted);
          localStorage.setItem('qf_cached_leaderboard', JSON.stringify(sorted));
        }
      } else {
        throw new Error(`Server returned status ${res.status}`);
      }
    } catch (err) {
      console.warn("Leaderboard fetch fallback to local cache:", err);
      try {
        const saved = localStorage.getItem('qf_cached_leaderboard');
        if (saved) {
          setUsers(JSON.parse(saved));
        }
      } catch (cacheErr) {
        console.warn("Failed to load local leaderboard cache:", cacheErr);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchLeaderboard();
    const interval = setInterval(() => {
      fetchLeaderboard();
    }, 15000); // Polling every 15s for live updates
    return () => clearInterval(interval);
  }, []);

  const userRankIndex = users.findIndex(u => u.id === currentUser?.uid || u.email === currentUser?.email);
  const currentUserData = userRankIndex !== -1 ? users[userRankIndex] : null;

  // Advanced Ranking helper: get badge and level details based on points
  const getRankBadgeAndTitle = (points: number = 0) => {
    if (points >= 1500) return { title: 'Grandmaster 👑', color: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20' };
    if (points >= 800) return { title: 'Master Scholar 🧠', color: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20' };
    if (points >= 400) return { title: 'Expert Explorer 🎯', color: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20' };
    if (points >= 150) return { title: 'Rising Star 💫', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' };
    return { title: 'Novice Learner 🌱', color: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20' };
  };

  // Filter & Search users list
  const filteredUsers = users.filter((u, index) => {
    // 1. Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const userName = (u.name || u.email || '').toLowerCase();
      if (!userName.includes(q)) return false;
    }

    // 2. Filter tabs
    if (filterMode === 'top10') {
      return index < 10;
    }
    if (filterMode === 'near_me') {
      if (userRankIndex === -1) return true; // fallback to all
      return Math.abs(index - userRankIndex) <= 3; // within 3 ranks of current user
    }
    return true;
  });

  return (
    <div className="max-w-4xl mx-auto px-2 sm:px-4 py-2 animate-in fade-in duration-300">
      <div className="text-center mb-5 space-y-1">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 font-black text-[9px] uppercase tracking-widest shadow-xs">
          <Sparkles size={11} className="text-amber-500" /> Advanced Rank Engine
        </div>
        <h2 className="text-2xl font-black uppercase tracking-tight flex items-center justify-center gap-2 text-slate-900 dark:text-white">
          <Trophy className="text-yellow-500 drop-shadow-md" size={24} /> Live Leaderboard
        </h2>
        <div className="flex items-center justify-center gap-1.5">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Rule: +1 Mark per Correct Answer
          </p>
          <button 
            onClick={() => fetchLeaderboard(true)} 
            disabled={refreshing} 
            className="p-1 rounded-lg text-slate-400 hover:text-blue-600 transition-colors"
            title="Refresh Leaderboard"
          >
            <RefreshCw size={11} className={refreshing ? 'animate-spin text-blue-600' : ''} />
          </button>
        </div>
      </div>

      {/* Compact User Rank Header Card */}
      {currentUser && (
        <div className="mb-4 p-3.5 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl flex items-center justify-between gap-3 border border-indigo-500/20">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 flex items-center justify-center text-sm font-black shrink-0 shadow-inner">
              {userRankIndex !== -1 ? `#${userRankIndex + 1}` : '—'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-xs text-white truncate">
                  {currentUserData?.name || currentUser.displayName || currentUser.email?.split('@')[0]}
                </span>
                <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider border shrink-0 ${getRankBadgeAndTitle(currentUserData?.totalPoints || 0).color}`}>
                  {getRankBadgeAndTitle(currentUserData?.totalPoints || 0).title}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[9px] text-slate-300 font-bold mt-0.5">
                <span className="flex items-center gap-0.5">
                  <Target size={10} className="text-blue-400" /> {currentUserData?.questionsAttempted || 0} Att.
                </span>
                <span className="text-slate-500">•</span>
                <span className="flex items-center gap-0.5 text-emerald-400">
                  🎯 {currentUserData?.questionsAttempted > 0 ? Math.round(((currentUserData.correctAnswers || 0) / currentUserData.questionsAttempted) * 100) : 0}% Acc.
                </span>
                <span className="text-slate-500">•</span>
                <span className="flex items-center gap-0.5 text-amber-400">
                  <Clock size={10} /> {formatDuration(currentUserData?.totalTimeSpent)}
                </span>
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-lg font-black tracking-tight text-yellow-400">{currentUserData?.totalPoints || 0} <span className="text-[9px] font-extrabold text-slate-300">PTS</span></div>
            <div className="text-[8px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
              Rank Score
            </div>
          </div>
        </div>
      )}

      {/* Advanced Filter, Search Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 mb-3">
        {/* Compact Search Bar */}
        <div className="relative flex-1">
          <Search size={12} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search learners by name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900 text-[11px] font-bold text-slate-800 dark:text-slate-200 outline-none focus:ring-1 focus:ring-blue-500 transition-all"
          />
        </div>

        {/* Filters Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-xl border border-slate-200/60 dark:border-slate-800/60 shrink-0">
          <button
            onClick={() => setFilterMode('all')}
            className={`px-2.5 py-1 text-[9.5px] font-extrabold uppercase tracking-wider rounded-lg transition-all ${filterMode === 'all' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'}`}
          >
            All
          </button>
          <button
            onClick={() => setFilterMode('top10')}
            className={`px-2.5 py-1 text-[9.5px] font-extrabold uppercase tracking-wider rounded-lg transition-all ${filterMode === 'top10' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'}`}
          >
            Top 10
          </button>
          {currentUser && (
            <button
              onClick={() => setFilterMode('near_me')}
              className={`px-2.5 py-1 text-[9.5px] font-extrabold uppercase tracking-wider rounded-lg transition-all ${filterMode === 'near_me' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'}`}
            >
              Near Me
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center p-8">
          <div className="h-6 w-6 rounded-full border-2 border-blue-500 border-t-transparent animate-spin"></div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-2.5 shadow-sm space-y-1.5">
          {filteredUsers.map((u, i) => {
            const isSelf = currentUser && (u.id === currentUser.uid || u.email === currentUser.email);
            const attempted = u.questionsAttempted || 0;
            const correct = u.correctAnswers || 0;
            const timeSpent = u.totalTimeSpent || 0;
            const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
            
            // Determine absolute rank index
            const absoluteIndex = users.findIndex(rawUser => rawUser.id === u.id);
            const displayRankIndex = absoluteIndex !== -1 ? absoluteIndex : i;

            return (
              <div 
                key={u.id || i} 
                className={`flex items-center gap-2.5 p-2 rounded-xl transition-all border ${
                  isSelf 
                    ? 'bg-blue-500/5 dark:bg-blue-500/10 border-blue-400 dark:border-blue-500/40 shadow-xs' 
                    : 'border-slate-100 dark:border-slate-900 bg-slate-50/30 dark:bg-slate-900/30 hover:border-slate-200 dark:hover:border-slate-800'
                }`}
              >
                {/* Visual Rank Icon / Badge */}
                <div className="w-8 h-8 flex items-center justify-center text-xs font-black shrink-0">
                  {displayRankIndex === 0 ? <Trophy size={20} className="text-yellow-500 drop-shadow-sm" /> :
                   displayRankIndex === 1 ? <Medal size={18} className="text-slate-400" /> :
                   displayRankIndex === 2 ? <Medal size={17} className="text-amber-700" /> :
                   <span className="text-slate-400 dark:text-slate-500 text-[10px] tabular-nums">#{displayRankIndex + 1}</span>}
                </div>
                
                {/* Small Round Initials Avatars */}
                <div className="w-7 h-7 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg flex items-center justify-center shrink-0 text-[10px] font-black uppercase border border-slate-300/40 dark:border-slate-700/40">
                  {u.name ? u.name.charAt(0) : (u.email ? u.email.charAt(0) : 'U')}
                </div>
                
                {/* User stats details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-[11px] text-slate-800 dark:text-slate-200 truncate">
                      {u.name || u.email?.split('@')[0] || 'Anonymous'}
                    </span>
                    {isSelf && (
                      <span className="px-1 py-0.2 rounded bg-blue-600 text-white text-[7px] font-black uppercase tracking-wider shrink-0">YOU</span>
                    )}
                    <span className={`px-1 rounded text-[7.5px] font-extrabold border shrink-0 opacity-80 ${getRankBadgeAndTitle(u.totalPoints || 0).color}`}>
                      {getRankBadgeAndTitle(u.totalPoints || 0).title.replace(/👑|🧠|🎯|💫|🌱/g, '').trim()}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[8.5px] text-slate-400 font-bold mt-0.5">
                    <span className="flex items-center gap-0.5">
                      {attempted} Att.
                    </span>
                    <span>•</span>
                    <span className={accuracy >= 80 ? 'text-emerald-500' : accuracy >= 50 ? 'text-blue-500' : 'text-slate-400'}>
                      {accuracy}% Acc.
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-0.5">
                      {formatDuration(timeSpent)}
                    </span>
                  </div>
                </div>
                
                {/* Rank Points score */}
                <div className="text-right shrink-0 pr-1.5 tabular-nums">
                  <div className="font-black text-xs text-slate-900 dark:text-slate-50">
                    {u.totalPoints || 0}
                  </div>
                  <div className="text-[7.5px] font-black uppercase tracking-wider text-slate-400">PTS</div>
                </div>
              </div>
            );
          })}
          
          {filteredUsers.length === 0 && (
            <div className="text-center py-8 text-[11px] text-slate-400 italic">No candidates matching search criteria.</div>
          )}
        </div>
      )}
    </div>
  );
}
