import React, { useCallback, useEffect, useState } from 'react';
import { Bot, RefreshCw, Search, Send, ShieldCheck, Trash2, User } from 'lucide-react';

interface AdminConvSummary {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  title: string;
  status: 'open' | 'answered_by_admin';
  unreadByAdmin: boolean;
  messageCount: number;
  lastMessagePreview: string;
  updatedAt: string;
}

interface AdminConvMessage {
  id: string;
  role: 'user' | 'assistant' | 'admin';
  senderName: string;
  text: string;
  createdAt: string;
}

interface AdminConvFull extends AdminConvSummary {
  messages: AdminConvMessage[];
}

interface AdminAiSupportPanelProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      timeZone: 'Africa/Abidjan',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const AdminAiSupportPanel: React.FC<AdminAiSupportPanelProps> = ({
  authFetch,
  onNotify,
}) => {
  const [conversations, setConversations] = useState<AdminConvSummary[]>([]);
  const [selected, setSelected] = useState<AdminConvFull | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [replyText, setReplyText] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await authFetch('/api/admin/ai-support/conversations', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && Array.isArray(data.conversations)) {
        setConversations(data.conversations);
      }
    } catch {
      onNotify("Impossible de charger les conversations Assistance IA.", 'error');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch, onNotify]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const openConv = async (id: string) => {
    try {
      const res = await authFetch(`/api/admin/ai-support/conversations/${encodeURIComponent(id)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && data.conversation) {
        setSelected(data.conversation as AdminConvFull);
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, unreadByAdmin: false } : c))
        );
      }
    } catch {
      onNotify("Erreur lors de l'ouverture de la conversation.", 'error');
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim() || isSending) return;
    setIsSending(true);
    try {
      const res = await authFetch(
        `/api/admin/ai-support/conversations/${encodeURIComponent(selected.id)}/reply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: replyText.trim() }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        onNotify(data?.error || "Impossible d'envoyer la réponse.", 'error');
        return;
      }
      setSelected(data.conversation as AdminConvFull);
      setReplyText('');
      onNotify('Réponse personnelle envoyée à l’utilisateur.', 'success');
      void loadList();
    } catch {
      onNotify('Erreur réseau.', 'error');
    } finally {
      setIsSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await authFetch(`/api/admin/ai-support/conversations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        onNotify('Suppression impossible.', 'error');
        return;
      }
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (selected?.id === id) setSelected(null);
      setConfirmDeleteId(null);
      onNotify('Conversation supprimée.', 'success');
    } catch {
      onNotify('Erreur réseau.', 'error');
    }
  };

  const filtered = conversations.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.userName.toLowerCase().includes(q) ||
      c.userEmail.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q)
    );
  });

  const unreadCount = conversations.filter((c) => c.unreadByAdmin).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Bot className="w-5 h-5 text-[#0EA5E9]" />
            <span>Gestion Assistance IA</span>
            {unreadCount > 0 && (
              <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-amber-400 text-slate-950">
                {unreadCount} non lue{unreadCount > 1 ? 's' : ''}
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Consultez les échanges de chaque membre et répondez personnellement si nécessaire.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadList()}
          className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Liste des conversations */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#061329] border border-slate-200 dark:border-blue-800/60 p-3 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un utilisateur…"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 text-xs text-slate-900 dark:text-white"
            />
          </div>

          {isLoading ? (
            <div className="h-24 rounded-xl bg-slate-100 dark:bg-[#081736] animate-pulse" />
          ) : filtered.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              Aucune conversation enregistrée.
            </p>
          ) : (
            <div className="max-h-[420px] overflow-y-auto space-y-2 pr-1">
              {filtered.map((conv) => (
                <div
                  key={conv.id}
                  className={`rounded-xl border p-3 transition ${
                    selected?.id === conv.id
                      ? 'bg-sky-50 dark:bg-[#0B204A] border-sky-400/70'
                      : 'bg-slate-50/70 dark:bg-[#081736]/60 border-slate-200/70 dark:border-blue-900/50 hover:border-sky-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void openConv(conv.id)}
                    className="w-full text-left space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {conv.userName}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {conv.unreadByAdmin && (
                          <span className="w-2 h-2 rounded-full bg-amber-400" />
                        )}
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {conv.messageCount} msg
                        </span>
                      </div>
                    </div>
                    <div className="text-[11px] font-bold text-[#0284C7] dark:text-sky-300 truncate">
                      {conv.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {conv.lastMessagePreview}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                      <span className="truncate">{conv.userEmail}</span>
                      <span className="shrink-0">{formatDateTime(conv.updatedAt)}</span>
                    </div>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Détail & réponse personnelle */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#061329] border border-slate-200 dark:border-blue-800/60 flex flex-col min-h-[380px] overflow-hidden">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400 space-y-2">
              <Bot className="w-10 h-10 opacity-50" />
              <p className="text-xs font-semibold">
                Sélectionnez une conversation pour consulter les messages et répondre.
              </p>
            </div>
          ) : (
            <>
              <div className="p-3.5 border-b border-slate-100 dark:border-blue-900/60 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#040E24]">
                <div className="min-w-0">
                  <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {selected.userName} · {selected.title}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{selected.userEmail}</div>
                </div>

                {confirmDeleteId === selected.id ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleDelete(selected.id)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-black"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-bold"
                    >
                      Annuler
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selected.id)}
                    aria-label="Supprimer la conversation"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex-1 max-h-[340px] overflow-y-auto p-3.5 space-y-2.5">
                {selected.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3 text-xs space-y-1 border ${
                      m.role === 'user'
                        ? 'bg-sky-50 dark:bg-[#0B204A] border-sky-200 dark:border-sky-700/60'
                        : m.role === 'admin'
                        ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-400/45'
                        : 'bg-slate-50 dark:bg-[#081736] border-slate-200 dark:border-blue-900/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-black">
                      <span className="inline-flex items-center gap-1">
                        {m.role === 'user' ? (
                          <User className="w-3 h-3 text-sky-500" />
                        ) : m.role === 'admin' ? (
                          <ShieldCheck className="w-3 h-3 text-amber-500" />
                        ) : (
                          <Bot className="w-3 h-3 text-sky-400" />
                        )}
                        {m.role === 'user'
                          ? selected.userName
                          : m.role === 'admin'
                          ? 'Vous (Administrateur)'
                          : 'Assistance IA'}
                      </span>
                      <span className="text-slate-400 font-semibold">
                        {formatDateTime(m.createdAt)}
                      </span>
                    </div>
                    <p className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed">
                      {m.text}
                    </p>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleSendReply}
                className="p-3 border-t border-slate-100 dark:border-blue-900/60 flex items-center gap-2 bg-slate-50/70 dark:bg-[#040E24]"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  maxLength={1500}
                  placeholder="Répondre personnellement à cet utilisateur…"
                  className="flex-1 rounded-xl bg-white dark:bg-[#061329] border border-slate-200 dark:border-blue-800/60 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || isSending}
                  className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Envoyer</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
