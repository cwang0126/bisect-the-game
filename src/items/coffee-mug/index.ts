import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import {
  bridgeRoundTube,
  buildLatheSolid,
  latheOuterQuad,
  makeOctaRing,
  seededRandom,
  type LatheBand,
  type LatheSlice,
  type OctaStation,
} from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

// Cozy handcrafted open-top stoneware coffee mug profile: [yFrac, rOuterFrac, rInnerFrac]
// Coffee fills up to slice 6 (yFrac=0.24) or slice 7 (yFrac=0.31), exposing a clear ~20-26% recessed inner porcelain wall!
export const mugProfile: readonly [number, number, number][] = [
  [-0.50, 0.84, 0.64], // 0: recessed unglazed foot ring
  [-0.46, 0.93, 0.74], // 1: foot curve
  [-0.38, 0.99, 0.79], // 2: lower belly
  [-0.24, 1.01, 0.81], // 3
  [-0.08, 1.01, 0.81], // 4
  [0.08, 1.01, 0.81], // 5
  [0.24, 1.01, 0.81], // 6: coffee liquid top (lower fill -> 26% open ceramic headspace)
  [0.31, 1.01, 0.81], // 7: coffee liquid top (higher fill -> 19% open ceramic headspace)
  [0.41, 1.02, 0.82], // 8: clearly exposed recessed inner ivory porcelain wall
  [0.475, 1.04, 0.82], // 9: plump rounded ceramic drinking lip
  [0.50, 0.97, 0.855], // 10: smooth rounded drinking rim crest
]

export function coffeeTopBand(coffeeFill: number) {
  return coffeeFill > 0.34 ? 6 : 5
}

export function coffeeMugParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'coffee-mug')
  const height = range(item.height)
  const radius = range(item.radius)
  const coffeeFill = range(item.coffeeFill)
  const handleReach = 0.64 + next() * 0.12
  const glaze = next()
  const ceramicRho = density.ceramic.density * (0.94 + next() * 0.12)
  return {
    id: 'coffee-mug' as const,
    version: item.version,
    seed,
    height,
    radius,
    coffeeFill,
    handleReach,
    glaze,
    ceramicRho,
  }
}
export type CoffeeMug = ReturnType<typeof coffeeMugParameters>

export function coffeeMug(params: CoffeeMug): Solid {
  const { height, radius, coffeeFill, handleReach, ceramicRho } = params
  const sides = 30
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.ceramic.material]: ceramicRho,
      [density.coffee.material]: density.coffee.density,
    },
  }

  const slices: LatheSlice[] = mugProfile.map(([yf, rOut, rIn]) => {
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

  // Recessed coffee liquid top leaves a generous open ceramic headspace so the mug unmistakably reads as open & filled!
  const coffeeTop = coffeeTopBand(coffeeFill)
  const bands: LatheBand[] = []
  for (let s = 0; s < slices.length - 1; s++) {
    bands.push({
      wallMaterial: density.ceramic.material,
      coreMaterial:
        s <= 1 ? density.ceramic.material : s <= coffeeTop ? density.coffee.material : null,
      segment: s <= 4 ? 0 : 1,
    })
  }
  const lathe = buildLatheSolid(solid, slices, bands)

  // Smooth 8-sided rounded C-handle bridging outer wall quad (s=7, i=0) -> (s=2, i=0) on +X side!
  const topPatch = latheOuterQuad(lathe, 7, 0)
  const botPatch = latheOuterQuad(lathe, 2, 0)
  const zCenter = radius * Math.sin(Math.PI / sides)
  const rZ = Math.max(radius * 0.178, radius * Math.sin(Math.PI / sides) * 1.66)
  const rRad = height * 0.086
  const yTop = (mugProfile[7][0] + mugProfile[8][0]) * 0.5 * height
  const yBot = (mugProfile[2][0] + mugProfile[3][0]) * 0.5 * height
  const yMid = (yTop + yBot) * 0.5
  const yAmp = (yTop - yBot) * 0.5
  const xBase = radius * 1.01
  const xReach = radius * handleReach

  // Sweep 13 smooth octagonal cross-section stations along a graceful ergonomic C-ear curve.
  const stations: OctaStation[] = []
  const steps = 13
  const uAxis = new V(0, 0, 1)
  for (let k = 1; k <= steps; k++) {
    const t = k / (steps + 1)
    const ang = (0.5 - t) * Math.PI
    const ear = 1 + 0.08 * Math.sin(t * Math.PI) * (1 - 0.35 * t)
    const cx = xBase + xReach * ear * Math.cos(ang)
    const cy = yMid + yAmp * Math.sin(ang)
    const vAxis = new V(Math.cos(ang), Math.sin(ang), 0).normalize()
    const swell = 0.88 + 0.18 * Math.sin(t * Math.PI)
    stations.push(makeOctaRing(new V(cx, cy, zCenter), uAxis, vAxis, rZ * swell, rRad * swell, 0.95))
  }
  const [bq0, bq1, bq2, bq3] = botPatch.quad
  bridgeRoundTube(
    solid,
    topPatch.quad,
    topPatch.diag02,
    [bq3, bq2, bq1, bq0],
    !botPatch.diag02,
    stations,
    density.ceramic.material,
    2,
  )
  return solid
}
