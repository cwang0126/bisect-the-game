import { describe, expect, it } from 'vitest'
import { isSafeUpdateView, resolveAssetUrl } from './pwa'

describe('PWA update safety and subpath asset URLs', () => {
  it('only allows applying updates at safe non-playing views', () => {
    expect(isSafeUpdateView('menu')).toBe(true)
    expect(isSafeUpdateView('levels')).toBe(true)
    expect(isSafeUpdateView('practice')).toBe(true)
    expect(isSafeUpdateView('match-setup')).toBe(true)
    expect(isSafeUpdateView('play')).toBe(false)
    expect(isSafeUpdateView('match')).toBe(false)
  })

  it('resolves root and subpath asset URLs cleanly', () => {
    expect(resolveAssetUrl('/', '/wood.jpg')).toBe('/wood.jpg')
    expect(resolveAssetUrl('/', 'sw.js')).toBe('/sw.js')
    expect(resolveAssetUrl('/bisect-the-game/', '/wood.jpg')).toBe('/bisect-the-game/wood.jpg')
    expect(resolveAssetUrl('/bisect-the-game/', 'sw.js')).toBe('/bisect-the-game/sw.js')
    expect(resolveAssetUrl('/bisect-the-game', '/logo.png')).toBe('/bisect-the-game/logo.png')
  })
})
