import type { BufferGeometry, Plane, Quaternion, Vector3 } from 'three'
import { orientedFaces, type Solid } from '../geometry/solid'
import type { Specimen } from '../geometry/specimen'
import type { Watermelon } from '../items/watermelon'

export type ReviewData = {
  plane: Plane
  rotation: Quaternion
  center: Vector3
  weights: number[]
  faces: BufferGeometry[]
  spec: Specimen | null
  solid: Solid | null
  fruit: Watermelon | null
}

// Each nested tissue uses a higher ID than its enclosing layer. Keep its
// outward face at the interface, and cancel pairs inside the same tissue.
export function shells(solid: Solid) {
  const surface = new Map<string, { id: number; face: number[] }>()
  const interfaces = new Map<number, number[]>()
  function emit(id: number, face: number[]) {
    if (!interfaces.has(id)) interfaces.set(id, [])
    interfaces.get(id)!.push(...face)
  }
  for (const { material, indices } of solid.cells) {
    for (const face of orientedFaces(solid.vertices, indices)) {
      const key = face.slice().sort((i, j) => i - j).join(',')
      const other = surface.get(key)
      if (!other) surface.set(key, { id: material, face })
      else {
        surface.delete(key)
        if (other.id > material) emit(other.id, other.face)
        if (material > other.id) emit(material, face)
      }
    }
  }
  // At exposed ends (banana and carrot) the inner tissue also closes
  // the surrounding shells. Their enclosed volumes must include the ends.
  for (const { id, face } of surface.values()) {
    for (let layer = 0; layer <= id; layer++) emit(layer, face)
  }
  return [...interfaces].sort(([a], [b]) => a - b)
}

const labels = {
  watermelon: [['瓜皮', 'Rind'], ['瓜瓤', 'Flesh']],
  banana: [['果皮', 'Peel'], ['果肉', 'Flesh']],
  apple: [['果皮', 'Skin'], ['果肉', 'Flesh'], ['果核', 'Core']],
  avocado: [['果皮', 'Skin'], ['果肉', 'Flesh'], ['果核', 'Pit']],
  carrot: [['表皮', 'Skin'], ['皮层', 'Cortex'], ['中柱', 'Core']],
}
const colors = {
  watermelon: ['#83df42', '#ff4262'],
  banana: ['#ffbc1b', '#fff0a1'],
  apple: ['#ff5151', '#ffdc83', '#9a4827'],
  avocado: ['#29944e', '#cbef57', '#ce6528'],
  carrot: ['#ff5124', '#ff9027', '#ffde62'],
}
export const palette = ['#2795ff', '#16d598', '#ffdb2e', '#ff842b', '#fa3650']
export function layers({ spec, fruit, solid }: ReviewData, en: boolean) {
  const id = spec?.id ?? 'watermelon'
  return labels[id].map((label, i) => {
    const density = fruit
      ? (i ? fruit.snapshot.fleshDensity : fruit.snapshot.skinDensity)
      : typeof solid!.density === 'number' ? solid!.density : solid!.density[i]
    const heat = palette[[800, 900, 950, 1000].filter((limit) => density >= limit).length]
    return { name: label[en ? 1 : 0], color: colors[id][i], heat, density }
  })
}
