import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { buildLatheSolid, seededRandom, type LatheBand, type LatheSlice } from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

// Silky-smooth toothpaste tube profile from flat crimped tail flange (-0.5) to fluted screw cap (+0.5):
// [xFrac, yScaleFrac, zScaleFrac, innerFrac]
const tubeProfile: readonly [number, number, number, number][] = [
  [-0.50, 0.11, 1.28, 0.45], // crisp flat crimped tail edge
  [-0.455, 0.13, 1.28, 0.50], // crimped flange heel
  [-0.39, 0.30, 1.24, 0.68], // smooth pinch transition
  [-0.30, 0.52, 1.17, 0.78],
  [-0.19, 0.72, 1.11, 0.82],
  [-0.06, 0.87, 1.05, 0.84],
  [0.08, 0.96, 1.02, 0.85],
  [0.20, 1.00, 1.00, 0.85], // plump rounded barrel
  [0.26, 0.99, 0.99, 0.84],
  [0.305, 0.91, 0.91, 0.78], // smooth molded shoulder bevel
  [0.345, 0.74, 0.74, 0.64],
  [0.375, 0.56, 0.56, 0.48], // sleek collar
  [0.395, 0.69, 0.69, 0.52], // screw cap base
  [0.485, 0.67, 0.67, 0.50], // screw cap body
  [0.50, 0.58, 0.58, 0.44], // beveled cap top
]

export function toothpasteTubeParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'toothpaste-tube')
  const length = range(item.length)
  const radius = range(item.radius)
  const squeezeMode = Math.floor(next() * 3)
  const pasteRho = density.paste.density * (0.94 + next() * 0.12)
  const brandTint = next()
  return {
    id: 'toothpaste-tube' as const,
    version: item.version,
    seed,
    length,
    radius,
    squeezeMode,
    pasteRho,
    brandTint,
  }
}
export type ToothpasteTube = ReturnType<typeof toothpasteTubeParameters>

export function toothpasteTube(params: ToothpasteTube): Solid {
  const { length, radius, squeezeMode, pasteRho } = params
  const sides = 24
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.tube.material]: density.tube.density,
      [density.paste.material]: pasteRho,
      [density.cap.material]: density.cap.density,
    },
  }

  const slices: LatheSlice[] = tubeProfile.map(([xf, ys, zs, inF], idx) => {
    const x = xf * length
    const isCapBody = idx >= 12 && idx <= 13
    const inner: V[] = []
    const outer: V[] = []
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides
      const c = Math.cos(a),
        s = Math.sin(a)
      // Subtle molded vertical grip flutes on the cylindrical white screw cap!
      const flute = isCapBody ? 1 + 0.025 * Math.cos(a * 12) : 1
      const ry = radius * ys * flute
      const rz = radius * zs * flute
      inner.push(new V(x, radius * ys * inF * s, radius * zs * inF * c))
      outer.push(new V(x, ry * s, rz * c))
    }
    return { center: new V(x, 0, 0), inner, outer }
  })

  const bands: LatheBand[] = []
  for (let s = 0; s < slices.length - 1; s++) {
    const isCrimpedEnd = s <= 1
    const isCap = s >= slices.length - 4
    let hasPaste = true
    // Always keep rich swirled toothpaste across the center bisect zone so slicing ALWAYS reveals the tri-color swirl!
    // Vary COM strongly across squeezeMode by emptying tail vs shoulder pockets:
    if (squeezeMode === 0) hasPaste = s >= 5 // tail squeezed flat -> heavy nozzle half
    else if (squeezeMode === 1) hasPaste = s >= 4 && s <= 9 // packed plump middle!
    else hasPaste = s >= 2 && s <= 7 // packed heavy rear half
    bands.push({
      wallMaterial: isCap ? density.cap.material : density.tube.material,
      coreMaterial: isCrimpedEnd
        ? density.tube.material
        : isCap
          ? density.cap.material
          : hasPaste
            ? density.paste.material
            : null,
      segment: s <= 4 ? 0 : s <= 9 ? 1 : 2,
    })
  }
  buildLatheSolid(solid, slices, bands)
  return solid
}
