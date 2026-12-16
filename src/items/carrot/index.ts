import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { prism } from '../../geometry/prism'
import item from './item.json'
import density from './density.json'

export { item }
// Longitudinal stations from the rounded crown shoulder (0) to the narrow tip (1).
const stations = [
  0, 0.015, 0.042, 0.082, 0.135, 0.195, 0.26, 0.325, 0.39, 0.455, 0.52, 0.585, 0.65, 0.715, 0.78,
  0.84, 0.895, 0.94, 0.972, 0.99, 1,
]
const sides = 18

export function carrotParameters(seed: number) {
  if (seed !== seed >>> 0) throw new RangeError('Invalid carrot seed')
  let state = seed
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const range = ([lo, hi]: number[]) => lo + random() * (hi - lo)
  const phase = random() * Math.PI * 2
  const length = range(item.length)
  const radius = range(item.radius)
  const taper = range(item.taper)
  const bend = range(item.bend)
  const skew = range(item.skew)
  const oval = range(item.oval)
  const rho = density.density + (2 * random() - 1) * density.variation
  return {
    id: 'carrot' as const,
    version: item.version,
    seed,
    length,
    radius,
    taper,
    bend,
    skew,
    oval,
    phase,
    rho,
  }
}
export type Carrot = ReturnType<typeof carrotParameters>

export function carrotSpine(params: Carrot, s: number) {
  const { length, bend, skew } = params
  const x = (s - 0.5) * length
  const z = length * (bend * ((s - 0.45) ** 2 - 0.086) + skew * (s - 0.5) * (s - 0.15) * (s - 0.85))
  const dz = bend * 2 * (s - 0.45) + skew * (3 * s * s - 3 * s + 0.6275)
  const tangent = new V(1, 0, dz).normalize()
  const binormal = new V(-tangent.z, 0, tangent.x)
  return { center: new V(x, 0, z), tangent, binormal }
}

export function carrotCrown(params: Carrot) {
  return carrotSpine(params, 0).center
}

export function carrotProfile(s: number, taper: number) {
  if (s < 0.135) {
    const u = s / 0.135
    return 0.18 + 0.82 * Math.sin(u * Math.PI * 0.5) ** 0.74
  }
  const u = (s - 0.135) / 0.865
  const body = (1 - 0.86 * u) ** taper
  const tip = u > 0.88 ? Math.cos(((u - 0.88) / 0.12) * Math.PI * 0.43) : 1
  return body * tip
}

export function carrot(params: Carrot): Solid {
  const { radius, taper, oval, phase, rho } = params
  // One uniform density across the entire carrot; materials only color the cut layers.
  const solid: Solid = { vertices: [], cells: [], density: rho }
  const stride = 3 * sides + 1
  const sideScale = Math.sqrt(oval)
  const upScale = 1 / sideScale
  const rings = [density.core.fraction, density.skin.fraction, 1]
  for (const [i, s] of stations.entries()) {
    const { center, binormal } = carrotSpine(params, s)
    const env = Math.sin(s * Math.PI)
    const ripple = 1 + 0.016 * env * Math.sin(s * 26 + phase)
    const base = radius * carrotProfile(s, taper) * ripple
    solid.vertices.push(center)
    for (const fraction of rings) {
      for (let j = 0; j < sides; j++) {
        const phi = ((j + 0.5) * 2 * Math.PI) / sides
        const wobble =
          1 + 0.018 * env * Math.cos(3 * phi + phase) + 0.01 * env * Math.cos(5 * phi - 0.7 * phase)
        const r = base * wobble * fraction
        const point = center.clone().addScaledVector(binormal, r * sideScale * Math.cos(phi))
        point.y = r * upScale * Math.sin(phi)
        solid.vertices.push(point)
      }
    }
    if (!i) continue
    const start = (i - 1) * stride
    const segment = Math.floor((i - 1) / 2)
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides
      const c0 = start + 1 + j,
        c1 = start + 1 + next
      const m0 = c0 + sides,
        m1 = c1 + sides
      const o0 = m0 + sides,
        o1 = m1 + sides
      prism(solid, [start, c0, c1], stride, density.core.material, segment)
      prism(solid, [c0, c1, m1], stride, density.cortex.material, segment)
      prism(solid, [c0, m1, m0], stride, density.cortex.material, segment)
      prism(solid, [m0, m1, o1], stride, density.skin.material, segment)
      prism(solid, [m0, o1, o0], stride, density.skin.material, segment)
    }
  }
  return solid
}
