import { test, expect } from 'vitest'
import { Plane, Quaternion, Vector3 as V } from 'three'
import R from '@dimforge/rapier3d-compat'
import { avocado, avocadoParameters, avocadoPitAxes, avocadoStem, item, type Avocado } from '.'
import { prepare, type Part, type Solid } from '../../geometry/solid'
import { score, thresholds } from '../../model'
import density from './density.json'

const challenging = 3846089650

function closed(part: Part) {
  const edges = new Map<number, number>()
  const n = part.vertices.length / 3
  for (const indices of [part.exterior, part.caps]) {
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        const a = indices[i + j],
          b = indices[i + ((j + 1) % 3)]
        const key = Math.min(a, b) * n + Math.max(a, b)
        edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1))
      }
    }
  }
  expect([...edges.values()].every((x) => x === 0)).toBe(true)
}

function surfaceVolume(part: Part) {
  let sum = 0
  for (const faces of [part.exterior, part.caps]) {
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => new V().fromArray(part.vertices, 3 * faces[i + j]))
      sum += a.dot(b.cross(c))
    }
  }
  return sum / 6
}

function materialVolumes(solid: Solid) {
  const volumes = new Map<number, number>()
  for (const cell of solid.cells) {
    const [a, b, c, d] = cell.indices.map((i) => solid.vertices[i])
    const vol = Math.abs(b.clone().sub(a).dot(c.clone().sub(a).cross(d.clone().sub(a)))) / 6
    volumes.set(cell.material, (volumes.get(cell.material) ?? 0) + vol)
  }
  return volumes
}

test('seeded avocados have bounded multi-material masses without double counting and stable snapshots', () => {
  expect(() => avocadoParameters(-1)).toThrow()
  expect(() => avocadoParameters(2 ** 32)).toThrow()
  // Every extreme theoretical parameter corner keeps the pit strictly inside the flesh.
  for (const length of item.length)
    for (const radius of item.radius)
      for (const neck of item.neck)
        for (const bend of item.bend)
          for (const pitScale of item.pitScale)
            for (const ox of density.pit.offsetX)
              for (const pitAngle of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2])
                for (const dr of [-1, 1]) {
                  const corner: Avocado = {
                    id: 'avocado',
                    version: item.version,
                    seed: 0,
                    length,
                    radius,
                    neck,
                    bend,
                    oval: dr < 0 ? item.oval[0] : item.oval[1],
                    phase: 0,
                    pitScale,
                    pitOffset: [
                      (density.pit.baseX + ox) * length,
                      density.pit.radial[1] * radius * Math.sin(pitAngle),
                      density.pit.radial[1] * radius * Math.cos(pitAngle),
                    ],
                    rho: density.flesh.density + dr * density.flesh.variation,
                  }
                  const solid = avocado(corner)
                  const vols = materialVolumes(solid)
                  const mass =
                    (vols.get(density.skin.material) ?? 0) * density.skin.density +
                    (vols.get(density.flesh.material) ?? 0) * corner.rho +
                    (vols.get(density.pit.material) ?? 0) * density.pit.density
                  expect(mass).toBeGreaterThan(item.massRangeG[0])
                  expect(mass).toBeLessThan(item.massRangeG[1])
                }

  for (const seed of [0, item.levelSeed, challenging, 0xffffffff]) {
    const params = avocadoParameters(seed)
    const solid = avocado(params)
    const { whole, cut } = prepare(solid)
    expect(whole.mass).toBeGreaterThan(item.massRangeG[0])
    expect(whole.mass).toBeLessThan(item.massRangeG[1])
    expect(whole.principal.every((x) => x > 0)).toBe(true)
    expect(whole.hulls).toHaveLength(3)
    closed(whole)

    // Independent material volumes sum exactly to the closed outer volume (no double counting).
    const volumes = materialVolumes(solid)
    const vSkin = volumes.get(density.skin.material) ?? 0
    const vFlesh = volumes.get(density.flesh.material) ?? 0
    const vPit = volumes.get(density.pit.material) ?? 0
    expect(vSkin).toBeGreaterThan(0)
    expect(vFlesh).toBeGreaterThan(0)
    expect(vPit).toBeGreaterThan(0)
    expect(vSkin + vFlesh + vPit).toBeCloseTo(surfaceVolume(whole), 8)
    expect(vSkin * density.skin.density + vFlesh * params.rho + vPit * density.pit.density).toBeCloseTo(
      whole.mass,
      6,
    )

    const plane = new Plane(new V(1, 0, 0), 0)
    const parts = cut(plane)
    const replica = prepare(avocado(JSON.parse(JSON.stringify(params))))
    expect(whole.cg).toBe(replica.whole.cg)
    expect(parts.map((p) => p.cg)).toEqual(replica.cut(plane).map((p) => p.cg))
    if (seed === 42) expect(whole.cg).toBe(26509)
    if (seed === challenging) expect(whole.cg).toBe(29544)
  }
})

test('eccentric dense pit shifts center of mass and changes physical resting tip angle', async () => {
  const base = avocadoParameters(item.levelSeed)
  const deep: Avocado = {
    ...base,
    pitOffset: [(density.pit.baseX + density.pit.offsetX[0]) * base.length, -0.04, 0.02],
  }
  const forward: Avocado = {
    ...base,
    pitOffset: [(density.pit.baseX + density.pit.offsetX[1]) * base.length, 0.04, -0.02],
  }
  const deepWhole = prepare(avocado(deep)).whole
  const fwdWhole = prepare(avocado(forward)).whole
  // Identical outer shell and pit scale preserve total mass closely while shifting COM in 3D.
  expect(Math.abs(deepWhole.mass - fwdWhole.mass)).toBeLessThan(1)
  expect(fwdWhole.center[0] - deepWhole.center[0]).toBeGreaterThan(0.022)
  expect(fwdWhole.center[1] - deepWhole.center[1]).toBeGreaterThan(0.01)
  expect(deepWhole.center[2] - fwdWhole.center[2]).toBeGreaterThan(0.005)

  // Verify the COM shift produces a clear resting pitch difference on the cutting board in Rapier.
  await R.init()
  function restingPitchDeg(whole: Part, dropY: number) {
    const world = new R.World({ x: 0, y: -98.1, z: 0 })
    world.timestep = 1 / 120
    world.createCollider(
      R.ColliderDesc.cuboid(2.51, 0.15, 1.5).setTranslation(0, -0.15, 0).setFriction(0.85),
    )
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(0, dropY, 0)
        .setLinearDamping(3.2)
        .setAngularDamping(2.6)
        .setCcdEnabled(true),
    )
    whole.hulls.forEach((pts, i) => {
      const c = R.ColliderDesc.convexHull(pts)!
        .setFriction(item.friction)
        .setRestitution(item.restitution)
      if (i === 0)
        c.setMassProperties(
          whole.mass / 1000,
          new V().fromArray(whole.center),
          new V().fromArray(whole.principal).multiplyScalar(0.001),
          new Quaternion().fromArray(whole.frame),
        )
      else c.setDensity(0)
      world.createCollider(c, body)
    })
    let stable = 0
    for (let step = 0; step < 600; step++) {
      world.step()
      const speed = new V().copy(body.linvel()).length()
      const spin = new V().copy(body.angvel()).length()
      stable = speed < 0.11 && spin < 0.12 ? stable + 1 / 120 : 0
      if (stable >= 0.2) break
    }
    const xAxis = new V(1, 0, 0).applyQuaternion(new Quaternion().copy(body.rotation()))
    world.free()
    return Math.asin(Math.max(-1, Math.min(1, xAxis.y))) * (180 / Math.PI)
  }
  const deepPitch = restingPitchDeg(deepWhole, base.radius + 0.08)
  const fwdPitch = restingPitchDeg(fwdWhole, base.radius + 0.08)
  // Deep-base pit lifts/levels the stem neck while forward pit tips the neck downward onto the board.
  expect(deepPitch).toBeGreaterThan(-2)
  expect(fwdPitch).toBeLessThan(-14)
  expect(deepPitch - fwdPitch).toBeGreaterThan(15)
})

test('pit-avoiding, pit-grazing, oblique and pit-bisecting cuts stay closed and tag materials accurately', () => {
  const level = avocadoParameters(item.levelSeed)
  const { whole, cut } = prepare(avocado(level))
  const axes = avocadoPitAxes(level)
  const allLayers = new Set([density.skin.material, density.flesh.material, density.pit.material])
  const noPit = new Set([density.skin.material, density.flesh.material])

  // 1. Pit-bisecting cuts (crosswise through pit center + lengthwise along Y=0 and Z=0).
  for (const plane of [
    new Plane(new V(1, 0, 0), -level.pitOffset[0]),
    new Plane(new V(0, 1, 0), -level.pitOffset[1]),
    new Plane(new V(0, 0, 1), -level.pitOffset[2]),
  ]) {
    const pieces = cut(plane)
    expect(pieces).toHaveLength(2)
    expect(pieces.reduce((s, p) => s + p.cg, 0)).toBe(whole.cg)
    for (const p of pieces) {
      closed(p)
      expect(new Set(p.materials)).toEqual(allLayers)
    }
  }

  // 2. Pit-avoiding cut through the narrow neck (no pit material on cut faces).
  const avoidX = level.pitOffset[0] + axes.x + 0.06
  const avoid = cut(new Plane(new V(1, 0, 0), -avoidX))
  expect(avoid).toHaveLength(2)
  expect(avoid.reduce((s, p) => s + p.cg, 0)).toBe(whole.cg)
  for (const p of avoid) {
    closed(p)
    expect(new Set(p.materials)).toEqual(noPit)
  }

  // 3. Pit-grazing cut clipping just the edge of the pit (+X edge minus 0.015 dm).
  const grazeX = level.pitOffset[0] + axes.x - 0.015
  const graze = cut(new Plane(new V(1, 0, 0), -grazeX))
  expect(graze).toHaveLength(2)
  expect(graze.reduce((s, p) => s + p.cg, 0)).toBe(whole.cg)
  for (const p of graze) {
    closed(p)
    expect(new Set(p.materials)).toEqual(allLayers)
  }

  // 4. Oblique cut across the pear & pit.
  const oblique = cut(
    new Plane().setFromNormalAndCoplanarPoint(
      new V(0.74, 0.48, 0.47).normalize(),
      new V().fromArray(level.pitOffset),
    ),
  )
  expect(oblique).toHaveLength(2)
  expect(oblique.reduce((s, p) => s + p.cg, 0)).toBe(whole.cg)
  for (const p of oblique) {
    closed(p)
    expect(new Set(p.materials)).toEqual(allLayers)
  }

  // Stem socket vertex belongs uniquely to one piece for a crosswise cut.
  const stem = avocadoStem(level)
  const withStem = avoid.filter((part) => {
    const point = new V()
    for (let i = 0; i < part.vertices.length; i += 3)
      if (point.fromArray(part.vertices, i).distanceToSquared(stem) < 1e-14) return true
    return false
  })
  expect(withStem).toHaveLength(1)

  // Miss beyond bounds and sub-centigram tip shaving return empty.
  expect(cut(new Plane(new V(1, 0, 0), -level.length))).toEqual([])
  expect(cut(new Plane(new V(1, 0, 0), -level.length * 0.499))).toEqual([])
})

test('twenty avocados and fifty planes each conserve mass, center and inertia trace', () => {
  for (let i = 0; i < 20; i++) {
    const seed = i === 0 ? 42 : i === 1 ? challenging : Math.imul(i, 2654435761) >>> 0
    const params = avocadoParameters(seed)
    const { whole, cut } = prepare(avocado(params))
    const center = new V().fromArray(whole.center)
    const trace = whole.principal.reduce((a, b) => a + b, 0)
    for (let j = 0; j < 50; j++) {
      const x = (-0.34 + 0.68 * ((j + 0.5) / 50)) * params.length
      const anchor = new V(x, 0, 0)
      const normal = new V(Math.sin(j * 2.4), Math.cos(j * 2.4), Math.sin(j * 0.47)).normalize()
      const pieces = cut(new Plane().setFromNormalAndCoplanarPoint(normal, anchor))
      expect(pieces.length).toBeGreaterThanOrEqual(2)
      expect(pieces.reduce((s, p) => s + p.cg, 0)).toBe(whole.cg)
      expect(pieces.reduce((s, p) => s + p.mass, 0)).toBeCloseTo(whole.mass, 7)
      const moment = new V()
      let sum = 0
      for (const p of pieces) {
        const c = new V().fromArray(p.center)
        moment.addScaledVector(c, p.mass)
        sum += p.principal.reduce((a, b) => a + b, 0) + 2 * p.mass * c.distanceToSquared(center)
        if (j % 10 === 0) closed(p)
      }
      expect(moment.divideScalar(whole.mass).distanceTo(center)).toBeLessThan(1e-8)
      expect(sum).toBeCloseTo(trace, 7)
    }
  }
}, 60000)

test('avocado scores, star thresholds and scrap deduction scale with 1.8 multiplier', () => {
  expect(thresholds(item.difficulty)).toEqual([63, 144, 162])
  expect(score(14772, 14772, 29544, item.difficulty)).toMatchObject({
    points: 180,
    stars: 3,
    grade: 'PERFECT',
  })
  expect(score(13255, 13254, 26509, item.difficulty)).toMatchObject({
    points: 179.91,
    stars: 3,
    grade: 'SSS',
  })
  expect(score(10000, 10000, 25000, item.difficulty, 3)).toMatchObject({
    points: 172.8,
    stars: 3,
    grade: 'SSS',
    deduction: 7.2,
  })
})
