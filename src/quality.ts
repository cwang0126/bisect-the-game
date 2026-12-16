export type Quality = 'auto' | 'low' | 'high'

export type QualityTier = {
  /** DPR cap before viewport pixel-budget clamp (0.8..2.0). */
  ratioCap: number
  /** Whether directional shadow map is active (contact shadows always stay on). */
  shadows: boolean
  /** Lightweight particles/background motion when true. */
  reducedFx: boolean
}

export type AdaptiveState = {
  quality: Quality
  ratioCap: number
  shadows: boolean
  reducedFx: boolean
  /** Estimated sustainable target refresh rate (60, 90, 120, etc.). */
  targetHz: number
  /** Active-frame window accumulators. */
  activeFrames: number
  slowFrames: number
  activeMs: number
  /** Anti-thrash state. */
  cooldownFrames: number
  goodWindows: number
  downgrades: number
  upgrades: number
}

const FRAME_BUDGET_PIXELS = 3_700_000
const MIN_RATIO = 0.8
const AUTO_START_RATIO = 1.5
const AUTO_STEP_DOWN = 0.2
const AUTO_STEP_UP = 0.15
const WINDOW_FRAMES = 45
const SLOW_FRAME_MS = 21
const SLOW_FRAME_LIMIT = 5
const AVG_SLOW_MS = 18
const AVG_COMFORT_MS = 12.5
const COOLDOWN_AFTER_DOWNGRADE = 180
const GOOD_WINDOWS_TO_UPGRADE = 3
const MAX_AUTO_UPGRADES = 2

export function parseQuality(raw: string | null | undefined): Quality {
  if (raw === 'low' || raw === 'high' || raw === 'auto') return raw
  return 'auto'
}

export function createAdaptiveQuality(quality: Quality = 'auto'): AdaptiveState {
  return {
    quality,
    ratioCap: quality === 'low' ? MIN_RATIO : quality === 'high' ? 2 : AUTO_START_RATIO,
    shadows: quality !== 'low',
    reducedFx: quality === 'low',
    targetHz: 60,
    activeFrames: 0,
    slowFrames: 0,
    activeMs: 0,
    cooldownFrames: 0,
    goodWindows: 0,
    downgrades: 0,
    upgrades: 0,
  }
}

export function setQualityMode(state: AdaptiveState, quality: Quality): AdaptiveState {
  return {
    ...createAdaptiveQuality(quality),
    targetHz: state.targetHz,
  }
}

export function effectivePixelRatio(
  state: AdaptiveState,
  width: number,
  height: number,
  devicePixelRatio: number,
): number {
  const area = Math.max(1, width * height)
  const budget = Math.max(MIN_RATIO, Math.sqrt(FRAME_BUDGET_PIXELS / area))
  const limit =
    state.quality === 'low'
      ? MIN_RATIO
      : state.quality === 'high'
        ? 2
        : Math.min(state.ratioCap, budget)
  return Math.min(Math.max(0.5, devicePixelRatio || 1), limit)
}

export function currentTier(state: AdaptiveState): QualityTier {
  return {
    ratioCap: state.ratioCap,
    shadows: state.shadows,
    reducedFx: state.reducedFx,
  }
}

/**
 * Feeds one active rendered frame interval into the adaptive quality controller.
 * Returns `{ changed: true }` when resolution, shadows, or effect tier changed
 * so the renderer can apply the update without thrashing.
 */
export function recordActiveFrame(
  state: AdaptiveState,
  elapsedMs: number,
  currentRatio: number,
): { changed: boolean } {
  if (!(elapsedMs > 0 && elapsedMs < 100)) return { changed: false }

  // Estimate sustainable refresh tier conservatively (60 / 90 / 120 Hz).
  if (elapsedMs < 9.5 && state.targetHz < 120) {
    state.targetHz = 120
  } else if (elapsedMs < 12.2 && state.targetHz < 90) {
    state.targetHz = 90
  }

  if (state.quality !== 'auto') return { changed: false }

  if (state.cooldownFrames > 0) {
    state.cooldownFrames--
  }

  state.activeFrames++
  state.activeMs += Math.min(elapsedMs, 50)
  if (elapsedMs > SLOW_FRAME_MS) state.slowFrames++

  if (state.activeFrames < WINDOW_FRAMES) return { changed: false }

  const avgMs = state.activeMs / state.activeFrames
  const overloaded = state.slowFrames >= SLOW_FRAME_LIMIT || avgMs > AVG_SLOW_MS
  const comfortable = state.slowFrames === 0 && avgMs <= AVG_COMFORT_MS

  state.activeFrames = 0
  state.slowFrames = 0
  state.activeMs = 0

  if (overloaded) {
    state.goodWindows = 0
    let changed = false

    // Step 1: Drop dynamic shadow map first if still enabled and already under pressure,
    // or step down DPR cleanly toward 0.8 while keeping contact shadows crisp.
    if (currentRatio > MIN_RATIO + 0.01) {
      const nextRatio = Math.max(MIN_RATIO, Math.round((Math.min(state.ratioCap, currentRatio) - AUTO_STEP_DOWN) * 100) / 100)
      if (nextRatio < state.ratioCap - 0.001) {
        state.ratioCap = nextRatio
        changed = true
      }
      if (state.ratioCap <= 1.0 && state.shadows) {
        state.shadows = false
        changed = true
      }
      if (state.ratioCap <= MIN_RATIO + 0.01 && !state.reducedFx) {
        state.reducedFx = true
        changed = true
      }
    } else if (state.shadows || !state.reducedFx) {
      state.shadows = false
      state.reducedFx = true
      changed = true
    }

    if (changed) {
      state.downgrades++
      state.cooldownFrames = COOLDOWN_AFTER_DOWNGRADE
    }
    return { changed }
  }

  // Slow step-up with hysteresis & bounce cap to prevent rapid tier oscillation.
  if (
    comfortable &&
    state.cooldownFrames === 0 &&
    state.upgrades < MAX_AUTO_UPGRADES &&
    (state.ratioCap < AUTO_START_RATIO - 0.01 || !state.shadows || state.reducedFx)
  ) {
    state.goodWindows++
    if (state.goodWindows >= GOOD_WINDOWS_TO_UPGRADE) {
      state.goodWindows = 0
      state.upgrades++
      if (state.reducedFx) {
        state.reducedFx = false
      } else if (state.ratioCap < AUTO_START_RATIO - 0.01) {
        state.ratioCap = Math.min(AUTO_START_RATIO, Math.round((state.ratioCap + AUTO_STEP_UP) * 100) / 100)
        if (state.ratioCap >= 1.2) state.shadows = true
      } else if (!state.shadows) {
        state.shadows = true
      }
      return { changed: true }
    }
  } else if (!comfortable) {
    state.goodWindows = 0
  }

  return { changed: false }
}
