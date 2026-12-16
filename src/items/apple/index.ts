import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { prism } from '../../geometry/prism'
import item from './item.json'
import density from './density.json'

export { item }
const { peel, flesh, core } = density
// Radius and elevation, from the blossom dimple to the stem socket.
const profile = [
  [0, -0.69],
  [0.24, -0.82],
  [0.46, -0.85],
  [0.65, -0.78],
  [0.79, -0.62],
  [0.91, -0.35],
  [0.99, -0.04],
  [1, 0.22],
  [0.94, 0.49],
  [0.82, 0.69],
  [0.64, 0.81],
  [0.45, 0.84],
  [0.26, 0.78],
  [0.12, 0.67],
  [0, 0.61],
]
const sides = 30

export function appleParameters(seed: number) {
  if (seed !== seed >>> 0) throw new RangeError('Invalid apple seed')
  let state = seed
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const range = ([lo, hi]: number[]) => lo + random() * (hi - lo)
  const phase = random() * Math.PI * 2
  const radius = range(item.radius)
  const height = radius * range(item.heightRatio)
  const bias = range(item.widthBias)
  const offset = core.offsetLimit.map(
    (limit, i) => (2 * random() - 1) * limit * (i === 1 ? height : radius),
  )
  const rho = flesh.density + (2 * random() - 1) * flesh.variation
  return { id: 'apple' as const, version: item.version, seed, radius, height, phase, bias, offset, rho }
}
export type Apple = ReturnType<typeof appleParameters>

export function apple(params: Apple): Solid {
  const { radius, height, phase, bias, offset, rho } = params
  const center = new V().fromArray(offset)
  const outer: V[] = []
  const triangles: number[][] = []
  for (const [j, [r, y]] of profile.entries()) {
    const start = outer.length
    for (let i = 0; i < (r === 0 ? 1 : sides); i++) {
      const angle = (2 * Math.PI * i) / sides
      const lobe = Math.cos(5 * angle + phase)
      const width = radius * r * (1 + 0.022 * lobe + bias * Math.cos(angle))
      const elevation = y * height * (1 + 0.049 * r * lobe)
      outer.push(new V(width * Math.cos(angle), elevation, width * Math.sin(angle)))
    }
    if (!j) continue
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides
      const a = start - sides + i,
        b = start - sides + next
      if (j === 1) triangles.push([0, start + i, start + next])
      else if (r === 0) triangles.push([a, start, b])
      else triangles.push([a, start + i, start + next], [a, start + next, b])
    }
  }
  // Cast rays from the displaced core center. Concentric layers use the
  // same vertex numbers so adjoining triangular prisms share diagonals.
  const axes = new V(radius, height, radius).multiply(new V().fromArray(core.radii))
  const inner = outer.map((point) => {
    const ray = point.clone().sub(center)
    const angle = Math.atan2(ray.z, ray.x)
    const lobes = 1 + (0.14 * Math.cos(5 * angle + phase) * Math.hypot(ray.x, ray.z)) / ray.length()
    const scale = lobes / ray.clone().divide(axes).length()
    if (!(scale > 0 && scale < 1 - peel.fraction)) throw new Error('Apple core outside flesh')
    return ray.multiplyScalar(scale).add(center)
  })
  const middle = outer.map((p) => p.clone().lerp(center, peel.fraction))
  const vertices = [...inner, ...middle, ...outer, center]
  const solid: Solid = {
    vertices,
    cells: [],
    density: { [peel.material]: peel.density, [flesh.material]: rho, [core.material]: core.density },
  }
  for (const face of triangles) {
    solid.cells.push({
      indices: [...face, vertices.length - 1],
      material: core.material,
      segment: 0,
    })
    prism(solid, face, outer.length, flesh.material, 0)
    prism(
      solid,
      face.map((id) => id + outer.length),
      outer.length,
      peel.material,
      0,
    )
  }
  return solid
}
