import { describe, expect, it } from 'vitest'
import type { LibraryFile, LibraryPost } from '@shared/types'
import {
  ALL,
  formatBytes,
  creatorsIn,
  filterPosts,
  servicesIn,
  splitFiles,
  toSortedViewPosts,
  withWidth
} from './library'

function post(over: Partial<LibraryPost>): LibraryPost {
  return {
    serviceId: 'fanbox',
    creatorId: 'demo-a',
    creatorName: 'Demo A',
    postId: 'p1',
    title: 'Post',
    postedAt: '2026-01-01T00:00:00.000Z',
    year: 2026,
    month: 1,
    dirPath: 'fanbox/demo-a/2026/01/p1',
    fileCount: 1,
    sizeBytes: 10,
    type: 'image',
    completed: true,
    ...over
  }
}

const posts = toSortedViewPosts([
  post({ postId: 'old', title: 'Old one', postedAt: '2025-12-01T00:00:00.000Z' }),
  post({ postId: 'new', title: 'Ｎｅｗ Ｓｈｏｔ', postedAt: '2026-02-01T00:00:00.000Z' }),
  post({
    serviceId: 'fantia',
    creatorId: 'demo-b',
    creatorName: 'Beta',
    postId: 'f1',
    title: 'Fantia post'
  })
])

describe('library list', () => {
  it('sorts newest first', () => {
    expect(posts.map((p) => p.postId)).toEqual(['new', 'f1', 'old'])
  })

  it('filters by service, creator and a width/case-insensitive query', () => {
    expect(filterPosts(posts, { ...ALL, service: 'fantia' }).map((p) => p.postId)).toEqual(['f1'])
    expect(filterPosts(posts, { ...ALL, creator: 'demo-a' }).map((p) => p.postId)).toEqual([
      'new',
      'old'
    ])
    expect(filterPosts(posts, { ...ALL, query: 'new shot' }).map((p) => p.postId)).toEqual(['new'])
    expect(filterPosts(posts, { ...ALL, query: 'beta' }).map((p) => p.postId)).toEqual(['f1'])
  })

  it('lists services and creators that have posts', () => {
    expect(servicesIn(posts)).toEqual([
      { id: 'fantia', count: 1 },
      { id: 'fanbox', count: 2 }
    ])
    expect(creatorsIn(posts, 'fanbox')).toEqual([{ id: 'demo-a', name: 'Demo A', count: 2 }])
  })
})

describe('post files', () => {
  it('groups files by kind', () => {
    const f = (name: string, kind: LibraryFile['kind']): LibraryFile => ({
      name,
      url: `/m/${name}`,
      kind,
      sizeBytes: 1
    })
    const m = splitFiles([
      f('a.png', 'image'),
      f('b.mp4', 'video'),
      f('c.mp3', 'audio'),
      f('d.zip', 'file')
    ])
    expect([m.images, m.videos, m.audio, m.others].map((x) => x.map((y) => y.name))).toEqual([
      ['a.png'],
      ['b.mp4'],
      ['c.mp3'],
      ['d.zip']
    ])
  })

  it('appends the thumbnail width to a media URL', () => {
    expect(withWidth('https://pc.example.ts.net/media/1/s/a.png', 320)).toBe(
      'https://pc.example.ts.net/media/1/s/a.png?w=320'
    )
    expect(withWidth('https://x/a?b=1', 320)).toBe('https://x/a?b=1&w=320')
  })
})

describe('formatBytes', () => {
  it('uses B and KB below a megabyte', () => {
    expect(formatBytes(20)).toBe('20 B')
    expect(formatBytes(1536)).toBe('2 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB')
  })
})
