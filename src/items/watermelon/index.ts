import { centigrams, allocateMass } from '../../mass'
import { Plane, Vector3 as V } from 'three'
import { principalAxes } from '../../geometry/inertia'
import { score, type Chapter } from '../../model'
import item from './item.json'
import density from './density.json'

export { item }

// Transform the local cutting plane into unit sphere coordinates.
export function section(plane: Plane, size: V, offset = new V()) {
  const axis = plane.normal.clone().multiply(size)
  const k = -plane.distanceToPoint(offset) / axis.length()
  return { axis: axis.normalize(), k }
}

// Integrate disks in the unit sphere using depth u = 1 - z from the pole.
// Factoring out the cap height keeps even very shallow cuts well conditioned.
export function region(plane: Plane, size: V, origin: V, rho: number) {
  const { axis, k } = section(plane, size, origin)
  const h = Math.max(0, Math.min(2, 1 - k))
  const norm = 1 - h / 3
  const mass = rho * size.x * size.y * size.z * Math.PI * h ** 2 * norm
  const depth = (h * (2 / 3 - h / 4)) / norm
  const depth2 = (h ** 2 * (1 / 2 - h / 5)) / norm
  const radial = (2 * depth - depth2) / 4
  const axial = depth2 - depth ** 2
  const scaledAxis = axis.multiply(size)
  const center = scaledAxis
    .clone()
    .multiplyScalar(1 - depth)
    .add(origin)
  const second = Array.from({ length: 9 }, (_, i) => {
    const a = Math.floor(i / 3),
      b = i % 3
    return (
      mass *
      ((a === b ? radial * size.getComponent(a) ** 2 : 0) +
        (axial - radial) * scaledAxis.getComponent(a) * scaledAxis.getComponent(b))
    )
  })
  return { mass, center, second }
}

export function watermelon(seed: number) {
  if (seed !== seed >>> 0) throw new RangeError('Invalid watermelon seed')
  const level = seed === item.levelSeed
  let state = seed
  function vary(range: number) {
    if (level) return 0
    // Mulberry32. Nearby seeds should also yield visibly different fruit.
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return range * (((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1)
  }
  const { rind, flesh } = density
  const radii = new V().fromArray(item.radii.map((r, i) => r + vary(item.radiiVariation[i])))
  const scale = flesh.scale + vary(flesh.scaleVariation)
  const inner = radii.clone().multiplyScalar(scale)
  const core = level
    ? new V().fromArray(flesh.offset)
    : new V().fromArray(flesh.maxRelativeOffset.map(vary)).multiply(radii)
  const skinDensity = rind.density + vary(rind.variation)
  const fleshDensity = flesh.density + vary(flesh.variation)
  const pattern = vary(0.5)
  if (
    !(core.clone().divide(radii).length() + scale < 1 && fleshDensity > skinDensity && skinDensity > 0)
  )
    throw new Error('Invalid watermelon layers')

  function measure(plane: Plane) {
    // Add only the density difference to avoid counting the core twice.
    const skin = region(plane, radii, new V(), skinDensity)
    const pulp = region(plane, inner, core, fleshDensity - skinDensity)
    const mass = skin.mass + pulp.mass
    const center = skin.center
      .clone()
      .multiplyScalar(skin.mass)
      .addScaledVector(pulp.center, pulp.mass)
      .divideScalar(mass || 1)
    // Parallel axis theorem for the combined central second moment.
    const delta = skin.center.clone().sub(pulp.center)
    const second = skin.second.map(
      (s, i) =>
        s +
        pulp.second[i] +
        ((skin.mass * pulp.mass) / (mass || 1)) *
          delta.getComponent(Math.floor(i / 3)) *
          delta.getComponent(i % 3),
    )
    const trace = second[0] + second[4] + second[8]
    const inertia = second.map((v, i) => (i % 4 === 0 ? trace : 0) - v)
    return { mass, center, ...principalAxes(inertia) }
  }
  const whole = measure(new Plane(new V(1, 0, 0), 2 * radii.x))
  const total = centigrams(whole.mass)
  if (!(whole.mass >= item.massRangeG[0] && whole.mass <= item.massRangeG[1]))
    throw new Error('Watermelon outside mass range')

  function split(plane: Plane, chapter: Chapter = 1) {
    const plus = measure(plane),
      minus = measure(plane.clone().negate())
    const [a, b] = allocateMass(total, [plus.mass, minus.mass])
    if (!(a >= 1 && b >= 1)) return null
    return { plus, minus, result: score(a, b, total, item.difficulty, 2, chapter) }
  }
  const snapshot = {
    id: item.id,
    version: item.version,
    seed,
    unit: item.unit,
    total,
    massUnit: 'cg',
    radii: radii.toArray(),
    inner: inner.toArray(),
    core: core.toArray(),
    skinDensity,
    fleshDensity,
    pattern,
  }
  return { radii, inner, core, pattern, whole, total, measure, split, snapshot }
}
export type Watermelon = ReturnType<typeof watermelon>
