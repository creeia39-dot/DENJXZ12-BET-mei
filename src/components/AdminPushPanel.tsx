import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BellRing,
  Send,
  Users,
  User as UserIcon,
  Volume2,
  VolumeX,
  Vibrate,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Smartphone,
  Sparkles,
  Trophy,
  Ticket,
  Clock,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';
import { UserAccount } from '../types';

interface AdminPushPanelProps {
  users: UserAccount[];
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onNotify: (msg: string) => void;
}

interface PushHistoryEntry {
  id: string;
  sentAt: string;
  sentBy: string;
  audience: 'ALL' | 'USER';
  targetUserId?: string;
  targetUserLabel?: string;
  category: string;
  title: string;
  body: string;
  targetUrl: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  webPushAttempted: number;
  webPushSent: number;
  webPushFailed: number;
  fcmAttempted: number;
  fcmSent: number;
  fcmFailed: number;
}

interface PushOverview {
  webPushSubscriptions: number;
  subscribedUserIds: string[];
  subscribedUsersCount: number;
  totalCampaignsSent: number;
  fcm: {
    configured: boolean;
    projectId: string | null;
    nativeTokensCount: number;
    channelId: string;
  };
  history: PushHistoryEntry[];
}

interface SelectableMatch {
  id: string;
  team1: string;
  team2: string;
  league: string;
  startDate?: string;
  startTime?: string;
  status: string;
}

const TARGET_PAGES = [
  { label: 'Accueil (Matchs)', value: '/?tab=home' },
  { label: 'Analyses IA', value: '/?tab=ai_analysis' },
  { label: 'Coupons 1xBet', value: '/?tab=coupon' },
  { label: 'Favoris', value: '/?tab=favorites' },
  { label: 'Championnats', value: '/?tab=leagues' },
  { label: 'Jeux FIFA Virtuels', value: '/?tab=fifa' },
  { label: 'Sega Football', value: '/?tab=sega' },
  { label: 'Pronostics Crash', value: '/?tab=crash' },
];

type PushTemplateKey = 'ANNOUNCEMENT' | 'NEW_MATCH' | 'ANALYSIS_READY' | 'COUPON';

export const AdminPushPanel: React.FC<AdminPushPanelProps> = ({
  users,
  authFetch,
  onNotify,
}) => {
  const [overview, setOverview] = useState<PushOverview | null>(null);
  const [isLoadingOverview, setIsLoadingOverview] = useState<boolean>(true);
  const [matches, setMatches] = useState<SelectableMatch[]>([]);
  const [isLoadingMatches, setIsLoadingMatches] = useState<boolean>(false);

  const [audience, setAudience] = useState<'ALL' | 'USER'>('ALL');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [userSearch, setUserSearch] = useState<string>('');
  const [category, setCategory] = useState<PushTemplateKey>('ANNOUNCEMENT');
  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [targetUrl, setTargetUrl] = useState<string>('/?tab=home');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [vibrationEnabled, setVibrationEnabled] = useState<boolean>(true);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [sendFeedback, setSendFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [showFcmGuide, setShowFcmGuide] = useState<boolean>(false);

  const loadOverview = useCallback(async () => {
    setIsLoadingOverview(true);
    try {
      const res = await authFetch('/api/admin/push/overview');
      const data = await res.json();
      if (res.ok && data?.success) {
        setOverview({
          webPushSubscriptions: data.webPushSubscriptions || 0,
          subscribedUserIds: Array.isArray(data.subscribedUserIds) ? data.subscribedUserIds : [],
          subscribedUsersCount: data.subscribedUsersCount || 0,
          totalCampaignsSent: data.totalCampaignsSent || 0,
          fcm: data.fcm || {
            configured: false,
            projectId: null,
            nativeTokensCount: 0,
            channelId: 'denjxz12_heads_up_high',
          },
          history: Array.isArray(data.history) ? data.history : [],
        });
      }
    } catch {
      // ignore silently
    } finally {
      setIsLoadingOverview(false);
    }
  }, [authFetch]);

  const loadMatches = useCallback(async () => {
    setIsLoadingMatches(true);
    try {
      const res = await authFetch('/api/admin/push/matches');
      const data = await res.json();
      if (res.ok && data?.success && Array.isArray(data.matches)) {
        setMatches(data.matches);
      }
    } catch {
      // ignore silently
    } finally {
      setIsLoadingMatches(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadOverview();
    void loadMatches();
  }, [loadOverview, loadMatches]);

  const subscribedSet = useMemo(
    () => new Set(overview?.subscribedUserIds || []),
    [overview?.subscribedUserIds]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users
      .filter((u) => {
        if (!q) return true;
        return (
          (u.name || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.phone || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aSub = subscribedSet.has(a.id) ? 0 : 1;
        const bSub = subscribedSet.has(b.id) ? 0 : 1;
        if (aSub !== bSub) return aSub - bSub;
        return (a.name || a.email || '').localeCompare(b.name || b.email || '');
      });
  }, [users, userSearch, subscribedSet]);

  const applyTemplate = (tpl: PushTemplateKey) => {
    setCategory(tpl);
    setSendFeedback(null);
    if (tpl === 'COUPON') {
      setTitle('Nouveau coupon 1xBet disponible');
      setBody('Un nouveau coupon vérifié vient d’être publié sur DENJXZ12 BET. Ouvrez l’onglet Coupons pour le consulter.');
      setTargetUrl('/?tab=coupon');
      setSelectedMatchId('');
    } else if (tpl === 'NEW_MATCH') {
      setTitle('Nouveau match disponible');
      setBody('De nouvelles rencontres officielles viennent d’arriver avec les cotes en direct. Choisissez votre match !');
      setTargetUrl('/?tab=home');
    } else if (tpl === 'ANALYSIS_READY') {
      setTitle('Nouvelle analyse disponible');
      setBody('L’analyse statistique complète d’un match du jour est prête dans DENJXZ12 BET.');
      setTargetUrl('/?tab=ai_analysis');
    }
  };

  const handleSelectMatch = (matchId: string) => {
    setSelectedMatchId(matchId);
    const m = matches.find((item) => item.id === matchId);
    if (!m) return;
    if (category === 'ANALYSIS_READY') {
      setTitle(`Analyse prête : ${m.team1} vs ${m.team2}`);
      setBody(
        `${m.league}${m.startTime ? ` (${m.startTime})` : ''} — L’analyse statistique complète est disponible sur DENJXZ12 BET.`
      );
      setTargetUrl(`/?tab=ai_analysis&matchId=${encodeURIComponent(m.id)}`);
    } else {
      setCategory('NEW_MATCH');
      setTitle(`Nouveau match : ${m.team1} vs ${m.team2}`);
      setBody(
        `${m.league}${m.startTime ? ` · Coup d'envoi ${m.startTime}` : ''} — Consultez les cotes et l'analyse dès maintenant.`
      );
      setTargetUrl(`/?tab=home&matchId=${encodeURIComponent(m.id)}`);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendFeedback(null);
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (!trimmedTitle || !trimmedBody) {
      setSendFeedback({ ok: false, msg: 'Veuillez renseigner un titre et un message.' });
      return;
    }
    if (audience === 'USER' && !selectedUserId) {
      setSendFeedback({ ok: false, msg: 'Veuillez sélectionner un utilisateur destinataire.' });
      return;
    }

    setIsSending(true);
    try {
      const endpoint =
        audience === 'ALL' ? '/api/admin/push/broadcast' : '/api/admin/push/send-to-user';
      const payload = {
        ...(audience === 'USER' ? { userId: selectedUserId } : {}),
        title: trimmedTitle,
        body: trimmedBody,
        targetUrl,
        category,
        matchId: selectedMatchId || undefined,
        soundEnabled,
        vibrationEnabled,
      };
      const res = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setSendFeedback({ ok: false, msg: data?.error || "Échec de l'envoi." });
        return;
      }
      const entry = data.entry as PushHistoryEntry;
      const totalAttempted = (entry.webPushAttempted || 0) + (entry.fcmAttempted || 0);
      const totalSent = (entry.webPushSent || 0) + (entry.fcmSent || 0);
      const msg =
        totalAttempted === 0
          ? 'Campagne enregistrée, mais aucun appareil n’est encore abonné aux notifications pour cette cible.'
          : `Notification envoyée à ${totalSent}/${totalAttempted} appareil(s) !`;
      setSendFeedback({ ok: totalAttempted === 0 ? false : totalSent > 0, msg });
      onNotify(msg);
      await loadOverview();
    } catch {
      setSendFeedback({ ok: false, msg: "Erreur réseau pendant l'envoi de la notification." });
    } finally {
      setIsSending(false);
    }
  };

  const previewTitle = title.trim()
    ? /denjxz12/i.test(title)
      ? title.trim()
      : `DENJXZ12 BET · ${title.trim()}`
    : 'DENJXZ12 BET · Nouveau match disponible';
  const previewBody =
    body.trim() ||
    'Real Madrid vs Barcelone (20:00) — Touchez cette notification flottante pour ouvrir directement l’analyse.';
  const targetLabel =
    TARGET_PAGES.find((p) => p.value === targetUrl)?.label || targetUrl;

  return (
    <div className="space-y-5 animate-in fade-in">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5 text-sky-500" />
            <span>Appareils abonnés</span>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {isLoadingOverview ? '…' : overview?.webPushSubscriptions ?? 0}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-500" />
            <span>Utilisateurs liés</span>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {isLoadingOverview ? '…' : overview?.subscribedUsersCount ?? 0}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Send className="w-3.5 h-3.5 text-amber-500" />
            <span>Envois réalisés</span>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {isLoadingOverview ? '…' : overview?.totalCampaignsSent ?? 0}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-indigo-500" />
            <span>FCM Android natif</span>
          </div>
          <div className="text-xs font-black mt-2 flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                overview?.fcm.configured ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span className="text-slate-800 dark:text-slate-200">
              {overview?.fcm.configured
                ? `Connecté (${overview.fcm.nativeTokensCount} APK)`
                : 'Web Push actif · FCM à lier'}
            </span>
          </div>
        </div>
      </div>

      {/* Formulaire d'envoi + Aperçu Android Heads-Up */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.85fr] gap-5">
        <form
          onSubmit={handleSend}
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0B204A] to-[#1D4ED8] text-amber-300 flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900 dark:text-white leading-tight">
                  Envoyer une Notification Flottante
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Diffusion système Android / Web Push même app fermée
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                void loadOverview();
                void loadMatches();
              }}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
              title="Actualiser"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingOverview ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Audience */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAudience('ALL')}
              className={`py-2.5 px-3 rounded-xl text-xs font-black border flex items-center justify-center gap-2 transition ${
                audience === 'ALL'
                  ? 'bg-[#0B204A] text-amber-300 border-amber-400/60 shadow-sm'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Tous les utilisateurs</span>
            </button>
            <button
              type="button"
              onClick={() => setAudience('USER')}
              className={`py-2.5 px-3 rounded-xl text-xs font-black border flex items-center justify-center gap-2 transition ${
                audience === 'USER'
                  ? 'bg-[#0B204A] text-amber-300 border-amber-400/60 shadow-sm'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <UserIcon className="w-4 h-4" />
              <span>Utilisateur précis</span>
            </button>
          </div>

          {/* Sélection utilisateur ciblé */}
          {audience === 'USER' && (
            <div className="space-y-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Rechercher par nom, email ou téléphone..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
              </div>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              >
                <option value="">-- Choisir un utilisateur --</option>
                {filteredUsers.map((u) => {
                  const hasPush = subscribedSet.has(u.id);
                  return (
                    <option key={u.id} value={u.id}>
                      {hasPush ? '● ' : '○ '}
                      {u.name || u.email} ({u.email}){hasPush ? ' [Push actif]' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* Modèles rapides */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-wide text-slate-500 dark:text-slate-400 block">
              Type de notification
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'ANNOUNCEMENT', label: 'Personnalisé', icon: BellRing },
                  { id: 'NEW_MATCH', label: 'Nouveau match', icon: Trophy },
                  { id: 'ANALYSIS_READY', label: 'Analyse prête', icon: Sparkles },
                  { id: 'COUPON', label: 'Coupon 1xBet', icon: Ticket },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyTemplate(id)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-extrabold border flex items-center justify-center gap-1 transition ${
                    category === id
                      ? 'bg-sky-500 text-white border-sky-400'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-400/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Sélecteur de match réel pour Nouveau match / Analyse prête */}
          {(category === 'NEW_MATCH' || category === 'ANALYSIS_READY') && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between">
                <span>Pré-remplir avec un match réel</span>
                {isLoadingMatches && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />}
              </label>
              <select
                value={selectedMatchId}
                onChange={(e) => handleSelectMatch(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              >
                <option value="">-- Sélectionner un match du jour (optionnel) --</option>
                {matches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.team1} vs {m.team2} — {m.league}
                    {m.startTime ? ` (${m.startTime})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Titre */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Titre de la notification
            </label>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex : Nouveau match choc disponible !"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
            />
          </div>

          {/* Message */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Contenu du message
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Ex : Real Madrid vs Barcelone est en ligne. Touchez pour ouvrir l'analyse complète."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 resize-none"
            />
          </div>

          {/* Page de destination + Son / Vibration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Page ouverte au clic
              </label>
              <select
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              >
                {TARGET_PAGES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Sonnerie &amp; Vibration
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className={`flex-1 py-2.5 px-2.5 rounded-xl text-[11px] font-black border flex items-center justify-center gap-1.5 transition ${
                    soundEnabled
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/50'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>Son</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVibrationEnabled(!vibrationEnabled)}
                  className={`flex-1 py-2.5 px-2.5 rounded-xl text-[11px] font-black border flex items-center justify-center gap-1.5 transition ${
                    vibrationEnabled
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/50'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Vibrate className="w-3.5 h-3.5" />
                  <span>Vibration</span>
                </button>
              </div>
            </div>
          </div>

          {sendFeedback && (
            <div
              className={`p-3 rounded-xl text-xs font-bold flex items-start gap-2 border ${
                sendFeedback.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
              }`}
            >
              {sendFeedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              )}
              <span>{sendFeedback.msg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSending}
            className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white font-black text-sm flex items-center justify-center gap-2 shadow-md transition active:scale-[0.99] disabled:opacity-60"
          >
            {isSending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Envoi en cours...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>
                  {audience === 'ALL'
                    ? 'Envoyer à tous les utilisateurs'
                    : "Envoyer à l'utilisateur sélectionné"}
                </span>
              </>
            )}
          </button>
        </form>

        {/* Colonne droite : Aperçu Android Heads-Up + Note FCM natif */}
        <div className="space-y-4">
          <div className="rounded-3xl bg-gradient-to-br from-[#020817] via-[#0B204A] to-[#04112B] p-5 border border-sky-400/30 shadow-lg space-y-3">
            <div className="text-[10px] font-black uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" />
              <span>Aperçu Notification Flottante Android</span>
            </div>

            {/* Maquette fidèle de la bannière Heads-Up Android */}
            <div className="rounded-2xl bg-white dark:bg-slate-950 text-slate-900 dark:text-white p-3.5 shadow-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
              <div className="flex items-start gap-3">
                <img
                  src="/icon-192.png"
                  alt="DENJXZ12 BET"
                  className="w-10 h-10 rounded-xl object-cover border border-amber-400/50 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400 font-bold">
                    <span className="text-[#0B204A] dark:text-amber-300 uppercase tracking-wide truncate">
                      DENJXZ12 BET
                    </span>
                    <span className="shrink-0">à l&apos;instant</span>
                  </div>
                  <div className="text-xs font-black leading-snug line-clamp-2">
                    {previewTitle}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug line-clamp-3">
                    {previewBody}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] font-black">
                <span className="text-sky-600 dark:text-sky-400">Ouvrir : {targetLabel}</span>
                <span className="text-slate-400 flex items-center gap-1.5">
                  {soundEnabled ? 'Son' : 'Muet'} · {vibrationEnabled ? 'Vibreur' : 'Sans vib.'}
                </span>
              </div>
            </div>
          </div>

          {/* Note technique transparente FCM Android Natif */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <button
              type="button"
              onClick={() => setShowFcmGuide(!showFcmGuide)}
              className="w-full flex items-center justify-between gap-2 text-left"
            >
              <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-sky-500" />
                <span>Configuration Android / FCM natif</span>
              </span>
              {showFcmGuide ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              <strong>Actuellement actif :</strong> les notifications système flottantes fonctionnent immédiatement sur Android Chrome / PWA installée (même en arrière-plan ou app fermée) via Web Push API avec le logo officiel DENJXZ12 BET.
            </p>

            {showFcmGuide && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
                <p>
                  Pour une application <strong>APK Android native</strong> (canal{' '}
                  <code className="px-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">
                    denjxz12_heads_up_high
                  </code>{' '}
                  en importance maximale + permission Android 13+{' '}
                  <code className="px-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">
                    POST_NOTIFICATIONS
                  </code>
                  ) :
                </p>
                <ul className="list-disc pl-4 space-y-1">
                  <li>
                    Ajoutez la variable serveur{' '}
                    <code className="px-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">
                      FIREBASE_SERVICE_ACCOUNT_JSON
                    </code>{' '}
                    issue de votre projet Firebase.
                  </li>
                  <li>
                    L&apos;app Android envoie son token FCM vers{' '}
                    <code className="px-1 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">
                      POST /api/push/register-fcm-token
                    </code>
                    .
                  </li>
                  <li>
                    Ce panneau Admin diffusera alors automatiquement en parallèle sur Web Push et sur FCM Android HTTP v1.
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Historique réel des notifications envoyées */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-500" />
            <span>Historique des envois ({overview?.history.length || 0})</span>
          </h4>
        </div>

        {!overview || overview.history.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Aucune notification administrateur envoyée pour le moment.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
            {overview.history.map((h) => {
              const totalAttempted = h.webPushAttempted + h.fcmAttempted;
              const totalSent = h.webPushSent + h.fcmSent;
              return (
                <div
                  key={h.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-slate-900 dark:text-white truncate">
                        {h.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                        {h.audience === 'ALL' ? 'Tous' : h.targetUserLabel || 'Utilisateur'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {h.body}
                    </p>
                    <div className="text-[10px] text-slate-400">
                      {new Date(h.sentAt).toLocaleString('fr-FR')} · {h.targetUrl}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-[11px] font-bold">
                    <span
                      className={
                        totalSent > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400'
                      }
                    >
                      {totalSent}/{totalAttempted} envoyés
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
