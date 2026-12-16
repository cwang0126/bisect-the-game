import { centigrams, allocateMass } from '../mass'
import { Plane, Vector3 as V } from 'three'
import { principalAxes } from './inertia'

// Indexed conforming tetrahedra. World length = dm, mass = grams.
export type Cell = { indices: number[]; material: number; segment: number }
export type Solid = {
  vertices: V[]
  cells: Cell[]
  // One density for the whole object, or one per material ID (g/dm³).
  density: number | Readonly<Record<number, number>>
}
export type Part = {
  side: number
  mass: number
  cg: number
  center: number[]
  principal: number[]
  frame: number[]
  vertices: Float32Array
  exterior: Uint32Array
  caps: Uint32Array
  materials: Uint8Array
  hulls: Float32Array[]
}

type Face = { ids: number[]; cap: boolean; owner: number }
type Chunk = { faces: Face[]; cell: Cell }
const axes = ['x', 'y', 'z'] as const
const key = (ids: number[]) =>
  ids
    .slice()
    .sort((a, b) => a - b)
    .join(',')

// Sum signed tetrahedral integrals around a point inside each clipped cell.
// Raw second moments are additive even when adjacent cells differ in density.
class Moments {
  mass = 0
  first = new V()
  second = new Float64Array(9)
  add(a: V, b: V, c: V, d: V, rho: number) {
    const m =
      (new V()
        .subVectors(b, a)
        .dot(new V().crossVectors(new V().subVectors(c, a), new V().subVectors(d, a))) *
        rho) /
      6
    const sum = new V().addVectors(a, b).add(c).add(d)
    this.mass += m
    this.first.addScaledVector(sum, m / 4)
    for (let i = 0; i < 3; i++)
      for (let j = i; j < 3; j++) {
        const x = axes[i],
          y = axes[j]
        this.second[3 * i + j] +=
          (m * (sum[x] * sum[y] + a[x] * a[y] + b[x] * b[y] + c[x] * c[y] + d[x] * d[y])) / 20
      }
  }
  properties() {
    const mass = this.mass
    if (!(mass > 0 && Number.isFinite(mass))) throw new Error('Invalid integrated mass')
    const center = this.first.clone().divideScalar(mass).toArray()
    const s = this.second
    for (let i = 0; i < 3; i++)
      for (let j = i; j < 3; j++) {
        s[3 * i + j] -= mass * center[i] * center[j]
        s[3 * j + i] = s[3 * i + j]
      }
    // Inertia about the center of mass = trace(S) I - S.
    const trace = s[0] + s[4] + s[8]
    const tensor = Array.from(s, (x, i) => (i % 4 === 0 ? trace : 0) - x)
    return { mass, center, ...principalAxes(tensor) }
  }
}

export function orientedFaces(points: V[], [a, b, c, d]: number[]) {
  const ab = points[b].clone().sub(points[a])
  const ac = points[c].clone().sub(points[a])
  const ad = points[d].clone().sub(points[a])
  const volume6 = ab.dot(ac.cross(ad))
  if (!Number.isFinite(volume6) || !volume6) throw new Error('Degenerate tetrahedron')
  const triangles = [
    [a, c, b],
    [a, b, d],
    [a, d, c],
    [b, c, d],
  ]
  if (volume6 < 0) for (const tri of triangles) tri.reverse()
  return triangles
}

export function prepare(solid: Solid) {
  const points = solid.vertices
  const density = typeof solid.density === 'number' ? solid.density : { ...solid.density }
  const densityOf = (material: number) => (typeof density === 'number' ? density : density[material])
  const shared = new Set<string>()
  const surface = new Map<string, number[]>()
  const cells = solid.cells.map((cell) => {
    if (
      cell.indices.length !== 4 ||
      !Number.isInteger(cell.material) ||
      cell.material < 0 ||
      cell.material > 255
    )
      throw new Error('Invalid cell')
    const rho = densityOf(cell.material)
    if (!Number.isFinite(rho) || rho <= 0) throw new Error('Invalid material density')
    const triangles = orientedFaces(points, cell.indices)
    for (const tri of triangles) {
      const k = key(tri)
      if (shared.has(k)) throw new Error('Non-manifold interior')
      const adjacent = surface.get(k)
      if (adjacent) {
        if (adjacent[(adjacent.indexOf(tri[0]) + 1) % 3] === tri[1])
          throw new Error('Overlapping tetrahedra')
        shared.add(k)
        surface.delete(k)
      } else surface.set(k, tri)
    }
    return { cell, triangles }
  })
  const eps = points.reduce((size, p) => Math.max(size, p.length()), 0) * 1e-10
  function build(plane?: Plane) {
    const vertices = points.slice()
    const distances = points
      .map((p) => plane?.distanceToPoint(p) ?? 1)
      .map((d) => (Math.abs(d) < eps ? 0 : d))
    const intersections = new Map<string, number>()
    function crossing(a: number, b: number) {
      const k = a < b ? a + ',' + b : b + ',' + a
      let id = intersections.get(k)
      if (id === undefined) {
        id = vertices.length
        const t = distances[a] / (distances[a] - distances[b])
        vertices.push(points[a].clone().lerp(points[b], t))
        intersections.set(k, id)
      }
      return id
    }
    function half(side: number) {
      const chunks: Chunk[] = []
      const parents: number[] = []
      function root(i: number): number {
        while (parents[i] !== i) {
          parents[i] = parents[parents[i]]
          i = parents[i]
        }
        return i
      }
      const faces = new Map<string, Face>()
      const n = plane?.normal.clone().multiplyScalar(-side)
      const u = n
        ? new V(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0).cross(n).normalize()
        : new V()
      const v = n ? new V().crossVectors(n, u) : new V()
      for (const { cell, triangles } of cells) {
        if (!cell.indices.some((i) => distances[i] * side > 0)) continue
        const cuts = cell.indices.some((i) => distances[i] * side < 0)
        const owner = chunks.length
        parents.push(owner)
        const chunk: Chunk = { cell, faces: [] }
        chunks.push(chunk)
        function emit(ids: number[], cap: boolean) {
          const face = { ids, cap, owner }
          chunk.faces.push(face)
          const k = key(ids)
          const other = faces.get(k)
          if (other) {
            // A shared area joins cells. An edge or point alone never does.
            parents[root(owner)] = root(other.owner)
            faces.delete(k)
          } else faces.set(k, face)
        }
        const ring = new Set<number>()
        for (const tri of triangles) {
          if (!cuts) {
            emit(tri, tri.every((i) => distances[i] === 0) && shared.has(key(tri)))
            continue
          }
          const polygon: number[] = []
          for (let j = 0; j < 3; j++) {
            const a = tri[j],
              b = tri[(j + 1) % 3]
            if (distances[a] * side >= 0) polygon.push(a)
            if (distances[a] === 0) ring.add(a)
            if (distances[a] * distances[b] < 0) {
              const id = crossing(a, b)
              polygon.push(id)
              ring.add(id)
            }
          }
          if (polygon.length >= 3) emit(polygon, false)
        }
        if (cuts) {
          const center = new V()
          for (const id of ring) center.add(vertices[id])
          center.divideScalar(ring.size)
          const angle = (i: number) => {
            const p = vertices[i].clone().sub(center)
            return Math.atan2(p.dot(v), p.dot(u))
          }
          emit(
            [...ring].sort((a, b) => angle(a) - angle(b)),
            true,
          )
        }
      }
      const components = new Map<
        number,
        { moments: Moments; hulls: Map<number, Set<number>>; boundary: Face[] }
      >()
      chunks.forEach(({ cell, faces }, i) => {
        const id = root(i)
        let part = components.get(id)
        if (!part) {
          part = { moments: new Moments(), hulls: new Map(), boundary: [] }
          components.set(id, part)
        }
        let set = part.hulls.get(cell.segment)
        if (!set) {
          set = new Set()
          part.hulls.set(cell.segment, set)
        }
        const origin = vertices[faces[0].ids[0]]
        const rho = densityOf(cell.material)
        for (const { ids } of faces) {
          for (const idx of ids) set.add(idx)
          if (ids.some((idx) => vertices[idx] === origin)) continue
          for (let j = 2; j < ids.length; j++) {
            part.moments.add(origin, vertices[ids[0]], vertices[ids[j - 1]], vertices[ids[j]], rho)
          }
        }
      })
      for (const face of faces.values()) components.get(root(face.owner))!.boundary.push(face)
      const parts: Part[] = []
      for (const { moments, hulls, boundary } of components.values()) {
        // Ignore only roundoff-sized slivers, never fill holes with a global cap.
        if (moments.mass < 1e-12 && moments.mass >= 0) continue
        const index = new Map<number, number>()
        const exterior: number[] = [],
          caps: number[] = [],
          materials: number[] = []
        function local(id: number) {
          if (!index.has(id)) index.set(id, index.size)
          return index.get(id)!
        }
        for (const { ids, cap, owner } of boundary) {
          for (let i = 2; i < ids.length; i++) {
            const target = cap ? caps : exterior
            target.push(local(ids[0]), local(ids[i - 1]), local(ids[i]))
            if (cap) materials.push(chunks[owner].cell.material)
          }
        }
        const packed = (ids: Iterable<number>) =>
          new Float32Array(Array.from(ids).flatMap((i) => vertices[i].toArray()))
        parts.push({
          ...moments.properties(),
          side,
          cg: 0,
          vertices: packed(index.keys()),
          exterior: new Uint32Array(exterior),
          caps: new Uint32Array(caps),
          materials: new Uint8Array(materials),
          hulls: [...hulls.values()].map(packed),
        })
      }
      return parts
    }
    return plane ? [...half(1), ...half(-1)] : half(1)
  }
  const uncut = build()
  if (uncut.length !== 1) throw new Error('Expected one connected solid')
  const whole = uncut[0]
  whole.cg = centigrams(whole.mass)
  function cut(input: Plane) {
    if (
      !Number.isFinite(input.constant) ||
      !Number.isFinite(input.normal.length()) ||
      !(input.normal.length() > 0)
    )
      throw new Error('Invalid plane')
    const plane = input.clone().normalize()
    const parts = build(plane)
    if (parts.length < 2) return []
    const sum = parts.reduce((n, p) => n + p.mass, 0)
    const center = new V()
    for (const p of parts) center.addScaledVector(new V().fromArray(p.center), p.mass / sum)
    if (
      Math.abs(sum - whole.mass) > whole.mass * 1e-6 ||
      center.distanceTo(new V().fromArray(whole.center)) > 1e-5
    )
      throw new Error('Mass or first moment mismatch')
    const values = allocateMass(
      whole.cg,
      parts.map((p) => p.mass),
    )
    parts.forEach((p, i) => (p.cg = values[i]))
    parts.sort((a, b) => b.cg - a.cg)
    return parts[1].cg > 0 ? parts : []
  }
  return { whole, cut }
}
