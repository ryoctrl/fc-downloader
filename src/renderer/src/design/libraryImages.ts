import type { LibraryFile } from '@shared/types'
import type { ViewPost } from './library'

/** An image or video (`kind`) of the gallery, with the post it belongs to. */
export interface LibraryImage extends LibraryFile {
  post: ViewPost
}

/** Whether a file is shown in the gallery (and its lightbox). */
export function isGalleryMedia(file: LibraryFile): boolean {
  return file.kind === 'image' || file.kind === 'video'
}

/** One post's result: its images, or `failed` when its folder could not be read. */
export interface ScannedPost {
  post: ViewPost
  images: LibraryImage[]
  failed: boolean
}

export interface ImageBatch {
  images: LibraryImage[]
  /** Every post the batch covered, in order — empty and failed ones too. */
  posts: ScannedPost[]
  processed: number
  failed: number
}

// An in-flight IPC request cannot be aborted. Let the previous scan drain its
// current batch before another selection starts reading folders, keeping the
// four-read cap even during rapid filter changes or remounts.
let previousScan = Promise.resolve()

/** Read only file metadata, four folders at a time. Publish in post order even
 * when IPC requests finish out of order; never scan beyond the filtered posts.
 * Cancellation stops publishing and scheduling further requests. */
export function scanLibraryImages(
  posts: ViewPost[],
  listFiles: (dirPath: string) => Promise<LibraryFile[]>,
  onBatch: (batch: ImageBatch) => void,
  signal: AbortSignal
): Promise<void> {
  const scan = previousScan.then(() => scanPosts(posts, listFiles, onBatch, signal))
  previousScan = scan.catch(() => undefined)
  return scan
}

async function scanPosts(
  posts: ViewPost[],
  listFiles: (dirPath: string) => Promise<LibraryFile[]>,
  onBatch: (batch: ImageBatch) => void,
  signal: AbortSignal
): Promise<void> {
  const batchSize = 4
  let failed = 0
  for (let start = 0; start < posts.length && !signal.aborted; start += batchSize) {
    const batch = posts.slice(start, start + batchSize)
    const results = await Promise.allSettled(batch.map(async (post) => listFiles(post.dirPath)))
    if (signal.aborted) return
    const scanned: ScannedPost[] = results.map((result, index) => {
      const post = batch[index]
      if (result.status === 'rejected') {
        failed++
        return { post, images: [], failed: true }
      }
      // Images and videos of every post, mixed-media ones too, in the folder's
      // file order. PSD preview sidecars are not listed as files at all.
      const images = result.value.filter(isGalleryMedia).map((file) => ({ ...file, post }))
      return { post, images, failed: false }
    })
    onBatch({
      images: scanned.flatMap((s) => s.images),
      posts: scanned,
      processed: start + batch.length,
      failed
    })
  }
}

/**
 * What a post's images depend on. While a download runs the library reloads
 * its post list every few seconds as brand-new objects; a post is read again
 * only when this changes (e.g. the download added files to it), so a reload
 * neither restarts the gallery nor re-reads every folder.
 */
export function scanSignature(post: ViewPost): string {
  return [post.dirPath, post.files, post.sizeMB, post.title, post.creatorName].join('\n')
}

/** Results by post key, with the signature each was read under. */
export type ScanCache = Map<string, ScannedPost & { signature: string }>

export function rememberScans(cache: ScanCache, scanned: ScannedPost[]): void {
  for (const s of scanned) cache.set(s.post.key, { ...s, signature: scanSignature(s.post) })
}

/** Posts never read, or changed since they were read, in list order. A
 * failed read is not retried until it is forgotten (the retry button). */
export function postsToScan(posts: ViewPost[], cache: ScanCache): ViewPost[] {
  return posts.filter((post) => cache.get(post.key)?.signature !== scanSignature(post))
}

export function forgetFailedScans(cache: ScanCache): void {
  for (const [key, entry] of cache) if (entry.failed) cache.delete(key)
}

/**
 * The gallery for `posts` from what has been read so far, in post order. A
 * changed post keeps its previous images until it is read again, so the grid
 * and an open image stay put while the list reloads.
 */
export function collectImages(
  posts: ViewPost[],
  cache: ScanCache
): { images: LibraryImage[]; pending: number; failed: number } {
  const images: LibraryImage[] = []
  let pending = 0
  let failed = 0
  for (const post of posts) {
    const entry = cache.get(post.key)
    if (entry?.signature !== scanSignature(post)) pending++
    if (!entry) continue
    if (entry.failed) failed++
    for (const image of entry.images) images.push(image)
  }
  return { images, pending, failed }
}

/** Stable identity of a gallery item across reloads (React key, open item). */
export function imageId(image: LibraryImage): string {
  return `${image.post.key}/${image.url}`
}
