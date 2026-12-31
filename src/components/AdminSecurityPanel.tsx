import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Unlock,
  KeyRound,
  LogOut,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Clock,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface SecurityAuditLogEntry {
  id: string;
  action: string;
  severity: 'info' | 'warning' | 'critical';
  actorId: string | null;
  actorRole: string | null;
  targetType?: string;
  targetId?: string;
  route?: string;
  method?: string;
  ip?: string;
  summary: string;
  createdAt: string;
}

interface SecurityOverviewResponse {
  success: boolean;
  owner: {
    id: string;
    role: string;
    name: string;
    passwordHashedScrypt: boolean;
    securityPinConfigured: boolean;
    tokenVersion: number;
  };
  settings: {
    requireStepUpForSensitiveActions: boolean;
    stepUpTtlMinutes: number;
    updatedAt: string;
  };
  stepUp: {
    active: boolean;
    expiresAt: string | null;
  };
  stats: {
    total: number;
    criticalCount24h: number;
    blockedUnauthorized24h: number;
    conversationAccess24h: number;
  };
  logs: SecurityAuditLogEntry[];
}

interface AdminSecurityPanelProps {
  onNotify: (msg: string) => void;
}

function formatAbidjanDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('fr-FR', {
      timeZone: 'Africa/Abidjan',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AdminSecurityPanel: React.FC<AdminSecurityPanelProps> = ({ onNotify }) => {
  const { authFetch, verifyOwnerStepUp, clearOwnerStepUp, updateOwnerTokens } = useAuth();
  const [data, setData] = useState<SecurityOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');

  const [stepUpSecret, setStepUpSecret] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [isSavingAction, setIsSavingAction] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await authFetch('/api/owner/security/overview', { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setData(json as SecurityOverviewResponse);
      } else {
        setFeedback({ type: 'error', text: json?.error || 'Impossible de charger le centre de sécurité.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Erreur de connexion au serveur.' });
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleVerifyStepUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stepUpSecret.trim() || isVerifying) return;
    setIsVerifying(true);
    setFeedback(null);
    const res = await verifyOwnerStepUp(stepUpSecret);
    setIsVerifying(false);
    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'Vérification refusée.' });
      return;
    }
    setStepUpSecret('');
    setFeedback({ type: 'success', text: 'Authentification renforcée activée pour les actions sensibles.' });
    onNotify('Mode sécurité renforcée déverrouillé.');
    await loadOverview();
  };

  const handleToggleStepUpSetting = async () => {
    if (!data || isSavingAction) return;
    setIsSavingAction(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/owner/security/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requireStepUpForSensitiveActions: !data.settings.requireStepUpForSensitiveActions,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({ type: 'error', text: json?.error || 'Action refusée.' });
        return;
      }
      setFeedback({ type: 'success', text: 'Paramètre de sécurité enregistré.' });
      await loadOverview();
    } finally {
      setIsSavingAction(false);
    }
  };

  const handleRevokeAllSessions = async () => {
    if (isSavingAction) return;
    setIsSavingAction(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/owner/security/revoke-all-sessions', { method: 'POST' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({ type: 'error', text: json?.error || 'Action refusée.' });
        return;
      }
      updateOwnerTokens(json.sessionToken, json.stepUpToken, json.expiresAt);
      setFeedback({
        type: 'success',
        text: 'Toutes les autres sessions actives du compte propriétaire ont été fermées.',
      });
      onNotify('Autres sessions révoquées.');
      await loadOverview();
    } finally {
      setIsSavingAction(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingAction) return;
    if (newPassword.length < 6) {
      setFeedback({ type: 'error', text: 'Le mot de passe doit contenir au moins 6 caractères.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'Les deux mots de passe ne correspondent pas.' });
      return;
    }
    setIsSavingAction(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/owner/security/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({ type: 'error', text: json?.error || 'Impossible de modifier le mot de passe.' });
        return;
      }
      updateOwnerTokens(json.sessionToken, json.stepUpToken, json.expiresAt);
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({
        type: 'success',
        text: 'Mot de passe propriétaire mis à jour et sécurisé. Les anciennes sessions ont été révoquées.',
      });
      onNotify('Mot de passe propriétaire sécurisé.');
      await loadOverview();
    } finally {
      setIsSavingAction(false);
    }
  };

  const filteredLogs = (data?.logs || []).filter((log) =>
    severityFilter === 'all' ? true : log.severity === severityFilter
  );

  return (
    <div className="space-y-4 animate-in fade-in">
      {/* En-tête statut Propriétaire Unique */}
      <div className="bg-gradient-to-br from-[#04142e] to-[#0044B4] text-white rounded-3xl p-5 sm:p-6 border border-blue-500/30 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight">
                Sécurité & Contrôle exclusif Propriétaire
              </h2>
              <p className="text-xs text-sky-100/85">
                Rôle <strong>OWNER</strong> unique vérifié côté serveur par identifiant de compte protégé.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadOverview}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-extrabold flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
            <div className="text-[11px] text-sky-100/80 font-bold">Accès bloqués (24h)</div>
            <div className="text-xl font-black tabular-nums">
              {data?.stats?.blockedUnauthorized24h ?? 0}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
            <div className="text-[11px] text-sky-100/80 font-bold">Alertes critiques (24h)</div>
            <div className="text-xl font-black text-amber-300 tabular-nums">
              {data?.stats?.criticalCount24h ?? 0}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
            <div className="text-[11px] text-sky-100/80 font-bold">Consultations messages</div>
            <div className="text-xl font-black tabular-nums">
              {data?.stats?.conversationAccess24h ?? 0}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
            <div className="text-[11px] text-sky-100/80 font-bold">Total journaux</div>
            <div className="text-xl font-black tabular-nums">{data?.stats?.total ?? 0}</div>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 border text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/35 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-500/15 dark:border-rose-500/35 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Authentification renforcée (Step-Up) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {data?.stepUp?.active ? (
                <Unlock className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              )}
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Authentification renforcée
              </h3>
            </div>
            <span
              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                data?.stepUp?.active
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
              }`}
            >
              {data?.stepUp?.active ? 'Déverrouillé' : 'Verrouillé'}
            </span>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Exigée pour les actions sensibles : suppression de comptes ou de conversations, envoi d’annonces à tous les membres, notifications globales, publication de mises à jour et modification des paramètres de sécurité.
          </p>

          {data?.stepUp?.active ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" />
                <span>Actif jusqu’à {formatAbidjanDate(data.stepUp.expiresAt)} UTC+0</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    clearOwnerStepUp();
                    loadOverview();
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black text-slate-800 dark:text-white transition"
                >
                  Reverrouiller maintenant
                </button>
                <button
                  type="button"
                  disabled={isSavingAction}
                  onClick={handleToggleStepUpSetting}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/15 dark:hover:bg-sky-500/25 text-xs font-black text-[#0044B4] dark:text-sky-200 transition"
                >
                  {data.settings.requireStepUpForSensitiveActions
                    ? 'Désactiver l’exigence'
                    : 'Activer l’exigence'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleVerifyStepUp} className="space-y-2.5">
              <input
                type="password"
                value={stepUpSecret}
                onChange={(e) => setStepUpSecret(e.target.value)}
                placeholder="Mot de passe propriétaire ou code PIN serveur"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0044B4]"
              />
              <button
                type="submit"
                disabled={isVerifying || !stepUpSecret.trim()}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#0044B4] hover:bg-[#003a99] text-white text-xs font-black flex items-center justify-center gap-2 transition disabled:opacity-60"
              >
                {isVerifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                <span>Déverrouiller les actions sensibles</span>
              </button>
            </form>
          )}
        </div>

        {/* Protection du compte & sessions */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#0044B4] dark:text-sky-300" />
            <span>Protection du compte propriétaire</span>
          </h3>

          <form onSubmit={handleChangePassword} className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nouveau mot de passe (min. 6 car.)"
                className="min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirmer le mot de passe"
                className="min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={isSavingAction || !newPassword}
              className="w-full min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-black transition disabled:opacity-60"
            >
              Changer et chiffrer le mot de passe
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {data?.owner?.passwordHashedScrypt
                ? 'Mot de passe chiffré (scrypt salé).'
                : 'Connectez-vous ou changez-le pour finaliser le chiffrement renforcé.'}
            </div>
            <button
              type="button"
              disabled={isSavingAction}
              onClick={handleRevokeAllSessions}
              className="min-h-[38px] px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-200 text-xs font-black flex items-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Fermer les autres sessions</span>
            </button>
          </div>
        </div>
      </div>

      {/* Journal d'audit administratif */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="w-5 h-5 text-[#0044B4] dark:text-sky-300" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Journal des accès et événements de sécurité
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            {(['all', 'critical', 'warning', 'info'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setSeverityFilter(lvl)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition ${
                  severityFilter === lvl
                    ? 'bg-[#0044B4] text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {lvl === 'all' ? 'Tout' : lvl === 'critical' ? 'Critique' : lvl === 'warning' ? 'Alerte' : 'Info'}
              </button>
            ))}
          </div>
        </div>

        {isLoading && filteredLogs.length === 0 ? (
          <div className="py-8 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#0044B4] mx-auto" />
          </div>
        ) : filteredLogs.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
            Aucun événement enregistré pour ce filtre.
          </p>
        ) : (
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-2xl p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/60 flex flex-wrap items-start justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${
                        log.severity === 'critical'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                          : log.severity === 'warning'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'bg-sky-100 text-[#0044B4] dark:bg-sky-500/20 dark:text-sky-200'
                      }`}
                    >
                      {log.severity}
                    </span>
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {log.summary}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {log.route ? `${log.method || ''} ${log.route} · ` : ''}
                    Acteur : {log.actorId || 'Anonyme'}
                    {log.ip ? ` · IP ${log.ip}` : ''}
                  </div>
                </div>
                <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                  {formatAbidjanDate(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
