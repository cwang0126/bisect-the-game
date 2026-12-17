import { expect, test } from 'vitest'
import { Plane, Vector3 as V } from 'three'
import { decayBase, score, stroke, thresholds } from './model'
import { watermelon, region } from './items/watermelon'

const { measure, split, total, whole } = watermelon(42)

test('unit sphere half volume and centroid', () => {
  const half = region(new Plane(new V(1, 0, 0), 0), new V(1, 1, 1), new V(), 1)
  expect(half.mass).toBeCloseTo((2 * Math.PI) / 3, 10)
  expect(half.center.x).toBeCloseTo(0.375, 10)
})
test('all orientations conserve mass and first moment, including grazing cuts', () => {
  for (let i = 0; i < 500; i++) {
    const p = new Plane(new V(Math.cos(i), Math.sin(i), Math.cos(5 * i)).normalize(), i / 200 - 1.25)
    const a = measure(p),
      b = measure(p.clone().negate())
    expect(a.mass + b.mass).toBeCloseTo(whole.mass, 8)
    const center = a.center
      .multiplyScalar(a.mass)
      .addScaledVector(b.center, b.mass)
      .divideScalar(whole.mass)
    expect(center.distanceTo(whole.center)).toBeLessThan(1e-10)
    const cut = split(p)
    if (cut) expect(cut.result.a + cut.result.b).toBe(total)
  }
})
test('asymmetry and tangency', () => {
  expect(split(new Plane(new V(1, 0, 0)))!.result.diff).toBeGreaterThan(0)
  expect(split(new Plane(new V(1, 0, 0), -1.27))).toBeNull()
})
test('100 point exponential scale, total weight normalization, difficulty base and fragments', () => {
  expect(score(10000, 10000).points).toBe(100)
  expect(score(10000, 10000, 20000, 2.0).points).toBe(100)
  expect(score(10050, 9950).points).toBe(99.06)
  expect(score(4000, 4000, 10000, 1.8, 3).points).toBe(96)
  expect(score(9006, 8994, 20000, 1, 3).points).toBe(97.89)
  expect(score(10007, 9993, 20000, 1, 2).points).toBe(99.87)

  // Higher difficulty produces a smaller exponential base -> steeper score drop for the same relative error.
  expect(decayBase(2.0)).toBeLessThan(decayBase(1.5))
  expect(decayBase(1.5)).toBeLessThan(decayBase(1.0))
  expect(score(10500, 9500, 20000, 2.0).points).toBeLessThan(score(10500, 9500, 20000, 1.5).points)
  expect(score(10500, 9500, 20000, 1.5).points).toBeLessThan(score(10500, 9500, 20000, 1.0).points)

  // Equal absolute weight diff (1000 cg = 10 g) penalizes a lighter item more than a heavier item.
  expect(score(5500, 4500, 10000, 1.0).points).toBeLessThan(score(50500, 49500, 100000, 1.0).points)
  // Equal relative diff percentage (diff / w = 5%) yields identical scores regardless of total mass.
  expect(score(5250, 4750, 10000, 1.4).points).toBe(score(52500, 47500, 100000, 1.4).points)
})
test('exponential inverse curve awards high marks near center and decays smoothly with error', () => {
  const samples = [
    [0, 100, 'PERFECT', 3],
    [50, 99.06, 'SSS', 3],
    [200, 96.28, 'SS', 3],
    [500, 90.95, 'S', 3],
    [1000, 82.72, 'A', 2],
    [1500, 75.23, 'B', 1],
    [3000, 56.6, 'C', 1],
    [6000, 32.04, 'D', 0],
  ] as const
  for (const [offset, points, grade, stars] of samples) {
    expect(score(10000 + offset, 10000 - offset)).toMatchObject({ points, grade, stars })
  }
  expect(score(10500, 9500, 25000, 1, 3).stars).toBe(2)
})
test('chapter star thresholds use unified 100-point scale across all five chapters', () => {
  expect(thresholds(1)).toEqual([35, 80, 90])
  expect(thresholds(2)).toEqual([45, 80, 90])
  expect(thresholds(3)).toEqual([55, 80, 90])
  expect(thresholds(4)).toEqual([65, 80, 90])
  expect(thresholds(5)).toEqual([70, 80, 90])
  // 42.90 pts (offset 4450, diff/w = 44.5%) passes Ch1 (35) but fails Ch2 (45)..Ch5 (70).
  expect(score(14450, 5550, 20000, 1, 2, 1).stars).toBe(1)
  expect(score(14450, 5550, 20000, 1, 2, 2).stars).toBe(0)
  expect(score(14450, 5550, 20000, 1, 2, 5).stars).toBe(0)
  // 68.42 pts (offset 2000, diff/w = 20%) passes Ch1..Ch4 (65) but fails Ch5 (70).
  expect(score(12000, 8000, 20000, 1, 2, 3).stars).toBe(1)
  expect(score(12000, 8000, 20000, 1, 2, 4).stars).toBe(1)
  expect(score(12000, 8000, 20000, 1, 2, 5).stars).toBe(0)
  // 75.23 pts (offset 1500, diff/w = 15%) passes Ch5 (70) with 1 star.
  expect(score(11500, 8500, 20000, 1, 2, 5).stars).toBe(1)
})
test('star boundaries tighten monotonically with higher difficulty on the 100-point scale', () => {
  const w = 100000
  const maxGapFor = (difficulty: number, minStars: number) => {
    let lo = 0,
      hi = w - 2
    while (lo < hi) {
      const mid = (lo + hi + 2) >> 1
      const even = mid - (mid % 2)
      const s = score((w + even) / 2, (w - even) / 2, w, difficulty).stars
      if (s >= minStars) lo = even
      else hi = even - 2
    }
    return lo
  }
  const g1 = maxGapFor(1.0, 3)
  const g2 = maxGapFor(1.5, 3)
  const g3 = maxGapFor(2.0, 3)
  expect(g1).toBeGreaterThan(g2)
  expect(g2).toBeGreaterThan(g3)
  expect(g3).toBeGreaterThan(2000)
})
test('relative gesture thresholds and reversal', () => {
  const a = { x: 0, y: 0, t: 0 },
    b = { x: 30, y: 0, t: 500 }
  expect(stroke([a, b], 100)).toHaveLength(2)
  expect(stroke([a, { ...b, t: 501 }], 100)).toBe('slow')
  expect(stroke([a, b], 101)).toBe('short')
  expect(stroke([a, { x: 50, y: 0, t: 150 }, b], 100)).toBe('curve')
})
test('a relaxed one-second stroke works at different screen sizes', () => {
  for (const diameter of [250, 500, 900]) {
    const path = Array.from({ length: 21 }, (_, i) => ({ x: 0, y: (diameter * i) / 20, t: i * 50 }))
    expect(stroke(path, diameter)).toHaveLength(2)
    expect(
      stroke(
        path.map((p) => ({ ...p, t: p.t * 2 })),
        diameter,
      ),
    ).toBe('slow')
  }
})

test('gesture decisions remain consistent with sparse, regular and dense pointer samples', () => {
  for (const count of [12, 60, 120]) {
    for (const diameter of [290, 480, 750]) {
      for (let i = 0; i < 24; i++) {
        const angle = (i * Math.PI) / 12
        const path = Array.from({ length: count + 1 }, (_, j) => {
          const f = j / count
          const noise = 0.009 * Math.sin(j * 3.7) * Math.sin(f * Math.PI)
          return {
            x: diameter * (f * Math.cos(angle) - noise * Math.sin(angle)),
            y: diameter * (f * Math.sin(angle) + noise * Math.cos(angle)),
            t: f * 1000,
          }
        })
        expect(stroke(path, diameter)).toHaveLength(2)
        expect(
          stroke(
            path.map((p) => ({ ...p, t: p.t * 2 })),
            diameter,
          ),
        ).toBe('slow')
        expect(
          stroke(
            path.map((p) => ({ ...p, x: p.x * 0.2, y: p.y * 0.2 })),
            diameter,
          ),
        ).toBe('short')
        const folded = [...path]
        folded.splice(Math.floor(count / 2), 0, path[0])
        expect(stroke(folded, diameter)).toBe('curve')
      }
    }
  }
})
