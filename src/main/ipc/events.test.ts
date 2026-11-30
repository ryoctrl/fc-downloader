import { afterEach, describe, expect, it, vi } from 'vitest'
import { emitMainEvent, onMainEvent, type MainEvent } from './events'

const offs: (() => void)[] = []
afterEach(() => {
  while (offs.length) offs.pop()!()
  vi.restoreAllMocks()
})

describe('main event bus', () => {
  it('delivers each event with its payload to every subscriber', () => {
    const a: MainEvent[] = []
    const b: MainEvent[] = []
    offs.push(onMainEvent((e) => a.push(e)))
    offs.push(onMainEvent((e) => b.push(e)))
    emitMainEvent('services:authChanged', { serviceId: 'fanbox', loggedIn: true })
    expect(a).toEqual([
      { event: 'services:authChanged', payload: { serviceId: 'fanbox', loggedIn: true } }
    ])
    expect(b).toEqual(a)
  })

  it('stops delivering after unsubscribe', () => {
    const got: MainEvent[] = []
    const off = onMainEvent((e) => got.push(e))
    off()
    emitMainEvent('download:queue', { active: null, queued: [] })
    expect(got).toEqual([])
  })

  it('keeps delivering to the others when one subscriber throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const got: MainEvent[] = []
    offs.push(
      onMainEvent(() => {
        throw new Error('boom')
      })
    )
    offs.push(onMainEvent((e) => got.push(e)))
    expect(() => emitMainEvent('download:queue', { active: 'fantia', queued: [] })).not.toThrow()
    expect(got).toHaveLength(1)
  })
})
