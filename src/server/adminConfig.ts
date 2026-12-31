/**
 * Configuration exclusive du PROPRIÉTAIRE (OWNER) strictement réservée au serveur.
 * Ne jamais importer ce fichier dans le code frontend.
 *
 * L'identité du propriétaire est vérifiée à partir d'un identifiant de compte
 * serveur fiable et immuable (OWNER_ACCOUNT_ID), jamais à partir d'une simple
 * adresse e-mail ou d'une valeur envoyée par le frontend.
 */
export const OWNER_ACCOUNT_ID = (process.env.OWNER_ACCOUNT_ID || 'admin-yeamadou').trim();

/**
 * Adresse e-mail de référence uniquement utilisée pour l'amorçage initial
 * du compte propriétaire s'il est absent de la base de données.
 * NE JAMAIS l'utiliser pour accorder des privilèges à la requête.
 */
export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'yeamadou28@gmail.com').trim();

/**
 * Code PIN / mot de passe supplémentaire optionnel défini dans les secrets serveur
 * pour l'authentification renforcée du propriétaire sur les actions sensibles.
 */
export function getConfiguredOwnerSecurityPin(): string {
  return String(process.env.OWNER_SECURITY_PIN || '').trim();
}

/**
 * Vérifie strictement si l'identifiant donné correspond au propriétaire unique.
 */
export function isOwnerId(userId?: string | null): boolean {
  if (!userId || typeof userId !== 'string') return false;
  return userId.trim() === OWNER_ACCOUNT_ID;
}

/**
 * Vérifie strictement côté serveur si un objet compte utilisateur appartient
 * au propriétaire unique (identifiant protégé ET rôle serveur 'OWNER').
 * Refuse tout autre compte, même s'il possède le rôle 'admin' ou la même adresse e-mail.
 */
export function isOwnerAccount(
  user?: { id?: string | null; role?: string | null } | null
): boolean {
  if (!user) return false;
  const idMatch = isOwnerId(user.id);
  const roleMatch = String(user.role || '').trim().toUpperCase() === 'OWNER';
  return idMatch && roleMatch;
}
