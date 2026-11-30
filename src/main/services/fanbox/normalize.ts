/**
 * Pure normalization of a Fanbox `post.info` body into the shared Post shape.
 * Kept separate from the network code so it can be unit-tested against saved
 * fixtures.
 *
 * NOTE: Fanbox has no official public API. The shapes below mirror the site's
 * internal api.fanbox.cc responses and are marked `VERIFY:` where they should
 * be confirmed against the live API with a saved fixture.
 */
import type { Creator, Post, PostFile, PostFileKind } from '@shared/types'
import { toLocationParts } from '@main/storage/layout'
import { webPostUrl } from '../postUrl'

/** VERIFY: a `plan.listSupporting` entry (subset) — a creator with a paid plan. */
export interface RawSupportingPlan {
  creatorId: string
  user?: { userId?: string; name?: string; iconUrl?: string }
}

/**
 * VERIFY: a `creator.listFollowing` entry (subset). Every followed creator is
 * a download target: a paid supporter sees restricted posts, and a plain
 * follower still sees the creator's free-plan / public posts. The flags below
 * exist so we can tell those apart:
 *  - `isSupported`  active paid plan (also true for a ¥0 "free plan").
 *  - `isStopped`    support cancelled but access remains until month-end.
 * Neither flag is required to include the creator — following alone is enough.
 */
export interface RawFollowedCreator {
  creatorId: string
  user?: { userId?: string; name?: string; iconUrl?: string }
  isFollowed?: boolean
  isSupported?: boolean
  isStopped?: boolean
}

/**
 * Merge the two enumeration sources into the downloadable creator list,
 * de-duped by creatorId (a creator can be both supported and followed).
 * `plan.listSupporting` alone misses creators whose paid support was stopped
 * (still accessible until month-end) or downgraded to a free plan — those come
 * in via `creator.listFollowing`.
 *
 * `supporting` is set so the UI can split 支援中 (paid) from フォロー中 (free):
 *  - every plan.listSupporting entry is a paid supporter → true
 *  - a followed creator is paid when `isSupported` (active plan) or `isStopped`
 *    (cancelled but valid until month-end); a plain follow is free → false
 * The supporting source is applied first, so a creator in both stays `true`.
 */
export function collectDownloadableCreators(
  supporting: RawSupportingPlan[],
  following: RawFollowedCreator[]
): Creator[] {
  const byCreator = new Map<string, Creator>()
  const add = (
    creatorId: string,
    isSupporting: boolean,
    user?: { name?: string; iconUrl?: string }
  ): void => {
    if (!creatorId || byCreator.has(creatorId)) return
    byCreator.set(creatorId, {
      serviceId: 'fanbox',
      creatorId,
      name: user?.name ?? creatorId,
      iconUrl: user?.iconUrl,
      supporting: isSupporting
    })
  }
  // Guard the inputs: a future API-shape change that yields a non-array must
  // not throw here and wipe the whole creator list (a stale cache then sticks).
  for (const p of Array.isArray(supporting) ? supporting : []) add(p.creatorId, true, p.user)
  for (const c of Array.isArray(following) ? following : [])
    add(c.creatorId, !!(c.isSupported || c.isStopped), c.user)
  return [...byCreator.values()]
}

/**
 * `post.paginateCreator` body: the cursor page URLs. FANBOX moved this from a
 * bare `body: [url, ...]` array to `body: { pageUrls: [url, ...] }`; accept both.
 */
export function extractPageUrls(body: unknown): string[] {
  if (Array.isArray(body)) return body.filter((u): u is string => typeof u === 'string')
  const p = (body as { pageUrls?: unknown } | null)?.pageUrls
  return Array.isArray(p) ? p.filter((u): u is string => typeof u === 'string') : []
}

/**
 * A paginate page body: the post summaries for that page. Likewise moved from
 * `body: [ {id}, ... ]` to `body: { posts: [ {id}, ... ] }`; accept both.
 */
export function extractPageItems(body: unknown): FanboxListingItem[] {
  const arr = Array.isArray(body) ? body : (body as { posts?: unknown } | null)?.posts
  if (!Array.isArray(arr)) return []
  return arr.filter(
    (it): it is FanboxListingItem => !!it && typeof (it as { id?: unknown }).id === 'string'
  )
}

/**
 * VERIFY: subset of a paginate-page post summary. `isRestricted` is true when
 * the viewer's plan doesn't cover the post — its `post.info` body is then null
 * (normalizePost returns null), so the detail fetch can be skipped entirely.
 * `publishedDatetime` (ISO) lets a dated run filter/stop without post.info.
 */
export interface FanboxListingItem {
  id: string
  isRestricted?: boolean
  publishedDatetime?: string
  /**
   * Verified against the public API (2026-11-30): `cover_image` is the post's
   * own cover — the same picture as post.info's `coverImageUrl`; `post_image`
   * is one of the post's content images; null when there is neither.
   */
  cover?: { type?: string; url?: string } | null
}

/** VERIFY: subset of the api.fanbox.cc `post.info` response body. */
export interface RawFanboxImage {
  id: string
  extension: string
  originalUrl: string
  thumbnailUrl?: string
}

export interface RawFanboxFile {
  id: string
  name: string
  extension: string
  url: string
  size?: number
}

export interface RawFanboxBody {
  // image post
  images?: RawFanboxImage[]
  // file post
  files?: RawFanboxFile[]
  // article post: ordered blocks reference entries in imageMap / fileMap
  blocks?: Array<{ type: string; imageId?: string; fileId?: string; text?: string }>
  imageMap?: Record<string, RawFanboxImage>
  fileMap?: Record<string, RawFanboxFile>
  // text post
  text?: string
}

export interface RawFanboxPost {
  id: string
  title: string
  creatorId: string
  /** ISO-8601, e.g. "2025-06-01T12:00:00+09:00". */
  publishedDatetime: string
  type: string // 'image' | 'file' | 'article' | 'text' | 'video' | ...
  /** The post's cover, a resized rendition (verified 2026-11-30); null if none. */
  coverImageUrl?: string | null
  /** null when the viewer is not entitled to the post (restricted tier). */
  body: RawFanboxBody | null
}

const VIDEO_EXT = new Set(['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv'])
const AUDIO_EXT = new Set(['mp3', 'wav', 'm4a', 'flac', 'aac', 'ogg'])

function kindForExtension(ext: string): PostFileKind {
  const e = ext.toLowerCase()
  if (VIDEO_EXT.has(e)) return 'video'
  if (AUDIO_EXT.has(e)) return 'audio'
  return 'file'
}

function imageFile(img: RawFanboxImage): PostFile {
  return {
    fileId: img.id,
    kind: 'image',
    name: `${img.id}.${img.extension}`,
    url: img.originalUrl
  }
}

function fileEntry(f: RawFanboxFile): PostFile {
  return {
    fileId: f.id,
    kind: kindForExtension(f.extension),
    name: `${f.name}.${f.extension}`,
    url: f.url,
    sizeBytes: f.size
  }
}

function extFromUrl(url: string): string {
  const path = url.split('?')[0]
  const name = path.slice(path.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot) : '.jpg'
}

/**
 * Cover URLs point at a resized rendition (`/c/1200x630_90_a2_g5/fanbox/…`);
 * the same path without that size segment is the uploaded original (verified
 * against pximg, 2026-11-30).
 */
export function originalCoverUrl(url: string): string {
  return url.replace(/\/c\/[0-9a-z_]+\//i, '/')
}

/**
 * The post's cover as a downloadable image. It is not part of the body (a
 * video or file post often has no other picture), so without it such a post
 * has no thumbnail in the library. Listed first so it becomes the cover there.
 */
export function coverFile(postId: string, coverUrl: string | null | undefined): PostFile | null {
  if (typeof coverUrl !== 'string' || !coverUrl) return null
  const url = originalCoverUrl(coverUrl)
  return { fileId: `cover-${postId}`, kind: 'image', name: `cover${extFromUrl(url)}`, url }
}

/**
 * A post downloaded before covers were collected is skipped from the ledger
 * (no post.info call), so it would never get one. Add the cover from the
 * listing to such a post — only when it has no image at all, i.e. no
 * thumbnail; posts with images keep using their first image and are not sent
 * back for thousands of extra downloads. The engine then fetches just the
 * cover, with the same id, name and URL the post.info path would use.
 */
export function withListingCover(stub: Post, item: FanboxListingItem): Post {
  if (item.cover?.type !== 'cover_image') return stub
  if (stub.files.some((f) => f.kind === 'image')) return stub
  const cover = coverFile(item.id, item.cover.url)
  return cover ? { ...stub, files: [cover, ...stub.files] } : stub
}

/** Collect downloadable files from a body, preserving article block order. */
export function collectFiles(body: RawFanboxBody): PostFile[] {
  const files: PostFile[] = []
  const seen = new Set<string>()
  const push = (pf: PostFile): void => {
    if (!pf.url || seen.has(pf.fileId)) return
    seen.add(pf.fileId)
    files.push(pf)
  }

  // image / file posts
  for (const img of body.images ?? []) push(imageFile(img))
  for (const f of body.files ?? []) push(fileEntry(f))

  // article posts: walk blocks in order, resolving via the maps
  if (body.blocks) {
    for (const block of body.blocks) {
      if (block.imageId && body.imageMap?.[block.imageId]) {
        push(imageFile(body.imageMap[block.imageId]))
      } else if (block.fileId && body.fileMap?.[block.fileId]) {
        push(fileEntry(body.fileMap[block.fileId]))
      }
    }
  }
  // include any map entries not referenced by a block (defensive)
  for (const img of Object.values(body.imageMap ?? {})) push(imageFile(img))
  for (const f of Object.values(body.fileMap ?? {})) push(fileEntry(f))

  return files
}

/**
 * Pull the post object out of a `post.info` response body. FANBOX moved the
 * post from `body` (the body WAS the post) to `body.post`; both are handled.
 * Returns null for an unexpected shape.
 */
export function extractRawPost(body: unknown): RawFanboxPost | null {
  if (!body || typeof body !== 'object') return null
  const nested = (body as { post?: unknown }).post
  if (nested && typeof nested === 'object') return nested as RawFanboxPost
  // Old shape: the body itself is the post (identified by an `id`).
  if ('id' in body) return body as RawFanboxPost
  return null
}

/** Normalize a raw Fanbox post into the shared Post, or null if inaccessible. */
export function normalizePost(raw: RawFanboxPost): Post | null {
  if (!raw.body) return null
  const postedAt = new Date(raw.publishedDatetime).toISOString()
  const { year, month } = toLocationParts(postedAt)
  const cover = coverFile(raw.id, raw.coverImageUrl)
  const files = collectFiles(raw.body)
  return {
    serviceId: 'fanbox',
    creatorId: raw.creatorId,
    postId: raw.id,
    title: raw.title,
    postedAt,
    year,
    month,
    url: webPostUrl('fanbox', raw.creatorId, raw.id),
    files: cover ? [cover, ...files] : files
  }
}
