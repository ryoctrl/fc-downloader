import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DeviceStore } from './devices'

let dir: string
let file: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fc-devices-'))
  file = join(dir, 'remote-devices.json')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const LOGIN = 'someone@example.invalid'

describe('DeviceStore', () => {
  it('stores only a hash of the token, never the token itself', () => {
    const store = new DeviceStore(file)
    const { device, token } = store.create('  phone  ')
    expect(device.name).toBe('phone')
    const saved = readFileSync(file, 'utf-8')
    expect(saved).not.toContain(token)
    expect(saved).toMatch(/"tokenHash": "[0-9a-f]{64}"/)
    expect(store.list()[0]).not.toHaveProperty('tokenHash')
  })

  it('binds the Tailscale login on first use and then requires it', () => {
    const store = new DeviceStore(file)
    const { token } = store.create('phone')
    expect(store.authenticate(token, LOGIN)?.login).toBe(LOGIN)
    expect(store.authenticate(token, LOGIN)).not.toBeNull()
    expect(store.authenticate(token, 'other@example.invalid')).toBeNull()
    // The binding survives a restart.
    expect(new DeviceStore(file).authenticate(token, 'other@example.invalid')).toBeNull()
  })

  it('rejects a missing login, a missing token, and an unknown token', () => {
    const store = new DeviceStore(file)
    const { token } = store.create('phone')
    expect(store.authenticate(token, undefined)).toBeNull()
    expect(store.authenticate(undefined, LOGIN)).toBeNull()
    expect(store.authenticate('x'.repeat(43), LOGIN)).toBeNull()
  })

  it('rejects a revoked device', () => {
    const store = new DeviceStore(file)
    const { device, token } = store.create('phone')
    expect(store.revoke(device.id)).toBe(true)
    expect(store.authenticate(token, LOGIN)).toBeNull()
    expect(store.revoke(device.id)).toBe(false)
  })

  it('tells devices apart by token', () => {
    const store = new DeviceStore(file)
    const a = store.create('a')
    const b = store.create('b')
    expect(store.authenticate(a.token, LOGIN)?.name).toBe('a')
    expect(store.authenticate(b.token, LOGIN)?.name).toBe('b')
  })

  it('starts empty from a missing or corrupt file instead of failing', () => {
    expect(new DeviceStore(join(dir, 'missing.json')).list()).toEqual([])
    writeFileSync(file, '{not json', 'utf-8')
    expect(new DeviceStore(file).list()).toEqual([])
    writeFileSync(file, JSON.stringify({ devices: [{ id: 1, tokenHash: 'zz' }] }), 'utf-8')
    expect(new DeviceStore(file).list()).toEqual([])
  })
})
