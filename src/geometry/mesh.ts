import { Vector3 as V } from 'three'
import type { Solid } from './solid'

export function seededRandom(seed: number, name = 'item') {
  if (seed !== seed >>> 0) throw new RangeError(`Invalid ${name} seed`)
  let state = seed
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const range = ([lo, hi]: readonly number[]) => lo + next() * (hi - lo)
  return { next, range }
}

// Conforming triangular prism split between arbitrary bottom/top triangles.
// Sorts columns by bottom vertex ID so shared side quads always choose the same diagonal.
export function prismBetween(
  solid: Solid,
  base: readonly [number, number, number],
  top: readonly [number, number, number],
  material: number,
  segment: number,
) {
  const cols: [number, number][] = [
    [base[0], top[0]],
    [base[1], top[1]],
    [base[2], top[2]],
  ]
  cols.sort((x, y) => x[0] - y[0])
  const [a0, a1] = cols[0]
  const [b0, b1] = cols[1]
  const [c0, c1] = cols[2]
  solid.cells.push(
    { indices: [a0, b0, c0, c1], material, segment },
    { indices: [a0, b0, b1, c1], material, segment },
    { indices: [a0, a1, b1, c1], material, segment },
  )
}

// Conforming hexahedral transition cell with a single interior apex vertex.
// Allows bridging two quads whose diagonals do not align (e.g., a C-handle rejoining a lathe wall).
export function bridgeHexCell(
  solid: Solid,
  bottomQuad: readonly [number, number, number, number],
  bottomDiag02: boolean,
  topQuad: readonly [number, number, number, number],
  topDiag02: boolean,
  material: number,
  segment: number,
) {
  const apex = solid.vertices.length
  const center = new V()
  for (const id of bottomQuad) center.add(solid.vertices[id])
  for (const id of topQuad) center.add(solid.vertices[id])
  center.divideScalar(8)
  solid.vertices.push(center)

  const [b0, b1, b2, b3] = bottomQuad
  const [t0, t1, t2, t3] = topQuad
  const addQuad = (q0: number, q1: number, q2: number, q3: number, diag02: boolean) => {
    if (diag02) {
      solid.cells.push(
        { indices: [q0, q1, q2, apex], material, segment },
        { indices: [q0, q2, q3, apex], material, segment },
      )
    } else {
      solid.cells.push(
        { indices: [q0, q1, q3, apex], material, segment },
        { indices: [q1, q2, q3, apex], material, segment },
      )
    }
  }
  addQuad(b0, b1, b2, b3, bottomDiag02)
  addQuad(t0, t1, t2, t3, topDiag02)
  // 4 exterior side faces (boundary faces, no neighbor to match).
  addQuad(b0, b1, t1, t0, true)
  addQuad(b1, b2, t2, t1, true)
  addQuad(b2, b3, t3, t2, true)
  addQuad(b3, b0, t0, t3, true)
}

export type LatheSlice = {
  // Ring positions: center point, inner ring (length = sides), outer ring (length = sides).
  center: V
  inner: V[]
  outer: V[]
}

export type LatheBand = {
  // Material for outer shell wall (between inner & outer rings). Null omits wall (rare).
  wallMaterial: number
  // Material for interior core (between center & inner ring). Null creates a true 0-density hollow cavity!
  coreMaterial: number | null
  // Optional per-sector override for eccentric weights, patches, or material zones.
  wallMaterialAt?: (sector: number) => number
  coreMaterialAt?: (sector: number) => number | null
  segment: number
  // Optional per-sector segment override for compound collision hulls.
  segmentAt?: (sector: number) => number
}

export type LatheResult = {
  // Vertex index helpers for attaching handles, petals, bells, or limbs onto exact outer wall quads.
  centerId: (slice: number) => number
  innerId: (slice: number, sector: number) => number
  outerId: (slice: number, sector: number) => number
  sides: number
  slices: number
}

// Builds a conforming revolved or swept solid along a sequence of concentric slices.
// Any band with coreMaterial === null produces a watertight hollow cavity without T-junctions.
export function buildLatheSolid(
  solid: Solid,
  slices: readonly LatheSlice[],
  bands: readonly LatheBand[],
  closedLoop = false,
): LatheResult {
  const sides = slices[0].outer.length
  const baseOffset = solid.vertices.length
  const stride = 1 + 2 * sides
  const centerId = (s: number) => baseOffset + s * stride
  const innerId = (s: number, i: number) => baseOffset + s * stride + 1 + ((i % sides) + sides) % sides
  const outerId = (s: number, i: number) =>
    baseOffset + s * stride + 1 + sides + (((i % sides) + sides) % sides)

  for (const sl of slices) {
    solid.vertices.push(sl.center)
    for (let i = 0; i < sides; i++) solid.vertices.push(sl.inner[i])
    for (let i = 0; i < sides; i++) solid.vertices.push(sl.outer[i])
  }

  const bandCount = closedLoop ? slices.length : slices.length - 1
  for (let s = 0; s < bandCount; s++) {
    const nextS = (s + 1) % slices.length
    const band = bands[s]
    const c0 = centerId(s)
    const c1 = centerId(nextS)
    for (let i = 0; i < sides; i++) {
      const iNext = (i + 1) % sides
      const seg = band.segmentAt ? band.segmentAt(i) : band.segment
      const in0 = innerId(s, i)
      const in0Next = innerId(s, iNext)
      const in1 = innerId(nextS, i)
      const in1Next = innerId(nextS, iNext)
      const out0 = outerId(s, i)
      const out0Next = outerId(s, iNext)
      const out1 = outerId(nextS, i)
      const out1Next = outerId(nextS, iNext)

      const coreMat = band.coreMaterialAt ? band.coreMaterialAt(i) : band.coreMaterial
      if (coreMat !== null) {
        prismBetween(solid, [c0, in0, in0Next], [c1, in1, in1Next], coreMat, seg)
      }
      const wallMat = band.wallMaterialAt ? band.wallMaterialAt(i) : band.wallMaterial
      prismBetween(solid, [in0, out0, out0Next], [in1, out1, out1Next], wallMat, seg)
      prismBetween(solid, [in0, out0Next, in0Next], [in1, out1Next, in1Next], wallMat, seg)
    }
  }
  return { centerId, innerId, outerId, sides, slices: slices.length }
}

// Helper to get the exact diagonal orientation of an outer quad on a buildLatheSolid wall.
// Quad vertices in order: [outerId(s, i), outerId(s, i+1), outerId(s+1, i+1), outerId(s+1, i)].
export function latheOuterQuad(
  lathe: LatheResult,
  s: number,
  i: number,
): { quad: [number, number, number, number]; diag02: boolean } {
  const nextS = (s + 1) % lathe.slices
  const iNext = (i + 1) % lathe.sides
  const q0 = lathe.outerId(s, i)
  const q1 = lathe.outerId(s, iNext)
  const q2 = lathe.outerId(nextS, iNext)
  const q3 = lathe.outerId(nextS, i)
  // prismBetween sorts columns by bottom vertex ID (q0 vs q1):
  // if q0 < q1, diagonal goes q0 -> q2 (diag02 = true); if q1 < q0 (wraparound i = sides-1), diagonal goes q1 -> q3.
  return { quad: [q0, q1, q2, q3], diag02: q0 < q1 }
}

// Extrudes a conforming rectangular tube (open tip) from a quad patch on an existing solid.
// Each station is 4 corner positions [p0, p1, p2, p3] matching the starting quad order.
export function extrudeQuadTube(
  solid: Solid,
  startQuad: readonly [number, number, number, number],
  startDiag02: boolean,
  stations: readonly (readonly [V, V, V, V])[],
  material: number,
  segment: number,
  endCapApex?: V,
) {
  let prev: [number, number, number, number] = [...startQuad]
  for (let k = 0; k < stations.length; k++) {
    const base = solid.vertices.length
    for (const p of stations[k]) solid.vertices.push(p)
    const next: [number, number, number, number] = [base, base + 1, base + 2, base + 3]
    if (k === 0) {
      bridgeHexCell(solid, prev, startDiag02, next, true, material, segment)
    } else {
      prismBetween(solid, [prev[0], prev[1], prev[2]], [next[0], next[1], next[2]], material, segment)
      prismBetween(solid, [prev[0], prev[2], prev[3]], [next[0], next[2], next[3]], material, segment)
    }
    prev = next
  }
  if (endCapApex) {
    const tip = solid.vertices.length
    solid.vertices.push(endCapApex)
    solid.cells.push(
      { indices: [prev[0], prev[1], prev[2], tip], material, segment },
      { indices: [prev[0], prev[2], prev[3], tip], material, segment },
    )
  }
  return prev
}

// Bridges two existing quad patches on a solid with a curved tube (e.g., a mug handle).
export function bridgeQuadTube(
  solid: Solid,
  startQuad: readonly [number, number, number, number],
  startDiag02: boolean,
  endQuad: readonly [number, number, number, number],
  endDiag02: boolean,
  stations: readonly (readonly [V, V, V, V])[],
  material: number,
  segment: number,
) {
  const last = extrudeQuadTube(solid, startQuad, startDiag02, stations, material, segment)
  bridgeHexCell(solid, last, true, endQuad, endDiag02, material, segment)
}

export type OctaStation = {
  center: V
  ring: readonly [V, V, V, V, V, V, V, V]
}

// Helper to build an 8-sided rounded ring oriented cleanly to match a quad's [q0, q1, q2, q3] winding.
// u points from (q0,q3) toward (q1,q2); v points from (q0,q1) toward (q3,q2).
// Ring order starts at (-u, -v) matching q0 and proceeds around the loop:
// o0=(-u,-v)~q0, o1=(0,-v), o2=(+u,-v)~q1, o3=(+u,0), o4=(+u,+v)~q2, o5=(0,+v), o6=(-u,+v)~q3, o7=(-u,0).
export function makeOctaRing(
  center: V,
  u: V,
  v: V,
  ru: number,
  rv: number,
  roundness = 1,
): OctaStation {
  const ring: V[] = []
  for (let k = 0; k < 8; k++) {
    const a = -0.75 * Math.PI + (k * Math.PI) / 4
    const c = Math.cos(a)
    const s = Math.sin(a)
    // roundness=1 -> exact circle/ellipse; roundness<1 -> slightly squircle
    const scale = roundness >= 1 ? 1 : 1 + (1 - roundness) * 0.14 * Math.abs(Math.sin(2 * a))
    ring.push(
      center
        .clone()
        .addScaledVector(u, ru * scale * c)
        .addScaledVector(v, rv * scale * s),
    )
  }
  return { center: center.clone(), ring: ring as unknown as OctaStation['ring'] }
}

// Internal conforming transition connecting a quad [q0,q1,q2,q3] to an 8-sided fan (oc, o0..o7) via one apex.
function transitionQuadToOcta(
  solid: Solid,
  quad: readonly [number, number, number, number],
  diag02: boolean,
  oc: number,
  oct: readonly [number, number, number, number, number, number, number, number],
  material: number,
  segment: number,
) {
  const apex = solid.vertices.length
  const center = new V()
  for (const id of quad) center.add(solid.vertices[id])
  center.addScaledVector(solid.vertices[oc], 4)
  center.divideScalar(8)
  solid.vertices.push(center)

  const [q0, q1, q2, q3] = quad
  if (diag02) {
    solid.cells.push(
      { indices: [q0, q1, q2, apex], material, segment },
      { indices: [q0, q2, q3, apex], material, segment },
    )
  } else {
    solid.cells.push(
      { indices: [q0, q1, q3, apex], material, segment },
      { indices: [q1, q2, q3, apex], material, segment },
    )
  }
  for (let i = 0; i < 8; i++) {
    solid.cells.push({ indices: [oc, oct[i], oct[(i + 1) % 8], apex], material, segment })
  }
  for (let k = 0; k < 4; k++) {
    const qa = quad[k]
    const qb = quad[(k + 1) % 4]
    const oa = oct[2 * k]
    const om = oct[2 * k + 1]
    const ob = oct[(2 * k + 2) % 8]
    solid.cells.push(
      { indices: [qa, qb, om, apex], material, segment },
      { indices: [qa, om, oa, apex], material, segment },
      { indices: [qb, ob, om, apex], material, segment },
    )
  }
}

// Extrudes a smooth 8-sided rounded limb/ear/bill/bell from a single quad patch on an existing solid.
// Zero T-junctions and silky-smooth silhouettes when paired with rounded dome rings!
export function extrudeRoundLimb(
  solid: Solid,
  startQuad: readonly [number, number, number, number],
  startDiag02: boolean,
  stations: readonly OctaStation[],
  material: number,
  segment: number,
  endCapApex?: V,
): { centerId: number; ringIds: [number, number, number, number, number, number, number, number] } {
  const alloc = (st: OctaStation) => {
    const centerId = solid.vertices.length
    solid.vertices.push(st.center)
    const ringIds: number[] = []
    for (const p of st.ring) {
      ringIds.push(solid.vertices.length)
      solid.vertices.push(p)
    }
    return {
      centerId,
      ringIds: ringIds as [number, number, number, number, number, number, number, number],
    }
  }

  let prev = alloc(stations[0])
  transitionQuadToOcta(solid, startQuad, startDiag02, prev.centerId, prev.ringIds, material, segment)
  for (let k = 1; k < stations.length; k++) {
    const next = alloc(stations[k])
    for (let i = 0; i < 8; i++) {
      const iNext = (i + 1) % 8
      prismBetween(
        solid,
        [prev.centerId, prev.ringIds[i], prev.ringIds[iNext]],
        [next.centerId, next.ringIds[i], next.ringIds[iNext]],
        material,
        segment,
      )
    }
    prev = next
  }
  if (endCapApex) {
    const tip = solid.vertices.length
    solid.vertices.push(endCapApex)
    for (let i = 0; i < 8; i++) {
      const iNext = (i + 1) % 8
      solid.cells.push({
        indices: [prev.centerId, prev.ringIds[i], prev.ringIds[iNext], tip],
        material,
        segment,
      })
    }
  }
  return prev
}

// Bridges two quad patches on an existing solid with a smooth 8-sided rounded tube (e.g., ceramic mug handle).
export function bridgeRoundTube(
  solid: Solid,
  startQuad: readonly [number, number, number, number],
  startDiag02: boolean,
  endQuad: readonly [number, number, number, number],
  endDiag02: boolean,
  stations: readonly OctaStation[],
  material: number,
  segment: number,
) {
  const last = extrudeRoundLimb(solid, startQuad, startDiag02, stations, material, segment)
  transitionQuadToOcta(solid, endQuad, endDiag02, last.centerId, last.ringIds, material, segment)
}

export type Round16Station = {
  center: V
  ring: readonly V[]
}

// Smooth 16-sided circular ring aligned to a base quad [q0, q1, q2, q3] for ultra-smooth domed bells & feet.
export function makeRound16Ring(center: V, u: V, v: V, ru: number, rv: number): Round16Station {
  const ring: V[] = []
  for (let k = 0; k < 16; k++) {
    const a = -0.75 * Math.PI + (k * Math.PI) / 8
    ring.push(
      center
        .clone()
        .addScaledVector(u, ru * Math.cos(a))
        .addScaledVector(v, rv * Math.sin(a)),
    )
  }
  return { center: center.clone(), ring }
}

// Extrudes a watertight, conforming 16-sided rounded dome/bell/foot from a single quad patch (zero T-junctions!).
export function extrudeRound16Limb(
  solid: Solid,
  startQuad: readonly [number, number, number, number],
  startDiag02: boolean,
  stations: readonly Round16Station[],
  material: number,
  segment: number,
  endCapApex?: V,
) {
  const alloc = (st: Round16Station) => {
    const centerId = solid.vertices.length
    solid.vertices.push(st.center)
    const ringIds: number[] = []
    for (const p of st.ring) {
      ringIds.push(solid.vertices.length)
      solid.vertices.push(p)
    }
    return { centerId, ringIds }
  }

  let prev = alloc(stations[0])
  const apex = solid.vertices.length
  const mid = new V()
  for (const id of startQuad) mid.add(solid.vertices[id])
  mid.addScaledVector(solid.vertices[prev.centerId], 4)
  mid.divideScalar(8)
  solid.vertices.push(mid)

  const [q0, q1, q2, q3] = startQuad
  if (startDiag02) {
    solid.cells.push(
      { indices: [q0, q1, q2, apex], material, segment },
      { indices: [q0, q2, q3, apex], material, segment },
    )
  } else {
    solid.cells.push(
      { indices: [q0, q1, q3, apex], material, segment },
      { indices: [q1, q2, q3, apex], material, segment },
    )
  }
  for (let i = 0; i < 16; i++) {
    solid.cells.push({
      indices: [prev.centerId, prev.ringIds[i], prev.ringIds[(i + 1) % 16], apex],
      material,
      segment,
    })
  }
  for (let k = 0; k < 4; k++) {
    const qa = startQuad[k]
    const qb = startQuad[(k + 1) % 4]
    const o0 = prev.ringIds[4 * k]
    const o1 = prev.ringIds[4 * k + 1]
    const o2 = prev.ringIds[4 * k + 2]
    const o3 = prev.ringIds[4 * k + 3]
    const o4 = prev.ringIds[(4 * k + 4) % 16]
    solid.cells.push(
      { indices: [qa, qb, o2, apex], material, segment },
      { indices: [qa, o2, o1, apex], material, segment },
      { indices: [qa, o1, o0, apex], material, segment },
      { indices: [qb, o3, o2, apex], material, segment },
      { indices: [qb, o4, o3, apex], material, segment },
    )
  }

  for (let s = 1; s < stations.length; s++) {
    const next = alloc(stations[s])
    for (let i = 0; i < 16; i++) {
      const iNext = (i + 1) % 16
      prismBetween(
        solid,
        [prev.centerId, prev.ringIds[i], prev.ringIds[iNext]],
        [next.centerId, next.ringIds[i], next.ringIds[iNext]],
        material,
        segment,
      )
    }
    prev = next
  }
  if (endCapApex) {
    const tip = solid.vertices.length
    solid.vertices.push(endCapApex)
    for (let i = 0; i < 16; i++) {
      const iNext = (i + 1) % 16
      solid.cells.push({
        indices: [prev.centerId, prev.ringIds[i], prev.ringIds[iNext], tip],
        material,
        segment,
      })
    }
  }
  return prev
}

// Builds a conforming 3D hexahedral grid (Kuhn 6-tet Freudenthal decomposition).
// Only vertices referenced by occupied cells are allocated; omitted cells form cavities or silhouettes.
export function buildHexGridSolid(
  solid: Solid,
  nx: number,
  ny: number,
  nz: number,
  pointAt: (i: number, j: number, k: number) => V,
  cellAt: (i: number, j: number, k: number) => { material: number; segment: number } | null,
) {
  const strideY = nz + 1
  const strideX = (ny + 1) * strideY
  const vertexIds = new Int32Array((nx + 1) * (ny + 1) * (nz + 1)).fill(-1)
  const vid = (i: number, j: number, k: number) => {
    const flat = i * strideX + j * strideY + k
    let id = vertexIds[flat]
    if (id === -1) {
      id = solid.vertices.length
      solid.vertices.push(pointAt(i, j, k))
      vertexIds[flat] = id
    }
    return id
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      for (let k = 0; k < nz; k++) {
        const info = cellAt(i, j, k)
        if (!info) continue
        const v000 = vid(i, j, k)
        const v100 = vid(i + 1, j, k)
        const v010 = vid(i, j + 1, k)
        const v110 = vid(i + 1, j + 1, k)
        const v001 = vid(i, j, k + 1)
        const v101 = vid(i + 1, j, k + 1)
        const v011 = vid(i, j + 1, k + 1)
        const v111 = vid(i + 1, j + 1, k + 1)
        const { material, segment } = info
        solid.cells.push(
          { indices: [v000, v100, v110, v111], material, segment },
          { indices: [v000, v100, v101, v111], material, segment },
          { indices: [v000, v010, v110, v111], material, segment },
          { indices: [v000, v010, v011, v111], material, segment },
          { indices: [v000, v001, v101, v111], material, segment },
          { indices: [v000, v001, v011, v111], material, segment },
        )
      }
    }
  }
}

// Builds a closed hollow spherical shell (or solid core + shell) from a UV-sphere topology.
// Every triangle on the outer sphere pairs with an inner sphere vertex via prism().
export function buildSphericalShellSolid(
  solid: Solid,
  latSteps: number,
  lonSteps: number,
  outerPoint: (latIdx: number, lonIdx: number, theta: number, phi: number) => V,
  innerPoint: (latIdx: number, lonIdx: number, theta: number, phi: number, outer: V) => V,
  shellMaterialAt: (triCenter: V, latIdx: number, lonIdx: number) => number,
  segmentAt: (triCenter: V, latIdx: number, lonIdx: number) => number,
  fillCore?: { center: V; materialAt: (triCenter: V) => number | null },
) {
  const outer: V[] = []
  const inner: V[] = []
  const triangles: { face: [number, number, number]; lat: number; lon: number }[] = []

  for (let j = 0; j <= latSteps; j++) {
    const theta = (Math.PI * j) / latSteps
    const start = outer.length
    const isPole = j === 0 || j === latSteps
    const count = isPole ? 1 : lonSteps
    for (let i = 0; i < count; i++) {
      const phi = (2 * Math.PI * i) / lonSteps
      const op = outerPoint(j, i, theta, phi)
      const ip = innerPoint(j, i, theta, phi, op)
      outer.push(op)
      inner.push(ip)
    }
    if (j === 0) continue
    for (let i = 0; i < lonSteps; i++) {
      const next = (i + 1) % lonSteps
      if (j === 1) {
        triangles.push({ face: [0, start + i, start + next], lat: j, lon: i })
      } else if (j === latSteps) {
        const a = start - lonSteps + i
        const b = start - lonSteps + next
        triangles.push({ face: [a, start, b], lat: j, lon: i })
      } else {
        const a = start - lonSteps + i
        const b = start - lonSteps + next
        triangles.push(
          { face: [a, start + i, start + next], lat: j, lon: i },
          { face: [a, start + next, b], lat: j, lon: i },
        )
      }
    }
  }

  const n = outer.length
  const base = solid.vertices.length
  for (const p of inner) solid.vertices.push(p)
  for (const p of outer) solid.vertices.push(p)
  const centerIdx = fillCore ? solid.vertices.length : -1
  if (fillCore) solid.vertices.push(fillCore.center)

  const mid = new V()
  for (const { face, lat, lon } of triangles) {
    mid
      .copy(outer[face[0]])
      .add(outer[face[1]])
      .add(outer[face[2]])
      .divideScalar(3)
    const mat = shellMaterialAt(mid, lat, lon)
    const seg = segmentAt(mid, lat, lon)
    const inTri: [number, number, number] = [base + face[0], base + face[1], base + face[2]]
    const outTri: [number, number, number] = [base + n + face[0], base + n + face[1], base + n + face[2]]
    prismBetween(solid, inTri, outTri, mat, seg)
    if (fillCore) {
      const coreMat = fillCore.materialAt(mid)
      if (coreMat !== null) {
        solid.cells.push({ indices: [...inTri, centerIdx], material: coreMat, segment: seg })
      }
    }
  }
}
