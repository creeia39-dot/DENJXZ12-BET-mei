import React, { useState, useEffect, useCallback } from 'react';
import {
  Smartphone,
  Copy,
  Check,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Send,
  Trash2,
  RefreshCw,
  Save,
  ClipboardPaste,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  CouponItem,
  OneXBetAndroidLogEntry,
  OneXBetAndroidRecord,
  OneXBetCodeVerificationResult,
  PredictionSessionCategory,
} from '../types';

interface PreparedCouponSummary {
  id: string;
  title: string;
  totalOdds: number;
  confidencePercent: number;
  items: CouponItem[];
}

interface AutoRetrieverStatus {
  chromiumAvailable: boolean;
  proxyCount: number;
  healthyProxyCount: number;
  relayConfigured: boolean;
  canBypassCloudBlock: boolean;
}

interface OneXBetAndroidStatePayload {
  records: OneXBetAndroidRecord[];
  auditLogs: OneXBetAndroidLogEntry[];
  preparedBySession: Record<PredictionSessionCategory, PreparedCouponSummary[]>;
  autoRetrieverStatus?: AutoRetrieverStatus;
}

const SESSION_META: Record<
  PredictionSessionCategory,
  { label: string; subtitle: string; bookmakerNote: string }
> = {
  FOOTBALL: {
    label: 'Football Réel',
    subtitle: 'Matchs officiels & compétitions FIFA/UEFA',
    bookmakerNote: '1xBet Android · Sports réels',
  },
  FIFA: {
    label: 'FIFA Football',
    subtitle: 'eSports FC 26 · Penalty · Rush',
    bookmakerNote: '1xBet Android · eSports FIFA',
  },
  SEGA: {
    label: 'SEGA Football',
    subtitle: 'SEGA Soccer League 2x5 min',
    bookmakerNote: '1xBet / 22Bet Android · SEGA',
  },
};

export const OneXBetAndroidModule: React.FC = () => {
  const { authFetch } = useAuth();
  const [activeSession, setActiveSession] = useState<PredictionSessionCategory>('FOOTBALL');
  const [records, setRecords] = useState<OneXBetAndroidRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<OneXBetAndroidLogEntry[]>([]);
  const [preparedBySession, setPreparedBySession] = useState<
    Record<PredictionSessionCategory, PreparedCouponSummary[]>
  >({
    FOOTBALL: [],
    FIFA: [],
    SEGA: [],
  });

  const [selectedCouponIdx, setSelectedCouponIdx] = useState<number>(0);
  const [rawShareInput, setRawShareInput] = useState<string>('');
  const [retrievalMethod, setRetrievalMethod] = useState<
    'MANUAL_PASTE' | 'ANDROID_SHARE_INTENT' | 'CLIPBOARD_EXTRACT'
  >('MANUAL_PASTE');
  const [customTitle, setCustomTitle] = useState<string>('');
  const [checkRemoteOnSave, setCheckRemoteOnSave] = useState<boolean>(true);
  const [forcePublish, setForcePublish] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isAutoRetrieving, setIsAutoRetrieving] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [autoRetrieverStatus, setAutoRetrieverStatus] = useState<AutoRetrieverStatus | null>(null);

  const [verifyPreview, setVerifyPreview] = useState<{
    shareCode: string;
    extractedFrom: string;
    verification: OneXBetCodeVerificationResult;
  } | null>(null);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const loadState = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await authFetch('/api/admin/onexbet-android/state');
      const data = (await res.json()) as { success?: boolean } & Partial<OneXBetAndroidStatePayload> & {
          error?: string;
        };
      if (data.success) {
        if (Array.isArray(data.records)) setRecords(data.records);
        if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
        if (data.preparedBySession) setPreparedBySession(data.preparedBySession);
        if (data.autoRetrieverStatus) setAutoRetrieverStatus(data.autoRetrieverStatus);
      } else if (data.error) {
        setFeedback({ type: 'error', message: data.error });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Erreur lors du chargement du module 1xBet Android.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // Lecture automatique du Web Share Target Android (?share_target=1xbet&text=...&url=...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('share_target') === '1xbet') {
        const shared = [params.get('title'), params.get('text'), params.get('url')]
          .filter(Boolean)
          .join(' ')
          .trim();
        if (shared) {
          setRawShareInput(shared);
          setRetrievalMethod('ANDROID_SHARE_INTENT');
          setFeedback({
            type: 'info',
            message:
              'Texte partagé reçu depuis Android. Vérifiez le code puis enregistrez-le dans la session souhaitée.',
          });
        }
      }
    } catch {
      // ignore URL parse error
    }
  }, []);

  useEffect(() => {
    setSelectedCouponIdx(0);
    setVerifyPreview(null);
  }, [activeSession]);

  const sessionPreparedList = preparedBySession[activeSession] || [];
  const activePreparedCoupon = sessionPreparedList[selectedCouponIdx] || sessionPreparedList[0] || null;
  const sessionRecords = records.filter((r) => r.sessionCategory === activeSession);
  const sessionLogs = auditLogs.filter((l) => l.sessionCategory === activeSession);

  const handleCopyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setFeedback({ type: 'success', message: `${label} copié dans le presse-papiers.` });
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      setFeedback({
        type: 'error',
        message: 'Impossible d’accéder au presse-papiers sur ce navigateur.',
      });
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        setFeedback({ type: 'info', message: 'Le presse-papiers est vide.' });
        return;
      }
      setRawShareInput(clip.trim());
      setRetrievalMethod('CLIPBOARD_EXTRACT');
      setFeedback({
        type: 'info',
        message: 'Contenu collé depuis le presse-papiers. Cliquez sur « Vérifier le code ».',
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Collage automatique bloqué par le navigateur. Collez manuellement dans le champ ci-dessous.',
      });
    }
  };

  const handleVerifyCode = async () => {
    if (!rawShareInput.trim()) {
      setFeedback({
        type: 'error',
        message: 'Collez un code ou un lien de partage 1xBet Android avant de vérifier.',
      });
      return;
    }
    setIsVerifying(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/onexbet-android/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawInput: rawShareInput }),
      });
      const data = await res.json();
      if (data.shareCode && data.verification) {
        setVerifyPreview({
          shareCode: data.shareCode,
          extractedFrom: data.extractedFrom || 'MANUAL_PASTE',
          verification: data.verification,
        });
        setFeedback({
          type:
            data.verification.status === 'VERIFIED_REMOTE'
              ? 'success'
              : data.verification.status === 'REJECTED_REMOTE' ||
                data.verification.status === 'INVALID_FORMAT'
              ? 'error'
              : 'info',
          message: `${data.shareCode} · ${data.verification.message}`,
        });
      } else {
        setVerifyPreview(null);
        setFeedback({
          type: 'error',
          message: data.error || 'Aucun code 1xBet valide trouvé dans le texte fourni.',
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Erreur lors de la vérification du code 1xBet.',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleAutoRetrieveCode = async () => {
    setIsAutoRetrieving(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/admin/onexbet-android/auto-retrieve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionCategory: activeSession,
          couponId: activePreparedCoupon?.id,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.records)) setRecords(data.records);
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      if (data.autoRetrieverStatus) setAutoRetrieverStatus(data.autoRetrieverStatus);

      if (data.success && data.code) {
        setRawShareInput(data.code);
        setFeedback({
          type: 'success',
          message: data.diagnostic || `Vrai code 1xBet ${data.code} récupéré automatiquement !`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: data.diagnostic || data.error || 'Récupération automatique indisponible.',
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Erreur lors de la tentative de récupération automatique 1xBet.',
      });
    } finally {
      setIsAutoRetrieving(false);
    }
  };

  const handleSaveCoupon = async (publishImmediately: boolean) => {
    if (!activePreparedCoupon || activePreparedCoupon.items.length === 0) {
      setFeedback({
        type: 'error',
        message: `Aucun match analysé prêt dans la session ${SESSION_META[activeSession].label}.`,
      });
      return;
    }
    if (!rawShareInput.trim()) {
      setFeedback({
        type: 'error',
        message: 'Veuillez coller le véritable code de partage obtenu depuis 1xBet Android.',
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      const saveRes = await authFetch('/api/admin/onexbet-android/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionCategory: activeSession,
          title: customTitle.trim() || activePreparedCoupon.title,
          items: activePreparedCoupon.items,
          rawShareInput,
          retrievalMethod,
          checkRemote: checkRemoteOnSave,
        }),
      });
      const saveData = await saveRes.json();
      if (Array.isArray(saveData.records)) setRecords(saveData.records);
      if (Array.isArray(saveData.auditLogs)) setAuditLogs(saveData.auditLogs);

      if (!saveData.success || !saveData.record) {
        setFeedback({
          type: 'error',
          message: saveData.error || 'Enregistrement impossible.',
        });
        return;
      }

      if (!publishImmediately) {
        setFeedback({
          type: 'success',
          message: `Code réel ${saveData.record.shareCode} enregistré en base (${SESSION_META[activeSession].label}).`,
        });
        setRawShareInput('');
        setCustomTitle('');
        setVerifyPreview(null);
        return;
      }

      setPublishingId(saveData.record.id);
      const pubRes = await authFetch(`/api/admin/onexbet-android/${saveData.record.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: forcePublish }),
      });
      const pubData = await pubRes.json();
      if (Array.isArray(pubData.records)) setRecords(pubData.records);
      if (Array.isArray(pubData.auditLogs)) setAuditLogs(pubData.auditLogs);

      if (pubData.success) {
        setFeedback({
          type: 'success',
          message: `Code ${saveData.record.shareCode} enregistré et publié sur Telegram (#${pubData.telegramMessageId || 'OK'}).`,
        });
        setRawShareInput('');
        setCustomTitle('');
        setVerifyPreview(null);
      } else {
        setFeedback({
          type: 'error',
          message:
            pubData.error ||
            `Code ${saveData.record.shareCode} enregistré, mais la publication Telegram a échoué.`,
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Erreur lors de la sauvegarde 1xBet Android.',
      });
    } finally {
      setIsSaving(false);
      setPublishingId(null);
    }
  };

  const handlePublishExisting = async (record: OneXBetAndroidRecord) => {
    setPublishingId(record.id);
    setFeedback(null);
    try {
      const res = await authFetch(`/api/admin/onexbet-android/${record.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: forcePublish }),
      });
      const data = await res.json();
      if (Array.isArray(data.records)) setRecords(data.records);
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      if (data.success) {
        setFeedback({
          type: 'success',
          message: `Code ${record.shareCode} confirmé sur Telegram (#${data.telegramMessageId || 'OK'}).`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: data.error || 'Échec de publication Telegram.',
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Erreur réseau lors de la publication.',
      });
    } finally {
      setPublishingId(null);
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    try {
      const res = await authFetch(`/api/admin/onexbet-android/${recordId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (Array.isArray(data.records)) setRecords(data.records);
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
      if (data.success) {
        setFeedback({ type: 'info', message: 'Coupon supprimé de la base 1xBet Android.' });
      }
    } catch {
      // ignore
    }
  };

  const renderVerificationSummary = (v: OneXBetCodeVerificationResult) => {
    if (v.status === 'VERIFIED_REMOTE') {
      return (
        <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Confirmé 1xBet{v.remoteMatchCount ? ` (${v.remoteMatchCount} sel.)` : ''}</span>
        </span>
      );
    }
    if (v.status === 'REJECTED_REMOTE' || v.status === 'INVALID_FORMAT') {
      return (
        <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400 font-semibold">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Invalide / Rejeté</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>Format valide · Contrôle distant indisponible</span>
      </span>
    );
  };

  const copySummaryText = activePreparedCoupon
    ? [
        `DENJXZ12 BET · ${SESSION_META[activeSession].label}`,
        ...activePreparedCoupon.items.map(
          (it, idx) =>
            `${idx + 1}. ${it.match.team1} vs ${it.match.team2} | ${it.selectedBet} @ ${Number(it.odd).toFixed(2)}`
        ),
        `Cote totale : ${Number(activePreparedCoupon.totalOdds).toFixed(2)}`,
      ].join('\n')
    : '';

  return (
    <div className="space-y-6">
      {/* En-tête flat haute densité */}
      <div className="rounded-2xl bg-slate-950 text-white border border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-emerald-400" />
              <h3 className="text-lg font-bold tracking-tight">
                Intégration 1xBet Android – DENJXZ12 BET
              </h3>
            </div>
            <p className="text-xs text-slate-400 max-w-2xl">
              Prépare les sélections par session, récupère le véritable code de partage depuis votre application 1xBet Android (partage ou copier-coller), vérifie son authenticité et publie sur Telegram. Aucun mot de passe 1xBet demandé, aucun pari automatique.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAutoRetrieveCode}
              disabled={isAutoRetrieving || !activePreparedCoupon}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isAutoRetrieving ? 'Recherche 1xBet...' : 'Récupération Auto 1xBet (IA)'}
              </span>
            </button>

            <button
              type="button"
              onClick={loadState}
              disabled={isLoading}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold flex items-center gap-2 transition whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualiser les sélections</span>
            </button>
          </div>
        </div>

        {autoRetrieverStatus && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-900/90 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-300">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Playwright Chromium :{' '}
                <strong className={autoRetrieverStatus.chromiumAvailable ? 'text-emerald-400' : 'text-rose-400'}>
                  {autoRetrieverStatus.chromiumAvailable ? 'Prêt' : 'Absent'}
                </strong>
              </span>
              <span>
                Proxies résidentiels (SCRAPER_PROXY_LIST) :{' '}
                <strong className={autoRetrieverStatus.healthyProxyCount > 0 ? 'text-emerald-400' : 'text-amber-400'}>
                  {autoRetrieverStatus.healthyProxyCount}/{autoRetrieverStatus.proxyCount}
                </strong>
              </span>
              <span>
                Relais 1xBet (ONEXBET_CODE_RELAY_URL) :{' '}
                <strong className={autoRetrieverStatus.relayConfigured ? 'text-emerald-400' : 'text-slate-400'}>
                  {autoRetrieverStatus.relayConfigured ? 'Configuré' : 'Non configuré'}
                </strong>
              </span>
            </div>
            {!autoRetrieverStatus.canBypassCloudBlock && (
              <span className="text-amber-300 font-semibold">
                Hébergement cloud bloqué par 1xBet sans proxy résidentiel ni relais configuré
              </span>
            )}
          </div>
        )}

        {/* Sélecteur interactif des 3 sessions totalement indépendantes */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(['FOOTBALL', 'FIFA', 'SEGA'] as PredictionSessionCategory[]).map((sess) => {
            const meta = SESSION_META[sess];
            const isSelected = activeSession === sess;
            const sessCount = records.filter((r) => r.sessionCategory === sess).length;
            const prepCount = (preparedBySession[sess] || []).length;
            return (
              <button
                key={sess}
                type="button"
                onClick={() => setActiveSession(sess)}
                className={`min-h-[56px] p-3.5 rounded-xl border text-left transition ${
                  isSelected
                    ? 'bg-emerald-950/40 border-emerald-500 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{meta.label}</span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {prepCount} prêt · {sessCount} code(s)
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 block mt-0.5 truncate">
                  {meta.subtitle}
                </span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
              feedback.type === 'success'
                ? 'bg-emerald-950/50 border-emerald-700 text-emerald-200'
                : feedback.type === 'error'
                ? 'bg-red-950/50 border-red-700 text-red-200'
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
      </div>

      {/* Grille principale : Matchs & Sélections préparés vs Récupération Code Android */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Colonne gauche : Coupon préparé de la session active */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                1. Pronostics préparés · {SESSION_META[activeSession].label}
              </h4>
              <p className="text-[11px] text-slate-500">
                {SESSION_META[activeSession].bookmakerNote}
              </p>
            </div>

            {activePreparedCoupon && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText('summary', copySummaryText, 'Résumé des sélections')
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition"
                >
                  {copiedKey === 'summary' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Copier les sélections</span>
                </button>
                <a
                  href="https://1xbet.ci"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Ouvrir 1xBet</span>
                </a>
              </div>
            )}
          </div>

          {sessionPreparedList.length > 1 && (
            <div className="text-xs">
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Coupon IA préparé
              </label>
              <select
                value={selectedCouponIdx}
                onChange={(e) => setSelectedCouponIdx(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {sessionPreparedList.map((c, idx) => (
                  <option key={c.id} value={idx}>
                    {c.title} ({c.items.length} matchs · Cote {Number(c.totalOdds).toFixed(2)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {isLoading ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Analyse des matchs de la session {SESSION_META[activeSession].label}...
            </div>
          ) : !activePreparedCoupon || activePreparedCoupon.items.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Aucun match actif analysé dans la session {SESSION_META[activeSession].label} pour le moment.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-2 font-semibold">Match &amp; Compétition</th>
                      <th className="py-2 px-2 font-semibold">Sélection</th>
                      <th className="py-2 pl-2 font-semibold text-right">Cote / Conf.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activePreparedCoupon.items.map((it) => (
                      <tr key={it.id}>
                        <td className="py-2.5 pr-2">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {it.match.team1} vs {it.match.team2}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {it.match.league} ·{' '}
                            <span className="font-mono tabular-nums">{it.match.startTime}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 font-semibold text-slate-800 dark:text-slate-200">
                          {it.selectedBet}
                        </td>
                        <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                          <div className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {Number(it.odd).toFixed(2)}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            {Math.round(Number(it.confidence || 85))}%
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  {activePreparedCoupon.items.length} sélection(s) isolée(s) · Confiance{' '}
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {activePreparedCoupon.confidencePercent}%
                  </span>
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  Cote totale :{' '}
                  <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {Number(activePreparedCoupon.totalOdds).toFixed(2)}
                  </span>
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Colonne droite : Récupération & Vérification du code 1xBet Android */}
        <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                2. Récupérer &amp; Vérifier le Code 1xBet Android
              </h4>
              <p className="text-[11px] text-slate-500">
                Collez le code ou le lien partagé depuis 1xBet Android (aucun code n’est généré artificiellement).
              </p>
            </div>

            <button
              type="button"
              onClick={handlePasteFromClipboard}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 transition"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Coller presse-papiers</span>
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Code ou texte partagé depuis 1xBet Android
              </label>
              <textarea
                rows={2}
                value={rawShareInput}
                onChange={(e) => {
                  setRawShareInput(e.target.value);
                  if (retrievalMethod !== 'ANDROID_SHARE_INTENT') {
                    setRetrievalMethod('MANUAL_PASTE');
                  }
                }}
                placeholder="Ex : UD3UL ou lien/message partagé depuis 1xBet Android"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Titre affiché sur le ticket Telegram (optionnel)
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder={activePreparedCoupon?.title || `Coupon 1xBet ${SESSION_META[activeSession].label}`}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checkRemoteOnSave}
                  onChange={(e) => setCheckRemoteOnSave(e.target.checked)}
                  className="w-3.5 h-3.5 accent-emerald-600"
                />
                <span>Vérifier l’authenticité distante via 1xBet avant sauvegarde</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forcePublish}
                  onChange={(e) => setForcePublish(e.target.checked)}
                  className="w-3.5 h-3.5 accent-red-600"
                />
                <span>Ignorer anti-doublon si republication</span>
              </label>
            </div>

            {verifyPreview && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                    Code extrait : {verifyPreview.shareCode}
                  </span>
                  {renderVerificationSummary(verifyPreview.verification)}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {verifyPreview.verification.message}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                disabled={isVerifying || !rawShareInput.trim()}
                onClick={handleVerifyCode}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-900 dark:text-white font-bold flex items-center justify-center gap-1.5 transition"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>{isVerifying ? 'Vérification...' : 'Vérifier le code'}</span>
              </button>

              <button
                type="button"
                disabled={isSaving || !activePreparedCoupon || !rawShareInput.trim()}
                onClick={() => handleSaveCoupon(false)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 dark:bg-white hover:opacity-90 disabled:opacity-50 text-white dark:text-slate-950 font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving && !publishingId ? 'Enregistrement...' : 'Enregistrer'}</span>
              </button>

              <button
                type="button"
                disabled={isSaving || !activePreparedCoupon || !rawShareInput.trim()}
                onClick={() => handleSaveCoupon(true)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Send className="w-4 h-4" />
                <span>{publishingId ? 'Publication...' : 'Enregistrer & Publier'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Coupons 1xBet Android enregistrés pour la session */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            Codes 1xBet Android enregistrés · {SESSION_META[activeSession].label}
          </h4>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {sessionRecords.length} coupon(s)
          </span>
        </div>

        {sessionRecords.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            Aucun code 1xBet Android enregistré pour la session {SESSION_META[activeSession].label}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Code 1xBet</th>
                  <th className="py-2 px-3 font-semibold">Ticket &amp; Matchs</th>
                  <th className="py-2 px-3 font-semibold text-right">Cote</th>
                  <th className="py-2 px-3 font-semibold">Vérification</th>
                  <th className="py-2 px-3 font-semibold">Telegram</th>
                  <th className="py-2 pl-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sessionRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                          {rec.shareCode}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(`code-${rec.id}`, rec.shareCode, `Code ${rec.shareCode}`)
                          }
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition"
                        >
                          {copiedKey === `code-${rec.id}` ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>Copier</span>
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {rec.title}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {rec.ticketNumber} · {rec.items.length} match(s)
                      </div>
                    </td>

                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {Number(rec.totalOdds).toFixed(2)}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {renderVerificationSummary(rec.verification)}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {rec.telegramPublication.published ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold font-mono tabular-nums">
                          Publié #{rec.telegramPublication.messageId || 'OK'}
                        </span>
                      ) : rec.telegramPublication.error ? (
                        <span className="text-red-600 dark:text-red-400 font-medium">
                          Échec · {rec.telegramPublication.error.slice(0, 42)}
                        </span>
                      ) : (
                        <span className="text-slate-500">En attente d’envoi</span>
                      )}
                    </td>

                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={publishingId === rec.id}
                          onClick={() => handlePublishExisting(rec)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1 transition"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {publishingId === rec.id
                              ? 'Envoi...'
                              : rec.telegramPublication.published
                              ? 'Republier'
                              : 'Publier Telegram'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec.id)}
                          aria-label={`Supprimer ${rec.shareCode}`}
                          className="min-h-[36px] p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Journaux d'audit & erreurs 1xBet Android */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            Journaux &amp; Diagnostics · {SESSION_META[activeSession].label}
          </h4>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {sessionLogs.length} entrée(s)
          </span>
        </div>

        {sessionLogs.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Aucun événement enregistré dans le journal de cette session.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {sessionLogs.slice(0, 15).map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
              >
                <div className="flex items-start gap-2">
                  {log.level === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  ) : log.level === 'error' ? (
                    <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <span
                    className={
                      log.level === 'error'
                        ? 'text-red-600 dark:text-red-400 font-medium'
                        : 'text-slate-700 dark:text-slate-300'
                    }
                  >
                    {log.message}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                  {log.action} ·{' '}
                  {new Date(log.timestamp).toLocaleTimeString('fr-FR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
