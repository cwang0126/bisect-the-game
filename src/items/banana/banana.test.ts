import { expect, test } from 'vitest'
import { Plane, Vector3 as V } from 'three'
import { banana, bananaParameters, item } from '.'
import { prepare } from '../../geometry/solid'
import { generate } from '../../geometry/specimen'
import { score, thresholds } from '../../model'

const challenge = 30346

test('the banana pack bounds enclose thin and thick specimens', () => {
  expect(() => bananaParameters(-1)).toThrow()
  expect(() => bananaParameters(2 ** 32)).toThrow()
  for (const bend of item.bend) for (const arcRadius of item.arcRadius)
    for (const radius of item.radius) for (const taper of item.taper) {
      const offset = arcRadius * (1 + Math.cos(bend)) / 2
      const params = { ...bananaParameters(42), bend, arcRadius, offset, radius, taper }
      const { whole } = prepare(banana(params))
      expect(whole.mass).toBeGreaterThan(item.massRangeG[0])
      expect(whole.mass).toBeLessThan(item.massRangeG[1])
      expect(whole.principal.every((n) => Number.isFinite(n) && n > 0)).toBe(true)
      expect(whole.hulls.length).toBeGreaterThan(1)
    }
})

test('banana center cut and third-piece scrap deduction follow the 100-point exponential formula', () => {
  expect(thresholds(4)).toEqual([65, 80, 90])
  const { whole, cut } = prepare(generate(bananaParameters(item.levelSeed)))
  expect(whole.cg).toBe(18911)
  const halves = cut(new Plane(new V(1, 0, 0), 0))
  expect(halves.map((p) => p.cg)).toEqual([9861, 9050])
  for (const p of halves) expect(new Set(p.materials)).toEqual(new Set([0, 1]))
  expect(score(9861, 9050, whole.cg, item.difficulty, 2, 4)).toMatchObject({ points: 86.38, stars: 2 })

  const params = bananaParameters(challenge)
  expect(params.bend).toBeGreaterThan(1.6)
  const hard = prepare(generate(structuredClone(params)))
  expect(hard.whole.cg).toBe(32448)
  const plane = new Plane(new V(0, 0, 1), -0.3)
  const pieces = hard.cut(plane)
  expect(pieces.map((p) => p.cg)).toEqual([15926, 9593, 6929])
  expect(hard.cut(plane.clone().negate()).map((p) => p.cg)).toEqual([15926, 9593, 6929])
  expect(score(pieces[0].cg, pieces[1].cg, hard.whole.cg, item.difficulty, pieces.length))
    .toMatchObject({ points: 49.16, stars: 1, lost: 6929, deduction: 2.19 })
  const pair = hard.cut(new Plane(new V(1, 0, 0), -0.15))
  expect(score(pair[0].cg, pair[1].cg, hard.whole.cg, item.difficulty)).toMatchObject({
    stars: 3,
  })
  expect(score(pair[0].cg, pair[1].cg, hard.whole.cg, item.difficulty).points).toBeGreaterThan(95)
})

test('twenty bananas and fifty planes each conserve mass, center and inertia trace', () => {
  for (let i = 0; i < 20; i++) {
    const seed = [42, challenge, 0, 0xffffffff][i] ?? Math.imul(i, 2654435761) >>> 0
    const params = bananaParameters(seed)
    const { whole, cut } = prepare(banana(params))
    const center = new V().fromArray(whole.center)
    const trace = whole.principal.reduce((a, b) => a + b, 0)
    for (let j = 0; j < 50; j++) {
      const a = params.bend * (2 * j / 49 - 1)
      const point = new V(Math.sin(a), 0, Math.cos(a)).multiplyScalar(params.arcRadius)
      point.z -= params.offset
      const normal = new V(Math.sin(j * 2.4), Math.cos(j * 2.4), Math.sin(j * 0.47)).normalize()
      const pieces = cut(new Plane().setFromNormalAndCoplanarPoint(normal, point))
      expect(pieces.length).toBeGreaterThanOrEqual(2)
      expect(pieces.reduce((sum, p) => sum + p.cg, 0)).toBe(whole.cg)
      expect(pieces.reduce((sum, p) => sum + p.mass, 0)).toBeCloseTo(whole.mass, 7)
      const moment = new V()
      let sum = 0
      for (const p of pieces) {
        const c = new V().fromArray(p.center)
        moment.addScaledVector(c, p.mass)
        sum += p.principal.reduce((a, b) => a + b, 0) + 2 * p.mass * c.distanceToSquared(center)
      }
      expect(moment.divideScalar(whole.mass).distanceTo(center)).toBeLessThan(1e-8)
      expect(sum).toBeCloseTo(trace, 7)
    }
  }
}, 60000)
