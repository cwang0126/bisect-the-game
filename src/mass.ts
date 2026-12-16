// Integrate in grams. Only the scale and scoring ledger use integer centigrams.
export const unitsPerGram = 100
export const centigrams = (grams: number) => Math.round(grams * unitsPerGram)
export const formatGrams = (cg: number) => {
  if (cg >= 0 && Number.isSafeInteger(cg)) {
    const whole = Math.trunc(cg / unitsPerGram)
    const frac = cg - whole * unitsPerGram
    return whole + (frac < 10 ? '.0' : '.') + frac
  }
  return (cg / unitsPerGram).toFixed(2)
}

// Divide the already rounded total in proportion to the raw masses. Stable
// index order breaks ties so every centigram belongs to exactly one piece.
export function allocateMass(total: number, masses: number[]) {
  const sum = masses.reduce((a, b) => a + b, 0)
  const weights = masses.map((mass) => (mass / sum) * total)
  const values = weights.map(Math.floor)
  const remainder = total - values.reduce((a, b) => a + b, 0)
  const order = weights
    .map((_, i) => i)
    .sort((a, b) => weights[b] - values[b] - (weights[a] - values[a]) || a - b)
  for (let i = 0; i < remainder; i++) values[order[i]]++
  return values
}
