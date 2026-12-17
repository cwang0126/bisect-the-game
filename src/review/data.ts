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

const labels: Record<string, readonly [string, string][]> = {
  watermelon: [['瓜皮', 'Rind'], ['瓜瓤', 'Flesh']],
  banana: [['果皮', 'Peel'], ['果肉', 'Flesh']],
  apple: [['果皮', 'Skin'], ['果肉', 'Flesh'], ['果核', 'Core']],
  avocado: [['果皮', 'Skin'], ['果肉', 'Flesh'], ['果核', 'Pit']],
  carrot: [['表皮', 'Skin'], ['皮层', 'Cortex'], ['中柱', 'Core']],
  'soccer-ball': [['皮壳', 'Leather Shell'], ['气嘴配重', 'Valve Patch']],
  'drink-bottle': [['瓶身', 'Bottle Wall'], ['液体', 'Liquid'], ['瓶盖', 'Cap']],
  'coffee-mug': [['陶瓷杯身', 'Ceramic'], ['浓缩咖啡', 'Espresso']],
  'plush-bear': [['绒布表皮', 'Plush Fabric'], ['蓬松棉', 'Cotton Fill'], ['配重豆袋', 'Beanbag Pellets']],
  sunflower: [['密实花盘', 'Seed Disk'], ['花瓣', 'Petals'], ['花茎', 'Stem']],
  donut: [['面团', 'Dough'], ['糖霜', 'Frosting'], ['果酱夹心', 'Jam Filling']],
  'cake-slice': [['饼干底', 'Crust'], ['海绵蛋糕', 'Sponge'], ['奶油层', 'Cream'], ['草莓', 'Strawberry']],
  burger: [['面包胚', 'Bun'], ['牛肉饼', 'Beef Patty'], ['芝士蔬果', 'Toppings']],
  croissant: [['酥皮层', 'Pastry'], ['内馅', 'Filling']],
  'daruma-tumbler': [['空心外壳', 'Hollow Shell'], ['底部铁芯', 'Iron Ballast']],
  'mystery-gift': [['礼盒外壳', 'Gift Box'], ['填充泡沫', 'Packing Foam'], ['神秘重物', 'Mystery Core']],
  'toothpaste-tube': [['软管壁', 'Tube Wall'], ['牙膏体', 'Paste'], ['塑料盖', 'Cap']],
  'rubber-duck': [['橡胶壳', 'Rubber Shell'], ['底舱配重', 'Weighted Keel']],
  'bowling-pin': [['漆面外壳', 'Enamel Shell'], ['枫木芯', 'Maple Core'], ['底部重块', 'Base Weight']],
  'alarm-clock': [['金属表壳', 'Metal Case'], ['偏心机芯', 'Brass Gears'], ['铜铃与脚', 'Brass Bells']],
}
const colors: Record<string, readonly string[]> = {
  watermelon: ['#83df42', '#ff4262'],
  banana: ['#ffbc1b', '#fff0a1'],
  apple: ['#ff5151', '#ffdc83', '#9a4827'],
  avocado: ['#29944e', '#cbef57', '#ce6528'],
  carrot: ['#ff5124', '#ff9027', '#ffde62'],
  'soccer-ball': ['#dce6f2', '#263242'],
  'drink-bottle': ['#9ee6fa', '#1e9ce0', '#ff5d47'],
  'coffee-mug': ['#f2e8d8', '#4f2812'],
  'plush-bear': ['#c27c44', '#fff5e4', '#ff8c2e'],
  sunflower: ['#6e3a16', '#ffd41f', '#42a832'],
  donut: ['#e8a64c', '#ff6fa5', '#d91e41'],
  'cake-slice': ['#b87333', '#fce18d', '#fff8eb', '#ef233c'],
  burger: ['#e69b3a', '#6b3419', '#ffca1a'],
  croissant: ['#e6952e', '#592810'],
  'daruma-tumbler': ['#e02b32', '#3c4654'],
  'mystery-gift': ['#e63946', '#eef2f6', '#f2b81b'],
  'toothpaste-tube': ['#cfe4fa', '#2ad6a4', '#0c7cd5'],
  'rubber-duck': ['#ffda1f', '#3c4654'],
  'bowling-pin': ['#f5f2eb', '#d9a466', '#3d4552'],
  'alarm-clock': ['#d93036', '#f2bd24', '#c99416'],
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
