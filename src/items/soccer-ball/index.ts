import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { buildSphericalShellSolid, seededRandom } from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

export function soccerBallParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'soccer-ball')
  const radius = range(item.radius)
  const wall = range(item.wall)
  const valveBoost = range(item.valveBoost)
  // Place the heavier inflation valve + bladder patch at a seeded off-center direction.
  const theta = 0.45 + next() * (Math.PI - 0.9)
  const phi = next() * Math.PI * 2
  const valveDir = [
    Math.sin(theta) * Math.cos(phi),
    Math.cos(theta),
    Math.sin(theta) * Math.sin(phi),
  ] as [number, number, number]
  const phase = next() * Math.PI * 2
  const shellRho = density.shell.density * (0.94 + next() * 0.12)
  return {
    id: 'soccer-ball' as const,
    version: item.version,
    seed,
    radius,
    wall,
    valveBoost,
    valveDir,
    phase,
    shellRho,
  }
}
export type SoccerBall = ReturnType<typeof soccerBallParameters>

export function soccerBall(params: SoccerBall): Solid {
  const { radius, wall, valveBoost, valveDir, shellRho } = params
  const vDir = new V().fromArray(valveDir).normalize()
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.shell.material]: shellRho,
      [density.valve.material]: density.valve.density,
    },
  }
  buildSphericalShellSolid(
    solid,
    20,
    34,
    (_lat, _lon, theta, phi) =>
      new V(
        radius * Math.sin(theta) * Math.cos(phi),
        radius * Math.cos(theta),
        radius * Math.sin(theta) * Math.sin(phi),
      ),
    (_lat, _lon, _theta, _phi, outer) => {
      const dir = outer.clone().normalize()
      const align = Math.max(0, dir.dot(vDir))
      const patch = Math.max(0, (align - 0.62) / 0.38)
      const thick = wall + valveBoost * patch * patch
      return dir.multiplyScalar(radius - thick)
    },
    (mid) => {
      const dir = mid.clone().normalize()
      return dir.dot(vDir) > 0.76 ? density.valve.material : density.shell.material
    },
    (mid) => (mid.y >= 0 ? 0 : 1),
  )
  return solid
}
