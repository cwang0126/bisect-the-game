import { Vector3 as V } from 'three'
import type { Solid } from '../../geometry/solid'
import { buildLatheSolid, seededRandom, type LatheBand, type LatheSlice } from '../../geometry/mesh'
import item from './item.json'
import density from './density.json'

export { item }

export function donutParameters(seed: number) {
  const { next, range } = seededRandom(seed, 'donut')
  const majorRadius = range(item.majorRadius)
  const minorRadius = range(item.minorRadius)
  // Eccentric jam filling pocket tucked along a random arc of the torus.
  const jamAngle = next() * Math.PI * 2
  const glazeStyle = next()
  const doughRho = density.dough.density * (0.93 + next() * 0.14)
  return {
    id: 'donut' as const,
    version: item.version,
    seed,
    majorRadius,
    minorRadius,
    jamAngle,
    glazeStyle,
    doughRho,
  }
}
export type Donut = ReturnType<typeof donutParameters>

export function donut(params: Donut): Solid {
  const { majorRadius, minorRadius, jamAngle, doughRho } = params
  const majorSteps = 26
  const minorSteps = 16
  const solid: Solid = {
    vertices: [],
    cells: [],
    density: {
      [density.dough.material]: doughRho,
      [density.frosting.material]: density.frosting.density,
      [density.jam.material]: density.jam.density,
    },
  }

  const slices: LatheSlice[] = []
  for (let s = 0; s < majorSteps; s++) {
    const theta = (2 * Math.PI * s) / majorSteps
    const radial = new V(Math.cos(theta), 0, Math.sin(theta))
    const center = radial.clone().multiplyScalar(majorRadius)
    const dripEdge = 0.08 + 0.14 * Math.sin(theta * 7 + 0.6) + 0.08 * Math.cos(theta * 11 - 0.3)
    const inner: V[] = []
    const outer: V[] = []
    for (let i = 0; i < minorSteps; i++) {
      const phi = (2 * Math.PI * i) / minorSteps
      const sinP = Math.sin(phi)
      const cosP = Math.cos(phi)
      // Thick raised 3D icing glaze lip over the upper dome of the plump pillowy donut!
      const glazeLift = sinP > dripEdge ? 1 + 0.065 * Math.min(1, (sinP - dripEdge) * 4.5) : 1
      // Gently flattened underside so it sits like a freshly baked pillowy donut.
      const flatBot = sinP < 0 ? 0.88 : 0.94
      const rx = minorRadius * cosP * glazeLift
      const ry = minorRadius * flatBot * sinP * glazeLift
      const inScale = 0.56
      inner.push(center.clone().addScaledVector(radial, rx * inScale).add(new V(0, ry * inScale, 0)))
      outer.push(center.clone().addScaledVector(radial, rx).add(new V(0, ry, 0)))
    }
    slices.push({ center, inner, outer })
  }

  const bands: LatheBand[] = []
  for (let s = 0; s < majorSteps; s++) {
    const theta = ((s + 0.5) * 2 * Math.PI) / majorSteps
    const hasJam = Math.cos(theta - jamAngle) > 0.28
    bands.push({
      wallMaterial: density.dough.material,
      wallMaterialAt: (sector) => {
        const phi = ((sector + 0.5) * 2 * Math.PI) / minorSteps
        return Math.sin(phi) > 0.12 ? density.frosting.material : density.dough.material
      },
      coreMaterial: hasJam ? density.jam.material : density.dough.material,
      segment: Math.floor(s / 4),
    })
  }
  buildLatheSolid(solid, slices, bands, true)
  return solid
}
