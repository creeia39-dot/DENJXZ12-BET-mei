import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Star, Trash2 } from 'lucide-react';

interface AdminReviewItem {
  id: string;
  userId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
  isEdited: boolean;
}

interface AdminReviewsPayload {
  averageRating: number;
  totalReviews: number;
  reviews: AdminReviewItem[];
}

interface AdminReviewsPanelProps {
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

function formatDateTime(iso: string): string {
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

export const AdminReviewsPanel: React.FC<AdminReviewsPanelProps> = ({
  authFetch,
  onNotify,
}) => {
  const [payload, setPayload] = useState<AdminReviewsPayload>({
    averageRating: 0,
    totalReviews: 0,
    reviews: [],
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await authFetch('/api/admin/reviews', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success) {
        setPayload({
          averageRating: Number(data.averageRating) || 0,
          totalReviews: Number(data.totalReviews) || 0,
          reviews: Array.isArray(data.reviews) ? data.reviews : [],
        });
      }
    } catch {
      onNotify('Impossible de charger les avis utilisateurs.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch, onNotify]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const handleDelete = async (reviewId: string) => {
    try {
      const res = await authFetch(`/api/admin/reviews/${encodeURIComponent(reviewId)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        onNotify(data?.error || 'Suppression impossible.', 'error');
        return;
      }
      setPayload({
        averageRating: Number(data.averageRating) || 0,
        totalReviews: Number(data.totalReviews) || 0,
        reviews: Array.isArray(data.reviews) ? data.reviews : [],
      });
      setConfirmDeleteId(null);
      onNotify('Avis supprimé et moyenne mise à jour.', 'success');
    } catch {
      onNotify('Erreur réseau.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
            <span>Modération des avis utilisateurs</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Consultez tous les commentaires publiés et supprimez les avis abusifs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadReviews()}
          className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Statistiques globales */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#061329] border border-slate-200 dark:border-blue-800/60 p-4">
          <span className="text-[11px] font-bold text-slate-500 uppercase block">
            Note moyenne
          </span>
          <span className="text-2xl font-black font-mono text-amber-500 tabular-nums">
            {payload.totalReviews > 0 ? `${payload.averageRating.toFixed(1)} / 5` : '—'}
          </span>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#061329] border border-slate-200 dark:border-blue-800/60 p-4">
          <span className="text-[11px] font-bold text-slate-500 uppercase block">
            Total d&apos;avis
          </span>
          <span className="text-2xl font-black font-mono text-slate-900 dark:text-white tabular-nums">
            {payload.totalReviews}
          </span>
        </div>
      </div>

      {/* Liste */}
      {isLoading ? (
        <div className="h-24 rounded-2xl bg-slate-100 dark:bg-[#061329] animate-pulse" />
      ) : payload.reviews.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#061329] border border-dashed border-slate-300 dark:border-blue-800/60 p-6 text-center text-xs text-slate-500">
          Aucun avis utilisateur publié pour le moment.
        </div>
      ) : (
        <div className="space-y-2.5">
          {payload.reviews.map((rev) => (
            <div
              key={rev.id}
              className="rounded-2xl bg-white dark:bg-[#061329] border border-slate-200 dark:border-blue-800/60 p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {rev.authorName}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <div className="inline-flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            n <= rev.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {formatDateTime(rev.updatedAt)}
                      {rev.isEdited ? ' · modifié' : ''}
                    </span>
                  </div>
                </div>

                {confirmDeleteId === rev.id ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleDelete(rev.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-black"
                    >
                      Supprimer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-bold"
                    >
                      Annuler
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(rev.id)}
                    aria-label="Supprimer cet avis"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                {rev.comment}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
