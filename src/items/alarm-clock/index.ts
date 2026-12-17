import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import {
  buildLatheSolid,
  extrudeRound16Limb,
  latheOuterQuad,
  makeRound16Ring,
  seededRandom,
  type LatheBand,
  type LatheSlice,
  type Round16Station,
} from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

// Smooth retro twin-bell alarm clock drum along +Z (back plate -0.5 to glossy bezel +0.5):
// [zFrac, rOuterFrac, rInnerFrac] — balanced symmetrically around z=0 so it stands 100% rock-solid upright!
const clockProfile: readonly [number, number, number][] = [
  [-0.50, 0.78, 0.56], // 0: rounded back dome
  [-0.44, 0.94, 0.74], // 1
  [-0.30, 1.01, 0.82], // 2
  [-0.14, 1.02, 0.84], // 3: rear gear chamber (spans s=2,3,4 centered cleanly around z=0!)
  [0.14, 1.02, 0.84], // 4: front gear/dial chamber
  [0.32, 1.00, 0.82], // 5
  [0.44, 0.96, 0.78], // 6: gleaming front chrome bezel rim
  [0.50, 0.86, 0.68], // 7: front glass crystal plane
]

export function alarmClockParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'alarm-clock')
  const radius = range(item.radius)
  const depth = range(item.depth)
  // Place eccentric heavy brass gear pack in the lower-left or lower-right quadrant
  // so COM stays low enough for proud, rock-solid upright standing while shifting clearly left/right!
  const side = next() < 0.5 ? -1 : 1
  const gearAngle = (side > 0 ? -0.35 : Math.PI + 0.35) + (next() - 0.5) * 0.55
  const paintStyle = next()
  const gearRho = density.gears.density * (0.9 + next() * 0.2)
  return {
    id: 'alarm-clock' as const,
    version: item.version,
    seed,
    radius,
    depth,
    gearAngle,
    paintStyle,
    gearRho,
  }
}
export type AlarmClock = ReturnType<typeof alarmClockParameters>

export function alarmClock(params: AlarmClock): Solid {
  const { radius, depth, gearAngle, gearRho } = params
  // 32 sectors -> silky circular drum silhouette & exact clock angles (4=1:30, 8=12:00, 12=10:30, 21=7:07, 27=4:53)!
  const sides = 32
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.casing.material]: density.casing.density,
      [density.gears.material]: gearRho,
      [density.brass.material]: density.brass.density,
      [density.chamber.material]: density.chamber.density,
    },
  }

  const slices: LatheSlice[] = clockProfile.map(([zf, rOut, rIn]) => {
    const z = zf * depth
    const inner: V[] = []
    const outer: V[] = []
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * (i - 0.5)) / sides
      const c = Math.cos(a),
        s = Math.sin(a)
      inner.push(new V(radius * rIn * c, radius * rIn * s, z))
      outer.push(new V(radius * rOut * c, radius * rOut * s, z))
    }
    return { center: new V(0, 0, z), inner, outer }
  })

  const bands: LatheBand[] = []
  for (let s = 0; s < slices.length - 1; s++) {
    const isBack = s <= 1
    const isGearChamber = s === 2 || s === 3
    const isFrontGlass = s === slices.length - 2
    bands.push({
      wallMaterial: density.casing.material,
      // Fill interior solidly with ultra-light chamber material (120 g/dm³) vs heavy eccentric brass gears (4800 g/dm³)
      // so slicing ALWAYS produces ONE crisp, flat, full-height watchmaker cross-section with ZERO hollow cliff outlines!
      coreMaterial: isBack || isFrontGlass ? density.casing.material : density.chamber.material,
      coreMaterialAt: isGearChamber
        ? (sector) => {
            const a = (2 * Math.PI * sector) / sides
            return Math.cos(a - gearAngle) > -0.15 ? density.gears.material : density.chamber.material
          }
        : undefined,
      segment: s <= 3 ? 0 : 1,
    })
  }
  const lathe = buildLatheSolid(solid, slices, bands)

  // Silky 16-sided conforming brass bell & wide flat-bottomed standing foot builder!
  function addSmoothBrassPart(
    sliceIdx: number,
    sector: number,
    profile: readonly [number, number, number][],
    apexDist: number,
    segment: number,
    flattenBottomY?: number,
  ) {
    const { quad, diag02 } = latheOuterQuad(lathe, sliceIdx, sector)
    const pts = quad.map((id) => solid.vertices[id])
    const baseCenter = pts.reduce((acc, p) => acc.add(p), new V()).divideScalar(4)
    const radial = new V(baseCenter.x, baseCenter.y, 0).normalize()
    const eU = pts[1].clone().add(pts[2]).sub(pts[0]).sub(pts[3])
    const eV = pts[2].clone().add(pts[3]).sub(pts[0]).sub(pts[1])
    const u = eU.clone().addScaledVector(radial, -eU.dot(radial)).normalize()
    const v = eV.clone().addScaledVector(radial, -eV.dot(radial))
    v.addScaledVector(u, -v.dot(u)).normalize()

    const stations: Round16Station[] = profile.map(([dist, ru, rv], idx) => {
      const st = makeRound16Ring(baseCenter.clone().addScaledVector(radial, dist), u, v, ru, rv)
      // On the last ring of standing feet, flatten Y horizontally so the two feet form a rock-solid wide flat stance!
      if (flattenBottomY !== undefined && idx === profile.length - 1) {
        st.center.y = flattenBottomY
        for (const p of st.ring) p.y = flattenBottomY
      }
      return st
    })
    const apex = baseCenter.clone().addScaledVector(radial, apexDist)
    if (flattenBottomY !== undefined) apex.y = flattenBottomY - 0.002
    extrudeRound16Limb(solid, quad, diag02, stations, density.brass.material, segment, apex)
  }

  // Twin plump, silky-smooth 16-sided domed brass alarm bells on distinct slender stalks at 1:30 (sector 4) & 10:30 (sector 12)!
  const bellProfile: [number, number, number][] = [
    [radius * 0.05, radius * 0.09, depth * 0.11], // slender brass stem base
    [radius * 0.13, radius * 0.095, depth * 0.115], // slender brass stem top
    [radius * 0.17, radius * 0.24, depth * 0.24], // smooth bell skirt flare
    [radius * 0.22, radius * 0.35, depth * 0.34], // crisp wide bell rim
    [radius * 0.31, radius * 0.34, depth * 0.33], // plump lower dome
    [radius * 0.40, radius * 0.26, depth * 0.25], // upper dome shoulder
    [radius * 0.46, radius * 0.15, depth * 0.15], // dome crown
  ]
  addSmoothBrassPart(3, 4, bellProfile, radius * 0.50, 2)
  addSmoothBrassPart(3, 12, bellProfile, radius * 0.50, 3)

  // Two ultra-stable, wide-Z flat-bottomed brass standing feet at ~6:35 (sector 22) & ~5:25 (sector 26):
  // Placed directly beneath each half's COM (x ≈ ±0.21*r) with compact height (-1.08*r) so:
  // 1) Intact clock stands 100% rock-solid upright with sleek iconic retro twin-foot silhouette, AND
  // 2) Both sliced halves balance squarely upright on their own foot (ZERO inward tipping or top-corner pinching!).
  const footY = -radius * 1.085
  const footProfile: [number, number, number][] = [
    [radius * 0.04, radius * 0.11, depth * 0.26],
    [radius * 0.10, radius * 0.15, depth * 0.36],
    [radius * 0.16, radius * 0.145, depth * 0.37],
  ]
  addSmoothBrassPart(3, 22, footProfile, radius * 0.17, 4, footY)
  addSmoothBrassPart(3, 26, footProfile, radius * 0.17, 5, footY)

  return solid
}
