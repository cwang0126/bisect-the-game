// Loading, left pan, right pan and comparison, in milliseconds.
const panMs = 1500
export const scaleDuration = [450, panMs, panMs, 650] as const

const invLeft = 1 / Math.expm1(-2.6)
const invRight = 1 / Math.expm1(-3.3)

export function scaleProgress(pan: 1 | 2, t: number) {
  return pan === 1 ? Math.expm1(-2.6 * t) * invLeft : Math.expm1(-3.3 * t) * invRight
}
