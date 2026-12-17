import { Plane, Vector3 } from 'three'
import { watermelon } from '../items/watermelon'
import { generate, type Specimen } from '../geometry/specimen'
import { prepare } from '../geometry/solid'

export type Search = {
  source: Specimen | { id: 'watermelon'; seed: number }
  normal: number[]
  constant: number
}
export type Reference = { constant: number; gap: number; lost: number }

// Keep the direction fixed. A disconnected slice must compare the two
// largest pieces, not the total mass on either side of the plane.
export function reference({ source, normal, constant }: Search): Reference | null {
  const axis = new Vector3().fromArray(normal).normalize()
  const plane = new Plane(axis, constant)
  const fruit = source.id === 'watermelon' ? watermelon(source.seed) : null
  const solid = source.id === 'watermelon' ? null : generate(source)
  const prepared = solid && prepare(solid)
  const total = fruit?.total ?? prepared!.whole.cg
  const span = fruit ? axis.clone().multiply(fruit.radii).length() : 0
  const projections = solid ? solid.vertices.map((v) => -axis.dot(v)) : [-span, span]
  const lo = Math.min(...projections)
  const hi = Math.max(...projections)
  let best: Reference | null = null
  function check(k: number) {
    plane.constant = k
    let delta: number, gap: number, lost: number
    if (fruit) {
      const split = fruit.split(plane)
      if (!split) return k < (lo + hi) / 2 ? -Infinity : Infinity
      delta = split.plus.mass - split.minus.mass
      gap = split.result.diff
      lost = 0
    } else {
      const parts = prepared!.cut(plane)
      if (!parts.length) return k < (lo + hi) / 2 ? -Infinity : Infinity
      const [a, b] = parts
      gap = a.cg - b.cg
      lost = total - a.cg - b.cg
      const plus = parts.find((p) => p.side === 1)
      const minus = parts.find((p) => p.side === -1)
      delta = (plus?.mass ?? 0) - (minus?.mass ?? 0)
    }
    // For odd totals the raw masses can agree with a one-centigram
    // difference on the display. Do not call that an exact display match.
    if (gap === 0 || (gap === 1 && Math.abs(delta) < 0.0001 && lost === 0)) {
      if (!best || gap < best.gap || (gap === best.gap && (lost < best.lost ||
          (lost === best.lost && Math.abs(k - constant) < Math.abs(best.constant - constant))))) {
        best = { constant: k, gap, lost }
      }
    }
    return delta
  }
  check(constant)
  const intervals =
    source.id === 'watermelon' || source.id === 'apple' || source.id === 'avocado' ? 1 : 14
  let left = lo
  let prev = -Infinity
  for (let i = 1; i <= intervals; i++) {
    const right = lo + (hi - lo) * i / intervals
    const next = i === intervals ? Infinity : check(right)
    if (Math.sign(prev) !== Math.sign(next)) {
      let a = left, b = right
      for (let j = 0; j < 28; j++) {
        const mid = (a + b) / 2
        const delta = check(mid)
        if (Math.abs(delta) < 0.00005) break
        if (Math.sign(delta) === Math.sign(prev)) a = mid
        else b = mid
      }
    }
    prev = next
    left = right
  }
  return best
}
