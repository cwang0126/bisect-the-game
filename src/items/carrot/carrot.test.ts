import { test, expect } from 'vitest'
import { Plane, Vector3 as V } from 'three'
import { carrot, carrotCrown, carrotParameters, carrotSpine, item } from '.'
import { prepare, type Part } from '../../geometry/solid'
import { score, thresholds } from '../../model'
import density from './density.json'

const challenging = 1874783856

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

function volume(part: Part) {
  let sum = 0
  for (const faces of [part.exterior, part.caps]) {
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => new V().fromArray(part.vertices, 3 * faces[i + j]))
      sum += a.dot(b.cross(c))
    }
  }
  return sum / 6
}

test('seeded carrots have bounded uniform-density mass, tapered COM and stable snapshots', () => {
  expect(() => carrotParameters(-1)).toThrow()
  expect(() => carrotParameters(2 ** 32)).toThrow()
  // Extreme theoretical parameter corners stay inside declared massRangeG.
  for (const corner of [
    {
      id: 'carrot' as const,
      version: item.version,
      seed: 0,
      length: item.length[0],
      radius: item.radius[0],
      taper: item.taper[1],
      bend: 0,
      skew: 0,
      oval: item.oval[0],
      phase: 0,
      rho: density.density - density.variation,
    },
    {
      id: 'carrot' as const,
      version: item.version,
      seed: 0,
      length: item.length[1],
      radius: item.radius[1],
      taper: item.taper[0],
      bend: item.bend[1],
      skew: item.skew[1],
      oval: item.oval[1],
      phase: 0,
      rho: density.density + density.variation,
    },
  ]) {
    const { whole } = prepare(carrot(corner))
    expect(whole.mass).toBeGreaterThan(item.massRangeG[0])
    expect(whole.mass).toBeLessThan(item.massRangeG[1])
  }
  for (const seed of [0, item.levelSeed, challenging, 0xffffffff]) {
    const params = carrotParameters(seed)
    const { whole, cut } = prepare(carrot(params))
    expect(whole.mass).toBeGreaterThan(item.massRangeG[0])
    expect(whole.mass).toBeLessThan(item.massRangeG[1])
    expect(whole.mass).toBeCloseTo(volume(whole) * params.rho, 4)
    expect(whole.center[0]).toBeLessThan(-params.length * 0.1)
    expect(whole.principal.every((x) => x > 0)).toBe(true)
    expect(whole.hulls.length).toBeGreaterThan(1)
    closed(whole)
    const plane = new Plane(new V(1, 0, 0), 0)
    const parts = cut(plane)
    const replica = prepare(carrot(JSON.parse(JSON.stringify(params))))
    expect(whole.cg).toBe(replica.whole.cg)
    expect(parts.map((p) => p.cg)).toEqual(replica.cut(plane).map((p) => p.cg))
    for (const part of parts) expect(part.mass).toBeCloseTo(volume(part) * params.rho, 4)
    if (seed === 42) {
      expect(whole.cg).toBe(24061)
      expect(parts.map((p) => p.cg)).toEqual([17739, 6322])
    }
    if (seed === challenging) {
      expect(whole.cg).toBe(29610)
      expect(parts.map((p) => p.cg)).toEqual([23098, 6512])
    }
  }
})

test('thick shoulder, thin tip, oblique, grazing and curved multi-piece cuts stay closed', () => {
  const level = carrotParameters(item.levelSeed)
  const { whole, cut } = prepare(carrot(level))
  const allLayers = new Set([density.skin.material, density.cortex.material, density.core.material])
  const crown = carrotCrown(level)
  // Thick shoulder, balance region, narrow tip and oblique cuts across the carrot.
  for (const plane of [
    new Plane(new V(1, 0, 0), level.length * 0.44),
    new Plane(new V(1, 0, 0), 0.3815),
    new Plane(new V(1, 0, 0), -level.length * 0.44),
    new Plane(new V(0.76, 0.42, 0.49).normalize(), 0.25),
    new Plane(new V(0, 1, 0), 0),
  ]) {
    const pieces = cut(plane)
    expect(pieces.length).toBeGreaterThanOrEqual(2)
    expect(pieces.reduce((s, p) => s + p.cg, 0)).toBe(whole.cg)
    for (const p of pieces) {
      closed(p)
      expect(p.mass).toBeCloseTo(volume(p) * level.rho, 4)
      expect(new Set(p.materials)).toEqual(allLayers)
    }
  }
  // Crown vertex stays uniquely on the thick half for a mid-body cut.
  const mid = cut(new Plane(new V(1, 0, 0), 0))
  const withCrown = mid.filter((part) => {
    const point = new V()
    for (let i = 0; i < part.vertices.length; i += 3)
      if (point.fromArray(part.vertices, i).distanceToSquared(crown) < 1e-14) return true
    return false
  })
  expect(withCrown).toHaveLength(1)
  expect(withCrown[0].cg).toBe(17739)
  // Grazing beyond the carrot bounds and sub-centigram tip shavings return empty.
  expect(cut(new Plane(new V(1, 0, 0), -level.length))).toEqual([])
  expect(cut(new Plane(new V(1, 0, 0), -level.length * 0.4998))).toEqual([])
  // Strongly bent challenging carrot supports three-piece cuts across its concave side.
  const curved = carrotParameters(challenging)
  const bent = prepare(carrot(curved))
  const three = bent.cut(new Plane(new V(0, 0, 1), 0.15))
  expect(three).toHaveLength(3)
  expect(three.reduce((s, p) => s + p.cg, 0)).toBe(bent.whole.cg)
  for (const p of three) {
    closed(p)
    expect(p.mass).toBeCloseTo(volume(p) * curved.rho, 4)
  }
})

test('twenty carrots and fifty planes each conserve mass, center and inertia trace', () => {
  for (let i = 0; i < 20; i++) {
    const seed = i === 0 ? 42 : i === 1 ? challenging : Math.imul(i, 2654435761) >>> 0
    const params = carrotParameters(seed)
    const { whole, cut } = prepare(carrot(params))
    const center = new V().fromArray(whole.center)
    const trace = whole.principal.reduce((a, b) => a + b, 0)
    for (let j = 0; j < 50; j++) {
      // Sweep anchor points from thick shoulder to narrow tip with full 3D normal directions.
      const s = 0.08 + 0.84 * ((j + 0.5) / 50)
      const anchor = carrotSpine(params, s).center
      const normal = new V(Math.sin(j * 2.4), Math.cos(j * 2.4), Math.sin(j * 0.47)).normalize()
      const pieces = cut(new Plane().setFromNormalAndCoplanarPoint(normal, anchor))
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

test('carrot scores, star thresholds and scrap deduction scale with 1.5 multiplier', () => {
  expect(thresholds(item.difficulty)).toEqual([52.5, 120, 135])
  expect(score(14805, 14805, 29610, item.difficulty)).toMatchObject({
    points: 150,
    stars: 3,
    grade: 'PERFECT',
  })
  expect(score(12031, 12030, 24061, item.difficulty)).toMatchObject({
    points: 149.93,
    stars: 3,
    grade: 'SSS',
  })
  expect(score(17739, 6322, 24061, item.difficulty)).toMatchObject({
    points: 25.96,
    stars: 0,
    grade: 'D',
  })
  expect(score(10000, 10000, 25000, item.difficulty, 3)).toMatchObject({
    points: 144,
    stars: 3,
    grade: 'SSS',
    deduction: 6,
  })
})
