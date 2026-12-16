import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Tool } from './tools'

const halfHeight = 0.095
const halfLength = 1.05
const home = new T.Quaternion()
const up = new T.Vector3(0, 1, 0)

export function supportModel() {
  const bar = new T.Group()
  const gold = new T.MeshStandardMaterial({ color: 0xffa900 })
  const blue = new T.MeshStandardMaterial({ color: 0x0061be })
  const rail = new T.Mesh(
    new RoundedBoxGeometry(0.12, 2 * halfHeight, 2 * halfLength, 3, 0.035),
    gold,
  )
  rail.castShadow = rail.receiveShadow = true
  bar.add(rail)
  for (const sign of [-1, 1]) {
    const end = new T.Mesh(new RoundedBoxGeometry(0.124, 0.194, 0.17, 3, 0.034), blue)
    end.position.z = sign * (halfLength - 0.084)
    bar.add(end)
  }
  bar.visible = false
  return bar
}

// Run both tools on the same fixed timestep as the food. Kinematic motion
// transfers velocity through Rapier contacts without teleporting the fruit.
export function observation(world: R.World, board: T.Group, support: T.Group) {
  const plate = () => R.ColliderDesc.cuboid(2.51, 0.15, 1.5).setTranslation(0, -0.15, 0).setFriction(0.85)
  const floor = world.createCollider(plate())
  let platform: R.RigidBody | undefined
  let rail: R.RigidBody | undefined
  let target: Tool | null = null
  let lift = 0
  let offset = 0
  let yaw = 0
  const rotation = new T.Quaternion()
  const destination = new T.Quaternion()
  const axis = new T.Vector3()
  const dt = world.timestep
  board.quaternion.identity()
  support.visible = false

  function set(next: Tool | null) {
    target = next
    destination.identity()
    if (next?.kind === 'balance' && !rail) {
      offset = next.value / 100
      yaw = T.MathUtils.degToRad(next.angle)
      rail = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(offset * Math.cos(yaw), -halfHeight, -offset * Math.sin(yaw))
        .setRotation(new T.Quaternion().setFromAxisAngle(up, yaw)))
      world.createCollider(R.ColliderDesc.cuboid(0.06, halfHeight, halfLength).setFriction(0.86), rail)
    }
    if (next?.kind === 'tilt') {
      if (!platform) {
        // Keep the original static collider and contact order until the first tilt.
        world.removeCollider(floor, true)
        platform = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased())
        world.createCollider(plate(), platform)
      }
      const angle = T.MathUtils.degToRad(next.angle)
      axis.set(Math.sin(angle), 0, Math.cos(angle))
      destination.setFromAxisAngle(axis, -T.MathUtils.degToRad(next.value))
    }
  }
  function step() {
    if (platform && !rotation.equals(destination)) {
      const speed = dt * 0.58
      if (rotation.angleTo(destination) <= speed) rotation.copy(destination)
      else rotation.rotateTowards(destination, speed)
      platform.setNextKinematicRotation(rotation)
      board.quaternion.copy(rotation)
    }
    if (!rail) return
    const pivot = target?.kind === 'balance' ? target : null
    if (pivot) {
      offset += T.MathUtils.clamp(pivot.value / 100 - offset, -dt, dt)
      yaw += T.MathUtils.clamp(T.MathUtils.degToRad(pivot.angle) - yaw, -dt * 1.8, dt * 1.8)
    }
    lift = T.MathUtils.clamp(lift + (pivot ? dt : -dt) * 0.68, 0, 2 * halfHeight)
    support.visible = lift > 0
    if (!lift) {
      world.removeRigidBody(rail)
      rail = undefined
      return
    }
    support.position.set(offset * Math.cos(yaw), lift - halfHeight, -offset * Math.sin(yaw))
    support.quaternion.setFromAxisAngle(up, yaw)
    rail.setNextKinematicTranslation(support.position)
    rail.setNextKinematicRotation(support.quaternion)
  }
  return {
    set,
    step,
    get active() {
      return !!target
    },
    get blocked() {
      return !!target || !!rail || !rotation.equals(home)
    },
    get moving() {
      if (!rotation.equals(destination)) return true
      if (target?.kind !== 'balance') return !!rail
      return lift < 2 * halfHeight || offset !== target.value / 100 || yaw !== T.MathUtils.degToRad(target.angle)
    },
  }
}
