import { Vector3 as V } from 'three'
import { prism } from '../../geometry/prism'
import type { Solid } from '../../geometry/solid'
import item from './item.json'
import density from './density.json'

export { item }
export function bananaParameters(seed: number) {
  if (seed !== seed >>> 0) throw new RangeError('Invalid banana seed')
  let state = seed
  function range([lo, hi]: number[]) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return lo + (hi - lo) * state / 4294967296
  }
  const bend = range(item.bend)
  const arcRadius = range(item.arcRadius)
  return {
    id: 'banana' as const,
    version: item.version,
    seed,
    bend,
    arcRadius,
    offset: arcRadius * (1 + Math.cos(bend)) / 2,
    radius: range(item.radius),
    taper: range(item.taper),
    phase: range([0, 2 * Math.PI]),
  }
}
export type Banana = ReturnType<typeof bananaParameters>

export function banana(params: Banana): Solid {
  const { bend, arcRadius, offset, radius, taper, phase } = params
  const { peel, flesh } = density
  const solid: Solid = { vertices: [], cells: [], density: density.density }
  const count = 24
  const sides = 20
  const stride = 2 * sides + 1
  // Sweep two concentric rings from the blossom to the raised stalk.
  // Both ends belong to the volume, so even a clipped stalk carries mass.
  for (let i = 0; i <= count; i++) {
    const t = Math.max(0, Math.min(1, (i - 1) / (count - 4)))
    const stalk = Math.max(0, i - count + 3)
    const a = bend * (2 * t - 1) + (i === 0 ? -0.055 : [0, 0.1, 0.27, 0.32][stalk])
    const radial = new V(Math.sin(a), 0, Math.cos(a))
    const center = radial.clone().multiplyScalar(arcRadius)
    center.z -= offset
    center.y = stalk * 0.018
    const fullness = Math.min(1, 1.25 * Math.sin(t * Math.PI) ** 0.55)
    const width = i === 0
      ? 0.22
      : stalk
        ? [0, 0.32, 0.28, 0.37][stalk]
        : (0.42 + 0.58 * fullness) * (1 + taper * (2 * t - 1))
    solid.vertices.push(center)
    for (const fraction of [flesh.fraction, 1]) {
      for (let j = 0; j < sides; j++) {
        const phi = 2 * Math.PI * j / sides
        const ridge = 1 + 0.036 * Math.cos(5 * phi + phase)
        const r = radius * width * fraction * ridge
        const p = center.clone().addScaledVector(radial, r * Math.cos(phi))
        p.y += r * Math.sin(phi)
        solid.vertices.push(p)
      }
    }
    if (!i) continue
    const start = (i - 1) * stride
    const segment = stalk ? i : Math.floor((i - 1) / 2)
    for (let j = 0; j < sides; j++) {
      const a = start + 1 + j
      const b = start + 1 + ((j + 1) % sides)
      prism(solid, [start, a, b], stride, flesh.material, segment)
      prism(solid, [a, b, b + sides], stride, peel.material, segment)
      prism(solid, [a, b + sides, a + sides], stride, peel.material, segment)
    }
  }
  return solid
}
