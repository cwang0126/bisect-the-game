import { test, expect } from 'vitest'
import { Plane, Vector3 as V } from 'three'
import { prepare, type Solid, type Part } from './solid'
import { banana, bananaParameters } from '../items/banana'
import { prism } from './prism'

function boxGrid(
  n: number,
  skip = (x: number, y: number) => false,
  material = (x: number, y: number, z: number) => 0,
  density: Solid['density'] = 1,
) {
  const solid: Solid = { vertices: [], cells: [], density }
  const stride = (n + 1) ** 2
  for (let z = 0; z <= n; z++)
    for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) solid.vertices.push(new V(x, y, z))
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        if (skip(x, y)) continue
        const a = x + y * (n + 1) + z * stride,
          b = a + 1,
          c = a + n + 1,
          d = c + 1
        for (const face of [
          [a, b, d],
          [a, c, d],
        ])
          prism(solid, face, stride, material(x, y, z), a)
      }
  return prepare(solid)
}
function closed(p: Part) {
  const edges = new Map<string, number>()
  for (const indices of [p.exterior, p.caps])
    for (let i = 0; i < indices.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j],
          b = indices[i + ((j + 1) % 3)]
        const edge = a < b ? a + ',' + b : b + ',' + a
        edges.set(edge, (edges.get(edge) ?? 0) + (a < b ? 1 : -1))
      }
  expect([...edges.values()].every((x) => x === 0)).toBe(true)
}
test('box mass, centroid and principal inertia; tangency, grazing and vertex cuts', () => {
  const { whole, cut } = boxGrid(1)
  expect(whole.mass).toBeCloseTo(1, 10)
  for (const x of whole.principal) expect(x).toBeCloseTo(1 / 6, 10)
  for (const x of whole.center) expect(x).toBeCloseTo(0.5, 10)
  expect(cut(new Plane(new V(1, 0, 0), 0))).toEqual([])
  expect(cut(new Plane(new V(1, 0, 0), -1e-8))).toEqual([])
  expect(cut(new Plane(new V(1, 0, 0), -0.001))).toEqual([])
  expect(cut(new Plane(new V(1, 0, 0), -0.01)).map((p) => p.cg)).toEqual([99, 1])
  const quarter = cut(new Plane(new V(1, 0, 0), -0.25))
  expect(quarter.map((p) => p.cg)).toEqual([75, 25])
  expect(quarter[1].center[0]).toBeCloseTo(0.125, 9)
  for (const plane of [
    new Plane(new V(1, -1, 0), 0),
    new Plane(new V(1, 1, 1), -1),
    new Plane(new V(1, 0, 0), -0.01),
  ]) {
    const parts = cut(plane)
    expect(parts.length).toEqual(2)
    parts.forEach(closed)
  }
})
test('density interface is connected; exact face cuts show the interface', () => {
  const { whole, cut } = boxGrid(4, undefined, (x, y, z) => (x === 2 && y === 1 && z === 1 ? 1 : 0), {
    0: 1,
    1: 9,
  })
  expect(whole.mass).toBeCloseTo(72, 8)
  expect(whole.center[0]).toBeCloseTo((64 * 2 + 8 * 2.5) / 72, 9)
  const parts = cut(new Plane(new V(1, 0, 0), -2))
  expect(parts.map((p) => p.cg)).toEqual([4000, 3200])
  expect(new Set(parts[0].materials)).toEqual(new Set([0, 1]))
  expect(new Set(parts[1].materials)).toEqual(new Set([0]))
  parts.forEach(closed)
})
test('every referenced material needs a finite positive density', () => {
  const invalid: Solid['density'][] = [0, -1, NaN, Infinity, {}, { 0: NaN }]
  for (const density of invalid) {
    expect(() => boxGrid(1, undefined, undefined, density)).toThrow('Invalid material density')
  }
})
test('hollow frame: cap preserves hole and reversing normal conserves mass', () => {
  const { cut } = boxGrid(3, (x, y) => x === 1 && y === 1)
  for (const side of [1, -1]) {
    const parts = cut(new Plane(new V(0, 0, side), -1.5 * side))
    expect(parts.map((p) => p.cg)).toEqual([1200, 1200])
    parts.forEach((p) => {
      closed(p)
      let area = 0
      for (let i = 0; i < p.caps.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((j) => new V().fromArray(p.vertices, 3 * p.caps[i + j]))
        area += b.sub(a).cross(c.sub(a)).length() / 2
      }
      expect(area).toBeCloseTo(8, 8)
    })
  }
})
test('a U with an exact split along shared faces produces three components', () => {
  const { cut } = boxGrid(3, (x, y) => x === 1 && y > 0)
  const parts = cut(new Plane(new V(0, 1, 0), -1))
  expect(parts.map((p) => p.cg)).toEqual([900, 600, 600])
  parts.forEach(closed)
})
// Measure enclosed volume from the boundary alone, independently of the interior cells.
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
test('banana weight follows volume across the stalk, peel and flesh', () => {
  for (const seed of [0, 42, 2026]) {
    const { whole, cut } = prepare(banana(bananaParameters(seed)))
    const parts = cut(new Plane(new V(0, 0, 1), 0))
    expect(parts).toHaveLength(3)
    for (const part of [whole, ...parts]) {
      expect(part.mass).toBeCloseTo(volume(part) * 775, 4)
    }
  }
})
test('seeded bends: replay, oblique cuts, centigrams and closed boundaries', () => {
  const plane = new Plane(new V(0, 0, 1), 0)
  const { whole, cut } = prepare(banana(bananaParameters(42)))
  const parts = cut(plane)
  expect(parts).toHaveLength(3)
  expect(parts.map((p) => p.cg)).toEqual(
    prepare(banana(bananaParameters(42)))
      .cut(plane)
      .map((p) => p.cg),
  )
  expect(whole.cg).not.toEqual(prepare(banana(bananaParameters(21))).whole.cg)
  for (let i = 0; i < 20; i++) {
    const result = cut(new Plane(new V(Math.cos(i), Math.sin(i), 0.7).normalize(), 0.2 * Math.sin(i)))
    expect(result.reduce((a, b) => a + b.cg, 0)).toEqual(whole.cg)
    result.forEach(closed)
  }
})
