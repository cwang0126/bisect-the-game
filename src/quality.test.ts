import { describe, expect, it } from 'vitest'
import {
  createAdaptiveQuality,
  effectivePixelRatio,
  parseQuality,
  recordActiveFrame,
  setQualityMode,
} from './quality'

describe('adaptive quality controller', () => {
  it('parses valid quality values and falls back to auto', () => {
    expect(parseQuality('auto')).toBe('auto')
    expect(parseQuality('low')).toBe('low')
    expect(parseQuality('high')).toBe('high')
    expect(parseQuality('ultra')).toBe('auto')
    expect(parseQuality(null)).toBe('auto')
  })

  it('caps auto pixel ratio at ~3.7M pixel framebuffer budget while respecting manual tiers', () => {
    const auto = createAdaptiveQuality('auto')
    // 1920x1080 = 2.07M px -> budget sqrt(3.7M / 2.07M) ~= 1.336 -> below 1.5 cap
    const hiRes = effectivePixelRatio(auto, 1920, 1080, 2)
    expect(hiRes).toBeGreaterThan(1.3)
    expect(hiRes).toBeLessThan(1.36)

    const low = createAdaptiveQuality('low')
    expect(effectivePixelRatio(low, 1280, 720, 2)).toBe(0.8)
    expect(low.shadows).toBe(false)
    expect(low.reducedFx).toBe(true)

    const high = createAdaptiveQuality('high')
    expect(effectivePixelRatio(high, 1920, 1080, 2)).toBe(2)
    expect(high.shadows).toBe(true)
  })

  it('steps down DPR, then sheds shadows and fx on sustained slow frames', () => {
    const state = createAdaptiveQuality('auto')
    // Simulate 4 overloaded windows (45 frames each at 24ms)
    for (let window = 0; window < 4; window++) {
      let changed = false
      const ratio = effectivePixelRatio(state, 1280, 720, 2)
      for (let i = 0; i < 45; i++) {
        if (recordActiveFrame(state, 24, ratio).changed) changed = true
      }
      expect(changed).toBe(true)
    }
    expect(state.ratioCap).toBe(0.8)
    expect(state.shadows).toBe(false)
    expect(state.reducedFx).toBe(true)
    expect(state.downgrades).toBe(4)
  })

  it('prevents thrashing via cooldown and bounce cap', () => {
    const state = createAdaptiveQuality('auto')
    // One downgrade: 1.5 -> 1.3
    for (let i = 0; i < 45; i++) recordActiveFrame(state, 24, 1.5)
    expect(state.ratioCap).toBe(1.3)
    expect(state.cooldownFrames).toBe(180)

    // During cooldown (3 windows = 135 frames < 180), comfortable frames must NOT trigger upgrade
    let upgradedDuringCooldown = false
    for (let i = 0; i < 135; i++) {
      if (recordActiveFrame(state, 8.3, 1.3).changed) upgradedDuringCooldown = true
    }
    expect(upgradedDuringCooldown).toBe(false)
    expect(state.ratioCap).toBe(1.3)

    // After cooldown finishes (45 more frames) + 3 comfortable windows (135 frames), steps up once slowly
    let upgradedAfter = false
    for (let i = 0; i < 45 + 135; i++) {
      if (recordActiveFrame(state, 8.3, 1.3).changed) upgradedAfter = true
    }
    expect(upgradedAfter).toBe(true)
    expect(state.ratioCap).toBe(1.45)
    expect(state.upgrades).toBe(1)

    // Bounce again repeatedly: upgrades must cap at 2 and stop oscillating
    for (let i = 0; i < 45; i++) recordActiveFrame(state, 24, 1.45)
    for (let i = 0; i < 180 + 135; i++) recordActiveFrame(state, 8.3, 1.25)
    expect(state.upgrades).toBe(2)

    for (let i = 0; i < 45; i++) recordActiveFrame(state, 24, 1.4)
    let oscillated = false
    for (let i = 0; i < 600; i++) {
      if (recordActiveFrame(state, 8.3, 1.2).changed) oscillated = true
    }
    expect(oscillated).toBe(false)
  })

  it('never alters manual low or high modes on slow frames', () => {
    const low = setQualityMode(createAdaptiveQuality('auto'), 'low')
    const high = setQualityMode(createAdaptiveQuality('auto'), 'high')
    for (let i = 0; i < 90; i++) {
      expect(recordActiveFrame(low, 28, 0.8).changed).toBe(false)
      expect(recordActiveFrame(high, 28, 2.0).changed).toBe(false)
    }
    expect(low.ratioCap).toBe(0.8)
    expect(high.ratioCap).toBe(2)
  })
})
