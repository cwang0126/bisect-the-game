import * as T from 'three'
import { prepare, type Part } from '../geometry/solid'
import { generate, type Specimen } from '../geometry/specimen'
import { appleParameters } from '../items/apple'
import { avocadoParameters } from '../items/avocado'
import { bananaParameters } from '../items/banana'
import { carrotParameters } from '../items/carrot'
import { section, watermelon, type Watermelon } from '../items/watermelon'
import type { TeamSubmission } from '../match'
import type { Kind } from '../scenario'
import type { ReviewData } from './data'

function partCapGeometry(part: Part) {
  const lid = new T.BufferGeometry()
  const positions = new Float32Array(part.caps.length * 3)
  const tissue = new Float32Array(part.caps.length)
  for (let i = 0; i < part.caps.length; i++) {
    const id = part.caps[i]
    positions.set(part.vertices.subarray(id * 3, id * 3 + 3), i * 3)
    tissue[i] = part.materials[Math.floor(i / 3)]
  }
  lid.setAttribute('position', new T.BufferAttribute(positions, 3))
  lid.setAttribute('tissue', new T.BufferAttribute(tissue, 1))
  lid.computeVertexNormals()
  return lid
}

function melonCapGeometry(fruit: Watermelon, plane: T.Plane) {
  const { axis, k } = section(plane, fruit.radii)
  const clamped = Math.max(-0.999999, Math.min(0.999999, k))
  const angle = Math.acos(clamped)
  const rotate = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis)
  const lid = new T.CircleGeometry(Math.sin(angle), 96)
  lid
    .rotateX(Math.PI / 2)
    .translate(0, clamped, 0)
    .applyQuaternion(rotate)
    .scale(fruit.radii.x, fruit.radii.y, fruit.radii.z)
  lid.computeVertexNormals()
  const normal = new T.Vector3().fromBufferAttribute(lid.attributes.normal, 0)
  if (normal.dot(plane.normal) < 0) {
    const arr = lid.attributes.normal.array as Float32Array
    for (let i = 0; i < arr.length; i++) arr[i] = -arr[i]
    lid.attributes.normal.needsUpdate = true
  }
  return lid
}

// Reuses the round's frozen fruit geometry across team switches in post-round review.
export function createRoundReviewBuilder(kind: Kind, seed: number) {
  const fruit = kind === 'watermelon' ? watermelon(seed) : null
  const spec: Specimen | null =
    kind === 'apple'
      ? appleParameters(seed)
      : kind === 'carrot'
        ? carrotParameters(seed)
        : kind === 'avocado'
          ? avocadoParameters(seed)
          : kind === 'banana'
            ? bananaParameters(seed)
            : null
  const solid = spec ? generate(spec) : null
  const prepared = solid ? prepare(solid) : null
  const center = prepared
    ? new T.Vector3().fromArray(prepared.whole.center)
    : fruit!.whole.center.clone()
  const cache = new Map<string, ReviewData>()
  const ownedGeometries: T.BufferGeometry[] = []

  return {
    build(submission: TeamSubmission): ReviewData | null {
      if (submission.status !== 'sliced' || !submission.plane || !submission.pose) return null
      const cached = cache.get(submission.attemptId)
      if (cached) return cached
      const [nx, ny, nz, constant] = submission.plane
      const plane = new T.Plane(new T.Vector3(nx, ny, nz).normalize(), constant)
      const fruitRot = new T.Quaternion().fromArray(submission.pose.rotation).normalize()
      const rotation = submission.cameraRotation
        ? new T.Quaternion().fromArray(submission.cameraRotation).normalize().invert().multiply(fruitRot)
        : fruitRot
      let faces: T.BufferGeometry[] = []
      if (fruit) {
        faces = [melonCapGeometry(fruit, plane)]
      } else if (prepared) {
        const parts = prepared.cut(plane)
        faces = parts.filter((p) => p.caps.length > 0).map(partCapGeometry)
      }
      ownedGeometries.push(...faces)
      const data: ReviewData = {
        plane,
        rotation,
        center: center.clone(),
        weights: [...submission.weights],
        faces,
        spec,
        solid,
        fruit,
      }
      cache.set(submission.attemptId, data)
      return data
    },
    dispose() {
      for (const geo of ownedGeometries) geo.dispose()
      ownedGeometries.length = 0
      cache.clear()
    },
  }
}
