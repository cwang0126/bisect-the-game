import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { buildLatheSolid, seededRandom, type LatheBand, type LatheSlice } from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

export function croissantParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'croissant')
  const arcRadius = range(item.arcRadius)
  const bend = range(item.bend)
  const radius = range(item.radius)
  const offset = (arcRadius * (1 + Math.cos(bend))) / 2
  const fillSide = next() < 0.5 ? -1 : 1
  const fillCenter = 0.5 + fillSide * (0.12 + next() * 0.14)
  const pastryRho = density.pastry.density * (0.9 + next() * 0.2)
  return {
    id: 'croissant' as const,
    version: item.version,
    seed,
    arcRadius,
    bend,
    offset,
    radius,
    fillCenter,
    pastryRho,
  }
}
export type Croissant = ReturnType<typeof croissantParameters>

export function croissant(params: Croissant): Solid {
  const { arcRadius, bend, offset, radius, fillCenter, pastryRho } = params
  // 30 stations forming a TRUE French U-crescent horseshoe croissant with sharply tapered curled horns
  // and 5 stepped overlapping flaky diamond pastry wraps!
  const count = 30
  const sides = 18
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.pastry.material]: pastryRho,
      [density.filling.material]: density.filling.density,
    },
  }

  const slices: LatheSlice[] = []
  for (let s = 0; s <= count; s++) {
    const t = s / count
    // Curve the crescent tips boldly FORWARD (+Z toward viewer!) so the classic French U-horseshoe reads immediately!
    const a = bend * (2 * t - 1)
    const radial = new V(Math.sin(a), 0, -Math.cos(a))
    const center = radial.clone().multiplyScalar(arcRadius)
    center.z += offset

    // Dramatic French croissant diamond-belly taper: fat central crown shrinking sharply to slender curled horn tips!
    const distCenter = Math.abs(2 * t - 1) // 0 at center, 1 at pointed tips
    const env = Math.pow(Math.max(0.005, 1 - Math.pow(distCenter, 1.38) * 0.96), 1.12)
    // Stepped overlapping pastry collar shelves (central diamond cap -> 2 side collars -> tapered horns)!
    const uCollar = distCenter * 2.5 // 0..2.5 collars from center out to each horn
    const frac = uCollar - Math.floor(uCollar)
    // Smooth rise toward the outer edge of each rolled dough sheet, then a crisp flaky step-down!
    const overlapStep = 1 + 0.11 * Math.sin(frac * Math.PI) * (1 - 0.35 * distCenter)
    const w = Math.max(0.075, env * overlapStep)
    // Lift central puffed crown higher than the delicate curled horns!
    center.y = radius * 0.14 * (1 - distCenter * distCenter)

    const inner: V[] = []
    const outer: V[] = []
    for (let i = 0; i < sides; i++) {
      const phi = (2 * Math.PI * i) / sides
      const cosP = Math.cos(phi)
      const sinP = Math.sin(phi)
      const flatBot = sinP < 0 ? 0.64 : 0.96
      const rx = radius * w * cosP
      const ry = radius * w * flatBot * sinP
      const inFrac = 0.42
      inner.push(center.clone().addScaledVector(radial, rx * inFrac).add(new V(0, ry * inFrac, 0)))
      outer.push(center.clone().addScaledVector(radial, rx).add(new V(0, ry, 0)))
    }
    slices.push({ center, inner, outer })
  }

  const bands: LatheBand[] = []
  for (let s = 0; s < count; s++) {
    const t = (s + 0.5) / count
    const distFill = Math.abs(t - fillCenter)
    const isHollowPocket = (s === 6 || s === 7 || s === 22 || s === 23) && distFill > 0.2
    const coreMat =
      distFill < 0.18 ? density.filling.material : isHollowPocket ? null : density.pastry.material
    bands.push({
      wallMaterial: density.pastry.material,
      coreMaterial: coreMat,
      segment: Math.floor(s / 5),
    })
  }
  buildLatheSolid(solid, slices, bands)
  return solid
}
