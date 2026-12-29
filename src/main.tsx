import React, { Component, ErrorInfo, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { NotificationAlertProvider } from './context/NotificationAlertContext';
import { reportClientMonitoringEvent } from './utils/resilientFetch';

declare global {
  interface Window {
    __DENJXZ_APP_MOUNTED__?: boolean;
    __DENJXZ_CLEAR_CACHE_AND_RELOAD__?: () => void;
    __DENJXZ_SHOW_RECOVERY__?: (reason?: string) => void;
  }
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: ErrorBoundaryProps;
  declare setState: (nextState: Partial<ErrorBoundaryState>) => void;

  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erreur inattendue au chargement de l’interface.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[DENJXZ12 BET ErrorBoundary]', error, info);
    reportClientMonitoringEvent({
      kind: 'CLIENT_RENDER_ERROR',
      path: typeof window !== 'undefined' ? window.location.pathname : '/',
      message: `${error?.name || 'Error'}: ${error?.message || 'Erreur de rendu React'}`,
    });
  }

  handleRepairCache = () => {
    if (typeof window.__DENJXZ_CLEAR_CACHE_AND_RELOAD__ === 'function') {
      window.__DENJXZ_CLEAR_CACHE_AND_RELOAD__();
    } else {
      window.location.reload();
    }
  };

  handleRetryRender = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#020817] text-white flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-[#061329] border border-amber-400/40 p-6 text-center space-y-4 shadow-2xl">
            <img
              src="/pwa-192x192.png"
              alt="DENJXZ12 BET"
              className="w-16 h-16 rounded-2xl mx-auto border border-amber-400/50 object-cover"
            />
            <div className="space-y-1.5">
              <h1 className="text-lg font-black text-white">
                Récupération DENJXZ12 BET
              </h1>
              <p className="text-xs text-sky-100/80 leading-relaxed">
                L’interface a rencontré une interruption temporaire sur ce navigateur. Vos données restent intactes.
              </p>
              {this.state.errorMessage && (
                <p className="text-[11px] text-rose-300 bg-rose-950/50 border border-rose-500/30 rounded-xl px-3 py-2 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleRetryRender}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#081736] hover:bg-[#0B204A] border border-blue-700/60 text-white font-bold text-xs transition"
              >
                Réessayer
              </button>
              <button
                type="button"
                onClick={this.handleRepairCache}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white font-black text-xs transition border border-amber-300/40"
              >
                Vider le cache &amp; Recharger
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

window.__DENJXZ_APP_MOUNTED__ = true;

function isDynamicChunkFailure(msg: string): boolean {
  const lower = (msg || '').toLowerCase();
  return (
    lower.includes('chunkloaderror') ||
    lower.includes('loading chunk') ||
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed')
  );
}

function attemptSingleChunkRecovery(reasonMessage: string) {
  try {
    const recoveryKey = '__denjxz_chunk_recovered__';
    if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(recoveryKey)) {
      sessionStorage.setItem(recoveryKey, '1');
      if (typeof window.__DENJXZ_CLEAR_CACHE_AND_RELOAD__ === 'function') {
        window.__DENJXZ_CLEAR_CACHE_AND_RELOAD__();
      } else {
        window.location.reload();
      }
      return;
    }
  } catch {
    // ignore storage errors
  }
  reportClientMonitoringEvent({
    kind: 'CLIENT_RENDER_ERROR',
    path: window.location.pathname,
    message: reasonMessage.slice(0, 260),
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    const msg = event?.message || event?.error?.message || 'Erreur JavaScript globale';
    if (isDynamicChunkFailure(msg)) {
      attemptSingleChunkRecovery(msg);
      return;
    }
    reportClientMonitoringEvent({
      kind: 'CLIENT_RENDER_ERROR',
      path: window.location.pathname,
      message: msg.slice(0, 260),
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg =
      typeof reason === 'string'
        ? reason
        : reason?.message || 'Promesse rejetée non gérée';
    if (isDynamicChunkFailure(msg)) {
      attemptSingleChunkRecovery(msg);
      return;
    }
    if (reason?.name === 'AbortError') return;
    reportClientMonitoringEvent({
      kind:
        msg.toLowerCase().includes('fetch') || msg.toLowerCase().includes('network')
          ? 'CLIENT_NETWORK_ERROR'
          : 'CLIENT_RENDER_ERROR',
      path: window.location.pathname,
      message: msg.slice(0, 260),
    });
  });
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <AppErrorBoundary>
        <NotificationAlertProvider>
          <App />
        </NotificationAlertProvider>
      </AppErrorBoundary>
    </StrictMode>,
  );
}
