import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { buildLatheSolid, seededRandom, type LatheBand, type LatheSlice } from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

// Smooth sporty PET soda bottle profile from dimpled base (-0.5) to cap top (+0.5):
// [yFrac, rOuterFrac, rInnerFrac] — crisp thin translucent PET plastic walls!
export const bottleProfile: readonly [number, number, number][] = [
  [-0.50, 0.78, 0.65],
  [-0.47, 0.94, 0.83],
  [-0.42, 1.00, 0.90],
  [-0.33, 1.00, 0.905],
  [-0.24, 0.98, 0.885],
  [-0.14, 0.92, 0.825], // ergonomic molded waist indentation
  [-0.04, 0.91, 0.815],
  [0.06, 0.95, 0.855],
  [0.14, 1.00, 0.905], // upper label belly
  [0.21, 0.98, 0.885],
  [0.26, 0.92, 0.825], // silky-smooth shoulder curve
  [0.305, 0.81, 0.715],
  [0.345, 0.66, 0.565],
  [0.38, 0.50, 0.405],
  [0.41, 0.42, 0.325], // neck
  [0.425, 0.48, 0.34], // tamper-evident collar ring
  [0.44, 0.45, 0.33],
  [0.455, 0.48, 0.34], // cap base
  [0.495, 0.47, 0.33], // cap crown
  [0.50, 0.42, 0.30], // cap bevel
]

export function bottleLiquidTopBand(fillLevel: number) {
  return fillLevel > 0.47 ? 11 : 10
}

export function drinkBottleParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'drink-bottle')
  const height = range(item.height)
  const radius = range(item.radius)
  const fillLevel = range(item.fillLevel)
  const hue = next()
  const liquidRho = density.liquid.density * (0.96 + next() * 0.08)
  return {
    id: 'drink-bottle' as const,
    version: item.version,
    seed,
    height,
    radius,
    fillLevel,
    hue,
    liquidRho,
  }
}
export type DrinkBottle = ReturnType<typeof drinkBottleParameters>

export function drinkBottle(params: DrinkBottle): Solid {
  const { height, radius, fillLevel, liquidRho } = params
  const sides = 30
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.bottle.material]: density.bottle.density,
      [density.liquid.material]: liquidRho,
      [density.cap.material]: density.cap.density,
    },
  }
  const slices: LatheSlice[] = bottleProfile.map(([yf, rOut, rIn]) => {
    const y = yf * height
    const inner: V[] = []
    const outer: V[] = []
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides
      const c = Math.cos(a),
        s = Math.sin(a)
      inner.push(new V(radius * rIn * c, y, radius * rIn * s))
      outer.push(new V(radius * rOut * c, y, radius * rOut * s))
    }
    return { center: new V(0, y, 0), inner, outer }
  })

  // Fill sparkling soda up to upper shoulder (band 10 or 11), leaving a clean translucent PET neck headspace!
  const liquidTopBand = bottleLiquidTopBand(fillLevel)
  const bands: LatheBand[] = []
  for (let s = 0; s < slices.length - 1; s++) {
    const isBottom = s === 0
    const isCap = s >= slices.length - 5
    const isLiquid = s >= 1 && s <= liquidTopBand
    bands.push({
      wallMaterial: isCap ? density.cap.material : density.bottle.material,
      coreMaterial: isBottom
        ? density.bottle.material
        : isCap
          ? density.cap.material
          : isLiquid
            ? density.liquid.material
            : null,
      segment: s <= 5 ? 0 : s <= 12 ? 1 : 2,
    })
  }
  buildLatheSolid(solid, slices, bands)
  return solid
}
