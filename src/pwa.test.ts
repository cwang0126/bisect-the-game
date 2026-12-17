import { describe, expect, it } from 'vitest'
import {
  AUTO_RELOAD_COOLDOWN_MS,
  AUTO_RELOAD_STORAGE_KEY,
  isSafeUpdateView,
  markAutoReloadForUpdate,
  resolveAssetUrl,
  shouldAutoReloadForUpdate,
} from './pwa'

describe('PWA update safety, auto-reload guard, and subpath asset URLs', () => {
  it('only allows applying updates at safe non-playing views', () => {
    expect(isSafeUpdateView('menu')).toBe(true)
    expect(isSafeUpdateView('levels')).toBe(true)
    expect(isSafeUpdateView('practice')).toBe(true)
    expect(isSafeUpdateView('match-setup')).toBe(true)
    expect(isSafeUpdateView('play')).toBe(false)
    expect(isSafeUpdateView('match')).toBe(false)
  })

  it('guards automatic update reloads with a cooldown window', () => {
    const map = new Map<string, string>()
    const fakeStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v)
      },
    }

    expect(shouldAutoReloadForUpdate(null, 1000)).toBe(true)
    expect(shouldAutoReloadForUpdate(fakeStorage, 1000)).toBe(true)

    markAutoReloadForUpdate(fakeStorage, 1000)
    expect(map.get(AUTO_RELOAD_STORAGE_KEY)).toBe('1000')
    expect(shouldAutoReloadForUpdate(fakeStorage, 1000 + AUTO_RELOAD_COOLDOWN_MS - 1)).toBe(false)
    expect(shouldAutoReloadForUpdate(fakeStorage, 1000 + AUTO_RELOAD_COOLDOWN_MS)).toBe(true)

    // Corrupted or blocked storage degrades safely to allowing an update
    map.set(AUTO_RELOAD_STORAGE_KEY, 'not-a-number')
    expect(shouldAutoReloadForUpdate(fakeStorage, 5000)).toBe(true)
    const throwingStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(() => markAutoReloadForUpdate(throwingStorage, 5000)).not.toThrow()
    expect(shouldAutoReloadForUpdate(throwingStorage, 5000)).toBe(true)
  })

  it('resolves root and subpath asset URLs cleanly', () => {
    expect(resolveAssetUrl('/', '/wood.jpg')).toBe('/wood.jpg')
    expect(resolveAssetUrl('/', 'sw.js')).toBe('/sw.js')
    expect(resolveAssetUrl('/bisect-the-game/', '/wood.jpg')).toBe('/bisect-the-game/wood.jpg')
    expect(resolveAssetUrl('/bisect-the-game/', 'sw.js')).toBe('/bisect-the-game/sw.js')
    expect(resolveAssetUrl('/bisect-the-game', '/logo.png')).toBe('/bisect-the-game/logo.png')
  })
})
