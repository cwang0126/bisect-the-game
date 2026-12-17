export type Chapter = 1 | 2 | 3 | 4 | 5

export const MAX_SCORE = 100

export const CHAPTER_ONE_STAR_PCT: Record<Chapter, number> = {
  1: 35,
  2: 45,
  3: 55,
  4: 65,
  5: 70,
}

export function chapterOneStarPct(chapter: Chapter = 1) {
  return CHAPTER_ONE_STAR_PCT[chapter]
}

/**
 * Exponential decay base b(d) = 0.15^d.
 * Higher item difficulty produces a smaller base and a steeper score drop per % weight difference.
 */
export function decayBase(difficulty = 1) {
  return Math.pow(0.15, difficulty)
}

export function thresholds(chapter: Chapter = 1) {
  return [chapterOneStarPct(chapter), 80, 90]
}

export function score(
  a: number,
  b: number,
  w = a + b,
  difficulty = 1,
  count = 2,
  chapter: Chapter = 1,
) {
  if (![a, b, w].every(Number.isSafeInteger) || !(a > 0 && b > 0 && w >= a + b))
    throw new RangeError('Invalid mass in centigrams')
  if (!(typeof difficulty === 'number' && Number.isFinite(difficulty) && difficulty > 0))
    throw new RangeError('Invalid difficulty')
  const diff = Math.abs(a - b)
  const error = diff / w
  const loss = (w - a - b) / w
  const base = MAX_SCORE * Math.pow(decayBase(difficulty), error)
  const points = base * (1 - 0.2 * loss)
  const deduction = base * 0.2 * loss
  const rounded = Math.round(points * 100) / 100
  const centipoints = Math.round(rounded * 100)
  const grade =
    !diff && !loss && count === 2
      ? 'PERFECT'
      : rounded >= 98
        ? 'SSS'
        : rounded >= 94
          ? 'SS'
          : rounded >= 90
            ? 'S'
            : rounded >= 80
              ? 'A'
              : rounded >= 70
                ? 'B'
                : rounded >= 50
                  ? 'C'
                  : 'D'
  return {
    stars: thresholds(chapter).filter((min) => centipoints >= Math.round(min * 100)).length,
    a,
    b,
    diff,
    grade,
    count,
    lost: w - a - b,
    deduction: Math.round(deduction * 100) / 100,
    points: rounded,
  }
}
export type Result = ReturnType<typeof score>

export type Sample = { x: number; y: number; t: number }
export const minStrokeSpan = 0.3
const minDiametersPerSecond = 0.6
export function stroke(samples: Sample[], diameter: number) {
  const a = samples[0],
    b = samples.at(-1)!
  const dx = b.x - a.x,
    dy = b.y - a.y
  const span = Math.hypot(dx, dy)
  if (span < minStrokeSpan * diameter) return 'short'
  if (span * 1000 < (b.t - a.t) * minDiametersPerSecond * diameter) return 'slow'
  let progress = 0,
    x = 0,
    y = 0
  for (const p of samples) {
    const u = p.x - a.x,
      v = p.y - a.y
    const along = (dx * u + dy * v) / span
    if (along < progress - 0.12 * span || Math.abs(dx * v - dy * u) > 0.16 * span * span) return 'curve'
    progress = Math.max(progress, along)
    x += p.x
    y += p.y
  }
  x /= samples.length
  y /= samples.length
  let xx = 0,
    yy = 0,
    xy = 0
  for (const p of samples) {
    xx += (p.x - x) ** 2
    yy += (p.y - y) ** 2
    xy += (p.x - x) * (p.y - y)
  }
  const theta = Math.atan2(2 * xy, xx - yy) / 2
  const u = (Math.cos(theta) * span) / 2,
    v = (Math.sin(theta) * span) / 2
  return [
    { x: x - u, y: y - v },
    { x: x + u, y: y + v },
  ]
}
