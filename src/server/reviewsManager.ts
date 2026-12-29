import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { UserAccount } from '../types';

const DATA_DIR = path.join(process.cwd(), 'data');
const REVIEWS_FILE = path.join(DATA_DIR, 'user_reviews.json');

export interface StoredUserReview {
  id: string;
  userId: string;
  authorName: string;
  rating: number; // 1..5
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUserReview {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
  isEdited: boolean;
  isMine: boolean;
}

export interface AdminUserReview extends StoredUserReview {
  isEdited: boolean;
}

export interface ReviewsStatsPayload {
  averageRating: number;
  totalReviews: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface PublicReviewsResponse extends ReviewsStatsPayload {
  reviews: PublicUserReview[];
  myReview: PublicUserReview | null;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadReviews(): StoredUserReview[] {
  ensureDataDir();
  try {
    if (!fs.existsSync(REVIEWS_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(REVIEWS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveReviews(reviews: StoredUserReview[]): void {
  ensureDataDir();
  const tmpFile = `${REVIEWS_FILE}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(reviews, null, 2), 'utf-8');
  fs.renameSync(tmpFile, REVIEWS_FILE);
}

function sanitizeComment(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, 800);
}

function sanitizeAuthorName(user: UserAccount): string {
  const raw = String(user.name || '').trim();
  if (raw) return raw.slice(0, 60);
  const emailPrefix = String(user.email || '').split('@')[0]?.trim();
  return emailPrefix ? emailPrefix.slice(0, 40) : 'Membre';
}

export function computeReviewsStats(reviews: StoredUserReview[]): ReviewsStatsPayload {
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  if (reviews.length === 0) {
    return { averageRating: 0, totalReviews: 0, distribution };
  }

  let sum = 0;
  for (const r of reviews) {
    const rating = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 0))) as 1 | 2 | 3 | 4 | 5;
    distribution[rating] += 1;
    sum += rating;
  }

  const averageRating = Math.round((sum / reviews.length) * 10) / 10;
  return {
    averageRating,
    totalReviews: reviews.length,
    distribution,
  };
}

export function getPublicReviewsPayload(viewerUserId?: string | null): PublicReviewsResponse {
  const raw = loadReviews().sort(
    (a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt)
  );
  const stats = computeReviewsStats(raw);
  const reviews: PublicUserReview[] = raw.map((r) => ({
    id: r.id,
    authorName: r.authorName,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    isEdited: r.updatedAt !== r.createdAt,
    isMine: Boolean(viewerUserId && r.userId === viewerUserId),
  }));
  const myReview = reviews.find((r) => r.isMine) || null;

  return {
    ...stats,
    reviews,
    myReview,
  };
}

export function getAdminReviewsPayload(): ReviewsStatsPayload & { reviews: AdminUserReview[] } {
  const raw = loadReviews().sort(
    (a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt)
  );
  const stats = computeReviewsStats(raw);
  return {
    ...stats,
    reviews: raw.map((r) => ({
      ...r,
      isEdited: r.updatedAt !== r.createdAt,
    })),
  };
}

/**
 * Crée ou met à jour l'unique avis actif de l'utilisateur authentifié.
 * Empêche strictement toute modification de l'avis d'un autre utilisateur.
 */
export function upsertUserReview(
  user: UserAccount,
  rawRating: unknown,
  rawComment: unknown
): { ok: true; updated: boolean; payload: PublicReviewsResponse } | { ok: false; error: string } {
  const ratingNum = Number(rawRating);
  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    return { ok: false, error: 'Veuillez sélectionner une note entre 1 et 5 étoiles.' };
  }

  const comment = sanitizeComment(rawComment);
  if (comment.length < 3) {
    return { ok: false, error: 'Veuillez écrire un commentaire d’au moins 3 caractères.' };
  }

  const reviews = loadReviews();
  const now = new Date().toISOString();
  const authorName = sanitizeAuthorName(user);
  const existingIdx = reviews.findIndex((r) => r.userId === user.id);
  let updated = false;

  if (existingIdx >= 0) {
    reviews[existingIdx] = {
      ...reviews[existingIdx],
      authorName,
      rating: ratingNum,
      comment,
      updatedAt: now,
    };
    updated = true;
  } else {
    reviews.unshift({
      id: `rev_${crypto.randomUUID()}`,
      userId: user.id,
      authorName,
      rating: ratingNum,
      comment,
      createdAt: now,
      updatedAt: now,
    });
  }

  saveReviews(reviews);
  return {
    ok: true,
    updated,
    payload: getPublicReviewsPayload(user.id),
  };
}

export function deleteReviewByAdmin(reviewId: string): {
  deleted: boolean;
  payload: ReviewsStatsPayload & { reviews: AdminUserReview[] };
} {
  const reviews = loadReviews();
  const before = reviews.length;
  const filtered = reviews.filter((r) => r.id !== reviewId);
  if (filtered.length !== before) {
    saveReviews(filtered);
  }
  return {
    deleted: filtered.length !== before,
    payload: getAdminReviewsPayload(),
  };
}
