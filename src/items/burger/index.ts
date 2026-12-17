import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { buildLatheSolid, seededRandom, type LatheBand, type LatheSlice } from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

// Distinctly stepped gourmet burger silhouette from bottom bun (-0.5) to high-domed brioche bun (+0.5):
// [yFrac, rOuterFrac, rInnerFrac, role]
const burgerProfile: readonly [number, number, number, string][] = [
  [-0.50, 0.72, 0.52, 'botbun'],
  [-0.45, 0.91, 0.72, 'botbun'],
  [-0.36, 0.96, 0.76, 'botbun'],
  [-0.26, 0.94, 0.74, 'botbun'], // slight tuck under patty
  [-0.23, 1.03, 0.82, 'patty'], // thick juicy beef patty overhang
  [-0.13, 1.05, 0.84, 'patty'],
  [-0.04, 1.03, 0.82, 'patty'],
  [0.025, 1.04, 0.82, 'cheese'], // melted cheddar cheese with 4 triangular drooping corners!
  [0.085, 1.09, 0.80, 'lettuce'], // crisp ruffled lettuce skirt poking jauntily out!
  [0.135, 1.01, 0.80, 'tomato'], // plump protruding juicy red tomato ring
  [0.18, 0.98, 0.78, 'tomato'],
  [0.21, 0.97, 0.76, 'topbun'], // glossy high-domed brioche top bun
  [0.28, 0.96, 0.74, 'topbun'],
  [0.36, 0.87, 0.65, 'topbun'],
  [0.43, 0.70, 0.48, 'topbun'],
  [0.48, 0.45, 0.28, 'topbun'],
  [0.50, 0.16, 0.08, 'topbun'],
]

export function burgerParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'burger')
  const height = range(item.height)
  const radius = range(item.radius)
  const pattyAngle = next() * Math.PI * 2
  const pattyShift = (0.05 + next() * 0.08) * radius
  const pattyOffset = [Math.cos(pattyAngle) * pattyShift, Math.sin(pattyAngle) * pattyShift] as [
    number,
    number,
  ]
  const phase = next() * Math.PI * 2
  const pattyRho = density.patty.density * (0.92 + next() * 0.16)
  return {
    id: 'burger' as const,
    version: item.version,
    seed,
    height,
    radius,
    pattyOffset,
    phase,
    pattyRho,
  }
}
export type Burger = ReturnType<typeof burgerParameters>

export function burger(params: Burger): Solid {
  const { height, radius, pattyOffset, phase, pattyRho } = params
  const sides = 26
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.bun.material]: density.bun.density,
      [density.patty.material]: pattyRho,
      [density.toppings.material]: density.toppings.density,
    },
  }

  const slices: LatheSlice[] = burgerProfile.map(([yf, rOut, rIn, role]) => {
    const baseY = yf * height
    const isPatty = role === 'patty'
    const ox = isPatty ? pattyOffset[0] : 0
    const oz = isPatty ? pattyOffset[1] : 0
    const inner: V[] = []
    const outer: V[] = []
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides
      const c = Math.cos(a),
        s = Math.sin(a)
      let rMod = 1.0
      let yMod = 0.0
      if (role === 'patty') {
        // Subtle hand-formed char-grilled burger patty irregularity.
        rMod = 1 + 0.024 * Math.sin(a * 5 + phase) + 0.015 * Math.cos(a * 9 - phase)
      } else if (role === 'cheese') {
        // 4 iconic triangular melted cheddar corners protruding & draping slightly down over the patty!
        const corner = Math.pow(Math.max(0, Math.cos(a * 2 + phase * 0.5)), 4)
        const corner2 = Math.pow(Math.max(0, Math.sin(a * 2 + phase * 0.5)), 4)
        const peak = Math.max(corner, corner2)
        rMod = 0.96 + 0.16 * peak
        yMod = -height * 0.032 * peak
      } else if (role === 'lettuce') {
        // Crispy ruffled wavy green lettuce leaves poking out irregularly!
        const wave = Math.sin(a * 8 + phase) * 0.65 + Math.cos(a * 13 - phase) * 0.35
        rMod = 1 + 0.085 * wave
        yMod = height * 0.016 * Math.cos(a * 8 + phase)
      }
      inner.push(new V(ox + radius * rIn * c, baseY, oz + radius * rIn * s))
      outer.push(new V(ox + radius * rOut * rMod * c, baseY + yMod, oz + radius * rOut * rMod * s))
    }
    return { center: new V(ox, baseY, oz), inner, outer }
  })

  const bands: LatheBand[] = []
  for (let s = 0; s < slices.length - 1; s++) {
    const role = burgerProfile[s][3]
    const nextRole = burgerProfile[s + 1][3]
    const mat =
      role === 'patty' || (role === 'botbun' && nextRole === 'patty')
        ? density.patty.material
        : role === 'cheese' || role === 'lettuce' || role === 'tomato'
          ? density.toppings.material
          : density.bun.material
    bands.push({
      wallMaterial: mat,
      coreMaterial: mat,
      segment: s <= 6 ? 0 : 1,
    })
  }
  buildLatheSolid(solid, slices, bands)
  return solid
}
