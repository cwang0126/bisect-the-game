import { expect, test } from 'vitest'
import { Plane, Vector3 } from 'three'
import { prepare } from '../geometry/solid'
import { generate } from '../geometry/specimen'
import { appleParameters } from '../items/apple'
import { avocadoParameters } from '../items/avocado'
import { carrotParameters } from '../items/carrot'
import { bananaParameters } from '../items/banana'
import { watermelon } from '../items/watermelon'
import { reference } from './reference'
import { shells } from './data'

const axis = new Vector3(1, 0.1, 0.04).normalize()
const normal = axis.toArray()
const constant = 0.07
test('melon guide balances the actual analytic layers', () => {
  const source = { id: 'watermelon' as const, seed: 42 }
  const guide = reference({ source, normal, constant })!
  const fruit = watermelon(source.seed)
  const split = fruit.split(new Plane(axis, guide.constant))!
  expect(split.result.diff).toBe(guide.gap)
  expect(guide.gap).toBe(fruit.total % 2)
})

for (const source of [
  appleParameters(42), avocadoParameters(3846089650), carrotParameters(42), bananaParameters(42),
]) {
  test(source.id + ' review shells reproduce the actual volume of each tissue', () => {
    const solid = generate(source)
    const v = solid.vertices
    const expected: number[] = []
    for (const { material, indices: [a, b, c, d] } of solid.cells) {
      const ab = v[b].clone().sub(v[a])
      const ac = v[c].clone().sub(v[a])
      const ad = v[d].clone().sub(v[a])
      expected[material] = (expected[material] ?? 0) + Math.abs(ab.dot(ac.cross(ad))) / 6
    }
    const volumes = shells(solid).map(([, indices]) => {
      let volume = 0
      for (let i = 0; i < indices.length; i += 3) {
        volume += v[indices[i]].dot(v[indices[i + 1]].clone().cross(v[indices[i + 2]])) / 6
      }
      return volume
    })
    expect(volumes).toHaveLength(expected.length)
    expected.forEach((n, i) => expect(volumes[i] - (volumes[i + 1] ?? 0)).toBeCloseTo(n, 9))
  })
  test(source.id + ' guide can be reproduced with the real cutting engine', () => {
    const guide = reference({ source, normal, constant })!
    const prepared = prepare(generate(source))
    const parts = prepared.cut(new Plane(axis, guide.constant))
    expect(parts).toHaveLength(2)
    expect(guide.lost).toBe(0)
    expect(guide.gap).toBe(prepared.whole.cg % 2)
    expect(parts[0].cg - parts[1].cg).toBe(guide.gap)
    if (guide.gap) expect(Math.abs(parts[0].mass - parts[1].mass)).toBeLessThan(0.0001)
  }, 15000)
}

test('banana across the bend checks tray masses instead of side totals', () => {
  const source = bananaParameters(30346)
  const normal = [0, 0, 1]
  const prepared = prepare(generate(source))
  const cut = (k: number) => prepared.cut(new Plane(new Vector3(...normal), k))
  expect(cut(-0.3).map((p) => p.cg)).toEqual([15926, 9593, 6929])
  expect(reference({ source, normal, constant: -0.3 })).toBeNull()
}, 15000)
