import { describe, expect, it } from 'vitest'
import { fmtCount, fmtSize } from './data'
import { toViewPost, treeColumnWidths } from './library'

const MB = 1024 * 1024

function post(o: { creator: string; id: number; year?: number; month?: number; mb: number }) {
  return toViewPost({
    serviceId: 'fantia',
    creatorId: o.creator,
    creatorName: 'Demo',
    postId: `demo-${o.id}`,
    title: `Demo ${o.id}`,
    postedAt: '2026-01-01',
    year: o.year ?? 2026,
    month: o.month ?? 1,
    dirPath: `/demo/${o.id}`,
    fileCount: 1,
    sizeBytes: o.mb * MB,
    type: 'image',
    completed: true
  })
}

describe('fmtSize', () => {
  it('picks the unit by size', () => {
    expect(fmtSize(0)).toBe('0 MB')
    expect(fmtSize(0.2)).toBe('205 KB')
    expect(fmtSize(29)).toBe('29 MB')
    expect(fmtSize(48.5 * 1024)).toBe('48.5 GB')
    expect(fmtSize(1.234 * 1024 * 1024)).toBe('1.23 TB')
  })

  it('moves up a unit instead of showing 1024 of the smaller one', () => {
    expect(fmtSize(1023.6)).toBe('1.0 GB')
    expect(fmtSize(1023.96 * 1024)).toBe('1.00 TB')
  })
})

describe('fmtCount', () => {
  it('groups thousands', () => {
    expect(fmtCount(7)).toBe('7')
    expect(fmtCount(17854)).toBe('17,854')
  })
})

describe('treeColumnWidths', () => {
  it('fits the total count and the widest size of any tree row', () => {
    const posts = [
      // One month at 1000 MB ("1000 MB", 7ch) is wider than every other node.
      post({ creator: 'a', id: 1, month: 1, mb: 1000 }),
      post({ creator: 'a', id: 2, month: 2, mb: 300 }),
      post({ creator: 'b', id: 3, mb: 1 })
    ]
    // Total, service and creator "a" are all "1.3 GB" (6ch).
    expect(treeColumnWidths(posts)).toEqual({ countCh: 1, sizeCh: 7 })
  })

  it('counts the separators of a large total', () => {
    const posts = Array.from({ length: 1200 }, (_, i) => post({ creator: 'a', id: i, mb: 1 }))
    expect(treeColumnWidths(posts).countCh).toBe('1,200'.length)
  })
})
