/**
 * Favorite posts, kept on the PC (storage/favorites.ts) so the desktop app and
 * the phone app share them. A favorite is a post key,
 * `serviceId/creatorId/postId` (renderer design/library.ts `postKey`).
 * No Node/Electron/DOM imports.
 */

/** Longest key accepted (remote input is untrusted). */
export const MAX_FAVORITE_KEY_LENGTH = 512
/** Most favorites kept; adding beyond this is refused. */
export const MAX_FAVORITES = 100_000

/** A well-formed post key: at least three non-empty `/`-separated parts, no
 *  control characters, bounded length. */
export function isFavoriteKey(v: unknown): v is string {
  if (typeof v !== 'string' || v.length === 0 || v.length > MAX_FAVORITE_KEY_LENGTH) return false
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i)
    if (c < 0x20 || c === 0x7f) return false
  }
  const parts = v.split('/')
  return parts.length >= 3 && parts.every((p) => p.length > 0)
}
