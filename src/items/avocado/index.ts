import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { prism } from '../../geometry/prism'
import item from './item.json'
import density from './density.json'

export { item }
const { skin, flesh, pit } = density

// Pear profile along +X: [xFraction (-0.5..0.5), radiusFraction (0..1)]
// Rounded bulbous bottom (-0.5..+0.04) with widest belly near -0.065, tapering cleanly to the stem neck (+0.5).
const profile = [
  [-0.5, 0],
  [-0.482, 0.28],
  [-0.436, 0.54],
  [-0.365, 0.76],
  [-0.275, 0.905],
  [-0.172, 0.982],
  [-0.065, 1],
  [0.032, 0.96],
  [0.124, 0.868],
  [0.21, 0.755],
  [0.292, 0.646],
  [0.365, 0.548],
  [0.424, 0.452],
  [0.464, 0.34],
  [0.488, 0.212],
  [0.497, 0.1],
  [0.5, 0],
] as const
const sides = 26

export function avocadoParameters(seed: number) {
  if (seed !== seed >>> 0) throw new RangeError('Invalid avocado seed')
  let state = seed
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const range = ([lo, hi]: number[]) => lo + random() * (hi - lo)
  const phase = random() * Math.PI * 2
  const length = range(item.length)
  const radius = range(item.radius)
  const neck = range(item.neck)
  const bend = range(item.bend)
  const oval = range(item.oval)
  const pitScale = range(item.pitScale)
  const pitAngle = random() * Math.PI * 2
  const pitRadius = range(pit.radial) * radius
  const pitOffset = [
    (pit.baseX + range(pit.offsetX)) * length,
    pitRadius * Math.sin(pitAngle),
    pitRadius * Math.cos(pitAngle),
  ]
  const rho = flesh.density + (2 * random() - 1) * flesh.variation
  return {
    id: 'avocado' as const,
    version: item.version,
    seed,
    length,
    radius,
    neck,
    bend,
    oval,
    phase,
    pitScale,
    pitOffset,
    rho,
  }
}
export type Avocado = ReturnType<typeof avocadoParameters>

export function avocadoSpineZ(params: Avocado, u: number) {
  return params.bend * params.length * Math.max(0, u - 0.34) ** 1.65
}

export function avocadoStem(params: Avocado) {
  return new V(0.5 * params.length, 0, avocadoSpineZ(params, 1))
}

export function avocadoPitAxes(params: Avocado) {
  return new V(
    params.length * pit.radii[0] * params.pitScale,
    params.radius * pit.radii[1] * params.pitScale,
    params.radius * pit.radii[2] * params.pitScale,
  )
}

export function avocado(params: Avocado): Solid {
  const { length, radius, neck, oval, phase, pitOffset, rho } = params
  const center = new V().fromArray(pitOffset)
  const outer: V[] = []
  const triangles: { face: number[]; segment: number }[] = []
  const zScale = Math.sqrt(oval)
  const yScale = 1 / zScale
  for (const [j, [xf, rf]] of profile.entries()) {
    const start = outer.length
    const u = xf + 0.5
    const neckWeight = Math.max(0, Math.min(1, (u - 0.4) / 0.48))
    const smoothNeck = neckWeight * neckWeight * (3 - 2 * neckWeight)
    const neckMul = 1 + (neck - 1) * smoothNeck
    const zCurve = avocadoSpineZ(params, u)
    for (let i = 0; i < (rf === 0 ? 1 : sides); i++) {
      const angle = (2 * Math.PI * i) / sides
      const organic =
        1 +
        0.012 * Math.sin(u * Math.PI) * Math.cos(3 * angle + phase) +
        0.007 * Math.sin(u * Math.PI) * Math.cos(5 * angle - 0.6 * phase)
      const r = radius * rf * neckMul * organic
      outer.push(new V(xf * length, r * yScale * Math.sin(angle), zCurve + r * zScale * Math.cos(angle)))
    }
    if (!j) continue
    // Split collision hulls into belly, waist and neck so the pear taper rests accurately on the board.
    const segment = j <= 8 ? 0 : j <= 12 ? 1 : 2
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides
      const a = start - sides + i,
        b = start - sides + next
      if (j === 1) triangles.push({ face: [0, start + i, start + next], segment })
      else if (rf === 0) triangles.push({ face: [a, start, b], segment })
      else
        triangles.push(
          { face: [a, start + i, start + next], segment },
          { face: [a, start + next, b], segment },
        )
    }
  }
  // Cast rays from the eccentric pit center so pit, flesh and skin form strictly non-overlapping layers.
  const axes = avocadoPitAxes(params)
  const inner = outer.map((point) => {
    const ray = point.clone().sub(center)
    const rayLen = ray.length()
    const dirX = ray.x / rayLen
    // Slightly tapered ovoid pit narrower toward the +X stem neck.
    const egg = 1 - 0.07 * dirX
    const scaled = new V(ray.x / axes.x, ray.y / (axes.y * egg), ray.z / (axes.z * egg))
    const pitFrac = 1 / scaled.length()
    const skinFrac = skin.thickness / rayLen
    if (!(pitFrac > 0 && pitFrac < 1 - skinFrac - 0.03))
      throw new Error('Avocado pit outside flesh')
    return ray.multiplyScalar(pitFrac).add(center)
  })
  const middle = outer.map((point) => {
    const rayLen = point.distanceTo(center)
    return point.clone().lerp(center, skin.thickness / rayLen)
  })
  const vertices = [...inner, ...middle, ...outer, center]
  const solid: Solid = {
    vertices,
    cells: [],
    density: { [skin.material]: skin.density, [flesh.material]: rho, [pit.material]: pit.density },
  }
  for (const { face, segment } of triangles) {
    solid.cells.push({
      indices: [...face, vertices.length - 1],
      material: pit.material,
      segment,
    })
    prism(solid, face, outer.length, flesh.material, segment)
    prism(
      solid,
      face.map((id) => id + outer.length),
      outer.length,
      skin.material,
      segment,
    )
  }
  return solid
}
