import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { buildHexGridSolid, seededRandom } from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

export function mysteryGiftParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'mystery-gift')
  const sx = range(item.size)
  const sy = range(item.size) * (0.86 + next() * 0.14)
  const sz = range(item.size)
  const gx = 1 + Math.floor(next() * 4)
  const gy = 1 + Math.floor(next() * 3)
  const gz = 1 + Math.floor(next() * 4)
  const giftX = gx === 2 && gz === 2 ? (next() < 0.5 ? 1 : 4) : gx
  const giftY = gy
  const giftZ = gz
  const wrapStyle = next()
  const treasureRho = density.treasure.density * (0.88 + next() * 0.24)
  return {
    id: 'mystery-gift' as const,
    version: item.version,
    seed,
    sx,
    sy,
    sz,
    giftX,
    giftY,
    giftZ,
    wrapStyle,
    treasureRho,
  }
}
export type MysteryGift = ReturnType<typeof mysteryGiftParameters>

export function mysteryGift(params: MysteryGift): Solid {
  const { sx, sy, sz, giftX, giftY, giftZ, treasureRho } = params
  const nx = 8,
    ny = 8,
    nz = 8
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.box.material]: density.box.density,
      [density.foam.material]: density.foam.density,
      [density.treasure.material]: treasureRho,
    },
  }

  buildHexGridSolid(
    solid,
    nx,
    ny,
    nz,
    (i, j, k) => {
      const u = i / nx - 0.5
      const v = j / ny - 0.5
      const w = k / nz - 0.5
      // Distinct slightly wider overhanging gift-box lid on top rows (j >= 7) + soft beveled corners!
      const isLid = j >= 7
      const lidExpand = isLid ? 1.055 : 1.0
      const edgeAxes =
        (Math.abs(u) === 0.5 ? 1 : 0) +
        (Math.abs(v) === 0.5 ? 1 : 0) +
        (Math.abs(w) === 0.5 ? 1 : 0)
      const bevel = edgeAxes === 3 ? 0.96 : edgeAxes === 2 ? 0.985 : 1.0
      return new V(u * sx * lidExpand * bevel, v * sy * bevel, w * sz * lidExpand * bevel)
    },
    (i, j, k) => {
      const onBoundary = i === 0 || i === nx - 1 || j === 0 || j === ny - 1 || k === 0 || k === nz - 1
      const segment = i < 4 ? 0 : 1
      if (onBoundary) return { material: density.box.material, segment }
      const inGift =
        i >= giftX && i < giftX + 3 && j >= giftY && j < giftY + 3 && k >= giftZ && k < giftZ + 3
      if (inGift) return { material: density.treasure.material, segment }
      const oppositeX = giftX <= 2 ? i >= 5 : i <= 2
      const oppositeZ = giftZ <= 2 ? k >= 5 : k <= 2
      if (oppositeX && oppositeZ && j >= 2 && j <= 5) return null
      return { material: density.foam.material, segment }
    },
  )
  return solid
}
