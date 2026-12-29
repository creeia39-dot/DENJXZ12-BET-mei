import React, { useState, useEffect, useCallback } from 'react';
import {
  Send,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Pause,
  Play,
  ShieldCheck,
  AlertCircle,
  Eye,
  Trash2,
  ExternalLink,
  Clock,
  Image as ImageIcon,
  Calendar,
  Moon
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  PredictionSessionCategory,
  TelegramAdminSelectedMatch,
  TelegramPublicStatus,
  TelegramScheduleSlot,
  TelegramScheduleSlotKey,
} from '../types';

interface CouponChoice {
  id: string;
  title: string;
  totalOdds: number;
  matchCount: number;
  ticketNumber?: string;
  categoryKey?: string;
}

interface SelectableMatchChoice {
  matchId: string;
  category: PredictionSessionCategory;
  team1: string;
  team2: string;
  league: string;
  startDate: string;
  startTime: string;
  selectedBet: string;
  odd: number;
  confidence: number;
  alreadyPublishedToday?: boolean;
}

export const AdminTelegramPanel: React.FC = () => {
  const { authFetch } = useAuth();
  const [status, setStatus] = useState<TelegramPublicStatus | null>(null);
  const [availableCoupons, setAvailableCoupons] = useState<CouponChoice[]>([]);
  const [selectableMatches, setSelectableMatches] = useState<SelectableMatchChoice[]>([]);
  const [adminMatchTab, setAdminMatchTab] = useState<PredictionSessionCategory>('FOOTBALL');
  const [isUpdatingSelection, setIsUpdatingSelection] = useState(false);
  const [selectedCouponId, setSelectedCouponId] = useState<string>('');
  const [previewMode, setPreviewMode] = useState<'COUPON' | 'RESULT'>('COUPON');
  const [previewOutcome, setPreviewOutcome] = useState<'' | 'VALIDÉ' | 'PERDU'>('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  const [chatIdDraft, setChatIdDraft] = useState<string>('@denjxz15');
  const [useConfigOverrideDraft, setUseConfigOverrideDraft] = useState<boolean>(false);
  const [intervalDraft, setIntervalDraft] = useState<number>(10);
  const [timezoneDraft, setTimezoneDraft] = useState<string>('Africa/Abidjan');
  const [scheduleEnabledDraft, setScheduleEnabledDraft] = useState<boolean>(true);
  const [scheduleDraft, setScheduleDraft] = useState<TelegramScheduleSlot[]>([]);
  const [quietHoursEnabledDraft, setQuietHoursEnabledDraft] = useState<boolean>(true);
  const [quietHoursStartDraft, setQuietHoursStartDraft] = useState<string>('23:30');
  const [quietHoursEndDraft, setQuietHoursEndDraft] = useState<string>('05:00');
  const [previewSlotKey, setPreviewSlotKey] = useState<TelegramScheduleSlotKey | ''>('');
  const [publishingSlotKey, setPublishingSlotKey] = useState<TelegramScheduleSlotKey | null>(null);
  const [publishingSessionKey, setPublishingSessionKey] = useState<string | null>(null);
  const [historySessionFilter, setHistorySessionFilter] = useState<'ALL' | PredictionSessionCategory>('ALL');
  const [logSessionFilter, setLogSessionFilter] = useState<'ALL' | PredictionSessionCategory>('ALL');
  const [forceTestPublish, setForceTestPublish] = useState<boolean>(false);

  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [isTestingConn, setIsTestingConn] = useState(false);
  const [isSendingTestMsg, setIsSendingTestMsg] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isPublishingCoupon, setIsPublishingCoupon] = useState(false);
  const [isPublishingResult, setIsPublishingResult] = useState(false);
  const [publishingVirtualKey, setPublishingVirtualKey] = useState<string | null>(null);
  const [isRunningCycle, setIsRunningCycle] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const syncDraftsFromStatus = useCallback((st: TelegramPublicStatus) => {
    setChatIdDraft(st.configuredChatId || '@denjxz15');
    setUseConfigOverrideDraft(Boolean(st.useConfigChatIdOverride));
    setIntervalDraft(st.checkIntervalMinutes || 10);
    setTimezoneDraft(st.timezone || 'Africa/Abidjan');
    setScheduleEnabledDraft(st.scheduleEnabled !== false);
    setQuietHoursEnabledDraft(st.quietHoursEnabled !== false);
    setQuietHoursStartDraft(st.quietHoursStart || '23:30');
    setQuietHoursEndDraft(st.quietHoursEnd || '05:00');
    if (Array.isArray(st.schedule)) {
      setScheduleDraft(st.schedule);
    }
  }, []);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/telegram/status');
      const data = await res.json();
      if (data?.success && data.status) {
        setStatus(data.status);
        syncDraftsFromStatus(data.status);
        if (Array.isArray(data.selectableMatches)) {
          setSelectableMatches(data.selectableMatches);
        }
        if (Array.isArray(data.availableCoupons)) {
          setAvailableCoupons(data.availableCoupons);
          setSelectedCouponId((prev) =>
            prev && data.availableCoupons.some((c: CouponChoice) => c.id === prev)
              ? prev
              : data.availableCoupons[0]?.id || ''
          );
        }
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Erreur lors du chargement du statut Telegram.',
      });
    } finally {
      setIsLoadingStatus(false);
    }
  }, [authFetch, syncDraftsFromStatus]);

  const handleToggleAdminMatch = async (
    m: SelectableMatchChoice,
    selected: boolean,
    slotPreference:
      | 'AUTO'
      | 'SELECTION_DU_JOUR'
      | 'PRONOSTICS_FOOTBALL'
      | 'COUPON_DU_JOUR'
      | 'PRONOSTICS_SOIR' = 'AUTO'
  ) => {
    setIsUpdatingSelection(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/telegram/selected-matches/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchId: m.matchId,
          category: m.category,
          team1: m.team1,
          team2: m.team2,
          league: m.league,
          startDate: m.startDate,
          startTime: m.startTime,
          selectedBet: m.selectedBet,
          slotPreference,
          selected,
        }),
      });
      const data = await res.json();
      if (data?.success && data.status) {
        setStatus(data.status);
        syncDraftsFromStatus(data.status);
      } else {
        setFeedback({ type: 'error', message: data?.error || 'Impossible de modifier la sélection.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erreur réseau sélection.' });
    } finally {
      setIsUpdatingSelection(false);
    }
  };

  const handleClearAdminMatches = async (category?: PredictionSessionCategory) => {
    setIsUpdatingSelection(true);
    setFeedback(null);
    try {
      const qs = category ? `?category=${encodeURIComponent(category)}` : '';
      const res = await authFetch(`/api/admin/telegram/selected-matches${qs}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data?.success && data.status) {
        setStatus(data.status);
        syncDraftsFromStatus(data.status);
        setFeedback({
          type: 'info',
          message: category
            ? `Sélection ${category} réinitialisée.`
            : 'Toute la sélection administrateur Telegram a été vidée.',
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erreur suppression sélection.' });
    } finally {
      setIsUpdatingSelection(false);
    }
  };

  const loadPosterPreview = useCallback(async () => {
    if (!selectedCouponId) return;
    setIsLoadingPreview(true);
    try {
      const query = new URLSearchParams({
        couponId: selectedCouponId,
        mode: previewMode,
        t: String(Date.now()),
      });
      if (previewSlotKey) {
        query.set('slotKey', previewSlotKey);
      }
      if (previewMode === 'RESULT' && previewOutcome) {
        query.set('forceOutcome', previewOutcome);
      }
      const res = await authFetch(`/api/admin/telegram/preview?${query.toString()}`);
      if (!res.ok) {
        throw new Error('Aperçu indisponible');
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objUrl;
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Impossible de générer l’aperçu PNG.',
      });
    } finally {
      setIsLoadingPreview(false);
    }
  }, [authFetch, selectedCouponId, previewMode, previewSlotKey, previewOutcome]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    if (selectedCouponId) {
      loadPosterPreview();
    }
  }, [selectedCouponId, previewMode, previewSlotKey, previewOutcome, loadPosterPreview]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleUpdateConfig = async (patch: Record<string, unknown>, successMsg: string) => {
    setIsSavingConfig(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/telegram/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (data?.success && data.status) {
        setStatus(data.status);
        syncDraftsFromStatus(data.status);
        setFeedback({ type: 'success', message: successMsg });
      } else {
        setFeedback({ type: 'error', message: data?.error || 'Échec de mise à jour.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erreur réseau.' });
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleSlotFieldChange = (
    slotKey: TelegramScheduleSlotKey,
    patch: Partial<TelegramScheduleSlot>
  ) => {
    setScheduleDraft((prev) =>
      prev.map((s) => (s.slotKey === slotKey ? { ...s, ...patch } : s))
    );
  };

  const handleSaveSchedule = async () => {
    await handleUpdateConfig(
      {
        scheduleEnabled: scheduleEnabledDraft,
        timezone: timezoneDraft,
        schedule: scheduleDraft,
        quietHoursEnabled: quietHoursEnabledDraft,
        quietHoursStart: quietHoursStartDraft,
        quietHoursEnd: quietHoursEndDraft,
      },
      'Planning horaire et pause nocturne enregistrés.'
    );
  };

  const handlePublishSlotNow = async (slot: TelegramScheduleSlot) => {
    setPublishingSlotKey(slot.slotKey);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/telegram/publish-slot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slotKey: slot.slotKey,
          couponId: selectedCouponId || undefined,
          force: forceTestPublish,
        }),
      });
      const data = await res.json();
      if (data.status) {
        setStatus(data.status);
        syncDraftsFromStatus(data.status);
      }
      if (data.success) {
        setFeedback({
          type: 'success',
          message: `Créneau « ${slot.label} » publié sur Telegram (${data.publishedCount} affiche).`,
        });
      } else {
        setFeedback({
          type: data.skippedDuplicate ? 'info' : 'error',
          message: data.error || `Échec publication du créneau ${slot.label}.`,
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erreur envoi créneau Telegram.' });
    } finally {
      setPublishingSlotKey(null);
    }
  };

  const handleVerifyBot = async () => {
    setIsTestingConn(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/telegram/verify', { method: 'POST' });
      const data = await res.json();
      if (data.status) {
        setStatus(data.status);
        syncDraftsFromStatus(data.status);
      }
      if (data.success && data.verification) {
        setFeedback({
          type: 'success',
          message: `Bot connecté (@${data.verification.botUsername}) · Admin confirmé sur ${data.verification.chatTitle || data.verification.effectiveChatId}.`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: data?.verification?.error || data?.error || 'Échec de connexion Telegram.',
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erreur test connexion.' });
    } finally {
      setIsTestingConn(false);
    }
  };

  const handleSendTestMessage = async () => {
    setIsSendingTestMsg(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/telegram/test-message', { method: 'POST' });
      const data = await res.json();
      if (data.status) {
        setStatus(data.status);
        syncDraftsFromStatus(data.status);
      }
      if (data.success) {
        setFeedback({
          type: 'success',
          message: `Message test confirmé par Telegram (#${data.messageId || 'OK'}) dans ${data.chatTitle || data.effectiveChatId}.`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: data?.error || 'Échec d’envoi du message test Telegram.',
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erreur envoi message test.' });
    } finally {
      setIsSendingTestMsg(false);
    }
  };

  const handlePublishCoupon = async () => {
    setIsPublishingCoupon(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/telegram/publish-coupon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          couponId: selectedCouponId || undefined,
          force: forceTestPublish,
        }),
      });
      const data = await res.json();
      if (data.status) setStatus(data.status);
      if (data.success) {
        setFeedback({
          type: 'success',
          message: `Affiche coupon publiée sur Telegram (Message #${data.record?.messageId || 'OK'}).`,
        });
      } else {
        setFeedback({
          type: data.skippedDuplicate ? 'info' : 'error',
          message: data.error || 'Échec publication du coupon.',
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erreur envoi Telegram.' });
    } finally {
      setIsPublishingCoupon(false);
    }
  };

  const handlePublishResult = async () => {
    setIsPublishingResult(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/telegram/publish-result', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          couponId: selectedCouponId || undefined,
          force: forceTestPublish,
        }),
      });
      const data = await res.json();
      if (data.status) setStatus(data.status);
      if (data.success) {
        setFeedback({
          type: 'success',
          message: `Affiche bilan publiée sur Telegram (Statut : ${data.record?.summaryStatus}).`,
        });
      } else {
        setFeedback({
          type: data.skippedDuplicate ? 'info' : 'error',
          message: data.error || 'Échec publication du bilan.',
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erreur publication bilan.' });
    } finally {
      setIsPublishingResult(false);
    }
  };

  const handlePublishVirtual = async (source: 'FIFA' | 'SEGA', mode: 'COUPON' | 'RESULT') => {
    const key = `${source}:${mode}`;
    setPublishingVirtualKey(key);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/telegram/publish-virtual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source,
          mode,
          force: forceTestPublish,
        }),
      });
      const data = await res.json();
      if (data.status) {
        setStatus(data.status);
        syncDraftsFromStatus(data.status);
      }
      if (data.success) {
        setFeedback({
          type: 'success',
          message: `${mode === 'RESULT' ? 'Image de validation' : 'Affiche'} ${source} publiée sur Telegram (#${data.record?.messageId || 'OK'}).`,
        });
      } else {
        setFeedback({
          type: data.skippedDuplicate ? 'info' : 'error',
          message: data.error || `Échec publication ${source}.`,
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || `Erreur publication ${source}.` });
    } finally {
      setPublishingVirtualKey(null);
    }
  };

  const handlePublishSession = async (
    session: PredictionSessionCategory,
    mode: 'COUPON' | 'RESULT'
  ) => {
    const key = `${session}:${mode}`;
    setPublishingSessionKey(key);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/telegram/publish-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session,
          mode,
          couponId: session === 'FOOTBALL' && selectedCouponId ? selectedCouponId : undefined,
          force: forceTestPublish,
        }),
      });
      const data = await res.json();
      if (data.status) {
        setStatus(data.status);
        syncDraftsFromStatus(data.status);
      }
      if (data.success) {
        setFeedback({
          type: 'success',
          message: `Session ${session} · ${mode === 'RESULT' ? 'Bilan validé/perdu' : 'Coupon'} publié (#${data.record?.messageId || 'OK'}).`,
        });
      } else {
        setFeedback({
          type: data.skippedDuplicate ? 'info' : 'error',
          message: data.error || `Échec publication session ${session}.`,
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || `Erreur publication session ${session}.`,
      });
    } finally {
      setPublishingSessionKey(null);
    }
  };

  const handleRunCycle = async () => {
    setIsRunningCycle(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/telegram/run-cycle', { method: 'POST' });
      const data = await res.json();
      if (data.status) setStatus(data.status);
      if (data.success && data.cycle) {
        const c = data.cycle;
        if (c.errors && c.errors.length > 0) {
          setFeedback({ type: 'error', message: c.errors[0] });
        } else {
          setFeedback({
            type: 'success',
            message: `Cycle terminé : ${c.publishedCoupons} coupon(s) publié(s), ${c.publishedResults} bilan(s) publié(s).`,
          });
        }
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erreur cycle automatique.' });
    } finally {
      setIsRunningCycle(false);
    }
  };

  const handleDeleteHistoryItem = async (dedupKey: string) => {
    try {
      const res = await authFetch(
        `/api/admin/telegram/history/${encodeURIComponent(dedupKey)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (data.success && data.status) {
        setStatus(data.status);
        setFeedback({
          type: 'info',
          message: 'Verrou anti-doublon réinitialisé pour cette publication.',
        });
      }
    } catch {
      // ignore
    }
  };

  if (isLoadingStatus) {
    return (
      <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
        Chargement de la console Telegram...
      </div>
    );
  }

  const isRunningAuto = Boolean(status?.enabled && !status?.paused);

  return (
    <div className="space-y-6">
      {/* En-tête de contrôle & statut */}
      <div className="rounded-2xl bg-slate-950 text-white border border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white tracking-tight">
              Publication Automatique Telegram
            </h3>
            <p className="text-xs text-slate-400">
              Affiches PNG officielles et suivi automatique (EN ATTENTE ⏳, GAGNÉ ✅, PERDU ❌ · Africa/Abidjan) sur{' '}
              <a
                href="https://t.me/denjxz15"
                target="_blank"
                rel="noopener noreferrer"
                className="text-red-400 hover:text-red-300 font-semibold inline-flex items-center gap-1"
              >
                <span>t.me/denjxz15</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSavingConfig}
              onClick={() =>
                handleUpdateConfig(
                  isRunningAuto ? { paused: true } : { enabled: true, paused: false },
                  isRunningAuto
                    ? 'Publication automatique suspendue.'
                    : 'Publication automatique activée.'
                )
              }
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0 ${
                isRunningAuto
                  ? 'bg-amber-600 hover:bg-amber-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              {isRunningAuto ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Suspendre l’automatisation</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>Activer l’automatisation</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isRunningCycle}
              onClick={handleRunCycle}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${isRunningCycle ? 'animate-spin' : ''}`} />
              <span>Exécuter un cycle</span>
            </button>
          </div>
        </div>

        {/* Métriques tabulaires rapides */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-[11px] text-slate-400 block">Token Bot Serveur</span>
            <span
              className={`font-mono font-bold tabular-nums mt-1 block ${
                status?.tokenConfigured ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {status?.tokenConfigured
                ? `Configuré (${status.tokenMasked})`
                : 'Non configuré'}
            </span>
            {status?.botUsername && (
              <span className="text-[10px] font-mono text-slate-400 mt-0.5 block truncate">
                @{status.botUsername}
              </span>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-[11px] text-slate-400 block">Chaîne Cible</span>
            <span className="font-mono font-bold text-white mt-1 block truncate">
              {status?.effectiveChatId || '@denjxz15'}
            </span>
            {status?.chatTitle && (
              <span className="text-[10px] text-slate-400 mt-0.5 block truncate">
                {status.chatTitle}
              </span>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-[11px] text-slate-400 block">Droits Admin Bot</span>
            <span
              className={`font-bold mt-1 block ${
                status?.botAdminVerified ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {status?.botAdminVerified ? 'Administrateur vérifié' : 'À vérifier / Requis'}
            </span>
            <span className="text-[10px] font-mono text-slate-400 mt-0.5 block">
              {status?.botAdminStatus ? `Statut : ${status.botAdminStatus}` : 'Test non confirmé'}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-[11px] text-slate-400 block">Quota Journalier (Max 5/j)</span>
            <span
              className={`font-bold mt-1 block font-mono tabular-nums ${
                (status?.publishedTodayCount ?? 0) >= (status?.dailyLimit ?? 5)
                  ? 'text-red-400'
                  : 'text-emerald-400'
              }`}
            >
              {status?.publishedTodayCount ?? 0} / {status?.dailyLimit ?? 5} aujourd’hui
            </span>
            <span className="text-[10px] font-mono text-slate-400 mt-0.5 block">
              {isRunningAuto && status?.isInQuietHours
                ? `Pause nocturne (${(status.quietHoursEnd || '05:00').replace(':', 'h')})`
                : isRunningAuto
                ? 'Auto actif'
                : status?.paused
                ? 'Suspendu'
                : 'Manuel'}{' '}
              · {status?.currentLocalTimeLabel || '--h--'} ({status?.timezone || 'Africa/Abidjan'})
            </span>
          </div>
        </div>

        {!status?.tokenConfigured && (
          <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-800/60 text-xs text-red-200 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-white">
                Configuration sécurisée des Secrets requise côté serveur
              </p>
              <p className="text-red-200/90 leading-relaxed">
                Le token n’est jamais saisi ni exposé côté navigateur. Ajoutez{' '}
                <code className="font-mono bg-black/50 px-1.5 py-0.5 rounded">TELEGRAM_BOT_TOKEN</code> et{' '}
                <code className="font-mono bg-black/50 px-1.5 py-0.5 rounded">TELEGRAM_CHAT_ID</code> (ex: <code className="font-mono">@denjxz15</code>) dans les variables secrètes du serveur, puis nommez votre bot administrateur de la chaîne.
              </p>
            </div>
          </div>
        )}

        {status?.chatIdWarning && (
          <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-700/60 text-xs text-amber-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{status.chatIdWarning}</span>
          </div>
        )}

        {feedback && (
          <div
            className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
              feedback.type === 'success'
                ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                : feedback.type === 'error'
                ? 'bg-red-950/50 border-red-700/60 text-red-200'
                : 'bg-slate-900 border-slate-700 text-slate-200'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : feedback.type === 'error' ? (
              <XCircle className="w-4 h-4 text-red-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-slate-300 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {status?.lastSuccessMessage && !status?.lastError && (
          <div className="p-3 rounded-xl bg-emerald-950/35 border border-emerald-800/50 text-xs text-emerald-200 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>Confirmation Telegram : {status.lastSuccessMessage}</span>
            </div>
            {status.lastSuccessAt && (
              <span className="font-mono text-[11px] text-emerald-300/80 whitespace-nowrap">
                {new Date(status.lastSuccessAt).toLocaleTimeString('fr-FR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
        )}

        {status?.lastError && (
          <div className="p-3 rounded-xl bg-red-950/45 border border-red-800/60 text-xs text-red-200 flex items-start gap-2">
            <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-red-300 block">Erreur Telegram détectée :</span>
              <span>{status.lastError}</span>
            </div>
          </div>
        )}
      </div>

      {/* 3 Sessions Indépendantes (FOOTBALL RÉEL · FIFA FOOTBALL · SEGA FOOTBALL) */}
      {status?.sessions && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Sessions de Pronostics Indépendantes
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chaque catégorie analyse, génère et publie son propre coupon Telegram séparément, sans jamais mélanger les matchs ni les scores.
              </p>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              3 flux isolés
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['FOOTBALL', 'FIFA', 'SEGA'] as PredictionSessionCategory[]).map((sessKey) => {
              const sess = status.sessions[sessKey];
              if (!sess) return null;
              return (
                <div
                  key={sessKey}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {sess.label}
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          sess.enabled
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {sess.enabled ? 'Auto actif' : 'Manuel'}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 font-mono tabular-nums space-y-1">
                      <div>Cadence : {sess.scheduleLabel}</div>
                      <div>
                        Publiés : <span className="text-slate-900 dark:text-white font-bold">{sess.publishedCount}</span>
                        {' · '}En attente :{' '}
                        <span className="text-slate-900 dark:text-white font-bold">{sess.pendingValidationCount}</span>
                      </div>
                      {sess.lastPublishedAt && (
                        <div>
                          Dernier envoi :{' '}
                          {new Date(sess.lastPublishedAt).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      )}
                      {sess.lastResultAt && (
                        <div>
                          Dernière validation :{' '}
                          {new Date(sess.lastResultAt).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      )}
                    </div>

                    {sess.lastError ? (
                      <div className="text-[11px] text-red-600 dark:text-red-400 font-medium leading-snug">
                        Erreur : {sess.lastError}
                      </div>
                    ) : sess.lastSuccessMessage ? (
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 leading-snug">
                        {sess.lastSuccessMessage}
                      </div>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                    <button
                      type="button"
                      disabled={publishingSessionKey !== null}
                      onClick={() => handlePublishSession(sessKey, 'COUPON')}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1 transition"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>
                        {publishingSessionKey === `${sessKey}:COUPON` ? 'Envoi...' : 'Publier'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={publishingSessionKey !== null}
                      onClick={() => handlePublishSession(sessKey, 'RESULT')}
                      className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1 transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {publishingSessionKey === `${sessKey}:RESULT` ? 'Envoi...' : 'Valider'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sélection Administrateur des Matchs pour Telegram (Obligatoire avant toute publication) */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Sélection Administrateur des Matchs Autorisés
              </h4>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold font-mono bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                {(status?.adminSelectedMatches || []).length} sélectionné(s)
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Seuls les matchs explicitement cochés ici peuvent être publiés sur Telegram. Les catégories Football réel, FIFA et SEGA restent strictement séparées.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(['FOOTBALL', 'FIFA', 'SEGA'] as PredictionSessionCategory[]).map((cat) => {
              const selectedCount = (status?.adminSelectedMatches || []).filter(
                (m) => m.category === cat
              ).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAdminMatchTab(cat)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    adminMatchTab === cat
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cat === 'FOOTBALL' ? 'Football Réel' : cat === 'FIFA' ? 'FIFA e-Sports' : 'SEGA Football'} ({selectedCount})
                </button>
              );
            })}

            <button
              type="button"
              disabled={isUpdatingSelection || (status?.adminSelectedMatches || []).length === 0}
              onClick={() => handleClearAdminMatches(adminMatchTab)}
              className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 font-semibold disabled:opacity-40 transition"
            >
              Vider {adminMatchTab}
            </button>
          </div>
        </div>

        {(() => {
          const tabMatches = selectableMatches.filter((m) => m.category === adminMatchTab);
          const selectedMap = new Map<string, TelegramAdminSelectedMatch>(
            (status?.adminSelectedMatches || []).map((a) => [a.matchId, a])
          );

          if (tabMatches.length === 0) {
            return (
              <div className="py-6 text-center text-xs text-slate-500">
                Aucun match {adminMatchTab} vérifié disponible pour le moment.
              </div>
            );
          }

          return (
            <div className="max-h-[320px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl">
              {tabMatches.map((m) => {
                const existingSel = selectedMap.get(m.matchId);
                const isChecked = Boolean(existingSel);
                const isBlockedDup = Boolean(m.alreadyPublishedToday);
                return (
                  <div
                    key={m.matchId}
                    className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                      isChecked ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''
                    }`}
                  >
                    <label className="flex items-start sm:items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isUpdatingSelection || isBlockedDup}
                        onChange={(e) =>
                          handleToggleAdminMatch(
                            m,
                            e.target.checked,
                            existingSel?.slotPreference || 'AUTO'
                          )
                        }
                        className="w-4 h-4 accent-emerald-600 mt-0.5 sm:mt-0 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          {m.team1} vs {m.team2}
                          {isBlockedDup && (
                            <span className="ml-2 text-[10px] font-mono text-amber-600 dark:text-amber-400">
                              (Déjà publié aujourd’hui)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                          {m.league} · {m.startTime} · Prono: {m.selectedBet} ({Number(m.odd).toFixed(2)}) · {m.confidence}%
                        </div>
                      </div>
                    </label>

                    <div className="flex items-center gap-2 shrink-0 pl-6 sm:pl-0">
                      <select
                        value={existingSel?.slotPreference || 'AUTO'}
                        disabled={isUpdatingSelection || isBlockedDup}
                        onChange={(e) =>
                          handleToggleAdminMatch(
                            m,
                            true,
                            e.target.value as any
                          )
                        }
                        aria-label={`Créneau pour ${m.team1} vs ${m.team2}`}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-800 dark:text-slate-200"
                      >
                        <option value="AUTO">Auto (ordre horaire)</option>
                        <option value="SELECTION_DU_JOUR">07h00 · Sélection du jour</option>
                        <option value="PRONOSTICS_FOOTBALL">09h00 · Football réel</option>
                        <option value="COUPON_DU_JOUR">12h00 · Coupon du jour</option>
                        <option value="PRONOSTICS_SOIR">17h00 · Pronostics du soir</option>
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>

      {/* Planning Quotidien Officiel (5 Créneaux · Max 5 publications par jour) */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Calendar className="w-4 h-4 text-red-500" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Planning Quotidien Officiel (Max 5 publications / jour)
              </h4>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                {status?.publishedTodayCount ?? 0} / {status?.dailyLimit ?? 5} envoyées aujourd’hui
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ordre strict : 07h00 Sélection du jour → 09h00 Football réel → 12h00 Coupon du jour → 17h00 Pronostics du soir → Après les matchs (Résultats &amp; bilan).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleEnabledDraft}
                onChange={(e) => setScheduleEnabledDraft(e.target.checked)}
                className="w-3.5 h-3.5 accent-red-600"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                Planification active
              </span>
            </label>

            <select
              value={timezoneDraft}
              onChange={(e) => setTimezoneDraft(e.target.value)}
              aria-label="Fuseau horaire de publication"
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-medium"
            >
              <option value="Africa/Abidjan">Africa/Abidjan (GMT+0)</option>
              <option value="Africa/Douala">Douala / Kinshasa (GMT+1)</option>
              <option value="Europe/Paris">Paris (CET/CEST)</option>
              <option value="UTC">UTC (GMT+0)</option>
            </select>

            <button
              type="button"
              disabled={isSavingConfig}
              onClick={handleSaveSchedule}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold transition hover:opacity-90 whitespace-nowrap shrink-0"
            >
              {isSavingConfig ? 'Enregistrement...' : 'Enregistrer le planning'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Créneau programmé</th>
                <th className="py-2 px-3 font-semibold">Horaire</th>
                <th className="py-2 px-3 font-semibold">Activation</th>
                <th className="py-2 px-3 font-semibold">État du jour</th>
                <th className="py-2 pl-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {scheduleDraft.map((slot) => {
                const isAfterMatches = Boolean(slot.isAfterMatches || slot.slotKey === 'RESULTATS_BILAN');
                const triggeredLabel = slot.lastTriggeredAt
                  ? new Date(slot.lastTriggeredAt).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : null;
                const slotDescription =
                  slot.slotKey === 'SELECTION_DU_JOUR'
                    ? '07h00 · Sélection du jour (matchs approuvés uniquement)'
                    : slot.slotKey === 'PRONOSTICS_FOOTBALL'
                    ? '09h00 · Pronostics Football réel (catégorie isolée)'
                    : slot.slotKey === 'COUPON_DU_JOUR'
                    ? '12h00 · Coupon du jour (sélection fiable sans doublon)'
                    : slot.slotKey === 'PRONOSTICS_SOIR'
                    ? '17h00 · Pronostics du soir'
                    : 'Après les matchs · Résultats et bilan officiel (scores vérifiés)';

                return (
                  <tr key={slot.slotKey} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {slot.label}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {slotDescription}
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {isAfterMatches ? (
                        <span className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                          Après les matchs
                        </span>
                      ) : (
                        <input
                          type="time"
                          value={slot.time}
                          onChange={(e) =>
                            handleSlotFieldChange(slot.slotKey, { time: e.target.value })
                          }
                          aria-label={`Heure ${slot.label}`}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono font-bold tabular-nums"
                        />
                      )}
                    </td>

                    <td className="py-3 px-3">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={slot.enabled}
                          onChange={(e) =>
                            handleSlotFieldChange(slot.slotKey, { enabled: e.target.checked })
                          }
                          className="w-3.5 h-3.5 accent-red-600"
                        />
                        <span className="text-slate-700 dark:text-slate-300 font-medium">
                          {slot.enabled ? 'Activé' : 'Désactivé'}
                        </span>
                      </label>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums">
                      {triggeredLabel ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          Publié · {triggeredLabel}
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          {isAfterMatches ? 'En attente fin des matchs' : `Programmé · ${slot.time.replace(':', 'h')}`}
                        </span>
                      )}
                    </td>

                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewMode(isAfterMatches ? 'RESULT' : 'COUPON');
                            setPreviewSlotKey(slot.slotKey);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium transition"
                        >
                          Aperçu
                        </button>
                        <button
                          type="button"
                          disabled={publishingSlotKey === slot.slotKey}
                          onClick={() => handlePublishSlotNow(slot)}
                          className="px-3 py-1.5 rounded-lg font-bold text-white bg-red-600 hover:bg-red-500 transition disabled:opacity-50"
                        >
                          {publishingSlotKey === slot.slotKey ? 'Envoi...' : 'Publier'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pause nocturne des pronostics (23h30 -> 05h00) */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex items-start sm:items-center gap-2.5">
            <Moon className="w-4 h-4 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <span className="font-bold text-slate-900 dark:text-white">
                Pause nocturne des pronostics
              </span>
              <span className="text-slate-500 dark:text-slate-400 block sm:inline sm:ml-2">
                Bloque toute nouvelle publication nocturne (les résultats vérifiés sont traités après les matchs).
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 cursor-pointer">
              <input
                type="checkbox"
                checked={quietHoursEnabledDraft}
                onChange={(e) => setQuietHoursEnabledDraft(e.target.checked)}
                className="w-3.5 h-3.5 accent-amber-500"
              />
              <span className="font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                {quietHoursEnabledDraft ? 'Activée' : 'Désactivée'}
              </span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="font-medium">Arrêt</span>
              <input
                type="time"
                value={quietHoursStartDraft}
                onChange={(e) => setQuietHoursStartDraft(e.target.value)}
                disabled={!quietHoursEnabledDraft}
                aria-label="Heure d'arrêt des publications"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono font-bold tabular-nums disabled:opacity-50"
              />
            </label>

            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="font-medium">Retour</span>
              <input
                type="time"
                value={quietHoursEndDraft}
                onChange={(e) => setQuietHoursEndDraft(e.target.value)}
                disabled={!quietHoursEnabledDraft}
                aria-label="Heure de reprise des publications"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono font-bold tabular-nums disabled:opacity-50"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Configuration & Aperçu PNG côte à côte */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Colonne gauche : Réglages & Actions de test */}
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Paramètres &amp; Connexion
            </h4>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isTestingConn}
                onClick={handleVerifyBot}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{isTestingConn ? 'Test en cours...' : 'Tester le Bot'}</span>
              </button>

              <button
                type="button"
                disabled={isSendingTestMsg}
                onClick={handleSendTestMessage}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingTestMsg ? 'Envoi...' : 'Envoyer Message Test'}</span>
              </button>
            </div>
          </div>

          {status?.botUsername && (
            <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span>Bot identifié</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                @{status.botUsername}
              </span>
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Identifiant chaîne Telegram ({status?.chatIdSource === 'ENV' && !useConfigOverrideDraft ? 'Défini par TELEGRAM_CHAT_ID' : 'Configuré manuellement'})
              </label>
              <input
                type="text"
                disabled={status?.chatIdSource === 'ENV' && !useConfigOverrideDraft}
                value={
                  status?.chatIdSource === 'ENV' && !useConfigOverrideDraft
                    ? status.effectiveChatId
                    : chatIdDraft
                }
                onChange={(e) => setChatIdDraft(e.target.value)}
                placeholder="@denjxz15"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono disabled:opacity-60"
              />
              {status?.chatIdSource === 'ENV' && (
                <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useConfigOverrideDraft}
                    onChange={(e) => setUseConfigOverrideDraft(e.target.checked)}
                    className="w-3.5 h-3.5 accent-red-600"
                  />
                  <span>Forcer cet identifiant canal à la place de la variable TELEGRAM_CHAT_ID</span>
                </label>
              )}
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Fréquence de vérification des résultats
              </label>
              <select
                value={intervalDraft}
                onChange={(e) => setIntervalDraft(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              >
                <option value={5}>Toutes les 5 minutes</option>
                <option value={10}>Toutes les 10 minutes</option>
                <option value={15}>Toutes les 15 minutes</option>
                <option value={30}>Toutes les 30 minutes</option>
                <option value={60}>Toutes les 60 minutes</option>
              </select>
            </div>

            <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300 font-medium">
                Publier automatiquement selon les 4 horaires officiels
              </span>
              <input
                type="checkbox"
                checked={Boolean(status?.autoPublishCoupons)}
                onChange={(e) =>
                  handleUpdateConfig(
                    { autoPublishCoupons: e.target.checked },
                    'Option de publication automatique enregistrée.'
                  )
                }
                className="w-4 h-4 accent-red-600"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300 font-medium">
                Publier le bilan après la fin officielle des matchs (scores vérifiés)
              </span>
              <input
                type="checkbox"
                checked={Boolean(status?.autoPublishResults)}
                onChange={(e) =>
                  handleUpdateConfig(
                    { autoPublishResults: e.target.checked },
                    'Option de validation automatique enregistrée.'
                  )
                }
                className="w-4 h-4 accent-red-600"
              />
            </label>

            <button
              type="button"
              disabled={isSavingConfig}
              onClick={() =>
                handleUpdateConfig(
                  {
                    chatId: chatIdDraft,
                    useConfigChatIdOverride: useConfigOverrideDraft,
                    checkIntervalMinutes: intervalDraft,
                  },
                  'Paramètres Telegram sauvegardés.'
                )
              }
              className="w-full min-h-[42px] py-2 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-bold text-xs transition hover:opacity-90"
            >
              Enregistrer les paramètres
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
            <h4 className="font-bold text-slate-900 dark:text-white">
              Publication Manuelle &amp; Test
            </h4>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Coupon cible
              </label>
              <select
                value={selectedCouponId}
                onChange={(e) => setSelectedCouponId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {availableCoupons.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.matchCount} matchs · Cote {Number(c.totalOdds).toFixed(2)})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={forceTestPublish}
                onChange={(e) => setForceTestPublish(e.target.checked)}
                className="w-3.5 h-3.5 accent-red-600"
              />
              <span>Forcer la republication (ignorer la protection anti-doublon pour ce test)</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isPublishingCoupon || !selectedCouponId}
                onClick={handlePublishCoupon}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isPublishingCoupon ? 'Envoi...' : 'Publier Affiche Coupon'}</span>
              </button>

              <button
                type="button"
                disabled={isPublishingResult || !selectedCouponId}
                onClick={handlePublishResult}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 transition"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isPublishingResult ? 'Envoi...' : 'Publier Bilan Résultats'}</span>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Jeux Virtuels (Coupon &amp; Image de Validation)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={publishingVirtualKey !== null}
                  onClick={() => handlePublishVirtual('FIFA', 'COUPON')}
                  className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Send className="w-3.5 h-3.5 text-red-400" />
                  <span>{publishingVirtualKey === 'FIFA:COUPON' ? 'Envoi...' : 'Publier FIFA Virtuel'}</span>
                </button>

                <button
                  type="button"
                  disabled={publishingVirtualKey !== null}
                  onClick={() => handlePublishVirtual('SEGA', 'COUPON')}
                  className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Send className="w-3.5 h-3.5 text-red-400" />
                  <span>{publishingVirtualKey === 'SEGA:COUPON' ? 'Envoi...' : 'Publier SEGA Football'}</span>
                </button>

                <button
                  type="button"
                  disabled={publishingVirtualKey !== null}
                  onClick={() => handlePublishVirtual('FIFA', 'RESULT')}
                  className="min-h-[38px] px-3 py-2 rounded-xl border border-emerald-600/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50 font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{publishingVirtualKey === 'FIFA:RESULT' ? 'Envoi...' : 'Validation FIFA'}</span>
                </button>

                <button
                  type="button"
                  disabled={publishingVirtualKey !== null}
                  onClick={() => handlePublishVirtual('SEGA', 'RESULT')}
                  className="min-h-[38px] px-3 py-2 rounded-xl border border-emerald-600/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50 font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{publishingVirtualKey === 'SEGA:RESULT' ? 'Envoi...' : 'Validation SEGA'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Colonne droite : Aperçu direct de l'affiche PNG générée */}
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-red-500" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Aperçu de l’Affiche PNG Telegram
              </h4>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={previewSlotKey}
                onChange={(e) => {
                  const val = e.target.value as TelegramScheduleSlotKey | '';
                  setPreviewSlotKey(val);
                  if (val === 'RESULTATS_BILAN') setPreviewMode('RESULT');
                  else if (val) setPreviewMode('COUPON');
                }}
                aria-label="Session de l’aperçu"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
              >
                <option value="">Affiche standard</option>
                <option value="SELECTION_DU_JOUR">07h00 · Sélection du jour</option>
                <option value="PRONOSTICS_FOOTBALL">09h00 · Pronostics Football réel</option>
                <option value="COUPON_DU_JOUR">12h00 · Coupon du jour</option>
                <option value="PRONOSTICS_SOIR">17h00 · Pronostics du soir</option>
                <option value="RESULTATS_BILAN">Après les matchs · Résultats et bilan</option>
              </select>

              <div className="inline-flex rounded-lg p-1 bg-slate-100 dark:bg-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMode('COUPON');
                    setPreviewOutcome('');
                  }}
                  className={`px-3 py-1 rounded-md font-semibold transition ${
                    previewMode === 'COUPON'
                      ? 'bg-red-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Affiche Coupon
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewMode('RESULT');
                  }}
                  className={`px-3 py-1 rounded-md font-semibold transition ${
                    previewMode === 'RESULT'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Affiche Bilan
                </button>
              </div>

              {previewMode === 'RESULT' && (
                <div className="inline-flex rounded-lg p-1 bg-slate-100 dark:bg-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewOutcome('')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      previewOutcome === ''
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Réel
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewOutcome('VALIDÉ')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      previewOutcome === 'VALIDÉ'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Gagné ✅
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewOutcome('PERDU')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      previewOutcome === 'PERDU'
                        ? 'bg-red-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Perdu ❌
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={loadPosterPreview}
                disabled={isLoadingPreview}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Actualiser l’aperçu PNG"
              >
                <RefreshCw className={`w-4 h-4 ${isLoadingPreview ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-black border border-slate-800 min-h-[340px] flex items-center justify-center overflow-hidden p-3">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Aperçu officiel de l'affiche PNG Telegram DENJXZ12 BET"
                className="max-w-full max-h-[620px] w-auto h-auto rounded-lg"
              />
            ) : (
              <div className="text-center text-xs text-slate-400 space-y-2 py-12">
                <ImageIcon className="w-8 h-8 mx-auto text-slate-600" />
                <p>
                  {isLoadingPreview
                    ? 'Rendu de l’affiche PNG en cours...'
                    : 'Sélectionnez un coupon pour prévisualiser l’affiche.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Historique des publications par session & Anti-doublon */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            Historique Séparé par Session &amp; Anti-Doublon
          </h4>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(['ALL', 'FOOTBALL', 'FIFA', 'SEGA'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setHistorySessionFilter(tab)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                  historySessionFilter === tab
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab === 'ALL'
                  ? 'Tous'
                  : tab === 'FOOTBALL'
                  ? 'Football Réel'
                  : tab === 'FIFA'
                  ? 'FIFA'
                  : 'SEGA'}
              </button>
            ))}
          </div>
        </div>

        {(() => {
          const filteredHistory = (status?.history || []).filter((rec) => {
            if (historySessionFilter === 'ALL') return true;
            const recSess =
              rec.category ||
              (rec.couponId.startsWith('coupon-fifa-')
                ? 'FIFA'
                : rec.couponId.startsWith('coupon-sega-')
                ? 'SEGA'
                : 'FOOTBALL');
            return recSess === historySessionFilter;
          });

          if (!status || filteredHistory.length === 0) {
            return (
              <div className="py-8 text-center text-xs text-slate-500">
                Aucune affiche publiée pour ce filtre. Utilisez les boutons de session ci-dessus pour envoyer une affiche.
              </div>
            );
          }

          return (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Session / Type</th>
                    <th className="py-2 px-3 font-semibold">Coupon / Ticket</th>
                    <th className="py-2 px-3 font-semibold text-right">Cote</th>
                    <th className="py-2 px-3 font-semibold">Verdict</th>
                    <th className="py-2 px-3 font-semibold">Msg ID</th>
                    <th className="py-2 px-3 font-semibold">Date</th>
                    <th className="py-2 pl-3 font-semibold text-right">Anti-doublon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredHistory.map((rec) => (
                    <tr key={rec.dedupKey} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="font-bold">
                          {rec.kind === 'MATCH_RESULT'
                            ? rec.summaryStatus === 'VALIDÉ'
                              ? 'Résultat Immédiat · Gagné ✅'
                              : rec.summaryStatus === 'PERDU'
                              ? 'Résultat Immédiat · Perdu ❌'
                              : 'Résultat Immédiat · Annulé ⚪'
                            : rec.kind === 'BILAN'
                            ? rec.summaryStatus === 'VALIDÉ'
                              ? 'Bilan Complet · Gagné ✅'
                              : rec.summaryStatus === 'PERDU'
                              ? 'Bilan Complet · Perdu ❌'
                              : 'Bilan Complet Session'
                            : rec.kind === 'ERROR_NOTICE'
                            ? 'Alerte Données'
                            : rec.kind === 'RESULT'
                            ? rec.summaryStatus === 'VALIDÉ'
                              ? 'Bilan · Gagné ✅'
                              : rec.summaryStatus === 'PERDU'
                              ? 'Bilan · Perdu ❌'
                              : rec.summaryStatus === 'ANNULÉ'
                              ? 'Bilan · Annulé ⚪'
                              : 'Bilan'
                            : 'Sélection / Coupon'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rec.slotKey === 'SELECTION_DU_JOUR'
                            ? '07h00 · Sélection du jour'
                            : rec.slotKey === 'PRONOSTICS_FOOTBALL' || rec.slotKey === 'FOOTBALL_REEL'
                            ? '09h00 · Pronostics Football réel'
                            : rec.slotKey === 'COUPON_DU_JOUR'
                            ? '12h00 · Coupon du jour'
                            : rec.slotKey === 'PRONOSTICS_SOIR'
                            ? '17h00 · Pronostics du soir'
                            : rec.slotKey === 'RESULTATS_BILAN'
                            ? 'Après les matchs · Résultats & bilan'
                            : rec.category === 'FIFA' || rec.couponId.startsWith('coupon-fifa-')
                            ? 'FIFA e-Sports'
                            : rec.category === 'SEGA' || rec.couponId.startsWith('coupon-sega-')
                            ? 'SEGA Football'
                            : 'Football Réel'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {rec.title}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {rec.ticketNumber} · {rec.matchCount} match(s)
                        </div>
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                          rec.summaryStatus === 'VALIDÉ'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {Number(rec.totalOdds).toFixed(2)}
                      </td>
                      <td
                        className={`py-2.5 px-3 whitespace-nowrap font-bold ${
                          rec.summaryStatus === 'VALIDÉ'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : rec.summaryStatus === 'PERDU'
                            ? 'text-red-600 dark:text-red-400'
                            : rec.summaryStatus === 'ANNULÉ'
                            ? 'text-slate-500'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {rec.summaryStatus === 'VALIDÉ'
                          ? 'GAGNÉ ✅'
                          : rec.summaryStatus === 'PERDU'
                          ? 'PERDU ❌'
                          : rec.summaryStatus === 'ANNULÉ'
                          ? 'ANNULÉ ⚪'
                          : 'EN ATTENTE ⏳'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {rec.messageId ? `#${rec.messageId}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {new Date(rec.publishedAt).toLocaleString('fr-FR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteHistoryItem(rec.dedupKey)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition"
                          title="Réinitialiser le verrou anti-doublon"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()}

        <div className="pt-2 flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>
              Dernier contrôle résultats :{' '}
              {status?.lastResultCheckAt
                ? new Date(status.lastResultCheckAt).toLocaleString('fr-FR')
                : 'En attente'}
            </span>
          </span>
          <span>Chaîne : https://t.me/denjxz15</span>
        </div>
      </div>

      {/* Journaux d'activité et d'erreurs par session */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            Journaux &amp; Diagnostics par Session
          </h4>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(['ALL', 'FOOTBALL', 'FIFA', 'SEGA'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setLogSessionFilter(tab)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition ${
                  logSessionFilter === tab
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab === 'ALL' ? 'Tous' : tab}
              </button>
            ))}
          </div>
        </div>

        {(() => {
          const logs = (status?.sessionLogs || []).filter((l) =>
            logSessionFilter === 'ALL' ? true : l.session === logSessionFilter
          );
          if (logs.length === 0) {
            return (
              <div className="py-6 text-center text-xs text-slate-500">
                Aucun journal enregistré pour cette session.
              </div>
            );
          }
          return (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {logs.slice(0, 20).map((entry) => (
                <div
                  key={entry.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                >
                  <div className="flex items-start gap-2">
                    {entry.level === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : entry.level === 'error' ? (
                      <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <span
                      className={
                        entry.level === 'error'
                          ? 'text-red-600 dark:text-red-400 font-medium'
                          : 'text-slate-700 dark:text-slate-300'
                      }
                    >
                      {entry.message}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                    {entry.session} ·{' '}
                    {new Date(entry.timestamp).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          );
        })()}
      </div>
    </div>
  );
};
