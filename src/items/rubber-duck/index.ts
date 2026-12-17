import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import {
  buildLatheSolid,
  extrudeRoundLimb,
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

// Smooth plump bath-toy rubber duck body along +X from cute upturned tail (-0.5) to rounded chest (+0.5):
// [xFrac, yCenterFrac, ryFrac, rzFrac, innerFrac]
const duckBodyProfile: readonly [number, number, number, number, number][] = [
  [-0.50, 0.34, 0.11, 0.12, 0.44], // cute upturned tail tip
  [-0.45, 0.24, 0.26, 0.30, 0.58],
  [-0.38, 0.12, 0.48, 0.56, 0.70],
  [-0.29, 0.02, 0.72, 0.80, 0.78],
  [-0.18, -0.04, 0.90, 0.96, 0.81],
  [-0.06, -0.06, 0.98, 1.02, 0.82], // plump floating belly
  [0.06, -0.05, 1.00, 1.02, 0.82],
  [0.18, -0.02, 0.96, 0.96, 0.81],
  [0.29, 0.02, 0.86, 0.84, 0.79],
  [0.39, 0.07, 0.68, 0.66, 0.74],
  [0.46, 0.10, 0.44, 0.43, 0.64],
  [0.50, 0.11, 0.20, 0.20, 0.48], // rounded chest front
]

export function rubberDuckParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'rubber-duck')
  const length = range(item.length)
  const radius = range(item.radius)
  const keelShift = next() < 0.5 ? -1 : 1
  const keelRho = density.keel.density * (0.9 + next() * 0.2)
  return {
    id: 'rubber-duck' as const,
    version: item.version,
    seed,
    length,
    radius,
    keelShift,
    keelRho,
  }
}
export type RubberDuck = ReturnType<typeof rubberDuckParameters>

export function rubberDuck(params: RubberDuck): Solid {
  const { length, radius, keelShift, keelRho } = params
  const sides = 24
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.rubber.material]: density.rubber.density,
      [density.keel.material]: keelRho,
    },
  }

  const slices: LatheSlice[] = duckBodyProfile.map(([xf, ycf, ryf, rzf, inF], sIdx) => {
    const x = xf * length
    const yc = ycf * radius
    const inner: V[] = []
    const outer: V[] = []
    // Raised 3D sculpted mid-flank side wing contour positioned neatly forward on the duck's body!
    const wingEnvX = Math.max(0, 1 - Math.pow((xf - 0.03) / 0.28, 2))
    const isKeelSlice = keelShift < 0 ? sIdx >= 2 && sIdx <= 6 : sIdx >= 3 && sIdx <= 7
    for (let i = 0; i < sides; i++) {
      // Shift by -0.5 sector so sector 6 sits dead-on top (+Y, z=0) for symmetric head attachment!
      const a = (2 * Math.PI * (i - 0.5)) / sides
      const c = Math.cos(a),
        s = Math.sin(a)
      const flatBot = s < 0 ? 0.74 : 1.0
      const wingEnvY = Math.max(0, 1 - Math.pow((s - 0.18) / 0.54, 2))
      const wingBulge = 1 + 0.28 * wingEnvX * wingEnvY * Math.pow(Math.abs(c), 1.9)
      const ry = radius * ryf * flatBot
      const rz = radius * rzf * wingBulge
      // Give the bottom weighted keel genuine visible 3D slab thickness rising smoothly inside the bottom floor!
      const keelThick = isKeelSlice && s < -0.25 ? Math.min(inF, 0.56) : inF
      inner.push(new V(x, yc + ry * keelThick * s, radius * rzf * inF * c))
      outer.push(new V(x, yc + ry * s, rz * c))
    }
    return { center: new V(x, yc, 0), inner, outer }
  })

  const bands: LatheBand[] = []
  for (let s = 0; s < slices.length - 1; s++) {
    const isEnd = s === 0 || s === slices.length - 2
    const isKeelZone = keelShift < 0 ? s >= 2 && s <= 6 : s >= 3 && s <= 7
    bands.push({
      wallMaterial: density.rubber.material,
      wallMaterialAt: isKeelZone
        ? (sector) => {
            const a = (2 * Math.PI * sector) / sides
            return Math.sin(a) < -0.22 ? density.keel.material : density.rubber.material
          }
        : undefined,
      coreMaterial: isEnd ? density.rubber.material : null,
      segment: s <= 5 ? 0 : 1,
    })
  }
  const lathe = buildLatheSolid(solid, slices, bands)

  // Smooth 8-sided sculpted round rubber duck head rising from the front-top shoulder (s = 7, sector = 6 -> +Y, z=0)!
  const headPatch = latheOuterQuad(lathe, 7, 6)
  const hPts = headPatch.quad.map((id) => solid.vertices[id])
  const hCenter = hPts.reduce((acc, p) => acc.add(p), new V()).divideScalar(4)
  // Derive untwisted (u, v) directly from the quad: u along -Z (increasing sector at +Y), v along +X (increasing slice)!
  const uHead = new V(0, 0, -1)
  const vHead = new V(1, 0, 0)
  const headR = radius * 0.64
  const headStations: OctaStation[] = [
    // Smooth collar transitioning into the neck
    makeOctaRing(
      new V(hCenter.x + radius * 0.08, hCenter.y + radius * 0.14, 0),
      uHead,
      vHead,
      headR * 0.60,
      headR * 0.64,
    ),
    // Lower cheeks
    makeOctaRing(
      new V(hCenter.x + radius * 0.14, hCenter.y + radius * 0.36, 0),
      uHead,
      vHead,
      headR * 0.88,
      headR * 0.92,
    ),
    // Plump round cheek equator
    makeOctaRing(
      new V(hCenter.x + radius * 0.16, hCenter.y + radius * 0.64, 0),
      uHead,
      vHead,
      headR * 1.02,
      headR * 1.06,
    ),
    // Upper forehead
    makeOctaRing(
      new V(hCenter.x + radius * 0.14, hCenter.y + radius * 0.92, 0),
      uHead,
      vHead,
      headR * 0.90,
      headR * 0.92,
    ),
    // Smooth rounded crown dome
    makeOctaRing(
      new V(hCenter.x + radius * 0.12, hCenter.y + radius * 1.14, 0),
      uHead,
      vHead,
      headR * 0.56,
      headR * 0.58,
    ),
  ]
  const crown = new V(hCenter.x + radius * 0.10, hCenter.y + radius * 1.26, 0)
  extrudeRoundLimb(
    solid,
    headPatch.quad,
    headPatch.diag02,
    headStations,
    density.rubber.material,
    2,
    crown,
  )

  return solid
}
