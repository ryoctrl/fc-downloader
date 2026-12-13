import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Post } from '@shared/types'
import {
  closeDb,
  completedPostStub,
  getSyncMark,
  creatorsMissingIcon,
  initDb,
  isFileDownloaded,
  isPostComplete,
  listPosts,
  markFileDownloaded,
  reconcileWithDisk,
  refreshPostCompletion,
  setCreatorIcon,
  setSyncMark,
  upsertPost
} from './db'
import { initSettings } from './settings'

let dir = ''

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fc-db-'))
  initDb(dir)
  initSettings(dir, join(dir, 'downloads')) // listPosts reads the download root
})

afterEach(() => {
  closeDb()
  rmSync(dir, { recursive: true, force: true })
})

// A post with one image and one video attachment.
function makePost(): Post {
  return {
    serviceId: 'fantia',
    creatorId: 'c1',
    postId: 'p1',
    title: 'mixed-media',
    postedAt: '2026-06-01T00:00:00Z',
    year: 2026,
    month: 6,
    files: [
      { fileId: 'img', kind: 'image', name: 'a.png', url: 'http://x/a.png' },
      { fileId: 'vid', kind: 'video', name: 'b.mp4', url: 'http://x/b.mp4' }
    ]
  }
}

describe('post completion is scoped to includeKinds', () => {
  it('marks a post complete once every in-scope file is downloaded, ignoring excluded kinds', () => {
    const post = makePost()
    upsertPost(post, '/disk/p1')
    markFileDownloaded(post, 'img', 'a.png')

    // Only images were requested; the un-fetched video must not block completion.
    refreshPostCompletion(post, ['image'])
    expect(isPostComplete(post, ['image'])).toBe(true)
  })

  it('does not skip a post when the scope widens to a kind that was never fetched', () => {
    const post = makePost()
    upsertPost(post, '/disk/p1')
    markFileDownloaded(post, 'img', 'a.png')
    refreshPostCompletion(post, ['image'])

    // A later run that also wants video must re-download it, not fast-path skip.
    expect(isPostComplete(post, ['image', 'video'])).toBe(false)

    markFileDownloaded(post, 'vid', 'b.mp4')
    expect(isPostComplete(post, ['image', 'video'])).toBe(true)
  })

  it('is not complete while an in-scope file is still missing', () => {
    const post = makePost()
    upsertPost(post, '/disk/p1')
    expect(isPostComplete(post, ['image'])).toBe(false)
  })

  it('is never complete when no file kind is in scope', () => {
    const post = makePost()
    upsertPost(post, '/disk/p1')
    markFileDownloaded(post, 'img', 'a.png')
    markFileDownloaded(post, 'vid', 'b.mp4')
    expect(isPostComplete(post, ['audio'])).toBe(false)
  })

  it('returns false for an unknown post', () => {
    expect(isPostComplete(makePost(), ['image'])).toBe(false)
  })
})

describe('completedPostStub (skip the detail fetch for already-downloaded posts)', () => {
  const id = ['fantia', 'c1', 'p1'] as const

  it('returns null for an unknown or not-yet-complete post', () => {
    expect(completedPostStub(...id, ['image'])).toBeNull()
    const post = makePost()
    upsertPost(post, '/disk/p1')
    markFileDownloaded(post, 'img', 'a.png', undefined, 'image')
    expect(completedPostStub(...id, ['image'])).toBeNull() // not refreshed yet
  })

  it('returns a network-free stub the engine still sees as complete', () => {
    const post = makePost()
    upsertPost(post, '/disk/p1')
    markFileDownloaded(post, 'img', 'a.png', undefined, 'image')
    refreshPostCompletion(post, ['image'])

    const stub = completedPostStub(...id, ['image'])
    expect(stub).not.toBeNull()
    expect(stub!.files.every((f) => f.url === '')).toBe(true) // nothing to download
    // The engine's own skip check must agree, so it skips rather than downloads.
    expect(isPostComplete(stub!, ['image'])).toBe(true)
  })

  it('does NOT skip when the scope widens beyond what was completed', () => {
    const post = makePost()
    upsertPost(post, '/disk/p1')
    markFileDownloaded(post, 'img', 'a.png', undefined, 'image')
    refreshPostCompletion(post, ['image'])
    // Completed under image-only; a run that also wants video must re-fetch.
    expect(completedPostStub(...id, ['image', 'video'])).toBeNull()
  })

  it('skips a subset scope of a broader completion', () => {
    const post = makePost()
    upsertPost(post, '/disk/p1')
    markFileDownloaded(post, 'img', 'a.png', undefined, 'image')
    markFileDownloaded(post, 'vid', 'b.mp4', undefined, 'video')
    refreshPostCompletion(post, ['image', 'video'])
    expect(completedPostStub(...id, ['image'])).not.toBeNull()
    expect(completedPostStub(...id, ['image', 'video'])).not.toBeNull()
  })

  it('clears the completed scope once a wider run finds it incomplete', () => {
    const post = makePost()
    upsertPost(post, '/disk/p1')
    markFileDownloaded(post, 'img', 'a.png', undefined, 'image')
    refreshPostCompletion(post, ['image']) // complete for image
    expect(completedPostStub(...id, ['image'])).not.toBeNull()
    // A wider run (image+video) finds video missing -> no longer complete.
    refreshPostCompletion(post, ['image', 'video'])
    expect(completedPostStub(...id, ['image'])).toBeNull()
  })
})

describe('posts with nothing to download for the scope', () => {
  const id = ['fantia', 'c1', 'p2'] as const
  const textOnly = (): Post => ({ ...makePost(), postId: 'p2', title: 'text-only', files: [] })

  it('records a text-only post as complete so re-runs skip its detail fetch', () => {
    const post = textOnly()
    expect(isPostComplete(post, ['image'])).toBe(false) // never seen -> fetch + record
    upsertPost(post, '/disk/p2')
    refreshPostCompletion(post, ['image'])
    expect(isPostComplete(post, ['image'])).toBe(true)
    const stub = completedPostStub(...id, ['image'])
    expect(stub).not.toBeNull()
    expect(stub!.files).toEqual([])
    expect(isPostComplete(stub!, ['image'])).toBe(true) // engine skips it
  })

  it('treats a post whose files are all excluded kinds the same way', () => {
    const post: Post = { ...makePost(), files: [makePost().files[1]] } // video only
    upsertPost(post, '/disk/p1')
    refreshPostCompletion(post, ['image'])
    expect(completedPostStub('fantia', 'c1', 'p1', ['image'])).not.toBeNull()
    // Widening to video must fetch again: the video was never downloaded.
    expect(completedPostStub('fantia', 'c1', 'p1', ['image', 'video'])).toBeNull()
    expect(isPostComplete(post, ['image', 'video'])).toBe(false)
  })
})

describe('listPosts', () => {
  it('returns empty when nothing is recorded', () => {
    expect(listPosts()).toEqual([])
  })

  it('maps a recorded post: file count, size, dominant kind, completion', () => {
    const post: Post = {
      serviceId: 'fanbox',
      creatorId: 'aotsuki',
      postId: '100',
      title: 'gallery',
      postedAt: '2025-06-01T00:00:00.000Z',
      year: 2025,
      month: 6,
      files: [
        { fileId: 'a', kind: 'image', name: 'a.png', url: 'x', sizeBytes: 100 },
        { fileId: 'b', kind: 'image', name: 'b.png', url: 'x', sizeBytes: 200 }
      ]
    }
    upsertPost(post, '/root/fanbox/aotsuki/2025/06/100')
    markFileDownloaded(post, 'a', 'a.png', 100, 'image')
    markFileDownloaded(post, 'b', 'b.png', 200, 'image')
    refreshPostCompletion(post, ['image'])

    const posts = listPosts()
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({
      serviceId: 'fanbox',
      creatorId: 'aotsuki',
      postId: '100',
      title: 'gallery',
      year: 2025,
      month: 6,
      fileCount: 2,
      sizeBytes: 300,
      type: 'image',
      completed: true
    })
    expect(isFileDownloaded('fanbox', 'aotsuki', '100', 'a')).toBe(true)
  })

  it('reports the dominant file kind', () => {
    const post: Post = {
      serviceId: 'fanbox',
      creatorId: 'aotsuki',
      postId: '200',
      title: 'mix',
      postedAt: '2025-06-02T00:00:00.000Z',
      year: 2025,
      month: 6,
      files: [
        { fileId: 'v', kind: 'video', name: 'v.mp4', url: 'x' },
        { fileId: 'a1', kind: 'audio', name: 'a1.mp3', url: 'x' },
        { fileId: 'a2', kind: 'audio', name: 'a2.mp3', url: 'x' }
      ]
    }
    upsertPost(post, '/root/200')
    markFileDownloaded(post, 'v', 'v.mp4', undefined, 'video')
    markFileDownloaded(post, 'a1', 'a1.mp3', undefined, 'audio')
    markFileDownloaded(post, 'a2', 'a2.mp3', undefined, 'audio')
    expect(listPosts()[0].type).toBe('audio')
  })

  it('points a post without images at its first video for a cover still', () => {
    const post: Post = {
      serviceId: 'fanbox',
      creatorId: 'aotsuki',
      postId: '300',
      title: 'clips',
      postedAt: '2025-06-03T00:00:00.000Z',
      year: 2025,
      month: 6,
      files: [
        { fileId: 'v', kind: 'video', name: 'v.mp4', url: 'x' },
        { fileId: 'a', kind: 'audio', name: 'a.mp3', url: 'x' }
      ]
    }
    upsertPost(post, join(dir, 'downloads', 'fanbox', 'aotsuki', '300'))
    markFileDownloaded(post, 'a', 'a.mp3', undefined, 'audio')
    markFileDownloaded(post, 'v', 'v.mp4', undefined, 'video')
    expect(listPosts()[0]).toMatchObject({
      coverUrl: undefined,
      videoCoverUrl: 'fcfile://fc/fanbox/aotsuki/300/v.mp4'
    })

    // With an image, the image is the cover and no video cover is given.
    markFileDownloaded(
      { ...post, files: [...post.files, { fileId: 'i', kind: 'image', name: 'i.png', url: 'x' }] },
      'i',
      'i.png',
      undefined,
      'image'
    )
    expect(listPosts()[0]).toMatchObject({
      coverUrl: 'fcfile://fc/fanbox/aotsuki/300/i.png',
      videoCoverUrl: undefined
    })
  })

  it('uses the provided creator display name, falling back to the id', () => {
    const base: Post = {
      serviceId: 'fanbox',
      creatorId: 'aotsuki',
      postId: '300',
      title: 't',
      postedAt: '2025-06-03T00:00:00.000Z',
      year: 2025,
      month: 6,
      files: []
    }
    upsertPost(base, '/root/300', '蒼月アート')
    upsertPost({ ...base, postId: '301' }, '/root/301') // no name supplied
    const byId = new Map(listPosts().map((p) => [p.postId, p.creatorName]))
    expect(byId.get('300')).toBe('蒼月アート')
    expect(byId.get('301')).toBe('aotsuki')
  })

  it('stores the creator avatar URL and preserves it across upserts without one', () => {
    const base: Post = {
      serviceId: 'fanbox',
      creatorId: 'aotsuki',
      postId: '400',
      title: 't',
      postedAt: '2025-06-03T00:00:00.000Z',
      year: 2025,
      month: 6,
      files: []
    }
    upsertPost(base, '/root/400', '蒼月アート', 'fcfile://fc/fanbox/aotsuki/_avatar.jpg')
    expect(listPosts()[0].creatorIconUrl).toBe('fcfile://fc/fanbox/aotsuki/_avatar.jpg')
    upsertPost(base, '/root/400', '蒼月アート') // re-upsert without an icon must not clobber it
    expect(listPosts()[0].creatorIconUrl).toBe('fcfile://fc/fanbox/aotsuki/_avatar.jpg')
  })

  it('preserves a stored creator name across upserts without one', () => {
    const base: Post = {
      serviceId: 'fanbox',
      creatorId: 'aotsuki',
      postId: '302',
      title: 't',
      postedAt: '2025-06-03T00:00:00.000Z',
      year: 2025,
      month: 6,
      files: []
    }
    upsertPost(base, '/root/302', '蒼月アート')
    upsertPost(base, '/root/302') // re-upsert without a name must not clobber it
    expect(listPosts()[0].creatorName).toBe('蒼月アート')
  })

  it('backfills creator avatars: lists missing creators and sets the icon on all their posts', () => {
    const mk = (serviceId: 'fanbox' | 'fantia', creatorId: string, postId: string): Post => ({
      serviceId,
      creatorId,
      postId,
      title: 't',
      postedAt: '2025-06-01T00:00:00.000Z',
      year: 2025,
      month: 6,
      files: []
    })
    upsertPost(mk('fanbox', 'a', '1'), '/r/1')
    upsertPost(mk('fanbox', 'a', '2'), '/r/2')
    upsertPost(mk('fantia', 'b', '3'), '/r/3', 'B', 'fcfile://fc/has-icon.jpg')

    // Only creators without an icon are reported, de-duplicated by creator.
    expect(creatorsMissingIcon()).toEqual([{ serviceId: 'fanbox', creatorId: 'a' }])

    setCreatorIcon('fanbox', 'a', 'fcfile://fc/fanbox/a/_avatar.jpg')
    const icons = new Map(listPosts().map((p) => [p.postId, p.creatorIconUrl]))
    expect(icons.get('1')).toBe('fcfile://fc/fanbox/a/_avatar.jpg')
    expect(icons.get('2')).toBe('fcfile://fc/fanbox/a/_avatar.jpg') // applied to all of a's posts
    expect(icons.get('3')).toBe('fcfile://fc/has-icon.jpg') // other creator untouched
    expect(creatorsMissingIcon()).toEqual([]) // nothing missing now
  })

  it('reconcileWithDisk drops missing files, removes emptied posts, keeps intact ones', async () => {
    const base = (postId: string, files: Post['files']): Post => ({
      serviceId: 'fanbox',
      creatorId: 'c',
      postId,
      title: 't',
      postedAt: '2025-06-01T00:00:00.000Z',
      year: 2025,
      month: 6,
      files
    })

    // Post A: one file on disk, one recorded-but-deleted.
    const dirA = join(dir, 'a')
    mkdirSync(dirA, { recursive: true })
    writeFileSync(join(dirA, 'keep.png'), 'x')
    const postA = base('A', [
      { fileId: 'k', kind: 'image', name: 'keep.png', url: 'x' },
      { fileId: 'g', kind: 'image', name: 'gone.png', url: 'x' }
    ])
    upsertPost(postA, dirA)
    markFileDownloaded(postA, 'k', 'keep.png', 1, 'image')
    markFileDownloaded(postA, 'g', 'gone.png', 1, 'image') // never written -> missing

    // Post B: its only file is gone -> whole post should be removed.
    const dirB = join(dir, 'b')
    mkdirSync(dirB, { recursive: true })
    const postB = base('B', [{ fileId: 'x', kind: 'image', name: 'x.png', url: 'x' }])
    upsertPost(postB, dirB)
    markFileDownloaded(postB, 'x', 'x.png', 1, 'image') // never written -> missing

    // Post C: no file records at all and its directory never existed -> must
    // still be removed (regression: per-file loop alone would skip it).
    upsertPost(base('C', []), join(dir, 'c'))

    // Post D: complete with nothing to download -> no folder was ever made for
    // it; it must be kept, or the next run would fetch it again.
    const postD = base('D', [])
    upsertPost(postD, join(dir, 'd'))
    refreshPostCompletion(postD, ['image'])

    const r = await reconcileWithDisk()
    expect(r).toEqual({ removedFiles: 2, removedPosts: 2, updatedPosts: 1 })

    const posts = listPosts()
    expect(posts.find((p) => p.postId === 'B')).toBeUndefined() // fully gone
    expect(posts.find((p) => p.postId === 'C')).toBeUndefined() // 0-file, dir gone
    expect(posts.find((p) => p.postId === 'D')?.completed).toBe(true) // nothing to fetch
    const a = posts.find((p) => p.postId === 'A')
    expect(a?.fileCount).toBe(1) // only keep.png remains
    expect(a?.completed).toBe(false) // lost a file -> marked incomplete
    expect(isFileDownloaded('fanbox', 'c', 'A', 'g')).toBe(false) // record dropped
  })

  it('sorts newest first by postedAt', () => {
    const mk = (postId: string, postedAt: string): Post => ({
      serviceId: 'fanbox',
      creatorId: 'aotsuki',
      postId,
      title: 't',
      postedAt,
      year: 2025,
      month: 1,
      files: []
    })
    upsertPost(mk('1', '2024-01-01T00:00:00.000Z'), '/root/1')
    upsertPost(mk('2', '2026-01-01T00:00:00.000Z'), '/root/2')
    expect(listPosts().map((p) => p.postId)).toEqual(['2', '1'])
  })
})

describe('sync marks (since-last-sync runs)', () => {
  const at = '2026-09-10T00:00:00.000Z'

  it('returns nothing until a mark is recorded', () => {
    expect(getSyncMark('fanbox', 'c1', ['image'])).toBeUndefined()
  })

  it('applies a mark only to runs whose kinds it covers', () => {
    setSyncMark('fanbox', 'c1', at, ['image', 'video'])
    expect(getSyncMark('fanbox', 'c1', ['image'])).toBe(at)
    expect(getSyncMark('fanbox', 'c1', ['image', 'video'])).toBe(at)
    // A run that adds a kind must look at older posts again for it.
    expect(getSyncMark('fanbox', 'c1', ['image', 'file'])).toBeUndefined()
    // Marks are per creator.
    expect(getSyncMark('fanbox', 'c2', ['image'])).toBeUndefined()
  })

  it('persists across a reload', () => {
    setSyncMark('fanbox', 'c1', at, ['image'])
    closeDb()
    initDb(dir)
    expect(getSyncMark('fanbox', 'c1', ['image'])).toBe(at)
  })
})
