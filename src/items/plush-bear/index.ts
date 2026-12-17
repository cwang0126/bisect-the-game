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

// Adorable kawaii teddy bear silhouette: plump pear belly + rounder, taller cute teddy head!
// [yFrac, rOuterFrac, rInnerFrac]
const bearProfile: readonly [number, number, number][] = [
  [-0.50, 0.50, 0.32],
  [-0.47, 0.76, 0.60],
  [-0.41, 0.93, 0.78],
  [-0.32, 1.00, 0.85], // plump seated hips
  [-0.21, 0.98, 0.83], // round belly
  [-0.09, 0.88, 0.73],
  [0.01, 0.70, 0.54], // shoulders
  [0.075, 0.52, 0.38], // cozy cinched neck
  [0.135, 0.70, 0.55],
  [0.21, 0.84, 0.69], // rounder kawaii cheeks (less wide football!)
  [0.295, 0.88, 0.72], // full round spherical head
  [0.375, 0.84, 0.68],
  [0.44, 0.71, 0.55],
  [0.482, 0.48, 0.34],
  [0.50, 0.19, 0.10],
]

export function plushBearParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'plush-bear')
  const height = range(item.height)
  const radius = range(item.radius)
  const pouchAngle = next() * Math.PI * 2
  const pouchBias = 0.22 + next() * 0.26
  const furTone = next()
  const pelletRho = density.pellets.density * (0.88 + next() * 0.24)
  return {
    id: 'plush-bear' as const,
    version: item.version,
    seed,
    height,
    radius,
    pouchAngle,
    pouchBias,
    furTone,
    pelletRho,
  }
}
export type PlushBear = ReturnType<typeof plushBearParameters>

export function plushBear(params: PlushBear): Solid {
  const { height, radius, pouchAngle, pouchBias, pelletRho } = params
  const sides = 24
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.fabric.material]: density.fabric.density,
      [density.cotton.material]: density.cotton.density,
      [density.pellets.material]: pelletRho,
    },
  }

  const slices: LatheSlice[] = bearProfile.map(([yf, rOut, rIn]) => {
    const y = yf * height
    const inner: V[] = []
    const outer: V[] = []
    for (let i = 0; i < sides; i++) {
      // Shift by -0.5 sector so sector 6 faces dead-on +Z (front), 0 is +X, 12 is -X!
      const a = (2 * Math.PI * (i - 0.5)) / sides
      const c = Math.cos(a),
        s = Math.sin(a)
      const zStretch = yf < 0.06 ? 1.03 : 0.98
      // Smooth organically sculpted plump teddy muzzle integrated into the lower face (+Z)!
      const faceY = 1 - Math.min(1, Math.abs(yf - 0.225) / 0.10)
      const frontGlow = s > 0 ? Math.pow(s, 5) : 0
      const muzzleZ = faceY * faceY * frontGlow * radius * 0.28
      inner.push(new V(radius * rIn * c, y, radius * rIn * zStretch * s + muzzleZ * 0.65))
      outer.push(new V(radius * rOut * c, y, radius * rOut * zStretch * s + muzzleZ))
    }
    return { center: new V(0, y, 0), inner, outer }
  })

  const bands: LatheBand[] = []
  for (let s = 0; s < slices.length - 1; s++) {
    // Full gravity-settled lower seat beanbag basin (s <= 2, spanning the whole lower seat so ZERO harsh 90° vertical cliff!)
    // Slight eccentricity toward pouchAngle is kept in band 2 for the off-center balance puzzle.
    const isFullBasin = s <= 1
    const isSlopedTop = s === 2
    bands.push({
      wallMaterial: density.fabric.material,
      coreMaterial: isFullBasin ? density.pellets.material : density.cotton.material,
      coreMaterialAt: isSlopedTop
        ? (sector) => {
            const a = (2 * Math.PI * sector) / sides
            return Math.cos(a - pouchAngle) > -0.25 + pouchBias * 0.45
              ? density.pellets.material
              : density.cotton.material
          }
        : undefined,
      segment: s <= 6 ? 0 : 1,
    })
  }
  const lathe = buildLatheSolid(solid, slices, bands)

  function addPlumpLimb(
    sliceIdx: number,
    sectorIdx: number,
    dir: V,
    length: number,
    profile: readonly [number, number, number][],
    segment: number,
    mat = density.fabric.material,
  ) {
    const { quad, diag02 } = latheOuterQuad(lathe, sliceIdx, sectorIdx)
    const pts = quad.map((id) => solid.vertices[id])
    const baseCenter = pts.reduce((acc, p) => acc.add(p), new V()).divideScalar(4)
    const targetDir = dir.clone().normalize()
    const eU = pts[1].clone().add(pts[2]).sub(pts[0]).sub(pts[3])
    const eV = pts[2].clone().add(pts[3]).sub(pts[0]).sub(pts[1])
    const quadN = new V().crossVectors(eV, eU).normalize()
    if (quadN.dot(targetDir) < 0) quadN.negate()
    const baseRu = eU.length() * 0.25
    const baseRv = eV.length() * 0.25

    const stations: OctaStation[] = []
    let prevPos = baseCenter.clone()
    let prevU = eU.clone().normalize()
    let prevV = eV.clone().addScaledVector(prevU, -eV.dot(prevU)).normalize()
    let prevT = 0

    const collarStep = Math.max(0.032, length * 0.13)
    prevPos = baseCenter.clone().addScaledVector(quadN, collarStep)
    stations.push(makeOctaRing(prevPos, prevU, prevV, baseRu * 1.15, baseRv * 1.15))

    for (let idx = 0; idx < profile.length; idx++) {
      const [t, ru, rv] = profile[idx]
      const dt = Math.max(0.075, t - prevT)
      prevT = t
      const bend = Math.min(1, (idx + 1) / 2.2)
      const stepDir = quadN.clone().lerp(targetDir, bend).normalize()
      prevPos = prevPos.clone().addScaledVector(stepDir, length * dt)
      const u = prevU.clone().addScaledVector(stepDir, -prevU.dot(stepDir)).normalize()
      const v = prevV.clone().addScaledVector(stepDir, -prevV.dot(stepDir))
      v.addScaledVector(u, -v.dot(u)).normalize()
      if (v.dot(prevV) < 0) v.negate()
      prevU = u
      prevV = v
      stations.push(makeOctaRing(prevPos, u, v, ru, rv))
    }
    const apex = prevPos.clone().addScaledVector(targetDir, Math.max(0.022, length * 0.09))
    extrudeRoundLimb(solid, quad, diag02, stations, mat, segment, apex)
  }

  // Two chubby plush teddy arms with smoothly domed rounded paws (5 smooth rings)!
  // (Plump, wide-based circular teddy ears are rendered as smooth part-aware oblate-sphere meshes embedded deeply into the skull!)
  const armProfile: [number, number, number][] = [
    [0.22, radius * 0.20, radius * 0.21],
    [0.46, radius * 0.23, radius * 0.24],
    [0.68, radius * 0.23, radius * 0.24],
    [0.85, radius * 0.19, radius * 0.20],
    [0.95, radius * 0.11, radius * 0.12],
  ]
  addPlumpLimb(4, 0, new V(0.84, -0.34, 0.38), radius * 0.56, armProfile, 4)
  addPlumpLimb(4, 12, new V(-0.84, -0.34, 0.38), radius * 0.56, armProfile, 5)

  // Two plump forward seated legs with silky rounded paw pads (5 smooth rings)!
  const legProfile: [number, number, number][] = [
    [0.22, radius * 0.23, radius * 0.24],
    [0.46, radius * 0.27, radius * 0.28],
    [0.68, radius * 0.28, radius * 0.30],
    [0.85, radius * 0.24, radius * 0.26],
    [0.95, radius * 0.14, radius * 0.16],
  ]
  addPlumpLimb(2, 3, new V(0.45, -0.05, 0.89), radius * 0.62, legProfile, 6)
  addPlumpLimb(2, 9, new V(-0.45, -0.05, 0.89), radius * 0.62, legProfile, 7)

  // Cute tiny round pom-pom teddy tail on the lower back (-Z, s = 2, sector 18)!
  const tailProfile: [number, number, number][] = [
    [0.36, radius * 0.12, radius * 0.12],
    [0.74, radius * 0.11, radius * 0.11],
    [0.95, radius * 0.07, radius * 0.07],
  ]
  addPlumpLimb(2, 18, new V(0, 0.08, -1), radius * 0.20, tailProfile, 0)

  return solid
}
