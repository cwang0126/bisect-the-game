import { beforeAll, expect, test } from 'vitest'
import { Group, Quaternion, Vector3 } from 'three'
import R from '@dimforge/rapier3d-compat'
import { observation } from './observation'
import { nextToolCount, type Tool } from './tools'

const balance: Tool = { kind: 'balance', value: 0, angle: 0 }
const tilt: Tool = { kind: 'tilt', value: 12, angle: 0 }

beforeAll(async () => { await R.init() })

test('budgets count deployments only and allow adjustment at the limit', () => {
  expect(nextToolCount(0, 0, null, balance)).toBeNull()
  expect(nextToolCount(0, 1, null, null)).toBe(0)
  expect(nextToolCount(0, 1, null, balance)).toBe(1)
  expect(nextToolCount(1, 1, balance, { ...balance, value: 37 })).toBe(1)
  expect(nextToolCount(1, 1, balance, null)).toBe(1)
  expect(nextToolCount(1, 1, null, tilt)).toBeNull()
  expect(nextToolCount(1, Infinity, null, tilt)).toBe(2)
})

function fixture() {
  const world = new R.World({ x: 0, y: -98.1, z: 0 })
  world.timestep = 1 / 120
  const board = new Group()
  const bar = new Group()
  const tools = observation(world, board, bar)
  const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 0.21, 0))
  function advance(n: number) {
    for (let i = 0; i < n; i++) {
      if (tools.moving) tools.step()
      world.step()
    }
  }
  return { world, board, bar, tools, body, advance }
}

test('a centered support tips identical shapes towards their heavier end', () => {
  for (const sign of [-1, 1]) {
    const { world, bar, tools, body, advance } = fixture()
    try {
      const center = new Vector3(sign * 0.28, 0, 0)
      world.createCollider(R.ColliderDesc.cuboid(0.8, 0.2, 0.2)
        .setMassProperties(1, center, new Vector3(0.03, 0.2, 0.2), new Quaternion()), body)
      advance(20)
      tools.set(balance)
      advance(100)
      expect(tools.blocked).toBe(true)
      expect(bar.visible).toBe(true)
      expect(body.rotation().z * sign).toBeLessThan(-0.05)
      tools.set({ ...balance, angle: 45, value: 30 })
      advance(80)
      expect(bar.position.x).toBeCloseTo(0.3 / Math.sqrt(2))
      expect(bar.position.z).toBeCloseTo(-bar.position.x)
      tools.set(null)
      expect(tools.blocked).toBe(true)
      advance(45)
      expect(tools.blocked).toBe(false)
      expect(bar.visible).toBe(false)
      expect(world.colliders.len()).toBe(2)
    } finally {
      world.free()
    }
  }
})

test('the actual board tilts gradually, rolls a ball downhill and retracts fully', () => {
  const { world, board, tools, body, advance } = fixture()
  try {
    world.createCollider(R.ColliderDesc.ball(0.2), body)
    advance(20)
    tools.set(tilt)
    advance(1)
    expect(board.rotation.z).toBeLessThan(0)
    expect(board.rotation.z).toBeGreaterThan(-0.01)
    advance(50)
    expect(board.rotation.z).toBeCloseTo(-Math.PI / 15)
    expect(body.translation().x).toBeGreaterThan(0.12)
    tools.set(null)
    expect(tools.blocked).toBe(true)
    advance(60)
    expect(tools.blocked).toBe(false)
    expect(board.quaternion.equals(new Quaternion())).toBe(true)
  } finally {
    world.free()
  }
})
