import { describe, expect, it } from 'vitest'
import type { Post } from '@shared/types'
import {
  collectDownloadableCreators,
  collectFiles,
  coverFile,
  extractPageItems,
  extractPageUrls,
  extractRawPost,
  normalizePost,
  originalCoverUrl,
  withListingCover,
  type RawFanboxPost
} from './normalize'

describe('extractPageUrls (post.paginateCreator)', () => {
  it('reads the new body.pageUrls shape', () => {
    expect(extractPageUrls({ pageUrls: ['a', 'b'] })).toEqual(['a', 'b'])
  })
  it('reads the old bare-array shape', () => {
    expect(extractPageUrls(['a', 'b'])).toEqual(['a', 'b'])
  })
  it('is empty for an unexpected shape (never throws)', () => {
    expect(extractPageUrls(null)).toEqual([])
    expect(extractPageUrls({})).toEqual([])
    expect(extractPageUrls({ pageUrls: 'nope' })).toEqual([])
  })
})

describe('extractPageItems (paginate page)', () => {
  it('reads the new body.posts shape', () => {
    expect(extractPageItems({ posts: [{ id: '1' }, { id: '2' }] })).toEqual([{ id: '1' }, { id: '2' }])
  })
  it('reads the old bare-array shape', () => {
    expect(extractPageItems([{ id: '1' }])).toEqual([{ id: '1' }])
  })
  it('drops entries without a string id and never throws', () => {
    expect(extractPageItems({ posts: [{ id: '1' }, { nope: true }, null] })).toEqual([{ id: '1' }])
    expect(extractPageItems(null)).toEqual([])
    expect(extractPageItems({})).toEqual([])
  })
})

describe('extractRawPost', () => {
  it('reads the post from the new body.post shape', () => {
    const post = { id: '1', title: 't', creatorId: 'c', type: 'image', publishedDatetime: 'x', body: {} }
    expect(extractRawPost({ post })).toBe(post)
  })

  it('reads the post from the old body-is-the-post shape', () => {
    const post = { id: '1', title: 't', creatorId: 'c', type: 'image', publishedDatetime: 'x', body: {} }
    expect(extractRawPost(post)).toBe(post)
  })

  it('returns null for unexpected shapes', () => {
    expect(extractRawPost(null)).toBeNull()
    expect(extractRawPost({})).toBeNull()
    expect(extractRawPost('nope')).toBeNull()
  })
})

const base = {
  creatorId: 'aotsuki',
  publishedDatetime: '2025-06-01T12:00:00+09:00'
}

describe('normalizePost', () => {
  it('returns null for an inaccessible post (null body)', () => {
    const raw: RawFanboxPost = { ...base, id: '1', title: 'locked', type: 'image', body: null }
    expect(normalizePost(raw)).toBeNull()
  })

  it('derives year/month from publishedDatetime (UTC)', () => {
    const raw: RawFanboxPost = {
      ...base,
      id: '2',
      title: 'p',
      type: 'image',
      // 2025-06-01T12:00+09:00 == 2025-06-01T03:00Z
      body: { images: [] }
    }
    const post = normalizePost(raw)!
    expect(post.year).toBe(2025)
    expect(post.month).toBe(6)
    expect(post.serviceId).toBe('fanbox')
    expect(post.creatorId).toBe('aotsuki')
  })

  it('normalizes an image post', () => {
    const raw: RawFanboxPost = {
      ...base,
      id: '10',
      title: 'gallery',
      type: 'image',
      body: {
        images: [
          { id: 'img1', extension: 'png', originalUrl: 'https://x/img1.png' },
          { id: 'img2', extension: 'jpg', originalUrl: 'https://x/img2.jpg' }
        ]
      }
    }
    const files = normalizePost(raw)!.files
    expect(files).toHaveLength(2)
    expect(files[0]).toMatchObject({ fileId: 'img1', kind: 'image', name: 'img1.png', url: 'https://x/img1.png' })
  })

  it('maps file extensions to kinds', () => {
    const raw: RawFanboxPost = {
      ...base,
      id: '11',
      title: 'files',
      type: 'file',
      body: {
        files: [
          { id: 'f1', name: 'linework', extension: 'psd', url: 'https://x/f1', size: 1000 },
          { id: 'f2', name: 'clip', extension: 'mp4', url: 'https://x/f2' },
          { id: 'f3', name: 'voice', extension: 'mp3', url: 'https://x/f3' }
        ]
      }
    }
    const files = normalizePost(raw)!.files
    expect(files.map((f) => f.kind)).toEqual(['file', 'video', 'audio'])
    expect(files[0]).toMatchObject({ name: 'linework.psd', sizeBytes: 1000 })
  })

  it('walks article blocks in order via imageMap/fileMap', () => {
    const raw: RawFanboxPost = {
      ...base,
      id: '12',
      title: 'article',
      type: 'article',
      body: {
        blocks: [
          { type: 'p', text: 'intro' },
          { type: 'image', imageId: 'a' },
          { type: 'file', fileId: 'z' },
          { type: 'image', imageId: 'b' }
        ],
        imageMap: {
          a: { id: 'a', extension: 'png', originalUrl: 'https://x/a.png' },
          b: { id: 'b', extension: 'png', originalUrl: 'https://x/b.png' }
        },
        fileMap: {
          z: { id: 'z', name: 'bonus', extension: 'zip', url: 'https://x/z' }
        }
      }
    }
    const files = collectFiles(raw.body!)
    expect(files.map((f) => f.fileId)).toEqual(['a', 'z', 'b'])
  })

  it('de-dupes files referenced both by a block and present in the map', () => {
    const raw: RawFanboxPost = {
      ...base,
      id: '13',
      title: 'dup',
      type: 'article',
      body: {
        blocks: [{ type: 'image', imageId: 'a' }],
        imageMap: { a: { id: 'a', extension: 'png', originalUrl: 'https://x/a.png' } }
      }
    }
    expect(collectFiles(raw.body!)).toHaveLength(1)
  })

  it('drops entries without a usable url', () => {
    const raw: RawFanboxPost = {
      ...base,
      id: '14',
      title: 'empty',
      type: 'image',
      body: { images: [{ id: 'x', extension: 'png', originalUrl: '' }] }
    }
    expect(collectFiles(raw.body!)).toHaveLength(0)
  })
})

// Synthetic pximg-style URLs (resized rendition / original), no real post data.
const SIZED = 'https://pixiv.example.invalid/c/1200x630_90_a2_g5/fanbox/public/images/post/77/cover/demohash.jpeg'
const ORIGINAL = 'https://pixiv.example.invalid/fanbox/public/images/post/77/cover/demohash.jpeg'

describe('post cover', () => {
  it('maps a resized cover URL to the original', () => {
    expect(originalCoverUrl(SIZED)).toBe(ORIGINAL)
    expect(originalCoverUrl(ORIGINAL)).toBe(ORIGINAL)
  })

  it('downloads the cover first, so a video post gets a thumbnail', () => {
    const raw: RawFanboxPost = {
      ...base,
      id: '77',
      title: 'clip',
      type: 'file',
      coverImageUrl: SIZED,
      body: { files: [{ id: 'f1', name: 'clip', extension: 'mp4', url: 'https://x/f1' }] }
    }
    expect(normalizePost(raw)!.files.map((f) => [f.fileId, f.kind, f.name, f.url])).toEqual([
      ['cover-77', 'image', 'cover.jpeg', ORIGINAL],
      ['f1', 'video', 'clip.mp4', 'https://x/f1']
    ])
  })

  it('adds nothing without a cover', () => {
    for (const coverImageUrl of [null, undefined, '']) {
      const raw: RawFanboxPost = { ...base, id: '78', title: 't', type: 'text', coverImageUrl, body: {} }
      expect(normalizePost(raw)!.files).toEqual([])
    }
  })

  const stub = (files: Post['files']): Post => ({
    serviceId: 'fanbox',
    creatorId: 'aotsuki',
    postId: '77',
    title: 'stub',
    postedAt: '2025-06-01T03:00:00.000Z',
    year: 2025,
    month: 6,
    files
  })
  const video = { fileId: 'f1', kind: 'video' as const, name: '01_clip.mp4', url: '' }

  it('gives an already-downloaded post without images the same cover file as post.info', () => {
    const fromInfo = coverFile('77', SIZED)
    const out = withListingCover(stub([video]), {
      id: '77',
      cover: { type: 'cover_image', url: SIZED }
    })
    expect(out.files).toEqual([fromInfo, video])
  })

  it('leaves an already-downloaded post alone when it has an image or no own cover', () => {
    const image = { fileId: 'i1', kind: 'image' as const, name: '01_i1.png', url: '' }
    const withImage = stub([image, video])
    expect(withListingCover(withImage, { id: '77', cover: { type: 'cover_image', url: SIZED } })).toBe(
      withImage
    )
    const videoOnly = stub([video])
    // `post_image` is one of the post's own pictures; null / missing is no cover.
    for (const cover of [{ type: 'post_image', url: SIZED }, null, undefined, { type: 'cover_image' }])
      expect(withListingCover(videoOnly, { id: '77', cover })).toBe(videoOnly)
  })
})

describe('collectDownloadableCreators', () => {
  const user = (name: string) => ({ userId: `u_${name}`, name, iconUrl: `https://x/${name}.png` })

  it('includes both supported and merely-followed creators, flagging paid vs free', () => {
    const supporting = [{ creatorId: 'paid', user: user('Paid') }]
    const following = [
      // free plan / plain follow — the case plan.listSupporting misses
      { creatorId: 'free', user: user('Free'), isFollowed: true, isSupported: false, isStopped: false },
      // support stopped but valid until month-end — still paid access
      { creatorId: 'grace', user: user('Grace'), isFollowed: true, isSupported: false, isStopped: true }
    ]
    const out = collectDownloadableCreators(supporting, following)
    expect(out.map((c) => c.creatorId)).toEqual(['paid', 'free', 'grace'])
    expect(out.every((c) => c.serviceId === 'fanbox')).toBe(true)
    expect(out[1]).toMatchObject({ creatorId: 'free', name: 'Free', iconUrl: 'https://x/Free.png' })
    // paid & grace are 支援中; plain follow is フォロー中
    expect(out.map((c) => c.supporting)).toEqual([true, false, true])
  })

  it('de-dupes a creator present in both sources, keeping the supporting entry', () => {
    const supporting = [{ creatorId: 'dup', user: user('FromPlan') }]
    const following = [{ creatorId: 'dup', user: user('FromFollow'), isSupported: false }]
    const out = collectDownloadableCreators(supporting, following)
    expect(out).toHaveLength(1)
    expect(out[0].name).toBe('FromPlan')
    // supporting source wins the de-dupe, so it stays flagged paid
    expect(out[0].supporting).toBe(true)
  })

  it('flags an isSupported follow as paid even when not in plan.listSupporting', () => {
    const out = collectDownloadableCreators([], [{ creatorId: 'sup', isSupported: true }])
    expect(out[0].supporting).toBe(true)
  })

  it('does not throw when a source is not an array (defends against API shape drift)', () => {
    // e.g. FANBOX returning `body: { plans: [...] }` instead of `body: [...]`.
    const bad = { plans: [{ creatorId: 'x' }] } as unknown as Parameters<
      typeof collectDownloadableCreators
    >[0]
    expect(collectDownloadableCreators(bad, [{ creatorId: 'free' }])).toEqual([
      { serviceId: 'fanbox', creatorId: 'free', name: 'free', iconUrl: undefined, supporting: false }
    ])
  })

  it('falls back to creatorId when no display name is present, and skips blank ids', () => {
    const out = collectDownloadableCreators([], [
      { creatorId: 'noname' },
      { creatorId: '' }
    ])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ creatorId: 'noname', name: 'noname', iconUrl: undefined, supporting: false })
  })
})
