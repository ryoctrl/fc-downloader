import { describe, expect, it } from 'vitest'
import { sanitizeTrayLabels, shouldHideOnClose } from './policy'

describe('shouldHideOnClose', () => {
  it('hides only when the setting is on, no quit is under way, and the tray exists', () => {
    expect(shouldHideOnClose({ closeToTray: true, quitting: false, trayReady: true })).toBe(true)
  })

  it('lets the window close when the setting is off', () => {
    expect(shouldHideOnClose({ closeToTray: false, quitting: false, trayReady: true })).toBe(false)
  })

  it('lets the window close during a real quit (tray Quit, OS shutdown)', () => {
    expect(shouldHideOnClose({ closeToTray: true, quitting: true, trayReady: true })).toBe(false)
  })

  it('never hides without a tray to bring the window back', () => {
    expect(shouldHideOnClose({ closeToTray: true, quitting: false, trayReady: false })).toBe(false)
  })
})

describe('sanitizeTrayLabels', () => {
  it('trims both labels', () => {
    expect(sanitizeTrayLabels({ open: '  Open  ', quit: 'Quit ' })).toEqual({
      open: 'Open',
      quit: 'Quit'
    })
  })

  it('caps overly long labels', () => {
    const out = sanitizeTrayLabels({ open: 'x'.repeat(500), quit: 'Quit' })
    expect(out?.open.length).toBe(80)
  })

  it('rejects missing, empty, or non-string labels', () => {
    expect(sanitizeTrayLabels(null)).toBeNull()
    expect(sanitizeTrayLabels('Open')).toBeNull()
    expect(sanitizeTrayLabels({ open: 'Open' })).toBeNull()
    expect(sanitizeTrayLabels({ open: '   ', quit: 'Quit' })).toBeNull()
    expect(sanitizeTrayLabels({ open: 1, quit: 'Quit' })).toBeNull()
  })
})
