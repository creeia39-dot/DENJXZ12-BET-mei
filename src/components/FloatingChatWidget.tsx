import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MessageSquare,
  X,
  Send,
  ArrowLeft,
  ShieldCheck,
  RefreshCw,
  Trash2,
  Inbox,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface RealChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  senderAvatar?: string;
  text: string;
  createdAt: string;
}

interface UserMessageThread {
  userId: string;
  userName: string;
  userEmail: string;
  userAvatar?: string;
  updatedAt: string;
  unreadByAdmin: number;
  unreadByUser: number;
  messages: RealChatMessage[];
}

function formatMessageTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function formatMessageDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const isSameDay =
    d.getDate() === today.getDate() &&
    d.getMonth() === today.getMonth() &&
    d.getFullYear() === today.getFullYear();
  if (isSameDay) {
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

function getSafeAvatarUrl(url?: string): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return undefined;
}

export const FloatingChatWidget: React.FC = () => {
  const { user, isAdmin, authFetch } = useAuth();
  const [isOpen, setIsOpen] = useState(false);

  // État utilisateur standard (uniquement sa propre conversation réelle)
  const [userThread, setUserThread] = useState<UserMessageThread | null>(null);

  // État administrateur (liste réelle de toutes les conversations utilisateurs)
  const [adminThreads, setAdminThreads] = useState<UserMessageThread[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const [unreadCount, setUnreadCount] = useState(0);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const activeAdminThread = selectedUserId
    ? adminThreads.find((t) => t.userId === selectedUserId) || null
    : null;

  const activeMessages: RealChatMessage[] = isAdmin
    ? activeAdminThread?.messages || []
    : userThread?.messages || [];

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const fetchUserThread = useCallback(
    async (peekOnly: boolean, showLoader = false) => {
      if (!user) return;
      if (showLoader) setIsLoading(true);
      try {
        const res = await authFetch(`/api/messages/my${peekOnly ? '?peek=1' : ''}`);
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || 'Impossible de charger vos messages.');
        }
        setUserThread(json.thread || null);
        setUnreadCount(peekOnly ? Number(json.unreadCount || 0) : 0);
        setErrorText(null);
      } catch (err: any) {
        if (!peekOnly) {
          setErrorText(err?.message || 'Erreur lors du chargement de la messagerie.');
        }
      } finally {
        if (showLoader) setIsLoading(false);
      }
    },
    [authFetch, user]
  );

  const fetchAdminThreads = useCallback(
    async (showLoader = false) => {
      if (!user || !isAdmin) return;
      if (showLoader) setIsLoading(true);
      try {
        const res = await authFetch('/api/admin/messages');
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || 'Impossible de charger les conversations.');
        }
        const list: UserMessageThread[] = Array.isArray(json.threads) ? json.threads : [];
        setAdminThreads(list);
        setUnreadCount(Number(json.totalUnread || 0));
        setErrorText(null);
      } catch (err: any) {
        if (showLoader) {
          setErrorText(err?.message || 'Erreur lors du chargement des conversations.');
        }
      } finally {
        if (showLoader) setIsLoading(false);
      }
    },
    [authFetch, isAdmin, user]
  );

  // Chargement initial et rafraîchissement périodique réel (aucune simulation)
  useEffect(() => {
    if (!user) {
      setUserThread(null);
      setAdminThreads([]);
      setSelectedUserId(null);
      setUnreadCount(0);
      return;
    }

    if (isAdmin) {
      fetchAdminThreads(isOpen);
      const timer = setInterval(() => {
        fetchAdminThreads(false);
      }, isOpen ? 10000 : 30000);
      return () => clearInterval(timer);
    }

    fetchUserThread(!isOpen, isOpen);
    const timer = setInterval(() => {
      fetchUserThread(!isOpen, false);
    }, isOpen ? 10000 : 30000);
    return () => clearInterval(timer);
  }, [user, isAdmin, isOpen, fetchAdminThreads, fetchUserThread]);

  useEffect(() => {
    if (isOpen && (!isAdmin || selectedUserId)) {
      scrollToBottom();
    }
  }, [isOpen, isAdmin, selectedUserId, activeMessages.length, scrollToBottom]);

  const handleOpenAdminThread = async (thread: UserMessageThread) => {
    setSelectedUserId(thread.userId);
    setPendingDeleteId(null);
    setErrorText(null);
    if (thread.unreadByAdmin > 0) {
      try {
        const res = await authFetch(
          `/api/admin/messages/${encodeURIComponent(thread.userId)}/read`,
          { method: 'POST' }
        );
        if (res.ok) {
          setAdminThreads((prev) =>
            prev.map((t) =>
              t.userId === thread.userId ? { ...t, unreadByAdmin: 0 } : t
            )
          );
          setUnreadCount((c) => Math.max(0, c - thread.unreadByAdmin));
        }
      } catch {
        // Ne pas bloquer l'ouverture de la discussion si la mise à jour de lecture échoue
      }
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || isSending || !user) return;
    if (isAdmin && !selectedUserId) return;

    setIsSending(true);
    setErrorText(null);
    try {
      const endpoint = isAdmin
        ? `/api/admin/messages/${encodeURIComponent(selectedUserId!)}/reply`
        : '/api/messages/send';
      const res = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Impossible d'envoyer le message.");
      }

      setInputText('');
      if (isAdmin && json.thread) {
        setAdminThreads((prev) =>
          [json.thread as UserMessageThread, ...prev.filter((t) => t.userId !== json.thread.userId)]
        );
      } else if (json.thread) {
        setUserThread(json.thread as UserMessageThread);
      }
      setTimeout(scrollToBottom, 50);
    } catch (err: any) {
      setErrorText(err?.message || "Erreur lors de l'envoi du message.");
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteThread = async (targetUserId: string) => {
    try {
      const res = await authFetch(
        `/api/admin/messages/${encodeURIComponent(targetUserId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        throw new Error('Suppression impossible.');
      }
      setAdminThreads((prev) => prev.filter((t) => t.userId !== targetUserId));
      setSelectedUserId(null);
      setPendingDeleteId(null);
    } catch (err: any) {
      setErrorText(err?.message || 'Erreur lors de la suppression.');
    }
  };

  if (!user) return null;

  return (
    <>
      {/* Bouton flottant de messagerie */}
      <div className="fixed bottom-[78px] right-3 sm:bottom-20 sm:right-4 z-40 flex items-center gap-2">
        {!isOpen && (
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="hidden md:flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-white text-blue-900 border border-blue-200 text-sm font-medium shadow-lg hover:bg-blue-50 transition whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4 text-blue-600" />
            <span>{isAdmin ? 'Messages utilisateurs' : 'Discussion'}</span>
            {unreadCount > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-blue-600 text-white text-xs font-medium flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="w-13 h-13 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-xl shadow-blue-900/25 border border-blue-500 flex items-center justify-center transition active:scale-95 relative"
          aria-label={isAdmin ? 'Ouvrir les messages utilisateurs' : 'Ouvrir la messagerie'}
        >
          {isOpen ? (
            <X className="w-5 h-5" />
          ) : (
            <MessageSquare className="w-5 h-5" />
          )}
          {!isOpen && unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white border-2 border-white flex items-center justify-center text-[11px] font-medium tabular-nums">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* Fenêtre de messagerie réelle (Blanc & Bleu, sans contenu fictif) */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Messagerie DENJXZ12 BET"
          className="fixed bottom-20 right-3 sm:right-4 z-50 w-[calc(100vw-1.5rem)] sm:w-[420px] bg-white rounded-3xl shadow-2xl shadow-slate-900/20 border border-blue-100 flex flex-col h-[540px] max-h-[78vh] overflow-hidden text-slate-900"
        >
          {/* En-tête blanc & bleu */}
          <div className="px-4 py-3.5 bg-blue-600 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {isAdmin && selectedUserId ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUserId(null);
                    setPendingDeleteId(null);
                    setErrorText(null);
                  }}
                  aria-label="Retour aux conversations"
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              ) : (
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
              )}

              <div className="min-w-0">
                <h3 className="text-base font-medium leading-tight truncate">
                  {isAdmin
                    ? activeAdminThread
                      ? activeAdminThread.userName
                      : 'Messages utilisateurs'
                    : 'Discussion'}
                </h3>
                <p className="text-xs text-blue-100 truncate">
                  {isAdmin
                    ? activeAdminThread
                      ? activeAdminThread.userEmail
                      : 'Conversations privées des membres'
                    : 'Échange privé avec l’administrateur'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  isAdmin ? fetchAdminThreads(true) : fetchUserThread(false, true)
                }
                aria-label="Actualiser les messages"
                className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-white/15 flex items-center justify-center transition"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Fermer la messagerie"
                className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-white/15 flex items-center justify-center transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Barre d'erreur éventuelle */}
          {errorText && (
            <div className="px-4 py-2.5 bg-red-50 border-b border-red-100 text-red-700 text-sm flex items-center justify-between gap-2 shrink-0">
              <span className="leading-snug">{errorText}</span>
              <button
                type="button"
                onClick={() => setErrorText(null)}
                className="text-xs text-red-600 hover:text-red-800 whitespace-nowrap"
              >
                Fermer
              </button>
            </div>
          )}

          {/* Vue Administrateur : liste des conversations réelles */}
          {isAdmin && !selectedUserId ? (
            <div className="flex-1 overflow-y-auto bg-slate-50/70">
              {isLoading && adminThreads.length === 0 ? (
                <div className="h-full flex items-center justify-center p-8 text-sm text-slate-500">
                  Chargement des conversations...
                </div>
              ) : adminThreads.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center">
                    <Inbox className="w-6 h-6 text-blue-500" />
                  </div>
                  <p className="text-base text-slate-700 font-medium">
                    Aucun message pour le moment
                  </p>
                  <p className="text-sm text-slate-500 max-w-xs">
                    Les messages envoyés par les comptes utilisateurs apparaîtront ici.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200/70">
                  {adminThreads.map((thread) => {
                    const lastMsg = thread.messages[thread.messages.length - 1];
                    const safeAvatar = getSafeAvatarUrl(thread.userAvatar);
                    return (
                      <button
                        key={thread.userId}
                        type="button"
                        onClick={() => handleOpenAdminThread(thread)}
                        className="w-full px-4 py-3.5 text-left bg-white hover:bg-blue-50/60 transition flex items-center gap-3"
                      >
                        {safeAvatar ? (
                          <img
                            src={safeAvatar}
                            alt={thread.userName}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-full object-cover border border-blue-100 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center text-sm font-medium shrink-0">
                            {thread.userName.slice(0, 2).toUpperCase()}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[15px] font-medium text-slate-900 truncate">
                              {thread.userName}
                            </span>
                            <span className="text-xs text-slate-500 shrink-0 tabular-nums">
                              {formatMessageDate(thread.updatedAt)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p className="text-sm text-slate-500 truncate">
                              {lastMsg
                                ? `${lastMsg.senderRole === 'admin' ? 'Vous : ' : ''}${lastMsg.text}`
                                : ''}
                            </p>
                            {thread.unreadByAdmin > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-blue-600 text-white text-xs font-medium flex items-center justify-center shrink-0 tabular-nums">
                                {thread.unreadByAdmin}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Barre d'action suppression (admin uniquement, avec confirmation) */}
              {isAdmin && activeAdminThread && (
                <div className="px-4 py-2 bg-slate-50 border-b border-slate-200/70 flex items-center justify-between gap-2 shrink-0 text-xs">
                  <span className="text-slate-500 tabular-nums">
                    {activeAdminThread.messages.length} message
                    {activeAdminThread.messages.length > 1 ? 's' : ''}
                  </span>
                  {pendingDeleteId === activeAdminThread.userId ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDeleteThread(activeAdminThread.userId)}
                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white hover:bg-red-700 transition"
                      >
                        Confirmer
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(null)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(activeAdminThread.userId)}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-red-600 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Supprimer</span>
                    </button>
                  )}
                </div>
              )}

              {/* Zone des messages réels (totalement vide tant qu'aucun message n'est envoyé) */}
              <div className="flex-1 px-4 py-4 overflow-y-auto space-y-3.5 bg-slate-50/70">
                {isLoading && activeMessages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-500">
                    Chargement...
                  </div>
                ) : activeMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-4">
                    <p className="text-[15px] text-slate-500 font-normal">
                      Aucun message pour le moment.
                    </p>
                  </div>
                ) : (
                  activeMessages.map((msg) => {
                    const isMine = isAdmin
                      ? msg.senderRole === 'admin'
                      : msg.senderRole === 'user';
                    const isFromAdmin = msg.senderRole === 'admin';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 text-xs text-slate-500">
                          <span className={isFromAdmin ? 'text-blue-700 font-medium' : 'text-slate-600'}>
                            {isMine ? 'Vous' : msg.senderName}
                          </span>
                          {isFromAdmin && !isMine && (
                            <span className="inline-flex items-center gap-0.5 text-blue-600">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Admin</span>
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatMessageTime(msg.createdAt)}</span>
                        </div>

                        <div
                          className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
                            isMine
                              ? 'bg-blue-600 text-white rounded-br-sm'
                              : 'bg-white text-slate-800 border border-blue-100 rounded-bl-sm shadow-2xs'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Formulaire d'envoi */}
              <form
                onSubmit={handleSend}
                className="p-3 bg-white border-t border-slate-200/80 flex items-end gap-2 shrink-0"
              >
                <textarea
                  rows={1}
                  maxLength={1500}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend(e);
                    }
                  }}
                  placeholder={
                    isAdmin
                      ? 'Écrire une réponse à cet utilisateur...'
                      : 'Écrire un message à l’administrateur...'
                  }
                  className="flex-1 min-h-[44px] max-h-28 resize-none bg-slate-50 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-slate-900 placeholder:text-slate-400 px-3.5 py-2.5 rounded-2xl text-[15px] focus:outline-hidden transition"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || isSending}
                  className="min-w-[44px] min-h-[44px] rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white flex items-center justify-center transition active:scale-95 shrink-0"
                  aria-label="Envoyer le message"
                >
                  <Send className="w-5 h-5" />
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </>
  );
};
