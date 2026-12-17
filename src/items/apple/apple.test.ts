import { test, expect } from 'vitest'
import { Plane, Vector3 as V } from 'three'
import { apple, appleParameters, item } from '.'
import { prepare, type Part } from '../../geometry/solid'
import { score, thresholds } from '../../model'
import density from './density.json'

const challenging = 2676017210

function closed(part: Part) {
  const edges = new Map<number, number>()
  const n = part.vertices.length / 3
  for (const indices of [part.exterior, part.caps]) {
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j],
          b = indices[i + ((j + 1) % 3)]
        const key = Math.min(a, b) * n + Math.max(a, b)
        edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1))
      }
    }
  }
  expect([...edges.values()].every((x) => x === 0)).toBe(true)
}

test('seeded layers have distinct bounded masses and stable snapshots', () => {
  expect(() => appleParameters(-1)).toThrow()
  expect(() => appleParameters(2 ** 32)).toThrow()
  for (const seed of [0, item.levelSeed, challenging, 0xffffffff]) {
    const params = appleParameters(seed)
    const { whole, cut } = prepare(apple(params))
    expect(whole.mass).toBeGreaterThan(item.massRangeG[0])
    expect(whole.mass).toBeLessThan(item.massRangeG[1])
    expect(whole.principal.every((x) => x > 0)).toBe(true)
    closed(whole)
    const plane = new Plane(new V(1, 0, 0), 0)
    const parts = cut(plane)
    const replica = prepare(apple(JSON.parse(JSON.stringify(params))))
    expect(whole.cg).toBe(replica.whole.cg)
    expect(parts.map((p) => p.cg)).toEqual(replica.cut(plane).map((p) => p.cg))
    if (seed === 42) expect(parts.map((p) => p.cg)).toEqual([8591, 7876])
    if (seed === challenging) expect(whole.cg).toBe(25407)
  }
})

test('caps follow the displaced core and close across dimples, vertices and thin cuts', () => {
  const params = appleParameters(challenging)
  const { cut, whole } = prepare(apple(params))
  const x = new V(1, 0, 0)
  for (const p of cut(new Plane(x, -params.offset[0]))) {
    expect(new Set(p.materials)).toEqual(
      new Set([density.peel.material, density.flesh.material, density.core.material]),
    )
  }
  const edge = cut(new Plane(x, -params.radius * 0.7))
  expect(edge).toHaveLength(2)
  for (const p of edge) expect(p.materials.includes(density.core.material)).toBe(false)
  expect(cut(new Plane(x, -2 * params.radius))).toHaveLength(0)
  for (const y of [-0.79, 0.61, 0.72, 0.82]) {
    const pieces = cut(new Plane(new V(0, 1, 0), -y * params.height))
    expect(pieces.length).toBeGreaterThanOrEqual(2)
    expect(pieces.reduce((s, p) => s + p.cg, 0)).toBe(whole.cg)
    pieces.forEach(closed)
  }
})

test('twenty apples and fifty planes each conserve mass, center and inertia trace', () => {
  for (let i = 0; i < 20; i++) {
    const seed = i === 0 ? 42 : i === 1 ? challenging : Math.imul(i, 2654435761) >>> 0
    const params = appleParameters(seed)
    const { whole, cut } = prepare(apple(params))
    const center = new V().fromArray(whole.center)
    const trace = whole.principal.reduce((a, b) => a + b, 0)
    for (let j = 0; j < 50; j++) {
      const normal = new V(Math.sin(j * 2.4), Math.cos(j * 2.4), Math.sin(j * 0.47)).normalize()
      const pieces = cut(new Plane(normal, params.radius * 0.67 * Math.sin(j * 1.7)))
      expect(pieces.length).toBeGreaterThanOrEqual(2)
      expect(pieces.reduce((s, p) => s + p.cg, 0)).toBe(whole.cg)
      expect(pieces.reduce((s, p) => s + p.mass, 0)).toBeCloseTo(whole.mass, 7)
      const moment = new V()
      let sum = 0
      for (const p of pieces) {
        const c = new V().fromArray(p.center)
        moment.addScaledVector(c, p.mass)
        sum += p.principal.reduce((a, b) => a + b, 0) + 2 * p.mass * c.distanceToSquared(center)
        if (j % 10 === 0) closed(p)
      }
      expect(moment.divideScalar(whole.mass).distanceTo(center)).toBeLessThan(1e-8)
      expect(sum).toBeCloseTo(trace, 7)
    }
  }
}, 60000)

test('apple scores, stars and scrap deduction follow the 100-point exponential formula', () => {
  expect(thresholds(1)).toEqual([35, 80, 90])
  expect(score(10000, 10000, 20000, item.difficulty)).toMatchObject({
    points: 100,
    stars: 3,
    grade: 'PERFECT',
  })
  expect(score(8248, 8219, 16467, item.difficulty)).toMatchObject({ points: 99.63, stars: 3 })
  expect(score(8288, 8179, 16467, item.difficulty)).toMatchObject({ points: 98.63, stars: 3 })
  expect(score(8591, 7876, 16467, item.difficulty)).toMatchObject({ points: 91.34, stars: 3 })
  expect(score(4000, 4000, 10000, item.difficulty, 3)).toMatchObject({
    points: 96,
    stars: 3,
    grade: 'SS',
    deduction: 4,
  })
})
