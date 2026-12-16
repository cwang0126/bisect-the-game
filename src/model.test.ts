import { expect, test } from 'vitest'
import { Plane, Vector3 as V } from 'three'
import { score, stroke, thresholds } from './model'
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
test('100 point scale, fragments and difficulty', () => {
  expect(score(10000, 10000).points).toBe(100)
  expect(score(10050, 9950).points).toBe(97.45)
  expect(score(4000, 4000, 10000, 2).points).toBe(192)
  expect(score(9006, 8994, 20000).points).toBe(97.47)
  expect(score(10007, 9993).points).toBe(99.39)
})
test('near-center cuts earn high marks while tighter cuts still score higher', () => {
  const samples = [
    [0, 100, 'PERFECT', 3],
    [5, 99.54, 'SSS', 3],
    [50, 97.45, 'SSS', 3],
    [100, 96.48, 'SS', 3],
    [300, 94.03, 'S', 3],
    [500, 90.93, 'S', 3],
    [800, 84.51, 'A', 2],
    [1000, 79.4, 'A', 1],
    [1500, 65.68, 'B', 1],
    [2500, 42.32, 'C', 1],
    [3000, 34.01, 'D', 0],
  ] as const
  for (const [offset, points, grade, stars] of samples) {
    expect(score(10000 + offset, 10000 - offset)).toMatchObject({ points, grade, stars })
  }
  expect(score(10500, 9500, 25000, 1, 3).stars).toBe(2)
})
test('chapter star thresholds match scoring table across all five multipliers', () => {
  expect(thresholds(1, 1)).toEqual([35, 80, 90])
  expect(thresholds(1, 2)).toEqual([55, 80, 90])
  expect(thresholds(1, 3)).toEqual([70, 80, 90])
  expect(thresholds(1.2, 2)).toEqual([66, 96, 108])
  expect(thresholds(1.2, 3)).toEqual([84, 96, 108])
  expect(thresholds(1.5, 2)).toEqual([82.5, 120, 135])
  expect(thresholds(1.5, 3)).toEqual([105, 120, 135])
  expect(thresholds(1.8, 2)).toEqual([99, 144, 162])
  expect(thresholds(1.8, 3)).toEqual([126, 144, 162])
  expect(thresholds(2, 2)).toEqual([110, 160, 180])
  expect(thresholds(2, 3)).toEqual([140, 160, 180])
  // 42.32 pts passes Ch1 (35) but fails Ch2 (55) and Ch3 (70).
  expect(score(12500, 7500, 20000, 1, 2, 1).stars).toBe(1)
  expect(score(12500, 7500, 20000, 1, 2, 2).stars).toBe(0)
  expect(score(12500, 7500, 20000, 1, 2, 3).stars).toBe(0)
  // 65.68 pts passes Ch1 and Ch2 (55) but fails Ch3 (70).
  expect(score(11500, 8500, 20000, 1, 2, 2).stars).toBe(1)
  expect(score(11500, 8500, 20000, 1, 2, 3).stars).toBe(0)
  // 79.40 pts passes Ch3 (70) with 1 star.
  expect(score(11000, 9000, 20000, 1, 2, 3).stars).toBe(1)
})
test('rounded star boundaries scale with fruit mass and difficulty', () => {
  for (const [total, multiplier, gaps] of [
    [16467, 1.2, [4831, 1613, 911]],
    [18911, 2, [5547, 1849, 1041]],
    [24061, 1.5, [7055, 2347, 1315]],
    [26509, 1.8, [7771, 2585, 1443]],
    [427106, 1, [125068, 41382, 22574]],
  ] as const) {
    const at = (gap: number) => score((total + gap) / 2, (total - gap) / 2, total, multiplier)
    gaps.forEach((gap, i) => {
      expect(at(gap).stars).toBe(i + 1)
      expect(at(gap + 2).stars).toBe(i)
    })
  }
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
