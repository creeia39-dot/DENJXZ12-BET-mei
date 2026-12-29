import React, { useState, useEffect } from 'react';
import {
  Crown,
  CalendarClock,
  PauseCircle,
  PlayCircle,
  Save,
  RotateCcw,
  ShieldCheck,
  Tag,
  CheckCircle2,
} from 'lucide-react';
import { VipCampaignConfig } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_VIP_CAMPAIGN_CONFIG,
  normalizeVipCampaignConfig,
  computeEffectiveVipPlans,
  formatAbidjanDateTime,
  toAbidjanDateTimeInputValue,
  fromAbidjanDateTimeInputValue,
  sanitizeBasePriceFCFA,
} from '../utils/vipPricing';

interface AdminVipCampaignPanelProps {
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  onNotify: (msg: string) => void;
}

export const AdminVipCampaignPanel: React.FC<AdminVipCampaignPanelProps> = ({
  authFetch,
  onNotify,
}) => {
  const { vipConfig, refreshVipConfig } = useAuth();
  const [draft, setDraft] = useState<VipCampaignConfig>(() =>
    normalizeVipCampaignConfig(vipConfig)
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const loadConfig = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/vip-config', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.success && data.config) {
          setDraft(normalizeVipCampaignConfig(data.config));
        }
      }
    } catch {
      // fallback to context config
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  const effectivePlans = computeEffectiveVipPlans(draft);

  const updatePlanField = (
    planId: string,
    patch: Partial<{ label: string; basePriceFCFA: number }>
  ) => {
    setDraft((prev) => ({
      ...prev,
      plans: prev.plans.map((p) =>
        p.id === planId
          ? {
              ...p,
              ...patch,
              basePriceFCFA:
                patch.basePriceFCFA !== undefined
                  ? sanitizeBasePriceFCFA(patch.basePriceFCFA, p.basePriceFCFA)
                  : p.basePriceFCFA,
              discountPercent: 0,
            }
          : p
      ),
    }));
  };

  const saveConfigToServer = async (configToSave: VipCampaignConfig, successMsg: string) => {
    setIsSaving(true);
    try {
      const normalized = normalizeVipCampaignConfig(configToSave);
      const res = await authFetch('/api/admin/vip-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalized),
      });
      const data = await res.json();
      if (res.ok && data?.success && data.config) {
        const clean = normalizeVipCampaignConfig(data.config);
        setDraft(clean);
        await refreshVipConfig();
        window.dispatchEvent(new Event('denjxz_vip_config_updated'));
        onNotify(successMsg);
      } else {
        onNotify(data?.error || 'Erreur lors de la sauvegarde de la configuration VIP.');
      }
    } catch {
      onNotify('Erreur réseau lors de la sauvegarde VIP.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveConfigToServer(
      draft,
      draft.subscriptionsEnabled
        ? '✅ Abonnements VIP et tarifs permanents enregistrés !'
        : '⏸️ Abonnements VIP suspendus et configuration enregistrée !'
    );
  };

  const handleQuickToggleEnabled = async () => {
    const nextState = !draft.subscriptionsEnabled;
    const nextConfig: VipCampaignConfig = {
      ...draft,
      subscriptionsEnabled: nextState,
      autoReactivateEnabled: nextState ? false : draft.autoReactivateEnabled,
    };
    setDraft(nextConfig);
    await saveConfigToServer(
      nextConfig,
      nextState
        ? '👑 Abonnements VIP réactivés avec les tarifs permanents !'
        : '⏸️ Abonnements VIP et paiements suspendus temporairement.'
    );
  };

  const handleResetDefaults = () => {
    setDraft(normalizeVipCampaignConfig(DEFAULT_VIP_CAMPAIGN_CONFIG));
    onNotify('🔄 Tarifs permanents par défaut préparés (cliquez sur Enregistrer pour appliquer).');
  };

  return (
    <div className="space-y-5 animate-in fade-in">
      {/* Carte Statut Principal : Activation / Désactivation */}
      <div
        className={`rounded-3xl p-5 sm:p-6 border shadow-sm space-y-4 ${
          draft.subscriptionsEnabled
            ? 'bg-gradient-to-br from-[#040E24] via-[#0B204A] to-[#020817] border-sky-400/45 text-white'
            : 'bg-gradient-to-br from-[#061329] via-[#081736] to-[#020817] border-amber-400/50 text-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                draft.subscriptionsEnabled
                  ? 'bg-sky-500/20 border-sky-400/45 text-sky-300'
                  : 'bg-amber-500/20 border-amber-400/45 text-amber-300'
              }`}
            >
              {draft.subscriptionsEnabled ? (
                <PlayCircle className="w-6 h-6" />
              ) : (
                <PauseCircle className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-black tracking-tight">
                  Contrôle des Abonnements VIP
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    draft.subscriptionsEnabled
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  {draft.subscriptionsEnabled ? 'ACTIFS / OUVERTS' : 'SUSPENDUS'}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {draft.subscriptionsEnabled
                  ? 'Les boutons d’achat VIP et les tarifs permanents sont visibles pour les utilisateurs.'
                  : 'Paiements suspendus et boutons d’achat masqués. Les comptes VIP actuels restent 100% actifs.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSaving || isLoading}
            onClick={handleQuickToggleEnabled}
            className={`px-4 py-2.5 rounded-2xl font-black text-xs flex items-center gap-2 shadow-md transition active:scale-95 disabled:opacity-60 ${
              draft.subscriptionsEnabled
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            {draft.subscriptionsEnabled ? (
              <>
                <PauseCircle className="w-4 h-4" />
                <span>Désactiver / Suspendre VIP</span>
              </>
            ) : (
              <>
                <PlayCircle className="w-4 h-4" />
                <span>Réactiver les Abonnements VIP</span>
              </>
            )}
          </button>
        </div>

        <div className="rounded-2xl bg-black/25 border border-white/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2 text-emerald-300 font-bold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Protection garantie : aucun compte VIP existant ni aucune donnée d&apos;abonné ne sont supprimés.</span>
          </span>
          {!draft.subscriptionsEnabled && draft.autoReactivateEnabled && draft.reactivationScheduledAt && (
            <span className="text-amber-300 font-mono text-[11px] font-bold">
              ⏰ Réouverture auto : {formatAbidjanDateTime(draft.reactivationScheduledAt)}
            </span>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Section 1 : Message de suspension & Programmation de réactivation */}
        <div className="bg-white dark:bg-[#061329] rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-blue-800/60 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-blue-900/50">
            <CalendarClock className="w-5 h-5 text-blue-600 dark:text-sky-400" />
            <div>
              <h4 className="font-black text-sm sm:text-base text-slate-900 dark:text-white">
                Suspension &amp; Date de Réactivation Automatique (Africa/Abidjan)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Personnalisez le message affiché en cas de suspension temporaire et programmez une éventuelle réouverture automatique.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start text-xs">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Message affiché pendant la suspension temporaire
              </label>
              <textarea
                rows={3}
                value={draft.suspensionMessage}
                onChange={(e) => setDraft({ ...draft, suspensionMessage: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium outline-hidden focus:border-blue-500"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="font-black text-slate-800 dark:text-white">
                  Activer la réouverture automatique
                </span>
                <input
                  type="checkbox"
                  checked={draft.autoReactivateEnabled}
                  onChange={(e) =>
                    setDraft({ ...draft, autoReactivateEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                />
              </label>

              <div>
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                  Date &amp; heure de réactivation (Abidjan UTC+0)
                </label>
                <input
                  type="datetime-local"
                  value={toAbidjanDateTimeInputValue(draft.reactivationScheduledAt)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      reactivationScheduledAt: fromAbidjanDateTimeInputValue(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      autoReactivateEnabled: true,
                      reactivationScheduledAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-[11px]"
                >
                  +24 heures
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      autoReactivateEnabled: true,
                      reactivationScheduledAt: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-[11px]"
                >
                  +48 heures
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Section 2 : Tarifs Permanents des Abonnements VIP */}
        <div className="bg-white dark:bg-[#061329] rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-blue-800/60 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-blue-900/50">
            <div className="flex items-center gap-2.5">
              <Crown className="w-5 h-5 text-amber-500 dark:text-amber-400" />
              <div>
                <h4 className="font-black text-sm sm:text-base text-slate-900 dark:text-white">
                  Tarifs Permanents des Abonnements VIP
                </h4>
                <p className="text-xs text-slate-500 dark:text-sky-200/75">
                  Gérez les 6 formules normales et permanentes affichées sur les pages d&apos;abonnement et de paiement.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {effectivePlans.map((plan) => (
              <div
                key={plan.id}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>{plan.emoji} {plan.label}</span>
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 dark:text-sky-200/75">
                    {plan.durationDays ? `${plan.durationDays} jours` : 'Illimité'}
                  </span>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-sky-200/75 block mb-1">
                    Nom de la formule
                  </label>
                  <input
                    type="text"
                    value={plan.label}
                    onChange={(e) => updatePlanField(plan.id, { label: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-blue-800/60 bg-white dark:bg-[#040E24] font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-sky-200/75 block mb-1">
                    Tarif permanent (FCFA)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={plan.basePriceFCFA}
                    onChange={(e) =>
                      updatePlanField(plan.id, { basePriceFCFA: Number(e.target.value) })
                    }
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-blue-800/60 bg-white dark:bg-[#040E24] font-mono font-black text-slate-900 dark:text-white"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-[#040E24] border border-sky-200 dark:border-sky-400/35 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-sky-200/75 flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-sky-500" />
                    <span>Prix affiché :</span>
                  </span>
                  <span className="text-sm font-black text-blue-600 dark:text-amber-300 font-mono">
                    {plan.finalPriceFCFA.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-blue-900/50">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#081736] hover:bg-slate-200 dark:hover:bg-[#0B204A] text-slate-700 dark:text-sky-100 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Réinitialiser les tarifs</span>
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg transition disabled:opacity-60"
            >
              {isSaving ? (
                <span>Enregistrement...</span>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Enregistrer la Configuration VIP</span>
                  <CheckCircle2 className="w-4 h-4 text-amber-300" />
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
