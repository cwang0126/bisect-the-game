import { expect, test } from 'vitest'
import { Plane, Vector3 as V } from 'three'
import { item, region, watermelon } from '.'

test('the first level retains its mass, and practice seeds reproduce their parameters', () => {
  expect(watermelon(item.levelSeed).total).toBe(427106)
  const masses = new Set<number>()
  for (const seed of [0, 1, 42, 2026, 0xffffffff]) {
    const fruit = watermelon(seed)
    expect(fruit.snapshot).toEqual(watermelon(seed).snapshot)
    masses.add(fruit.total)
  }
  expect(masses.size).toBe(5)
  expect(() => watermelon(-1)).toThrow()
})

test('layer bounds and body properties remain physical across the seed range', () => {
  for (let i = 0; i < 1024; i++) {
    const { radii, core, inner, whole } = watermelon((i * 2654435761) >>> 0)
    expect(core.divide(radii).length() + inner.x / radii.x).toBeLessThan(1)
    expect(whole.principal.every((n) => Number.isFinite(n) && n > 0)).toBe(true)
    expect(Math.hypot(...whole.frame)).toBeCloseTo(1, 10)
  }
})

test('unit hemisphere second moments are measured about its center', () => {
  const { second, mass } = region(new Plane(new V(0, 0, 1)), new V(1, 1, 1), new V(), 1)
  expect(second[0] / mass).toBeCloseTo(1 / 5, 12)
  expect(second[4] / mass).toBeCloseTo(1 / 5, 12)
  expect(second[8] / mass).toBeCloseTo(1 / 5 - (3 / 8) ** 2, 12)
})

test('the flesh replaces rind volume and a shallow cap contains only rind', () => {
  const volume = (v: V) => (4 * Math.PI * v.x * v.y * v.z) / 3
  for (const seed of [42, 2026]) {
    const { snapshot, whole, radii, inner, core, measure } = watermelon(seed)
    const { skinDensity, fleshDensity } = snapshot
    const rindVolume = volume(radii) - volume(inner)
    expect(whole.mass).toBeCloseTo(rindVolume * skinDensity + volume(inner) * fleshDensity, 8)
    const x = (radii.x + core.x + inner.x) / 2
    const h = 1 - x / radii.x
    const capVolume = volume(radii) * (h ** 2 * (3 - h)) / 4
    expect(measure(new Plane(new V(1, 0, 0), -x)).mass).toBeCloseTo(capVolume * skinDensity, 8)
  }
})

test('20 seeds × 50 cuts reproduce the mass, center and inertia of the intact melon', () => {
  for (let seed = 0; seed < 20; seed++) {
    const fruit = watermelon(seed)
    const repeat = watermelon(seed)
    const { whole, total } = fruit
    const grazing = new Plane(new V(0, 1, 0), -0.999 * fruit.radii.y)
    const sliver = fruit.measure(grazing)
    expect(sliver.mass).toBeGreaterThan(0)
    expect(sliver.mass).toBeLessThan(0.005)
    expect(fruit.split(grazing)).toBeNull()
    expect(fruit.measure(grazing.negate()).mass + sliver.mass).toBeCloseTo(whole.mass, 8)
    for (let i = 0; i < 50; i++) {
      const n = new V(Math.sin(i), Math.cos(3 * i), Math.cos(i)).normalize()
      const plane = new Plane(n, (i / 25 - 1) * 0.998 * n.clone().multiply(fruit.radii).length())
      const { plus, minus, result } = fruit.split(plane)!
      expect(repeat.split(plane)?.result).toEqual(result)
      expect(result.a + result.b).toBe(total)
      expect(plus.mass + minus.mass).toBeCloseTo(whole.mass, 8)
      const center = plus.center
        .clone()
        .multiplyScalar(plus.mass)
        .addScaledVector(minus.center, minus.mass)
        .divideScalar(whole.mass)
      expect(center.distanceTo(whole.center)).toBeLessThan(1e-10)
      const trace = (part: typeof whole) =>
        part.principal.reduce((a, b) => a + b) +
        2 * part.mass * part.center.distanceToSquared(whole.center)
      expect(trace(plus) + trace(minus)).toBeCloseTo(trace(whole), 7)
    }
  }
})
