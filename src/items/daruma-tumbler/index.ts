import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { buildLatheSolid, seededRandom, type LatheBand, type LatheSlice } from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

// Smooth plump traditional Japanese Daruma silhouette along +Y: [yFrac, rOuterFrac, rInnerFrac]
const darumaProfile: readonly [number, number, number][] = [
  [-0.50, 0.24, 0.14],
  [-0.47, 0.56, 0.42],
  [-0.41, 0.78, 0.64],
  [-0.33, 0.92, 0.78],
  [-0.22, 0.99, 0.85],
  [-0.09, 1.01, 0.87], // plump rounded belly
  [0.04, 0.98, 0.85],
  [0.16, 0.93, 0.80],
  [0.27, 0.85, 0.72],
  [0.36, 0.74, 0.60],
  [0.43, 0.58, 0.44],
  [0.475, 0.38, 0.25],
  [0.50, 0.16, 0.09],
]

export function darumaTumblerParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'daruma-tumbler')
  const height = range(item.height)
  const radius = range(item.radius)
  const ballastAngle = next() * Math.PI * 2
  const ballastBias = 0.04 + next() * 0.08
  const lacquerStyle = next()
  const ballastRho = density.ballast.density * (0.9 + next() * 0.2)
  return {
    id: 'daruma-tumbler' as const,
    version: item.version,
    seed,
    height,
    radius,
    ballastAngle,
    ballastBias,
    lacquerStyle,
    ballastRho,
  }
}
export type DarumaTumbler = ReturnType<typeof darumaTumblerParameters>

export function darumaTumbler(params: DarumaTumbler): Solid {
  const { height, radius, ballastAngle, ballastBias, ballastRho } = params
  const sides = 26
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.shell.material]: density.shell.density,
      [density.ballast.material]: ballastRho,
    },
  }

  const shiftX = Math.cos(ballastAngle) * ballastBias * radius
  const shiftZ = Math.sin(ballastAngle) * ballastBias * radius
  const slices: LatheSlice[] = darumaProfile.map(([yf, rOut, rIn], idx) => {
    const y = yf * height
    // Smoothly taper any slight ballast eccentricity into the bottom hemisphere so interior walls stay clean and curved!
    const w = idx <= 2 ? 0.35 : idx === 3 ? 0.16 : 0
    const cx = shiftX * w
    const cz = shiftZ * w
    const inner: V[] = []
    const outer: V[] = []
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides
      const c = Math.cos(a),
        s = Math.sin(a)
      inner.push(new V(cx + radius * rIn * c, y, cz + radius * rIn * s))
      outer.push(new V(radius * rOut * c, y, radius * rOut * s))
    }
    return { center: new V(cx, y, cz), inner, outer }
  })

  const bands: LatheBand[] = []
  for (let s = 0; s < slices.length - 1; s++) {
    // Clean solid hemispherical iron ballast plug at bands 0..2; smooth hollow papier-mâché upper dome!
    const isBallast = s <= 2
    const isTopCap = s === slices.length - 2
    bands.push({
      wallMaterial: density.shell.material,
      coreMaterial: isBallast ? density.ballast.material : isTopCap ? density.shell.material : null,
      segment: s <= 4 ? 0 : 1,
    })
  }
  buildLatheSolid(solid, slices, bands)
  return solid
}
