import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { buildLatheSolid, seededRandom, type LatheBand, type LatheSlice } from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

// Silky-smooth 20-station USBC bowling pin S-curve from flat standing base (-0.5) to round crown (+0.5):
// [yFrac, rOuterFrac, rInnerFrac]
const pinProfile: readonly [number, number, number][] = [
  [-0.50, 0.50, 0.38], // crisp flat bumper base
  [-0.48, 0.58, 0.45],
  [-0.43, 0.73, 0.59],
  [-0.36, 0.87, 0.73],
  [-0.28, 0.96, 0.82],
  [-0.19, 1.00, 0.86], // plump belly equator
  [-0.10, 0.97, 0.83],
  [-0.01, 0.88, 0.74],
  [0.08, 0.75, 0.61],
  [0.16, 0.60, 0.47],
  [0.23, 0.46, 0.34],
  [0.285, 0.39, 0.28], // slender concave neck waist (twin crimson stripes!)
  [0.33, 0.42, 0.31],
  [0.375, 0.51, 0.38], // head bulb swell
  [0.415, 0.56, 0.42],
  [0.45, 0.53, 0.39],
  [0.475, 0.43, 0.30],
  [0.492, 0.28, 0.18],
  [0.50, 0.12, 0.06], // smooth rounded crown
]

export function bowlingPinParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'bowling-pin')
  const height = range(item.height)
  const radius = range(item.radius)
  const coreAngle = next() * Math.PI * 2
  const coreShift = (0.02 + next() * 0.05) * radius
  const mapleRho = density.maple.density * (0.93 + next() * 0.14)
  return {
    id: 'bowling-pin' as const,
    version: item.version,
    seed,
    height,
    radius,
    coreAngle,
    coreShift,
    mapleRho,
  }
}
export type BowlingPin = ReturnType<typeof bowlingPinParameters>

export function bowlingPin(params: BowlingPin): Solid {
  const { height, radius, coreAngle, coreShift, mapleRho } = params
  const sides = 26
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.shell.material]: density.shell.density,
      [density.maple.material]: mapleRho,
      [density.baseWeight.material]: density.baseWeight.density,
    },
  }
  const ox = Math.cos(coreAngle) * coreShift
  const oz = Math.sin(coreAngle) * coreShift

  const slices: LatheSlice[] = pinProfile.map(([yf, rOut, rIn], idx) => {
    const y = yf * height
    const isBase = idx <= 1
    const cx = isBase ? ox : 0
    const cz = isBase ? oz : 0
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
    bands.push({
      wallMaterial: density.shell.material,
      coreMaterial: s <= 1 ? density.baseWeight.material : density.maple.material,
      segment: s <= 6 ? 0 : s <= 12 ? 1 : 2,
    })
  }
  buildLatheSolid(solid, slices, bands)
  return solid
}
