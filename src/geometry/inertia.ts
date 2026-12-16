import { Matrix4, Quaternion } from 'three'

// Jacobi rotations diagonalize the symmetric inertia tensor for Rapier.
export function principalAxes(a: number[]) {
  const r = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  function rotate(m: number[], i: number, j: number, c: number, s: number) {
    const u = m[i],
      v = m[j]
    m[i] = c * u - s * v
    m[j] = s * u + c * v
  }
  for (let sweep = 0; sweep < 12; sweep++) {
    for (const [i, j] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      if (Math.abs(a[i * 3 + j]) < 1e-14) continue
      const angle = 0.5 * Math.atan2(2 * a[3 * i + j], a[4 * j] - a[4 * i])
      const c = Math.cos(angle),
        s = Math.sin(angle)
      for (let k = 0; k < 3; k++) {
        rotate(a, 3 * k + i, 3 * k + j, c, s)
        rotate(r, 3 * k + i, 3 * k + j, c, s)
      }
      for (let k = 0; k < 3; k++) rotate(a, i * 3 + k, j * 3 + k, c, s)
    }
  }
  const matrix = new Matrix4().set(
    r[0],
    r[1],
    r[2],
    0,
    r[3],
    r[4],
    r[5],
    0,
    r[6],
    r[7],
    r[8],
    0,
    0,
    0,
    0,
    1,
  )
  const frame = new Quaternion().setFromRotationMatrix(matrix).normalize().toArray()
  return { principal: [a[0], a[4], a[8]].map((x) => Math.max(0, x)), frame }
}
