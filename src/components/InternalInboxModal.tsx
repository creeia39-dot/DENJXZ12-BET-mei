import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Mail,
  MailOpen,
  ShieldCheck,
  Headphones,
  Megaphone,
  Sparkles,
  CheckCheck,
  Trash2,
  Send,
  ArrowLeft,
  AlertCircle,
  Loader2,
  RefreshCw,
  ArrowUpRight,
  UserCheck,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export type InboxCategory = 'admin' | 'support' | 'announcement' | 'update' | 'account';
export type InboxFilterCategory = 'all' | 'admin' | 'support' | 'announcements';

interface InboxReplyMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  body: string;
  createdAt: string;
}

interface UserInboxMessageView {
  id: string;
  category: InboxCategory;
  subject: string;
  body: string;
  senderName: string;
  senderRole: 'admin' | 'system';
  targetType: 'direct' | 'all';
  allowReply: boolean;
  isImportant: boolean;
  actionPath?: string;
  actionLabel?: string;
  isRead: boolean;
  replies: InboxReplyMessage[];
  createdAt: string;
  updatedAt: string;
}

interface CategoryCounts {
  all: number;
  admin: number;
  support: number;
  announcements: number;
}

interface InternalInboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnreadChange?: (count: number) => void;
  onNavigatePath?: (path: string) => void;
}

const FILTER_TABS: { key: InboxFilterCategory; label: string; icon: React.FC<{ className?: string }> }[] = [
  { key: 'all', label: 'Boîte de réception', icon: Mail },
  { key: 'admin', label: 'Messages administratifs', icon: ShieldCheck },
  { key: 'support', label: 'Assistance client', icon: Headphones },
  { key: 'announcements', label: 'Annonces et mises à jour', icon: Megaphone },
];

function getCategoryMeta(category: InboxCategory): { label: string; badgeClass: string; Icon: React.FC<{ className?: string }> } {
  switch (category) {
    case 'admin':
      return {
        label: 'Administratif',
        badgeClass: 'bg-blue-50 text-[#0284C7] border-blue-200 dark:bg-blue-950/60 dark:text-sky-300 dark:border-blue-800',
        Icon: ShieldCheck,
      };
    case 'account':
      return {
        label: 'Mon compte',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
        Icon: UserCheck,
      };
    case 'support':
      return {
        label: 'Assistance client',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
        Icon: Headphones,
      };
    case 'update':
      return {
        label: 'Mise à jour',
        badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
        Icon: Sparkles,
      };
    default:
      return {
        label: 'Annonce',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
        Icon: Megaphone,
      };
  }
}

function formatMessageDate(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  try {
    const date = new Date(ts);
    const now = new Date();
    const sameDay =
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Abidjan' }).format(date) ===
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Abidjan' }).format(now);
    if (sameDay) {
      return new Intl.DateTimeFormat('fr-FR', {
        timeZone: 'Africa/Abidjan',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    }
    return new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Africa/Abidjan',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export const InternalInboxModal: React.FC<InternalInboxModalProps> = ({
  isOpen,
  onClose,
  onUnreadChange,
  onNavigatePath,
}) => {
  const { authFetch } = useAuth();
  const [activeFilter, setActiveFilter] = useState<InboxFilterCategory>('all');
  const [messages, setMessages] = useState<UserInboxMessageView[]>([]);
  const [countsByCategory, setCountsByCategory] = useState<CategoryCounts>({
    all: 0,
    admin: 0,
    support: 0,
    announcements: 0,
  });
  const [unreadByCategory, setUnreadByCategory] = useState<CategoryCounts>({
    all: 0,
    admin: 0,
    support: 0,
    announcements: 0,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [replyText, setReplyText] = useState<string>('');
  const [isSendingReply, setIsSendingReply] = useState<boolean>(false);
  const [isMarkingAll, setIsMarkingAll] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  const selectedMessage = messages.find((m) => m.id === selectedId) || null;

  const fetchInbox = useCallback(
    async (filter: InboxFilterCategory = activeFilter) => {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const res = await authFetch(`/api/inbox?category=${encodeURIComponent(filter)}`);
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
          setErrorMsg(data?.error || 'Impossible de charger vos messages.');
          return;
        }
        setMessages(Array.isArray(data.messages) ? data.messages : []);
        if (data.countsByCategory) setCountsByCategory(data.countsByCategory);
        if (data.unreadByCategory) setUnreadByCategory(data.unreadByCategory);
        if (typeof data.unreadCount === 'number' && onUnreadChange) {
          onUnreadChange(data.unreadCount);
        }
      } catch {
        setErrorMsg('Erreur de connexion. Veuillez réessayer.');
      } finally {
        setIsLoading(false);
      }
    },
    [activeFilter, authFetch, onUnreadChange]
  );

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteId(null);
    setReplyText('');
    fetchInbox(activeFilter);
  }, [isOpen, activeFilter, fetchInbox]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const handleOpenMessage = async (msg: UserInboxMessageView) => {
    setSelectedId(msg.id);
    setConfirmDeleteId(null);
    setReplyText('');
    setErrorMsg(null);

    if (!msg.isRead) {
      try {
        const res = await authFetch(`/api/inbox/${encodeURIComponent(msg.id)}/read`, {
          method: 'POST',
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success) {
          setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, isRead: true } : m)));
          if (typeof data.unreadCount === 'number' && onUnreadChange) {
            onUnreadChange(data.unreadCount);
          }
          setUnreadByCategory((prev) => {
            const bucket: keyof CategoryCounts =
              msg.category === 'admin' || msg.category === 'account'
                ? 'admin'
                : msg.category === 'support'
                  ? 'support'
                  : 'announcements';
            return {
              ...prev,
              all: Math.max(0, prev.all - 1),
              [bucket]: Math.max(0, prev[bucket] - 1),
            };
          });
        }
      } catch {
        // Silent fail on read marker
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadByCategory.all === 0 || isMarkingAll) return;
    setIsMarkingAll(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/inbox/read-all', { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setMessages((prev) => prev.map((m) => ({ ...m, isRead: true })));
        setUnreadByCategory({ all: 0, admin: 0, support: 0, announcements: 0 });
        if (onUnreadChange) onUnreadChange(0);
      } else {
        setErrorMsg(data?.error || 'Impossible de marquer les messages comme lus.');
      }
    } catch {
      setErrorMsg('Erreur de connexion. Veuillez réessayer.');
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    setIsDeletingId(msgId);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/inbox/${encodeURIComponent(msgId)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || 'Impossible de supprimer ce message.');
        return;
      }
      setConfirmDeleteId(null);
      if (selectedId === msgId) setSelectedId(null);
      if (typeof data.unreadCount === 'number' && onUnreadChange) {
        onUnreadChange(data.unreadCount);
      }
      await fetchInbox(activeFilter);
    } catch {
      setErrorMsg('Erreur de connexion. Veuillez réessayer.');
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMessage || !replyText.trim() || isSendingReply) return;
    setIsSendingReply(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/inbox/${encodeURIComponent(selectedMessage.id)}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: replyText.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data.message) {
        setErrorMsg(data?.error || 'Impossible d’envoyer votre réponse.');
        return;
      }
      setReplyText('');
      setMessages((prev) => prev.map((m) => (m.id === selectedMessage.id ? data.message : m)));
      if (typeof data.unreadCount === 'number' && onUnreadChange) {
        onUnreadChange(data.unreadCount);
      }
    } catch {
      setErrorMsg('Erreur de connexion. Veuillez réessayer.');
    } finally {
      setIsSendingReply(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Messagerie interne DENJXZ12 BET"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-3xl h-[92dvh] sm:h-[82vh] max-h-[760px] bg-white dark:bg-[#061329] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-sky-200 dark:border-blue-800/80 flex flex-col overflow-hidden">
        {/* En-tête bleu & blanc */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#0284C7] via-[#0369A1] to-[#1D4ED8] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Mail className="w-5 h-5 shrink-0 text-white" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-black text-base tracking-tight truncate">Messagerie</h2>
                {unreadByCategory.all > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-black tabular-nums leading-none">
                    {unreadByCategory.all > 99 ? '99+' : unreadByCategory.all}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-sky-100/90 truncate">
                Messages officiels, assistance client et annonces DENJXZ12 BET
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => fetchInbox(activeFilter)}
              disabled={isLoading}
              className="p-2 rounded-xl hover:bg-white/15 text-white transition active:scale-95"
              title="Actualiser"
              aria-label="Actualiser la messagerie"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-white/15 text-white transition active:scale-95"
              title="Fermer"
              aria-label="Fermer la messagerie"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Catégories */}
        <div className="px-3 sm:px-4 py-2.5 bg-sky-50/80 dark:bg-[#040E24] border-b border-sky-200/80 dark:border-blue-900/70 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {FILTER_TABS.map(({ key, label, icon: Icon }) => {
            const active = activeFilter === key;
            const unread = unreadByCategory[key] || 0;
            const total = countsByCategory[key] || 0;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveFilter(key);
                  setSelectedId(null);
                  setConfirmDeleteId(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition shrink-0 border ${
                  active
                    ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-xs'
                    : 'bg-white dark:bg-[#081736] text-slate-700 dark:text-sky-100 border-sky-200/80 dark:border-blue-800/70 hover:bg-sky-100/70 dark:hover:bg-blue-900/40'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
                {unread > 0 ? (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none tabular-nums">
                    {unread > 99 ? '99+' : unread}
                  </span>
                ) : total > 0 ? (
                  <span
                    className={`text-[10px] font-bold tabular-nums ${
                      active ? 'text-sky-100' : 'text-slate-400 dark:text-sky-300/60'
                    }`}
                  >
                    {total}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Alerte d'erreur */}
        {errorMsg && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="p-0.5 hover:opacity-75"
              aria-label="Fermer l'alerte"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Corps : Liste / Conversation */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden bg-white dark:bg-[#061329]">
          {/* Colonne Liste */}
          <div
            className={`${
              selectedMessage ? 'hidden sm:flex' : 'flex'
            } flex-col w-full sm:w-[310px] sm:border-r border-sky-100 dark:border-blue-900/70 min-h-0 shrink-0`}
          >
            <div className="px-3.5 py-2 border-b border-sky-100 dark:border-blue-900/60 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#081736]/60 shrink-0">
              <span className="text-[11px] font-bold text-slate-600 dark:text-sky-200/80">
                {messages.length} message{messages.length > 1 ? 's' : ''}
              </span>
              {unreadByCategory.all > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={isMarkingAll}
                  className="text-[11px] font-bold text-[#0284C7] dark:text-sky-400 hover:underline flex items-center gap-1 disabled:opacity-50"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Tout marquer lu</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-sky-100/80 dark:divide-blue-900/50">
              {isLoading && messages.length === 0 ? (
                <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-sky-200/70">
                  <Loader2 className="w-6 h-6 animate-spin text-[#0284C7]" />
                  <span className="text-xs font-semibold">Chargement des messages...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="py-16 px-6 flex flex-col items-center justify-center text-center gap-2.5">
                  <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-blue-950/60 text-[#0284C7] dark:text-sky-400 flex items-center justify-center border border-sky-200/70 dark:border-blue-800/60">
                    <MailOpen className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-white">
                    Aucun message pour le moment
                  </p>
                  <p className="text-xs text-slate-500 dark:text-sky-200/70 max-w-[240px]">
                    Les messages de l&apos;administration, les réponses du support et les annonces officielles apparaîtront ici.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const meta = getCategoryMeta(msg.category);
                  const isSelected = selectedMessage?.id === msg.id;
                  return (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => handleOpenMessage(msg)}
                      className={`w-full text-left px-3.5 py-3 transition flex flex-col gap-1 border-l-[3px] ${
                        isSelected
                          ? 'bg-sky-50 dark:bg-blue-900/35 border-l-[#0284C7]'
                          : !msg.isRead
                            ? 'bg-blue-50/50 dark:bg-sky-950/30 border-l-[#0284C7] hover:bg-sky-50/80 dark:hover:bg-blue-900/25'
                            : 'bg-white dark:bg-[#061329] border-l-transparent hover:bg-slate-50 dark:hover:bg-[#081736]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          {!msg.isRead && (
                            <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
                          )}
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border whitespace-nowrap ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          {msg.isImportant && (
                            <span className="text-[10px] font-black text-rose-600 dark:text-rose-400">
                              Important
                            </span>
                          )}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-sky-200/60 whitespace-nowrap shrink-0">
                          {formatMessageDate(msg.updatedAt || msg.createdAt)}
                        </span>
                      </div>

                      <div
                        className={`text-xs truncate ${
                          !msg.isRead
                            ? 'font-black text-slate-900 dark:text-white'
                            : 'font-semibold text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {msg.subject}
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-sky-200/70 line-clamp-2 leading-snug">
                        {msg.body}
                      </p>

                      {msg.replies.length > 0 && (
                        <span className="text-[10px] font-bold text-[#0284C7] dark:text-sky-400 mt-0.5">
                          {msg.replies.length} réponse{msg.replies.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Colonne Détail & Conversation */}
          <div
            className={`${
              selectedMessage ? 'flex' : 'hidden sm:flex'
            } flex-1 flex-col min-w-0 min-h-0 bg-slate-50/40 dark:bg-[#040E24]/50`}
          >
            {!selectedMessage ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-2.5 text-slate-500 dark:text-sky-200/70">
                <Mail className="w-10 h-10 text-[#0284C7]/60 dark:text-sky-400/50" />
                <p className="text-sm font-bold text-slate-700 dark:text-sky-100">
                  Sélectionnez un message
                </p>
                <p className="text-xs max-w-xs">
                  Consultez vos notifications officielles, les messages administratifs et vos échanges avec le support.
                </p>
              </div>
            ) : (
              <>
                {/* Barre d'actions du message */}
                <div className="px-4 py-3 bg-white dark:bg-[#081736] border-b border-sky-100 dark:border-blue-900/70 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(null);
                        setConfirmDeleteId(null);
                      }}
                      className="sm:hidden p-1.5 rounded-xl bg-sky-50 dark:bg-blue-950/60 text-[#0284C7] dark:text-sky-300 shrink-0"
                      aria-label="Retour à la liste"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {selectedMessage.subject}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-sky-200/75 truncate">
                        De : <span className="font-bold text-[#0284C7] dark:text-sky-400">{selectedMessage.senderName}</span> · {formatMessageDate(selectedMessage.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {confirmDeleteId === selectedMessage.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(selectedMessage.id)}
                          disabled={isDeletingId === selectedMessage.id}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold disabled:opacity-60"
                        >
                          {isDeletingId === selectedMessage.id ? 'Suppression...' : 'Confirmer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-blue-900/50 text-slate-700 dark:text-slate-200 text-[11px] font-bold"
                        >
                          Annuler
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedMessage.id)}
                        className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-sky-200/70 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 transition"
                        title="Supprimer ce message"
                        aria-label="Supprimer ce message"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Fil de lecture et réponses */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {/* Message principal */}
                  <div className="rounded-2xl bg-white dark:bg-[#081736] border border-sky-200/80 dark:border-blue-800/70 p-4 shadow-2xs space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {(() => {
                        const meta = getCategoryMeta(selectedMessage.category);
                        return (
                          <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border ${meta.badgeClass}`}>
                            <meta.Icon className="w-3 h-3" />
                            <span>{meta.label}</span>
                          </span>
                        );
                      })()}
                      {selectedMessage.isImportant && (
                        <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
                          Important
                        </span>
                      )}
                      {selectedMessage.targetType === 'all' && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 dark:bg-blue-950 dark:text-sky-200">
                          Message général
                        </span>
                      )}
                    </div>

                    <div className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed break-words">
                      {selectedMessage.body}
                    </div>

                    {selectedMessage.actionPath && onNavigatePath && (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigatePath(selectedMessage.actionPath!);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold transition active:scale-95"
                      >
                        <span>{selectedMessage.actionLabel || 'Ouvrir'}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Historique des réponses */}
                  {selectedMessage.replies.map((reply) => {
                    const isUser = reply.senderRole === 'user';
                    return (
                      <div
                        key={reply.id}
                        className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 shadow-2xs border ${
                            isUser
                              ? 'bg-[#0284C7] text-white border-[#0284C7]'
                              : 'bg-white dark:bg-[#081736] text-slate-800 dark:text-slate-100 border-sky-200/80 dark:border-blue-800/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 mb-1">
                            <span
                              className={`text-[10px] font-black ${
                                isUser ? 'text-sky-100' : 'text-[#0284C7] dark:text-sky-400'
                              }`}
                            >
                              {isUser ? 'Vous' : reply.senderName}
                            </span>
                            <span
                              className={`text-[10px] ${
                                isUser ? 'text-sky-100/80' : 'text-slate-400 dark:text-sky-200/60'
                              }`}
                            >
                              {formatMessageDate(reply.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs whitespace-pre-wrap leading-relaxed break-words">
                            {reply.body}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Zone de réponse */}
                {selectedMessage.allowReply && selectedMessage.targetType === 'direct' ? (
                  <form
                    onSubmit={handleSendReply}
                    className="p-3 bg-white dark:bg-[#081736] border-t border-sky-100 dark:border-blue-900/70 flex items-end gap-2 shrink-0"
                  >
                    <textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Écrire une réponse..."
                      rows={2}
                      maxLength={1500}
                      className="flex-1 resize-none rounded-xl border border-sky-200 dark:border-blue-800 bg-sky-50/40 dark:bg-[#040E24] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                    />
                    <button
                      type="submit"
                      disabled={!replyText.trim() || isSendingReply}
                      className="px-3.5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-black flex items-center gap-1.5 transition disabled:opacity-50 active:scale-95 shrink-0"
                    >
                      {isSendingReply ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">Répondre</span>
                    </button>
                  </form>
                ) : (
                  <div className="px-4 py-2.5 bg-sky-50/70 dark:bg-[#081736] border-t border-sky-100 dark:border-blue-900/70 text-[11px] text-slate-500 dark:text-sky-200/70 flex items-center gap-1.5 shrink-0">
                    <Lock className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                    <span>Les réponses ne sont pas activées sur ce message officiel.</span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
