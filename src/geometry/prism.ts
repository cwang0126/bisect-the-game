import type { Solid } from './solid'

// Split each triangular prism along the same diagonal as its neighbours.
export function prism(
  solid: Solid,
  base: number[],
  stride: number,
  material: number,
  segment: number,
) {
  const [a, b, c] = base.slice().sort((i, j) => i - j)
  for (const indices of [
    [a, b, c, c + stride],
    [a, b, b + stride, c + stride],
    [a, a + stride, b + stride, c + stride],
  ]) {
    solid.cells.push({ indices, material, segment })
  }
}
