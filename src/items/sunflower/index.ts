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

// Plump thick green cupped sunflower calyx + domed seed cushion!
// Upper slices gently tilt forward (+Z) ~24 deg while bottom calyx rests rock-solid flat on the board!
// [yFrac, rOuterFrac, rInnerFrac, tiltWeight]
const headProfile: readonly [number, number, number, number][] = [
  [-0.50, 0.46, 0.28, 0.0], // broad flat resting green calyx cup base
  [-0.36, 0.76, 0.56, 0.06],
  [-0.18, 0.96, 0.76, 0.24],
  [0.02, 1.00, 0.80, 0.52], // lush petal collar rim
  [0.20, 0.96, 0.76, 0.76],
  [0.35, 0.82, 0.62, 0.90],
  [0.45, 0.56, 0.36, 0.96],
  [0.50, 0.22, 0.11, 1.0], // plump tilted Fibonacci seed cushion dome
]

export function sunflowerParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'sunflower')
  const headRadius = range(item.headRadius)
  const stemLength = range(item.stemLength)
  const bend = range(item.bend)
  const petalLength = headRadius * (0.62 + next() * 0.12)
  const phase = next() * Math.PI * 2
  const diskRho = density.disk.density * (0.92 + next() * 0.16)
  return {
    id: 'sunflower' as const,
    version: item.version,
    seed,
    headRadius,
    stemLength,
    bend,
    petalLength,
    phase,
    diskRho,
  }
}
export type Sunflower = ReturnType<typeof sunflowerParameters>

export function sunflower(params: Sunflower): Solid {
  const { headRadius, stemLength, bend, petalLength, diskRho } = params
  const sides = 32
  const headHeight = headRadius * 0.86
  const headX = stemLength * 0.34
  const faceTilt = 0.36 // ~21° proud heroic tilt facing camera (+Z)!
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.disk.material]: diskRho,
      [density.petals.material]: density.petals.density,
      [density.stem.material]: density.stem.density,
    },
  }

  const slices: LatheSlice[] = headProfile.map(([yf, rOut, rIn, tw]) => {
    const baseY = yf * headHeight
    // Tilt the blossom face gently toward +Z (raising back -Z, angling bloom toward camera!)
    const tiltSlope = Math.sin(faceTilt) * tw
    const center = new V(headX, baseY, 0)
    const inner: V[] = []
    const outer: V[] = []
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * (i - 0.5)) / sides
      const c = Math.cos(a),
        s = Math.sin(a)
      const iz = headRadius * rIn * s
      const oz = headRadius * rOut * s
      inner.push(new V(headX + headRadius * rIn * c, baseY - iz * tiltSlope, iz))
      outer.push(new V(headX + headRadius * rOut * c, baseY - oz * tiltSlope, oz))
    }
    return { center, inner, outer }
  })

  const bands: LatheBand[] = []
  for (let s = 0; s < slices.length - 1; s++) {
    bands.push({
      wallMaterial: density.disk.material,
      coreMaterial: density.disk.material,
      segment: 0,
    })
  }
  const lathe = buildLatheSolid(solid, slices, bands)

  // Graceful organically curving green stem emerging cleanly from the LOWER green calyx underside (s = 0, sector = 16 -> well below all petals!)
  const stemPatch = latheOuterQuad(lathe, 0, 16)
  const stemPts = stemPatch.quad.map((id) => solid.vertices[id])
  const stemMinX = Math.min(...stemPts.map((p) => p.x))
  const stemOrigin = stemPts.reduce((acc, p) => acc.add(p), new V()).divideScalar(4)
  const stemStations: OctaStation[] = []
  const stemSteps = 9
  const rStem = headRadius * 0.145
  const uStem = new V(0, 0, -1)
  const vStem = new V(0, 1, 0)
  for (let k = 1; k <= stemSteps; k++) {
    const t = k / stemSteps
    const x = stemMinX - 0.055 - t * stemLength
    // Gentle organic S-curve resting gracefully on the cutting board!
    const y = stemOrigin.y - 0.04 * (1 - t) + 0.03 * Math.sin(t * Math.PI * 1.4)
    const z = stemOrigin.z + bend * stemLength * t * t + 0.09 * Math.sin(t * Math.PI)
    const r = rStem * (1.10 - 0.26 * t)
    stemStations.push(makeOctaRing(new V(x, y, z), uStem, vStem, r, r * 0.90))
  }
  const stemEnd = new V(
    stemMinX - 0.055 - stemLength - 0.025,
    stemOrigin.y - 0.02,
    stemOrigin.z + bend * stemLength,
  )
  extrudeRoundLimb(
    solid,
    stemPatch.quad,
    stemPatch.diag02,
    stemStations,
    density.stem.material,
    1,
    stemEnd,
  )

  // 16 broad, soft spoon-shaped sculpted golden petals tilting cleanly with the flower face (s = 3, even sectors)!
  const tiltSlopeRim = Math.sin(faceTilt) * 0.65
  for (let p = 0; p < 16; p++) {
    const sector = p * 2
    const { quad, diag02 } = latheOuterQuad(lathe, 3, sector)
    const pts = quad.map((id) => solid.vertices[id])
    const baseCenter = pts.reduce((acc, q) => acc.add(q), new V()).divideScalar(4)
    const radialXZ = new V(baseCenter.x - headX, 0, baseCenter.z).normalize()
    // Align petal plane cleanly with the tilted blossom face!
    const radial = new V(radialXZ.x, -radialXZ.z * tiltSlopeRim, radialXZ.z).normalize()
    const rawU = pts[1].clone().add(pts[2]).sub(pts[0]).sub(pts[3])
    const u = rawU.addScaledVector(radial, -rawU.dot(radial)).normalize()
    const v = new V().crossVectors(radial, u).normalize()
    if (v.y < 0) v.negate()
    const hThick = headHeight * 0.115
    // Soft broad spoon/teardrop petal contour (plump rounded tip, ZERO sharp spikes!)
    const pStations: OctaStation[] = [
      makeOctaRing(
        baseCenter.clone().addScaledVector(radial, petalLength * 0.26).addScaledVector(v, headHeight * 0.045),
        u,
        v,
        headRadius * 0.145,
        hThick * 0.92,
      ),
      makeOctaRing(
        baseCenter.clone().addScaledVector(radial, petalLength * 0.58).addScaledVector(v, headHeight * 0.055),
        u,
        v,
        headRadius * 0.172,
        hThick * 0.80,
      ),
      makeOctaRing(
        baseCenter.clone().addScaledVector(radial, petalLength * 0.86).addScaledVector(v, headHeight * 0.01),
        u,
        v,
        headRadius * 0.115,
        hThick * 0.56,
      ),
    ]
    const tip = baseCenter
      .clone()
      .addScaledVector(radial, petalLength)
      .addScaledVector(v, -headHeight * 0.03)
    extrudeRoundLimb(
      solid,
      quad,
      diag02,
      pStations,
      density.petals.material,
      2 + (p % 8),
      tip,
    )
  }

  return solid
}
