import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Mail,
  Send,
  Users,
  User as UserIcon,
  Search,
  Trash2,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Megaphone,
  ShieldCheck,
  Headphones,
  Sparkles,
  UserCheck,
  MessageSquare,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserAccount } from '../types';

type InboxCategory = 'admin' | 'support' | 'announcement' | 'update' | 'account';

interface InboxReplyMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  body: string;
  createdAt: string;
}

interface StoredInboxMessage {
  id: string;
  category: InboxCategory;
  subject: string;
  body: string;
  senderName: string;
  targetType: 'direct' | 'all';
  recipientId: string | null;
  recipientName: string | null;
  recipientEmail: string | null;
  allowReply: boolean;
  isImportant: boolean;
  actionPath?: string;
  actionLabel?: string;
  readBy: string[];
  deletedBy: string[];
  unreadByAdmin: boolean;
  replies: InboxReplyMessage[];
  createdAt: string;
  updatedAt: string;
}

interface AdminInboxPanelProps {
  users: UserAccount[];
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onNotify: (msg: string) => void;
}

const CATEGORY_OPTIONS: { value: InboxCategory; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { value: 'admin', label: 'Message administratif', Icon: ShieldCheck },
  { value: 'support', label: 'Assistance client', Icon: Headphones },
  { value: 'announcement', label: 'Annonce officielle', Icon: Megaphone },
  { value: 'update', label: 'Nouveauté / Mise à jour', Icon: Sparkles },
  { value: 'account', label: 'Information compte', Icon: UserCheck },
];

const ACTION_PRESETS = [
  { label: 'Aucun lien interne', path: '', cta: '' },
  { label: 'Page Mises à jour', path: '/?tab=updates', cta: 'Voir la mise à jour' },
  { label: 'Assistance IA', path: '/?tab=ai_support', cta: 'Ouvrir Assistance IA' },
  { label: 'Paramètres', path: '/?tab=settings', cta: 'Ouvrir Paramètres' },
];

function formatDateTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Africa/Abidjan',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export const AdminInboxPanel: React.FC<AdminInboxPanelProps> = ({
  users,
  authFetch,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'compose' | 'history'>('compose');
  const [messages, setMessages] = useState<StoredInboxMessage[]>([]);
  const [unreadReplies, setUnreadReplies] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Composer state
  const [targetType, setTargetType] = useState<'all' | 'direct'>('direct');
  const [recipientSearch, setRecipientSearch] = useState<string>('');
  const [recipientId, setRecipientId] = useState<string>('');
  const [category, setCategory] = useState<InboxCategory>('admin');
  const [subject, setSubject] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [allowReply, setAllowReply] = useState<boolean>(true);
  const [isImportant, setIsImportant] = useState<boolean>(false);
  const [actionPresetIdx, setActionPresetIdx] = useState<number>(0);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // History / thread reply state
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const { verifyOwnerStepUp } = useAuth();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingStepUpAction, setPendingStepUpAction] = useState<
    null | { type: 'send' } | { type: 'delete'; msgId: string }
  >(null);
  const [stepUpSecret, setStepUpSecret] = useState<string>('');
  const [stepUpError, setStepUpError] = useState<string | null>(null);
  const [isVerifyingStepUp, setIsVerifyingStepUp] = useState<boolean>(false);

  const filteredUsers = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
    );
  }, [users, recipientSearch]);

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await authFetch('/api/admin/inbox');
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setMessages(Array.isArray(data.messages) ? data.messages : []);
        setUnreadReplies(Number(data.unreadReplies) || 0);
      }
    } catch {
      // Ignore transient network error
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const executeSend = async () => {
    setFeedback(null);
    const preset = ACTION_PRESETS[actionPresetIdx] || ACTION_PRESETS[0];
    setIsSending(true);
    try {
      const res = await authFetch('/api/admin/inbox/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType,
          recipientId: targetType === 'direct' ? recipientId : null,
          category,
          subject: subject.trim(),
          body: body.trim(),
          allowReply: targetType === 'direct' ? allowReply : false,
          isImportant,
          actionPath: preset.path || undefined,
          actionLabel: preset.cta || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 403 && data?.stepUpRequired) {
        setStepUpError(null);
        setStepUpSecret('');
        setPendingStepUpAction({ type: 'send' });
        return;
      }
      if (!res.ok || !data?.success) {
        setFeedback({ type: 'error', text: data?.error || 'Impossible d’envoyer ce message.' });
        return;
      }

      setSubject('');
      setBody('');
      setIsImportant(false);
      setActionPresetIdx(0);
      const msgOk =
        targetType === 'all'
          ? 'Message envoyé à tous les utilisateurs.'
          : 'Message individuel envoyé.';
      setFeedback({ type: 'success', text: msgOk });
      onNotify(msgOk);
      await loadHistory();
    } catch {
      setFeedback({ type: 'error', text: 'Erreur de connexion. Veuillez réessayer.' });
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (targetType === 'direct' && !recipientId) {
      setFeedback({ type: 'error', text: 'Veuillez sélectionner un utilisateur destinataire.' });
      return;
    }
    if (subject.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Veuillez saisir un objet (au moins 2 caractères).' });
      return;
    }
    if (body.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Veuillez saisir le contenu du message.' });
      return;
    }

    await executeSend();
  };

  const handleExpandMessage = async (msg: StoredInboxMessage) => {
    const nextId = expandedId === msg.id ? null : msg.id;
    setExpandedId(nextId);
    setConfirmDeleteId(null);

    if (nextId && msg.unreadByAdmin) {
      try {
        const res = await authFetch(`/api/admin/inbox/${encodeURIComponent(msg.id)}/read`, {
          method: 'POST',
        });
        if (res.ok) {
          setMessages((prev) =>
            prev.map((m) => (m.id === msg.id ? { ...m, unreadByAdmin: false } : m))
          );
          setUnreadReplies((prev) => Math.max(0, prev - 1));
        }
      } catch {
        // Silent
      }
    }
  };

  const handleAdminReply = async (msgId: string) => {
    const text = (replyDrafts[msgId] || '').trim();
    if (!text || replyingId) return;
    setReplyingId(msgId);
    try {
      const res = await authFetch(`/api/admin/inbox/${encodeURIComponent(msgId)}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: text }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data.message) {
        onNotify(data?.error || 'Impossible d’envoyer la réponse.');
        return;
      }
      setReplyDrafts((prev) => ({ ...prev, [msgId]: '' }));
      setMessages((prev) => prev.map((m) => (m.id === msgId ? data.message : m)));
      onNotify('Réponse envoyée à l’utilisateur.');
    } catch {
      onNotify('Erreur réseau lors de l’envoi.');
    } finally {
      setReplyingId(null);
    }
  };

  const handleDelete = async (msgId: string) => {
    setDeletingId(msgId);
    try {
      const res = await authFetch(`/api/admin/inbox/${encodeURIComponent(msgId)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => null);
      if (res.status === 403 && data?.stepUpRequired) {
        setStepUpError(null);
        setStepUpSecret('');
        setPendingStepUpAction({ type: 'delete', msgId });
        return;
      }
      if (res.ok) {
        setConfirmDeleteId(null);
        if (expandedId === msgId) setExpandedId(null);
        setMessages((prev) => prev.filter((m) => m.id !== msgId));
        onNotify('Message supprimé.');
      } else {
        onNotify(data?.error || 'Impossible de supprimer ce message.');
      }
    } catch {
      onNotify('Erreur réseau lors de la suppression.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmStepUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingStepUpAction || !stepUpSecret.trim()) {
      setStepUpError('Veuillez saisir votre mot de passe propriétaire ou code de sécurité.');
      return;
    }
    setIsVerifyingStepUp(true);
    setStepUpError(null);
    try {
      const result = await verifyOwnerStepUp(stepUpSecret.trim());
      if (!result.success) {
        setStepUpError(result.error || 'Authentification renforcée refusée.');
        return;
      }
      const action = pendingStepUpAction;
      setPendingStepUpAction(null);
      setStepUpSecret('');
      if (action.type === 'send') {
        await executeSend();
      } else {
        await handleDelete(action.msgId);
      }
    } finally {
      setIsVerifyingStepUp(false);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in">
      {/* En-tête */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-sky-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-400 flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-black text-base text-slate-900 dark:text-white">
              Messagerie interne (Enveloppe bleue)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Envoyez des messages individuels, des annonces officielles ou répondez aux utilisateurs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('compose')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition ${
              subTab === 'compose'
                ? 'bg-[#0284C7] text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Envoyer
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('history');
              loadHistory();
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 ${
              subTab === 'history'
                ? 'bg-[#0284C7] text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <span>Historique ({messages.length})</span>
            {unreadReplies > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none">
                {unreadReplies}
              </span>
            )}
          </button>
        </div>
      </div>

      {subTab === 'compose' ? (
        <form
          onSubmit={handleSend}
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
        >
          {feedback && (
            <div
              className={`px-4 py-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Audience */}
          <div className="space-y-2">
            <label className="text-xs font-black text-slate-700 dark:text-slate-200">
              Destinataire
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTargetType('direct')}
                className={`py-2.5 px-3 rounded-xl text-xs font-black border flex items-center justify-center gap-2 transition ${
                  targetType === 'direct'
                    ? 'bg-[#0284C7] text-white border-[#0284C7]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <UserIcon className="w-4 h-4" />
                <span>Un utilisateur précis</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTargetType('all');
                  setAllowReply(false);
                }}
                className={`py-2.5 px-3 rounded-xl text-xs font-black border flex items-center justify-center gap-2 transition ${
                  targetType === 'all'
                    ? 'bg-[#0284C7] text-white border-[#0284C7]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Tous les utilisateurs</span>
              </button>
            </div>
          </div>

          {targetType === 'direct' && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recipientSearch}
                  onChange={(e) => setRecipientSearch(e.target.value)}
                  placeholder="Rechercher un utilisateur (nom, e-mail, téléphone)..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                />
              </div>
              <select
                value={recipientId}
                onChange={(e) => setRecipientId(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              >
                <option value="">-- Sélectionner un utilisateur ({filteredUsers.length}) --</option>
                {filteredUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} — {u.email}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Catégorie */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-700 dark:text-slate-200">
                Catégorie
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InboxCategory)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-700 dark:text-slate-200">
                Raccourci interne (optionnel)
              </label>
              <select
                value={actionPresetIdx}
                onChange={(e) => setActionPresetIdx(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
              >
                {ACTION_PRESETS.map((p, idx) => (
                  <option key={p.label} value={idx}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Objet & message */}
          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-700 dark:text-slate-200">
              Objet
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={120}
              required
              placeholder="Ex. : Mise à jour importante de votre compte"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-700 dark:text-slate-200">
              Contenu du message
            </label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={2500}
              rows={5}
              required
              placeholder="Rédigez votre message officiel..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7] resize-y"
            />
          </div>

          {/* Options */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            {targetType === 'direct' && (
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowReply}
                  onChange={(e) => setAllowReply(e.target.checked)}
                  className="rounded border-slate-300 text-[#0284C7] focus:ring-[#0284C7]"
                />
                <span>Autoriser l&apos;utilisateur à répondre</span>
              </label>
            )}
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isImportant}
                onChange={(e) => setIsImportant(e.target.checked)}
                className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>Marquer comme important</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={isSending}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60 active:scale-95"
          >
            {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{targetType === 'all' ? 'Envoyer à tous les utilisateurs' : 'Envoyer le message'}</span>
          </button>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {messages.length} message{messages.length > 1 ? 's' : ''} envoyé{messages.length > 1 ? 's' : ''}
            </span>
            <button
              type="button"
              onClick={loadHistory}
              disabled={isLoading}
              className="text-xs font-bold text-[#0284C7] dark:text-sky-400 flex items-center gap-1 hover:underline"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>

          {isLoading && messages.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 border border-slate-200 dark:border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#0284C7]" />
              <span>Chargement de l&apos;historique...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-10 border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <Mail className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Aucun message envoyé pour le moment
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isExpanded = expandedId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border overflow-hidden transition ${
                    msg.unreadByAdmin
                      ? 'border-rose-400 dark:border-rose-500/70'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleExpandMessage(msg)}
                    className="w-full text-left p-4 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {msg.unreadByAdmin && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                            Nouvelle réponse
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 text-[10px] font-bold">
                          {msg.targetType === 'all'
                            ? 'Tous les utilisateurs'
                            : msg.recipientName || msg.recipientEmail || 'Utilisateur'}
                        </span>
                        {msg.isImportant && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-[10px] font-black">
                            Important
                          </span>
                        )}
                        {msg.replies.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            <MessageSquare className="w-3 h-3" />
                            {msg.replies.length}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {msg.subject}
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {formatDateTime(msg.updatedAt || msg.createdAt)}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3 bg-slate-50/50 dark:bg-slate-950/40">
                      <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed break-words">
                        {msg.body}
                      </p>

                      {msg.replies.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          {msg.replies.map((r) => (
                            <div
                              key={r.id}
                              className={`rounded-xl px-3 py-2 text-xs border ${
                                r.senderRole === 'admin'
                                  ? 'bg-sky-50 border-sky-200 text-slate-800 dark:bg-sky-950/50 dark:border-sky-800 dark:text-sky-100'
                                  : 'bg-white border-slate-200 text-slate-800 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-0.5">
                                <span className="font-black text-[10px] text-[#0284C7] dark:text-sky-400">
                                  {r.senderRole === 'admin' ? `${r.senderName} (Admin)` : r.senderName}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {formatDateTime(r.createdAt)}
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap break-words">{r.body}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.targetType === 'direct' && (
                        <div className="flex items-end gap-2 pt-1">
                          <textarea
                            value={replyDrafts[msg.id] || ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [msg.id]: e.target.value }))
                            }
                            placeholder="Répondre à cet utilisateur..."
                            rows={2}
                            maxLength={1500}
                            className="flex-1 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
                          />
                          <button
                            type="button"
                            onClick={() => handleAdminReply(msg.id)}
                            disabled={!(replyDrafts[msg.id] || '').trim() || replyingId === msg.id}
                            className="px-3.5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
                          >
                            {replyingId === msg.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Send className="w-4 h-4" />
                            )}
                            <span>Répondre</span>
                          </button>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1">
                        {confirmDeleteId === msg.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDelete(msg.id)}
                              disabled={deletingId === msg.id}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                            >
                              {deletingId === msg.id ? 'Suppression...' : 'Confirmer'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold"
                            >
                              Annuler
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(msg.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-bold"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Supprimer</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {pendingStepUpAction && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmStepUp}
            className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-5 border border-amber-400/50 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-black text-sm text-slate-900 dark:text-white">
                  Vérification propriétaire requise
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {pendingStepUpAction.type === 'send'
                    ? 'L’envoi d’une annonce à tous les utilisateurs nécessite une confirmation renforcée.'
                    : 'La suppression définitive d’un message nécessite une confirmation renforcée.'}
                </p>
              </div>
            </div>

            {stepUpError && (
              <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold">
                {stepUpError}
              </div>
            )}

            <input
              type="password"
              value={stepUpSecret}
              onChange={(e) => setStepUpSecret(e.target.value)}
              placeholder="Mot de passe propriétaire ou PIN"
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingStepUpAction(null);
                  setStepUpSecret('');
                  setStepUpError(null);
                }}
                disabled={isVerifyingStepUp}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isVerifyingStepUp}
                className="px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60"
              >
                {isVerifyingStepUp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmer et exécuter</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
