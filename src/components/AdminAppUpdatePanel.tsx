import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Send,
  CheckCircle2,
  AlertCircle,
  Upload,
  ShieldCheck,
  Clock,
  ExternalLink,
  HardDrive,
} from 'lucide-react';

interface AdminReleaseItem {
  version: string;
  buildId: string;
  apkUrl: string;
  fileSizeBytes: number | null;
  releaseNotes: string;
  highlights: string[];
  isMandatory: boolean;
  publishedAt: string;
  notifiedCount?: number;
}

interface AdminAppUpdatePanelProps {
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  onNotify: (msg: string) => void;
}

function formatSize(bytes?: number | null): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} Mo`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

function formatDate(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      timeZone: 'Africa/Abidjan',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const AdminAppUpdatePanel: React.FC<AdminAppUpdatePanelProps> = ({
  authFetch,
  onNotify,
}) => {
  const [currentVersion, setCurrentVersion] = useState<string>('v.260.4.1');
  const [history, setHistory] = useState<AdminReleaseItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [versionInput, setVersionInput] = useState<string>('');
  const [apkUrlInput, setApkUrlInput] = useState<string>('');
  const [releaseNotesInput, setReleaseNotesInput] = useState<string>('');
  const [isMandatory, setIsMandatory] = useState<boolean>(false);
  const [notifyUsers, setNotifyUsers] = useState<boolean>(true);

  const [isVerifyingApk, setIsVerifyingApk] = useState<boolean>(false);
  const [apkVerifyResult, setApkVerifyResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [isSendingNotif, setIsSendingNotif] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await authFetch('/api/admin/app-update/status');
      const data = await res.json();
      if (res.ok && data?.success) {
        setCurrentVersion(data.currentVersion || 'v.260.4.1');
        setHistory(Array.isArray(data.history) ? data.history : []);
        if (data.nextSuggestedVersion) {
          setVersionInput((prev) => prev || data.nextSuggestedVersion);
        }
      }
    } catch {
      onNotify('Une erreur est survenue, veuillez réessayer.');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch, onNotify]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const handleVerifyApk = async () => {
    setFormError(null);
    setApkVerifyResult(null);
    const url = apkUrlInput.trim();
    if (!url) {
      setApkVerifyResult({ ok: false, message: 'Veuillez saisir un lien HTTPS vers le fichier APK.' });
      return;
    }
    setIsVerifyingApk(true);
    try {
      const res = await authFetch('/api/admin/app-update/verify-apk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apkUrl: url }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setApkVerifyResult({
          ok: false,
          message: data?.error || 'Lien APK inaccessible ou invalide.',
        });
      } else if (!data.looksLikeApk) {
        setApkVerifyResult({
          ok: false,
          message: 'Le lien répond mais ne semble pas être un véritable fichier APK Android.',
        });
      } else {
        setApkVerifyResult({
          ok: true,
          message: `APK valide et accessible${data.fileSizeBytes ? ` (${formatSize(data.fileSizeBytes)})` : ''}.`,
        });
      }
    } catch {
      setApkVerifyResult({ ok: false, message: 'Une erreur est survenue, veuillez réessayer.' });
    } finally {
      setIsVerifyingApk(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!versionInput.trim() || !apkUrlInput.trim() || !releaseNotesInput.trim()) {
      setFormError('Veuillez renseigner le numéro de version, le lien APK et les nouveautés.');
      return;
    }

    setIsPublishing(true);
    try {
      const highlights = releaseNotesInput
        .split('\n')
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean);

      const res = await authFetch('/api/admin/app-update/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: versionInput.trim(),
          apkUrl: apkUrlInput.trim(),
          releaseNotes: releaseNotesInput.trim(),
          highlights,
          isMandatory,
          notifyUsers,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setFormError(data?.error || 'Une erreur est survenue, veuillez réessayer.');
        return;
      }

      setCurrentVersion(data.currentVersion);
      setHistory(Array.isArray(data.history) ? data.history : []);
      setVersionInput(data.nextSuggestedVersion || '');
      setApkUrlInput('');
      setReleaseNotesInput('');
      setIsMandatory(false);
      setApkVerifyResult(null);

      const notifText =
        data.notification && typeof data.notification.sent === 'number'
          ? ` Notification envoyée à ${data.notification.sent} appareil(s).`
          : '';
      const msg = `Version ${data.release?.version || ''} publiée avec succès.${notifText}`;
      setFormSuccess(msg);
      onNotify(msg);
      window.dispatchEvent(new CustomEvent('denjxz_app_update_published'));
    } catch {
      setFormError('Une erreur est survenue, veuillez réessayer.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleResendNotification = async () => {
    setIsSendingNotif(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      const res = await authFetch('/api/admin/app-update/notify', {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setFormError(data?.error || 'Impossible d’envoyer la notification.');
        return;
      }
      const msg = `Notification de mise à jour envoyée à ${data.sent ?? 0} appareil(s).`;
      setFormSuccess(msg);
      onNotify(msg);
      void fetchStatus();
    } catch {
      setFormError('Une erreur est survenue, veuillez réessayer.');
    } finally {
      setIsSendingNotif(false);
    }
  };

  const latestWithApk = history[0]?.apkUrl ? history[0] : null;

  return (
    <div className="space-y-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-500/15 text-[#0284C7] dark:text-amber-300 flex items-center justify-center shrink-0">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Mises à jour de l&apos;application
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Version publiée actuelle :{' '}
                <span className="font-mono font-black text-[#0284C7] dark:text-amber-300">
                  {currentVersion}
                </span>
              </p>
            </div>
          </div>

          {latestWithApk && (
            <button
              type="button"
              onClick={handleResendNotification}
              disabled={isSendingNotif}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 transition disabled:opacity-60"
            >
              <Send className={`w-3.5 h-3.5 ${isSendingNotif ? 'animate-pulse' : ''}`} />
              <span>{isSendingNotif ? 'Envoi…' : 'Notifier tous les utilisateurs'}</span>
            </button>
          )}
        </div>

        <form onSubmit={handlePublish} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Numéro de version
              </label>
              <input
                type="text"
                value={versionInput}
                onChange={(e) => setVersionInput(e.target.value)}
                placeholder="Ex: v.260.4.2"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Lien de téléchargement APK (HTTPS)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={apkUrlInput}
                  onChange={(e) => {
                    setApkUrlInput(e.target.value);
                    setApkVerifyResult(null);
                  }}
                  placeholder="https://exemple.com/DENJXZ12-BET.apk"
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="button"
                  onClick={handleVerifyApk}
                  disabled={isVerifyingApk}
                  className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-white text-xs font-bold shrink-0 transition disabled:opacity-60"
                >
                  {isVerifyingApk ? 'Test…' : 'Vérifier'}
                </button>
              </div>
              {apkVerifyResult && (
                <p
                  className={`text-[11px] font-bold flex items-center gap-1 ${
                    apkVerifyResult.ok
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {apkVerifyResult.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{apkVerifyResult.message}</span>
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Nouveautés et corrections (une ligne par point)
            </label>
            <textarea
              rows={4}
              value={releaseNotesInput}
              onChange={(e) => setReleaseNotesInput(e.target.value)}
              placeholder={'Ex:\nAmélioration de la vitesse d’affichage\nCorrection sur l’historique quotidien\nMeilleure stabilité des notifications'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-sky-500 resize-y"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyUsers}
                onChange={(e) => setNotifyUsers(e.target.checked)}
                className="w-4 h-4 rounded accent-[#0EA5E9]"
              />
              <span>Envoyer une notification à tous les utilisateurs</span>
            </label>

            <label className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={isMandatory}
                onChange={(e) => setIsMandatory(e.target.checked)}
                className="w-4 h-4 rounded accent-amber-500"
              />
              <span>Marquer comme mise à jour recommandée</span>
            </label>
          </div>

          {formError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {formSuccess && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 px-3.5 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{formSuccess}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Le lien APK est vérifié avant publication. Aucune donnée utilisateur n&apos;est effacée.</span>
            </div>

            <button
              type="submit"
              disabled={isPublishing}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:brightness-110 text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-md transition active:scale-95 disabled:opacity-60"
            >
              <Upload className={`w-4 h-4 ${isPublishing ? 'animate-bounce' : ''}`} />
              <span>{isPublishing ? 'Vérification & publication…' : 'Publier la nouvelle version'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Historique des publications */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Historique des versions publiées
        </h3>

        {isLoading ? (
          <p className="text-xs text-slate-500 py-4">Chargement…</p>
        ) : history.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">Aucune version enregistrée.</p>
        ) : (
          <div className="space-y-2.5">
            {history.map((item) => (
              <div
                key={item.version}
                className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-sm text-[#0284C7] dark:text-amber-300">
                      {item.version}
                    </span>
                    {item.isMandatory && (
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                        Recommandée
                      </span>
                    )}
                    {typeof item.notifiedCount === 'number' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                        {item.notifiedCount} notifié(s)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.fileSizeBytes && (
                      <span className="inline-flex items-center gap-1">
                        <HardDrive className="w-3 h-3" />
                        <span>{formatSize(item.fileSizeBytes)}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{formatDate(item.publishedAt)}</span>
                    </span>
                  </div>
                </div>

                {item.highlights?.length > 0 && (
                  <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-0.5 pl-3 list-disc">
                    {item.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                )}

                {item.apkUrl && (
                  <a
                    href={item.apkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0284C7] dark:text-sky-300 hover:underline break-all"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span>{item.apkUrl}</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
