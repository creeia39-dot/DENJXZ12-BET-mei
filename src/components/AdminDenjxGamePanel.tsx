import React, { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  Plus,
  Trash2,
  Power,
  Users,
  FileBarChart2,
  Layers,
  AlertTriangle,
  Gamepad2,
} from 'lucide-react';
import {
  DenjxGameAdminOverviewResponse,
  DenjxGameAdminUserActivity,
  DenjxGameAnalysisSnapshot,
  DenjxGameModuleConfig,
} from '../types/denjxgame';
import { getDenjxGameLogo } from '../utils/denjxGameLogos';

interface AdminDenjxGamePanelProps {
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  onNotify: (msg: string) => void;
}

type AdminSubTab = 'MODULES' | 'ANALYSES' | 'USERS';

function getDisplayName(id: string, name: string): string {
  if (id === 'crash') return 'Pronostics Crash';
  return name;
}

const AdminGameLogo: React.FC<{ gameId: string; gameName: string }> = ({ gameId, gameName }) => {
  const [failed, setFailed] = useState(false);
  const logo = getDenjxGameLogo(gameId, gameName);
  if (!logo || failed) {
    return (
      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
        <Gamepad2 className="w-5 h-5 text-slate-500 dark:text-slate-400" />
      </div>
    );
  }
  return (
    <div
      className="w-10 h-10 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 shadow-xs"
      style={{ background: logo.fallbackBg }}
    >
      <img
        src={logo.src}
        alt={logo.alt}
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${logo.imgClassName || ''}`}
      />
    </div>
  );
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'Jamais';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'N/D';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const AdminDenjxGamePanel: React.FC<AdminDenjxGamePanelProps> = ({
  authFetch,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('MODULES');
  const [modules, setModules] = useState<DenjxGameModuleConfig[]>([]);
  const [analyses, setAnalyses] = useState<DenjxGameAnalysisSnapshot[]>([]);
  const [users, setUsers] = useState<DenjxGameAdminUserActivity[]>([]);
  const [stats, setStats] = useState<DenjxGameAdminOverviewResponse['stats'] | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchUsers, setSearchUsers] = useState<string>('');

  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newShortTag, setNewShortTag] = useState<string>('');
  const [newProvider, setNewProvider] = useState<string>('');
  const [newRtp, setNewRtp] = useState<string>('');
  const [newDescription, setNewDescription] = useState<string>('');
  const [isCreating, setIsCreating] = useState<boolean>(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/admin/denjxgame/overview', {
        headers: { Accept: 'application/json' },
      });
      const data: DenjxGameAdminOverviewResponse = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error((data as any)?.error || 'Impossible de charger l’administration DENJXGAME.');
      }
      setModules(data.modules || []);
      setAnalyses(data.analyses || []);
      setUsers(data.users || []);
      setStats(data.stats || null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur réseau.');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleToggleModule = async (mod: DenjxGameModuleConfig) => {
    try {
      const res = await authFetch(`/api/admin/denjxgame/modules/${encodeURIComponent(mod.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !mod.enabled }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Modification refusée.');
      }
      setModules((prev) => prev.map((m) => (m.id === mod.id ? data.module : m)));
      onNotify(`${mod.name} ${!mod.enabled ? 'activé' : 'désactivé'}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de modifier le module.');
    }
  };

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || isCreating) return;
    setIsCreating(true);
    setErrorMsg(null);
    try {
      const rtpParsed = newRtp.trim() ? Number(newRtp.replace(',', '.')) : undefined;
      const res = await authFetch('/api/admin/denjxgame/modules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          shortTag: newShortTag.trim() || undefined,
          provider: newProvider.trim() || undefined,
          description: newDescription.trim() || undefined,
          theoreticalRtpPct: rtpParsed && Number.isFinite(rtpParsed) ? rtpParsed : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Création impossible.');
      }
      setNewName('');
      setNewShortTag('');
      setNewProvider('');
      setNewRtp('');
      setNewDescription('');
      setShowAddForm(false);
      onNotify(`Module ${data.module?.name} ajouté.`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la création.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteModule = async (mod: DenjxGameModuleConfig) => {
    if (mod.isCore) return;
    try {
      const res = await authFetch(`/api/admin/denjxgame/modules/${encodeURIComponent(mod.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Suppression refusée.');
      }
      setModules((prev) => prev.filter((m) => m.id !== mod.id));
      onNotify(`Module ${mod.name} supprimé.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur suppression.');
    }
  };

  const handleDeleteAnalysis = async (id: string) => {
    try {
      const res = await authFetch(`/api/admin/denjxgame/analyses/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Suppression impossible.');
      }
      setAnalyses((prev) => prev.filter((a) => a.id !== id));
      onNotify('Analyse supprimée.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur suppression analyse.');
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchUsers.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Administration DENJXGAME
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Activez ou désactivez les jeux, gérez les modules compatibles, consultez les analyses et l’activité des membres.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 transition whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* KPIs */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Modules actifs</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {stats.enabledModules}/{stats.totalModules}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Analyses enregistrées</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {stats.totalAnalyses}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Membres inscrits</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {stats.totalUsers}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Membres avec historique</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {stats.activeUsersWithGameData}
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Sous-onglets */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setSubTab('MODULES')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            subTab === 'MODULES'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Jeux &amp; Modules ({modules.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('ANALYSES')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            subTab === 'ANALYSES'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FileBarChart2 className="w-3.5 h-3.5" />
          <span>Analyses ({analyses.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('USERS')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            subTab === 'USERS'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Utilisateurs ({users.length})</span>
        </button>
      </div>

      {/* SECTION 1 : MODULES */}
      {subTab === 'MODULES' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-[#0756C9] hover:bg-[#0645A5] text-white text-xs font-semibold transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{showAddForm ? 'Fermer le formulaire' : 'Ajouter un jeu compatible'}</span>
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleCreateModule}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Nouveau module compatible
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nom du jeu (ex: Mines, Dice, Limbo)"
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={newShortTag}
                  onChange={(e) => setNewShortTag(e.target.value)}
                  placeholder="Catégorie courte (ex: Multiplicateur)"
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={newProvider}
                  onChange={(e) => setNewProvider(e.target.value)}
                  placeholder="Éditeur (optionnel)"
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={newRtp}
                  onChange={(e) => setNewRtp(e.target.value)}
                  placeholder="RTP théorique % (optionnel, ex: 97)"
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white font-mono"
                />
              </div>
              <textarea
                rows={2}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Description du module..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isCreating || !newName.trim()}
                  className="px-4 py-2 rounded-lg bg-[#0756C9] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {isCreating ? 'Ajout...' : 'Créer le module'}
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            {modules.map((mod) => {
              const title = getDisplayName(mod.id, mod.name);
              return (
              <div
                key={mod.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AdminGameLogo gameId={mod.id} gameName={title} />
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <span>{title}</span>
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        · {mod.provider}
                        {mod.isCore ? ' · Module principal' : ' · Module compatible'}
                        {' · '}
                        <span className={mod.enabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>
                          {mod.enabled ? 'Actif' : 'Désactivé'}
                        </span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xl">
                      {mod.sourceLabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleModule(mod)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border text-xs font-semibold transition whitespace-nowrap ${
                      mod.enabled
                        ? 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{mod.enabled ? 'Désactiver' : 'Activer'}</span>
                  </button>

                  {!mod.isCore && (
                    <button
                      type="button"
                      onClick={() => handleDeleteModule(mod)}
                      aria-label={`Supprimer ${mod.name}`}
                      className="inline-flex items-center justify-center p-2 min-h-[38px] min-w-[38px] rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2 : ANALYSES */}
      {subTab === 'ANALYSES' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          {analyses.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Aucune analyse enregistrée pour le moment. Cliquez sur « Actualiser l’analyse » dans DENJXGAME pour générer un rapport.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Jeu</th>
                    <th className="py-3 px-4">Échantillon</th>
                    <th className="py-3 px-4">Fiabilité</th>
                    <th className="py-3 px-4">Moteur</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {analyses.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDate(a.analyzedAt)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <AdminGameLogo gameId={a.gameId} gameName={getDisplayName(a.gameId, a.gameName)} />
                          <span>{getDisplayName(a.gameId, a.gameName)}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {a.sampleSize.toLocaleString('fr-FR')}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {a.reliabilityLabel}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {a.engineMode === 'GEMINI_ASSISTED' ? 'IA + Stats' : 'Statistique'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteAnalysis(a.id)}
                          aria-label="Supprimer l’analyse"
                          className="p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SECTION 3 : UTILISATEURS */}
      {subTab === 'USERS' && (
        <div className="space-y-3">
          <input
            type="search"
            value={searchUsers}
            onChange={(e) => setSearchUsers(e.target.value)}
            placeholder="Rechercher un utilisateur..."
            className="w-full sm:w-80 min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
          />

          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            {filteredUsers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Aucun utilisateur trouvé.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Utilisateur</th>
                      <th className="py-3 px-4">Statut</th>
                      <th className="py-3 px-4 text-right">Crash</th>
                      <th className="py-3 px-4 text-right">Fortune</th>
                      <th className="py-3 px-4 text-right">DENJXGAME</th>
                      <th className="py-3 px-4 text-right">Analyses</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-white">{u.name}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">{u.email}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {u.status}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {u.crashEntriesCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {u.fortuneRoundsCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {u.denjxCustomEntriesCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {u.analysesCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
