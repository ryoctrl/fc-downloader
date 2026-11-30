/* Library list logic for the phone screens (pure; unit-tested). */
import { FC, fmtSize } from '@renderer/design/data'
import { toViewPost, type ViewPost } from '@renderer/design/library'
import type { LibraryFile, LibraryPost, ServiceId } from '@shared/types'

export interface LibraryFilter {
  service: ServiceId | 'all'
  creator: string | 'all'
  query: string
}

export const ALL: LibraryFilter = { service: 'all', creator: 'all', query: '' }

/** Newest first; same day by title. */
export function toSortedViewPosts(posts: LibraryPost[]): ViewPost[] {
  return posts
    .map(toViewPost)
    .sort((a, b) => (a.date === b.date ? a.title.localeCompare(b.title) : a.date < b.date ? 1 : -1))
}

const fold = (s: string): string => s.normalize('NFKC').toLowerCase()

export function filterPosts(posts: ViewPost[], f: LibraryFilter): ViewPost[] {
  const q = fold(f.query.trim())
  return posts.filter(
    (p) =>
      (f.service === 'all' || p.service === f.service) &&
      (f.creator === 'all' || p.creator === f.creator) &&
      (!q || fold(p.title).includes(q) || fold(p.creatorName).includes(q))
  )
}

/** Services that have posts, in the app's usual order, with post counts. */
export function servicesIn(posts: ViewPost[]): { id: ServiceId; count: number }[] {
  return FC.SERVICES.map((s) => ({
    id: s.id,
    count: posts.filter((p) => p.service === s.id).length
  })).filter((s) => s.count > 0)
}

/** Creators of one service, by name, with post counts. */
export function creatorsIn(
  posts: ViewPost[],
  service: ServiceId
): { id: string; name: string; count: number }[] {
  const by = new Map<string, { id: string; name: string; count: number }>()
  for (const p of posts) {
    if (p.service !== service) continue
    const c = by.get(p.creator) ?? { id: p.creator, name: p.creatorName, count: 0 }
    c.count++
    by.set(p.creator, c)
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export interface PostMedia {
  images: LibraryFile[]
  videos: LibraryFile[]
  audio: LibraryFile[]
  others: LibraryFile[]
}

export function splitFiles(files: LibraryFile[]): PostMedia {
  const m: PostMedia = { images: [], videos: [], audio: [], others: [] }
  for (const f of files) {
    if (f.kind === 'image' || f.kind === 'thumbnail') m.images.push(f)
    else if (f.kind === 'video') m.videos.push(f)
    else if (f.kind === 'audio') m.audio.push(f)
    else m.others.push(f)
  }
  return m
}

/** Ask the PC for a downscaled image (the API serves ?w=<width> thumbnails). */
export function withWidth(url: string, width: number): string {
  return `${url}${url.includes('?') ? '&' : '?'}w=${width}`
}

/** File size for a list row: B / KB below 1 MB, then MB / GB. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return fmtSize(bytes / (1024 * 1024))
}
