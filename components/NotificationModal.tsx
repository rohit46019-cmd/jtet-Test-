import React from 'react';
import { X, Bell, Info, AlertTriangle, CheckCircle2, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'global';
  createdAt: number;
  readBy: string[];
}

interface NotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: Notification[];
  userId: string;
  onMarkAsRead: (id: string) => void;
}

export const NotificationModal: React.FC<NotificationModalProps> = ({ 
  isOpen, 
  onClose, 
  notifications, 
  userId, 
  onMarkAsRead 
}) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 sm:p-6">
        {/* Backdrop */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-slate-950/70 backdrop-blur-md"
        />

        {/* Modal */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col max-h-[85vh]"
        >
          {/* Header */}
          <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-500/20">
                <Bell size={20} />
              </div>
              <div>
                <h2 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">Announcements</h2>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Stay updated with Quiz Flash</p>
              </div>
            </div>
            <button 
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 transition-all"
            >
              <X size={20} />
            </button>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
            {notifications.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-300">
                  <Bell size={32} />
                </div>
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">No new messages</h3>
                  <p className="text-[10px] text-slate-400 font-bold mt-1">Check back later for important updates</p>
                </div>
              </div>
            ) : (
              notifications.map((n) => {
                const isRead = n.readBy.includes(userId);
                let icon = <Info size={18} />;
                let colorClass = "bg-blue-50 text-blue-600 border-blue-100 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-900/50";
                
                if (n.type === 'warning') {
                  icon = <AlertTriangle size={18} />;
                  colorClass = "bg-amber-50 text-amber-600 border-amber-100 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-900/50";
                } else if (n.type === 'success') {
                  icon = <CheckCircle2 size={18} />;
                  colorClass = "bg-emerald-50 text-emerald-600 border-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900/50";
                } else if (n.type === 'global') {
                  icon = <Zap size={18} />;
                  colorClass = "bg-rose-50 text-rose-600 border-rose-100 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-900/50";
                }

                return (
                  <motion.div 
                    key={n.id}
                    layout
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={`p-4 rounded-2xl border transition-all ${isRead ? 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 opacity-60' : `${colorClass} shadow-sm cursor-pointer hover:scale-[1.01]`}`}
                    onClick={() => !isRead && onMarkAsRead(n.id)}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`p-2 rounded-xl ${isRead ? 'bg-slate-100 dark:bg-slate-800 text-slate-400' : 'bg-white/50 dark:bg-black/20'}`}>
                        {icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <h4 className="text-[11px] font-black uppercase tracking-wider truncate">{n.title}</h4>
                          <span className="text-[8px] font-bold text-slate-400 uppercase tracking-tighter shrink-0">
                            {new Date(n.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <p className={`text-[10px] leading-relaxed font-bold ${isRead ? 'text-slate-500' : 'text-slate-700 dark:text-slate-200'}`}>
                          {n.message}
                        </p>
                        {!isRead && (
                          <button 
                            onClick={(e) => { e.stopPropagation(); onMarkAsRead(n.id); }}
                            className="mt-2 text-[8px] font-black uppercase tracking-widest text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Mark as read
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 text-center">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Powered by Quiz Flash Sync</p>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
