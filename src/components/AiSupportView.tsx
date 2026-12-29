import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  History,
  MessageCircle,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ADMIN_WHATSAPP_URL } from '../types';

export interface SupportMessageItem {
  id: string;
  role: 'user' | 'assistant' | 'admin';
  senderName: string;
  text: string;
  createdAt: string;
}

export interface SupportConversationSummary {
  id: string;
  title: string;
  status: 'open' | 'answered_by_admin';
  unreadByUser: boolean;
  updatedAt: string;
  messageCount: number;
  lastMessagePreview: string;
  lastMessageRole: 'user' | 'assistant' | 'admin' | null;
}

export interface SupportConversationFull {
  id: string;
  title: string;
  status: 'open' | 'answered_by_admin';
  messages: SupportMessageItem[];
  updatedAt: string;
}

interface AiSupportViewProps {
  onBack: () => void;
}

const SUGGESTED_QUESTIONS = [
  'Quels sont les tarifs des abonnements VIP ?',
  'Comment payer et activer mon abonnement ?',
  'Comment fonctionnent les analyses des matchs ?',
  'Comment activer les notifications des matchs ?',
  'Comment mettre à jour DENJXZ12 BET ?',
  "J'ai un problème technique sur l'application",
];

function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('fr-FR', {
      timeZone: 'Africa/Abidjan',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatDateCompact(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      timeZone: 'Africa/Abidjan',
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return '';
  }
}

export const AiSupportView: React.FC<AiSupportViewProps> = ({ onBack }) => {
  const { authFetch, user, openAuthModal } = useAuth();
  const [conversations, setConversations] = useState<SupportConversationSummary[]>([]);
  const [activeConv, setActiveConv] = useState<SupportConversationFull | null>(null);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [isLoadingConv, setIsLoadingConv] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [inputText, setInputText] = useState<string>('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState<boolean>(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const scrollToBottom = useCallback(() => {
    window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 60);
  }, []);

  const loadConversations = useCallback(async () => {
    if (!user) {
      setIsLoadingList(false);
      return [];
    }
    setIsLoadingList(true);
    try {
      const res = await authFetch('/api/ai-support/conversations', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const data = await res.json();
      if (data?.success && Array.isArray(data.conversations)) {
        setConversations(data.conversations);
        return data.conversations as SupportConversationSummary[];
      }
      return [];
    } catch {
      return [];
    } finally {
      setIsLoadingList(false);
    }
  }, [authFetch, user]);

  const openConversation = useCallback(
    async (convId: string) => {
      setIsLoadingConv(true);
      setErrorText(null);
      try {
        const res = await authFetch(`/api/ai-support/conversations/${encodeURIComponent(convId)}`, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          setErrorText('Impossible d’ouvrir cette conversation.');
          return;
        }
        const data = await res.json();
        if (data?.success && data.conversation) {
          setActiveConv(data.conversation as SupportConversationFull);
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, unreadByUser: false } : c))
          );
          setShowHistoryDrawer(false);
          scrollToBottom();
        }
      } catch {
        setErrorText('Erreur réseau lors du chargement de la conversation.');
      } finally {
        setIsLoadingConv(false);
      }
    },
    [authFetch, scrollToBottom]
  );

  const startNewConversation = useCallback(async (): Promise<SupportConversationFull | null> => {
    setErrorText(null);
    if (!user) {
      openAuthModal();
      return null;
    }
    try {
      const res = await authFetch('/api/ai-support/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        setErrorText('Impossible de démarrer une nouvelle conversation.');
        return null;
      }
      const data = await res.json();
      if (data?.success && data.conversation) {
        const created = data.conversation as SupportConversationFull;
        setActiveConv(created);
        setShowHistoryDrawer(false);
        void loadConversations();
        textareaRef.current?.focus();
        return created;
      }
      return null;
    } catch {
      setErrorText('Erreur réseau. Veuillez réessayer.');
      return null;
    }
  }, [authFetch, loadConversations, openAuthModal, user]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const list = await loadConversations();
      if (!mounted) return;
      if (list.length > 0) {
        await openConversation(list[0].id);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadConversations, openConversation]);

  const handleSendMessage = async (forcedText?: string) => {
    const text = (forcedText ?? inputText).trim();
    if (!text || isSending) return;
    if (!user) {
      openAuthModal();
      return;
    }

    setErrorText(null);
    setIsSending(true);
    if (!forcedText) setInputText('');

    try {
      let targetConv = activeConv;
      if (!targetConv) {
        targetConv = await startNewConversation();
      }
      if (!targetConv) {
        setIsSending(false);
        if (!forcedText) setInputText(text);
        return;
      }

      // Affichage immédiat du message utilisateur
      const optimisticId = `tmp_${Date.now()}`;
      setActiveConv((prev) =>
        prev
          ? {
              ...prev,
              messages: [
                ...prev.messages,
                {
                  id: optimisticId,
                  role: 'user',
                  senderName: user.name || 'Vous',
                  text,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : prev
      );
      scrollToBottom();

      const res = await authFetch(
        `/api/ai-support/conversations/${encodeURIComponent(targetConv.id)}/message`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text }),
        }
      );

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setActiveConv((prev) =>
          prev ? { ...prev, messages: prev.messages.filter((m) => m.id !== optimisticId) } : prev
        );
        if (!forcedText) setInputText(text);
        setErrorText(
          data?.error ||
            "L'assistant IA est momentanément indisponible. Réessayez ou contactez l'administrateur."
        );
        return;
      }

      if (data.conversation) {
        setActiveConv(data.conversation as SupportConversationFull);
        void loadConversations();
        scrollToBottom();
      }
    } catch {
      setErrorText('Connexion interrompue. Veuillez réessayer.');
      if (!forcedText) setInputText(text);
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      const res = await authFetch(`/api/ai-support/conversations/${encodeURIComponent(convId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) return;
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      setPendingDeleteId(null);
      if (activeConv?.id === convId) {
        setActiveConv(null);
      }
    } catch {
      // ignore
    }
  };

  const unreadAdminCount = conversations.filter((c) => c.unreadByUser).length;
  const messages = activeConv?.messages || [];

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-5 pt-4 pb-8 min-h-[calc(100dvh-140px)] flex flex-col gap-3">
      {/* En-tête Assistance IA */}
      <div className="rounded-[24px] bg-gradient-to-r from-[#061329] via-[#0B204A] to-[#0284C7] text-white border border-sky-400/35 p-4 shadow-lg flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Retour aux paramètres"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center shrink-0 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/45 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-amber-300" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black truncate">Assistance IA</h1>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-200 border border-emerald-400/35 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                24h/24
              </span>
            </div>
            <p className="text-[11px] text-sky-100/85 truncate">
              Service client officiel DENJXZ12 BET
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowHistoryDrawer((prev) => !prev)}
            aria-label="Historique des conversations"
            className="relative min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold inline-flex items-center gap-1.5 transition"
          >
            <History className="w-4 h-4" />
            <span className="hidden sm:inline">Historique</span>
            {unreadAdminCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black flex items-center justify-center">
                {unreadAdminCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => void startNewConversation()}
            aria-label="Nouvelle conversation"
            className="min-h-[40px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 transition active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Nouvelle</span>
          </button>
        </div>
      </div>

      {/* Tiroir Historique des conversations */}
      {showHistoryDrawer && (
        <div className="rounded-2xl bg-white dark:bg-[#061329] border border-sky-200 dark:border-blue-800/70 p-3.5 shadow-md space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wide text-slate-700 dark:text-sky-200">
              Vos conversations ({conversations.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowHistoryDrawer(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isLoadingList ? (
            <div className="h-14 rounded-xl bg-slate-100 dark:bg-[#081736] animate-pulse" />
          ) : conversations.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-sky-200/70 py-2">
              Aucune conversation enregistrée pour le moment.
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition ${
                    activeConv?.id === conv.id
                      ? 'bg-sky-50 dark:bg-[#0B204A] border-sky-300 dark:border-sky-500/60'
                      : 'bg-slate-50/70 dark:bg-[#081736]/70 border-slate-200/70 dark:border-blue-900/50 hover:border-sky-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void openConversation(conv.id)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {conv.title}
                      </span>
                      {conv.unreadByUser && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black shrink-0">
                          Admin
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-sky-200/70 truncate mt-0.5">
                      {formatDateCompact(conv.updatedAt)} · {conv.messageCount} msg
                    </p>
                  </button>

                  {pendingDeleteId === conv.id ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleDeleteConversation(conv.id)}
                        className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-black"
                      >
                        Oui
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold"
                      >
                        Non
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(conv.id)}
                      aria-label="Supprimer cette conversation"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Zone de discussion */}
      <div className="flex-1 rounded-[24px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 shadow-sm flex flex-col overflow-hidden min-h-[380px]">
        {!user ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <Bot className="w-12 h-12 text-[#0EA5E9] dark:text-amber-300" />
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              Connectez-vous pour discuter avec l&apos;Assistance IA
            </h2>
            <p className="text-xs text-slate-500 dark:text-sky-200/75 max-w-xs">
              Vos conversations restent privées et enregistrées dans votre compte personnel.
            </p>
            <button
              type="button"
              onClick={openAuthModal}
              className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white text-xs font-black"
            >
              Se connecter
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
              {isLoadingConv ? (
                <div className="space-y-3 py-4">
                  <div className="h-14 w-3/4 rounded-2xl bg-slate-100 dark:bg-[#081736] animate-pulse" />
                  <div className="h-14 w-2/3 ml-auto rounded-2xl bg-sky-100/70 dark:bg-[#0B204A] animate-pulse" />
                </div>
              ) : messages.length === 0 ? (
                <div className="py-4 space-y-5">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-[#0B204A] border border-sky-200 dark:border-amber-400/35 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-[#0284C7] dark:text-amber-300" />
                    </div>
                    <div className="rounded-2xl rounded-tl-sm bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/60 p-3.5 max-w-[90%] space-y-1">
                      <div className="text-[11px] font-black text-[#0284C7] dark:text-amber-300">
                        Assistance IA DENJXZ12 BET
                      </div>
                      <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-100 leading-relaxed">
                        Bonjour <strong>{user.name || 'membre'}</strong> ! Je suis votre assistant officiel disponible 24h/24. Posez-moi une question sur votre compte, les abonnements VIP, les paiements, les analyses des matchs, l&apos;historique, les notifications ou les mises à jour.
                      </p>
                    </div>
                  </div>

                  {/* Suggestions de questions */}
                  <div className="space-y-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-sky-200/60 block px-1">
                      Questions fréquentes
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {SUGGESTED_QUESTIONS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => void handleSendMessage(q)}
                          className="text-left p-3 rounded-xl bg-sky-50/70 dark:bg-[#081736] hover:bg-sky-100/80 dark:hover:bg-[#0B204A] border border-sky-200/80 dark:border-blue-800/60 text-xs font-semibold text-slate-800 dark:text-sky-100 transition active:scale-[0.99]"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isAdminMsg = msg.role === 'admin';

                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                            isAdminMsg
                              ? 'bg-amber-400/20 border-amber-400/50 text-amber-500'
                              : 'bg-sky-50 dark:bg-[#0B204A] border-sky-200 dark:border-blue-700/70 text-[#0284C7] dark:text-sky-300'
                          }`}
                        >
                          {isAdminMsg ? (
                            <ShieldCheck className="w-4 h-4" />
                          ) : (
                            <Bot className="w-4 h-4" />
                          )}
                        </div>
                      )}

                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                          isUser
                            ? 'rounded-br-sm bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white shadow-xs'
                            : isAdminMsg
                            ? 'rounded-bl-sm bg-amber-50 dark:bg-amber-950/40 text-slate-900 dark:text-amber-50 border border-amber-300/80 dark:border-amber-400/45'
                            : 'rounded-bl-sm bg-slate-50 dark:bg-[#081736] text-slate-800 dark:text-slate-100 border border-sky-200/70 dark:border-blue-800/60'
                        }`}
                      >
                        {!isUser && (
                          <div
                            className={`text-[10px] font-black mb-1 ${
                              isAdminMsg
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-[#0284C7] dark:text-sky-300'
                            }`}
                          >
                            {isAdminMsg ? 'Administrateur DENJXZ12 BET' : 'Assistance IA'}
                          </div>
                        )}
                        <div>{msg.text}</div>
                        <div
                          className={`text-[9px] mt-1 tabular-nums ${
                            isUser
                              ? 'text-sky-100/85 text-right'
                              : 'text-slate-400 dark:text-sky-200/50'
                          }`}
                        >
                          {formatTimeShort(msg.createdAt)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {/* Indicateur de réponse IA */}
              {isSending && (
                <div className="flex items-end gap-2 justify-start">
                  <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-[#0B204A] border border-sky-200 dark:border-blue-700/70 flex items-center justify-center shrink-0 text-[#0284C7] dark:text-sky-300">
                    <Bot className="w-4 h-4 animate-pulse" />
                  </div>
                  <div className="rounded-2xl rounded-bl-sm bg-slate-50 dark:bg-[#081736] border border-sky-200/70 dark:border-blue-800/60 px-4 py-3 flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-sky-200/80">
                      L&apos;assistant rédige sa réponse
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0EA5E9] animate-bounce [animation-delay:-0.2s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0EA5E9] animate-bounce [animation-delay:-0.1s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-bounce" />
                    </span>
                  </div>
                </div>
              )}

              {errorText && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 p-3 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorText}</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Barre de saisie + Contacter l'administrateur */}
            <div className="border-t border-slate-100 dark:border-blue-900/60 bg-slate-50/80 dark:bg-[#040E24] p-3 space-y-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMessage();
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  ref={textareaRef}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                  rows={1}
                  maxLength={1500}
                  placeholder="Écrivez votre question à DENJXZ12 BET…"
                  className="flex-1 min-h-[44px] max-h-28 resize-none rounded-2xl bg-white dark:bg-[#061329] border border-sky-200/90 dark:border-blue-800/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
                <button
                  type="submit"
                  disabled={!inputText.trim() || isSending}
                  aria-label="Envoyer le message"
                  className="w-11 h-11 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white flex items-center justify-center shrink-0 shadow-sm transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-500 dark:text-sky-200/65">
                  Réponses automatiques 24h/24 · Conversations privées
                </span>
                <a
                  href={ADMIN_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-400/40 font-bold transition"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Contacter l&apos;administrateur</span>
                </a>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
