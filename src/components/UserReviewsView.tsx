import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Edit3, MessageSquare, Star, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export interface UserReviewItem {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
  isEdited: boolean;
  isMine: boolean;
}

export interface ReviewsOverviewPayload {
  averageRating: number;
  totalReviews: number;
  distribution: Record<string, number>;
  reviews: UserReviewItem[];
  myReview: UserReviewItem | null;
}

interface UserReviewsViewProps {
  onBack: () => void;
}

function formatReviewDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      timeZone: 'Africa/Abidjan',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

const StarRow: React.FC<{ rating: number; size?: 'sm' | 'md' }> = ({ rating, size = 'sm' }) => {
  const cls = size === 'md' ? 'w-5 h-5' : 'w-3.5 h-3.5';
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} sur 5 étoiles`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${cls} ${
            n <= rating
              ? 'fill-amber-400 text-amber-400'
              : 'text-slate-300 dark:text-slate-600'
          }`}
        />
      ))}
    </div>
  );
};

const RATING_LABELS: Record<number, string> = {
  1: 'Très déçu',
  2: 'Décevant',
  3: 'Correct',
  4: 'Très bien',
  5: 'Excellent',
};

export const UserReviewsView: React.FC<UserReviewsViewProps> = ({ onBack }) => {
  const { user, authFetch, openAuthModal } = useAuth();
  const [data, setData] = useState<ReviewsOverviewPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedRating, setSelectedRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>('');
  const [isEditingExisting, setIsEditingExisting] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadReviews = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await authFetch('/api/reviews', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.success) {
        const payload = json as ReviewsOverviewPayload;
        setData(payload);
        if (payload.myReview) {
          setSelectedRating(payload.myReview.rating);
          setComment(payload.myReview.comment);
          setIsEditingExisting(false);
        } else {
          setIsEditingExisting(true);
        }
      }
    } catch {
      // ignore transient error
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!user) {
      openAuthModal();
      return;
    }

    const trimmed = comment.trim();
    if (trimmed.length < 3) {
      setFeedback({ type: 'error', text: 'Veuillez écrire un commentaire d’au moins 3 caractères.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const hasExisting = Boolean(data?.myReview);
      const res = await authFetch(hasExisting ? '/api/reviews/me' : '/api/reviews', {
        method: hasExisting ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: selectedRating, comment: trimmed }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFeedback({
          type: 'error',
          text: json?.error || "Impossible d'enregistrer votre avis pour le moment.",
        });
        return;
      }

      setData(json as ReviewsOverviewPayload);
      setIsEditingExisting(false);
      setFeedback({
        type: 'success',
        text: json.updated
          ? 'Votre avis a bien été modifié.'
          : 'Merci ! Votre avis a bien été publié.',
      });
    } catch {
      setFeedback({ type: 'error', text: 'Erreur réseau. Veuillez réessayer.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const average = data?.averageRating ?? 0;
  const total = data?.totalReviews ?? 0;
  const activeStars = hoverRating || selectedRating;

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-5 pt-4 pb-10 space-y-4">
      {/* En-tête */}
      <div className="rounded-[24px] bg-gradient-to-r from-[#061329] via-[#0B204A] to-[#0284C7] text-white border border-amber-400/35 p-4 shadow-lg flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Retour aux paramètres"
          className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center shrink-0 transition"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/45 flex items-center justify-center shrink-0">
          <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
        </div>

        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-black truncate">Avis des utilisateurs</h1>
          <p className="text-xs text-sky-100/85 truncate">
            Notes et commentaires vérifiés de la communauté DENJXZ12 BET
          </p>
        </div>
      </div>

      {/* Note moyenne globale + Répartition */}
      <div className="rounded-[24px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="text-center sm:text-left sm:pr-5 sm:border-r border-slate-100 dark:border-blue-900/60 shrink-0">
            <div className="text-4xl font-black font-mono text-slate-900 dark:text-white tabular-nums">
              {total > 0 ? average.toFixed(1) : '—'}
              <span className="text-lg text-slate-400 font-bold"> / 5</span>
            </div>
            <div className="mt-1">
              <StarRow rating={Math.round(average)} size="md" />
            </div>
            <div className="text-xs font-bold text-slate-500 dark:text-sky-200/75 mt-1.5 tabular-nums">
              {total} avis publié{total > 1 ? 's' : ''}
            </div>
          </div>

          <div className="flex-1 space-y-1.5">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = Number(data?.distribution?.[String(star)] || 0);
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-2 text-xs">
                  <span className="w-7 font-bold text-slate-600 dark:text-sky-200/80 flex items-center gap-0.5 tabular-nums">
                    {star}
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-[#081736] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-500 transition-all duration-500"
                    />
                  </div>
                  <span className="w-8 text-right font-mono font-bold text-[11px] text-slate-500 dark:text-sky-200/70 tabular-nums">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Formulaire de publication / modification de mon avis */}
      <div className="rounded-[24px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 p-5 shadow-sm space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#0EA5E9] dark:text-amber-300" />
            <span>{data?.myReview ? 'Votre avis publié' : 'Laisser un avis'}</span>
          </h2>
          {data?.myReview && !isEditingExisting && (
            <button
              type="button"
              onClick={() => {
                setSelectedRating(data.myReview!.rating);
                setComment(data.myReview!.comment);
                setIsEditingExisting(true);
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-[#081736] border border-sky-200 dark:border-blue-700/60 text-xs font-bold text-[#0284C7] dark:text-amber-300 hover:bg-sky-100 transition"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Modifier</span>
            </button>
          )}
        </div>

        {!user ? (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#081736] text-center space-y-2.5">
            <p className="text-xs text-slate-600 dark:text-sky-200/80">
              Connectez-vous pour noter DENJXZ12 BET et partager votre commentaire.
            </p>
            <button
              type="button"
              onClick={openAuthModal}
              className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] text-white text-xs font-black"
            >
              Se connecter
            </button>
          </div>
        ) : data?.myReview && !isEditingExisting ? (
          <div className="rounded-xl bg-amber-50/60 dark:bg-amber-950/25 border border-amber-300/60 dark:border-amber-400/35 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <StarRow rating={data.myReview.rating} size="md" />
              <span className="text-[11px] font-semibold text-slate-500 dark:text-sky-200/70">
                {formatReviewDate(data.myReview.updatedAt)}
                {data.myReview.isEdited ? ' · modifié' : ''}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
              {data.myReview.comment}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="flex flex-col items-center sm:items-start gap-1.5">
              <span className="text-xs font-bold text-slate-600 dark:text-sky-200/80">
                Votre note :
              </span>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setSelectedRating(star)}
                    aria-label={`${star} étoile${star > 1 ? 's' : ''}`}
                    className="p-1.5 rounded-xl hover:bg-amber-50 dark:hover:bg-amber-500/10 transition active:scale-95"
                  >
                    <Star
                      className={`w-8 h-8 transition-colors ${
                        star <= activeStars
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300 dark:text-slate-600'
                      }`}
                    />
                  </button>
                ))}
                <span className="text-xs font-black text-amber-600 dark:text-amber-300 ml-1">
                  {RATING_LABELS[activeStars] || ''}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                maxLength={800}
                placeholder="Partagez votre expérience avec DENJXZ12 BET…"
                className="w-full rounded-2xl bg-slate-50 dark:bg-[#081736] border border-sky-200/90 dark:border-blue-800/70 p-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/40"
              />
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>1 seul avis actif par compte (modifiable à tout moment)</span>
                <span className="tabular-nums">{comment.length}/800</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:brightness-105 text-slate-950 text-xs font-black shadow-sm transition active:scale-95 disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Enregistrement…'
                  : data?.myReview
                  ? 'Enregistrer la modification'
                  : 'Publier mon avis'}
              </button>
              {data?.myReview && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRating(data.myReview!.rating);
                    setComment(data.myReview!.comment);
                    setIsEditingExisting(false);
                    setFeedback(null);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-[#081736] text-slate-600 dark:text-sky-200 text-xs font-bold"
                >
                  Annuler
                </button>
              )}
            </div>
          </form>
        )}

        {feedback && (
          <div
            className={`rounded-xl p-3 text-xs font-bold flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-500/40'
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
      </div>

      {/* Liste des avis publiés */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-sky-200/75 px-1">
          Tous les avis ({total})
        </h2>

        {isLoading ? (
          <div className="space-y-2.5">
            <div className="h-24 rounded-2xl bg-white/80 dark:bg-[#061329] animate-pulse" />
            <div className="h-24 rounded-2xl bg-white/80 dark:bg-[#061329] animate-pulse" />
          </div>
        ) : !data || data.reviews.length === 0 ? (
          <div className="rounded-2xl bg-white/95 dark:bg-[#061329] border border-dashed border-sky-200 dark:border-blue-800/70 p-6 text-center space-y-1">
            <p className="text-sm font-black text-slate-800 dark:text-white">
              Aucun avis publié pour le moment
            </p>
            <p className="text-xs text-slate-500 dark:text-sky-200/75">
              Soyez le premier membre à noter DENJXZ12 BET !
            </p>
          </div>
        ) : (
          data.reviews.map((rev) => (
            <article
              key={rev.id}
              className={`rounded-2xl bg-white/95 dark:bg-[#061329] border p-4 shadow-xs space-y-2 ${
                rev.isMine
                  ? 'border-amber-300/80 dark:border-amber-400/45'
                  : 'border-sky-200/70 dark:border-blue-800/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                      {rev.authorName}
                    </span>
                    {rev.isMine && (
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-700 dark:text-amber-300 border border-amber-400/35 shrink-0">
                        Vous
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5">
                    <StarRow rating={rev.rating} />
                  </div>
                </div>

                <span className="text-[11px] font-semibold text-slate-400 dark:text-sky-200/60 shrink-0 text-right">
                  {formatReviewDate(rev.updatedAt)}
                  {rev.isEdited && <span className="block text-[10px]">modifié</span>}
                </span>
              </div>

              <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                {rev.comment}
              </p>
            </article>
          ))
        )}
      </div>
    </div>
  );
};
