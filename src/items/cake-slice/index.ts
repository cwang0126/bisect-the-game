import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { buildHexGridSolid, seededRandom } from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

export function cakeSliceParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'cake-slice')
  const length = range(item.length)
  const width = range(item.width)
  const height = range(item.height)
  const berryShift = (next() - 0.5) * 0.25
  const spongeRho = density.sponge.density * (0.9 + next() * 0.2)
  return {
    id: 'cake-slice' as const,
    version: item.version,
    seed,
    length,
    width,
    height,
    berryShift,
    spongeRho,
  }
}
export type CakeSlice = ReturnType<typeof cakeSliceParameters>

// Non-uniform vertical Y fractions with dedicated bottom-heel (0 -> 0.05) and top-cream-bevel (0.94 -> 1.0)
// chamfer rings so the inverted-hull comic ink outline wraps 100% continuously around the ENTIRE bottom crust
// and back corners ABOVE y=0 (never clipping into the wooden cutting board)!
const vLevels = [0.0, 0.055, 0.15, 0.27, 0.39, 0.51, 0.63, 0.76, 0.87, 0.955, 1.0] as const

export function cakeSlice(params: CakeSlice): Solid {
  const { length, width, height, berryShift, spongeRho } = params
  const nx = 12,
    ny = vLevels.length - 1,
    nz = 8
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.crust.material]: density.crust.density,
      [density.sponge.material]: spongeRho,
      [density.cream.material]: density.cream.density,
      [density.strawberry.material]: density.strawberry.density,
    },
  }
  const berryK0 = berryShift > 0.04 ? 4 : berryShift < -0.04 ? 2 : 3
  const berryK1 = berryK0 + 2

  buildHexGridSolid(
    solid,
    nx,
    ny,
    nz,
    (i, j, k) => {
      const u = i / nx // 0 = pointed front tip (-X), 1 = wide curved frosted back (+X)
      const v = vLevels[j] // 0 = recessed bottom foot, 1 = soft pillowed top cream
      const w = k / nz - 0.5 // -0.5..+0.5 across width
      const edgeW = Math.abs(w) * 2 // 0 at center, 1 at flanks

      // Soft beveled chamfer on bottom contact ring (j===0) & top frosting dome (j===ny) in BOTH X and Z!
      const xScale = j === 0 ? 0.935 : j === ny ? 0.955 : 1.0
      const zScale = j === 0 ? 0.895 : j === ny ? 0.925 : j === ny - 1 ? 0.985 : 1.0

      const arcBulge = u * u * (1 - 4 * w * w) * 0.115 * length
      const cornerRound = u > 0.82 ? -0.022 * length * edgeW * edgeW * ((u - 0.82) / 0.18) : 0
      const rawX = (u - 0.5) * length + arcBulge + cornerRound
      const x = rawX * xScale
      const halfW = width * 0.5 * (0.09 + 0.91 * u)
      const z = w * 2 * halfW * zScale
      const cakeH = height * 0.84
      // Plump pillowy dome crown on top whipped cream
      const creamCrown =
        j === ny
          ? height * 0.028 * Math.sin(u * Math.PI) * (1 - 2.2 * w * w)
          : j === ny - 1
            ? height * 0.012 * Math.sin(u * Math.PI) * (1 - 2.2 * w * w)
            : 0
      const y = (v - 0.5) * cakeH + creamCrown
      return new V(x, y, z)
    },
    (i, j, k) => {
      const segment = i < 5 ? 0 : 1
      if (j <= 1) return { material: density.crust.material, segment }
      if (j === 4 || j === 5) {
        if (i >= 5 && i <= 10 && k >= berryK0 && k <= berryK1) {
          return { material: density.strawberry.material, segment }
        }
        return { material: density.cream.material, segment }
      }
      if (j >= ny - 2) return { material: density.cream.material, segment }
      return { material: density.sponge.material, segment }
    },
  )
  return solid
}
