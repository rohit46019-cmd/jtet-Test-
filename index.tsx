import React, { Component, ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { phoneStorageService } from './services/phoneStorageService';
import { idbService } from './services/indexedDbService';

// Global suppression of external extension disconnect errors
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason ? (event.reason.message || String(event.reason)) : '';
    if (
      reason.includes('Could not establish connection') ||
      reason.includes('Receiving end does not exist') ||
      reason.includes('ResizeObserver')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });

  window.addEventListener('error', (event) => {
    const msg = event.message || '';
    if (
      msg.includes('Could not establish connection') ||
      msg.includes('Receiving end does not exist') ||
      msg.includes('ResizeObserver')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  });
}

// Pre-emptively cleanup duplicate storage keys on every startup to prevent QuotaExceededError
try {
  phoneStorageService.cleanupQuota();
} catch (_) {}

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  isFixing: boolean;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    isFixing: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, isFixing: false };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('QuizFlash Uncaught runtime error:', error, errorInfo);
    // If quota error, immediately run cleanup
    if (error?.message?.toLowerCase().includes('quota') || error?.message?.toLowerCase().includes('setitem')) {
      try {
        phoneStorageService.cleanupQuota();
      } catch (_) {}
    }
  }

  private handleAutoFixAndReload = async () => {
    (this as any).setState({ isFixing: true });
    try {
      // 1. Preserve library into IndexedDB before freeing localStorage
      const libRaw = localStorage.getItem('qf_lib_v4');
      if (libRaw) {
        try {
          const parsed = JSON.parse(libRaw);
          await idbService.set('qf_lib_v4', parsed);
        } catch (_) {}
      }

      // 2. Remove duplicate and temporary storage keys
      phoneStorageService.cleanupQuota();
      localStorage.removeItem('quizzly_library');
      localStorage.removeItem('qf_active_quiz_session');
      localStorage.removeItem('qf_cached_leaderboard');
      localStorage.removeItem('qf_temp_cache');

      // 3. Clear browser service worker/cache storage if present
      if ('caches' in window) {
        try {
          const keys = await caches.keys();
          await Promise.all(keys.map(k => caches.delete(k)));
        } catch (_) {}
      }
    } catch (e) {
      console.warn("Storage auto-fix notice:", e);
    }

    window.location.reload();
  };

  private handleReset = () => {
    try {
      phoneStorageService.cleanupQuota();
      localStorage.removeItem('qf_active_quiz_session');
      if ('caches' in window) {
        caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))));
      }
    } catch (_) {}
    window.location.reload();
  };

  private handleFullReset = async () => {
    try {
      phoneStorageService.cleanupQuota();
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        regs.forEach(r => r.unregister());
      }
    } catch (_) {}
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const isQuotaError = 
        this.state.error?.message?.toLowerCase().includes('quota') || 
        this.state.error?.message?.toLowerCase().includes('setitem');

      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          backgroundColor: '#0f172a',
          color: '#ffffff',
          fontFamily: 'system-ui, -apple-system, sans-serif'
        }}>
          <div style={{
            maxWidth: '480px',
            width: '100%',
            backgroundColor: '#1e293b',
            borderRadius: '24px',
            padding: '32px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
            border: '1px solid #334155',
            textAlign: 'center'
          }}>
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '20px',
              backgroundColor: 'rgba(37, 99, 235, 0.15)',
              color: '#3b82f6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px auto',
              fontSize: '32px'
            }}>
              ⚡
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: '800', marginBottom: '8px' }}>
              Quiz Flash Ready
            </h2>
            <p style={{ fontSize: '13px', color: '#94a3b8', marginBottom: '24px', lineHeight: '1.5' }}>
              {isQuotaError 
                ? 'Mobile storage limit refresh ho raha hai. Neeche button dabakar app turant open karein:'
                : 'App load karne me ek temporary issue aaya hai. Neeche button dabakar app ko restart karein:'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                onClick={this.handleAutoFixAndReload}
                disabled={this.state.isFixing}
                style={{
                  padding: '14px 20px',
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '14px',
                  fontWeight: '700',
                  fontSize: '14px',
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px 0 rgba(37, 99, 235, 0.39)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px'
                }}
              >
                {this.state.isFixing ? 'Fixing...' : '🔄 Refresh & Open App'}
              </button>
              <button
                onClick={this.handleFullReset}
                style={{
                  padding: '12px 20px',
                  backgroundColor: 'transparent',
                  color: '#94a3b8',
                  border: '1px solid #334155',
                  borderRadius: '14px',
                  fontWeight: '600',
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Clear Temp Cache & Restart
              </button>
            </div>
            {this.state.error?.message && (
              <p style={{ marginTop: '20px', fontSize: '11px', color: '#64748b', wordBreak: 'break-word' }}>
                Note: {this.state.error.message}
              </p>
            )}
          </div>
        </div>
      );
    }

    return (this as any).props.children;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// Ensure preloader is removed as soon as React starts
const staticPreloader = document.getElementById('app-preloader');
if (staticPreloader) {
  staticPreloader.remove();
}

const root = createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
