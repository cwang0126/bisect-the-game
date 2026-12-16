export type Tool = { kind: 'balance' | 'tilt'; angle: number; value: number }

// A tool is charged on deployment, once per use regardless of later adjustments.
export function nextToolCount(used: number, limit: number, current: Tool | null, next: Tool | null) {
  if (!next || current?.kind === next.kind) return used
  return used < limit ? used + 1 : null
}
