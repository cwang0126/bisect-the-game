import { unitsPerGram } from './mass'

export type Chapter = 1 | 2 | 3

export function thresholds(multiplier: number, chapter: Chapter = 1) {
  const first = chapter === 1 ? 35 : chapter === 2 ? 55 : 70
  return [first, 80, 90].map((n) => Math.round(n * multiplier * 100) / 100)
}

export function score(
  a: number,
  b: number,
  w = a + b,
  multiplier = 1,
  count = 2,
  chapter: Chapter = 1,
) {
  if (![a, b, w].every(Number.isSafeInteger) || !(a > 0 && b > 0 && w >= a + b))
    throw new RangeError('Invalid mass in centigrams')
  const diff = Math.abs(a - b)
  const error = diff / (a + b)
  const loss = (w - a - b) / w
  // Squaring the relative error keeps near-center swipes competitive.
  const base = 95 / (1 + 20 * error ** 2) + 5 / (1 + diff / unitsPerGram)
  const points = base * (1 - 0.2 * loss) * multiplier
  const grade =
    !diff && !loss && count === 2
      ? 'PERFECT'
      : error <= 0.005
        ? 'SSS'
        : error <= 0.02
          ? 'SS'
          : error <= 0.05
            ? 'S'
            : error <= 0.1
              ? 'A'
              : error <= 0.15
                ? 'B'
                : error <= 0.25
                  ? 'C'
                  : 'D'
  const deduction = base * 0.2 * loss * multiplier
  const rounded = Math.round(points * 100) / 100
  const centipoints = Math.round(rounded * 100)
  return {
    stars: thresholds(multiplier, chapter).filter((min) => centipoints >= Math.round(min * 100)).length,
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
