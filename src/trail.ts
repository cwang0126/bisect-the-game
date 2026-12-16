import type { Sample } from './model'

const lifetime = 180
const mix = (a: number, b: number, f: number) => a + (b - a) * f
const midpoint = (a: Sample, b: Sample) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  t: (a.t + b.t) / 2,
})

// Read the recent part of the gesture without changing any samples used for slicing.
export function drawTrail(ctx: CanvasRenderingContext2D, points: readonly Sample[], now: number) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  const end = points.length - 1
  const tip = points[end]
  const cutoff = now - lifetime
  if (end < 1 || tip.t <= cutoff) return false

  ctx.save()
  ctx.beginPath()
  if (end === 1) {
    const a = points[0]
    const f = a.t < cutoff ? (cutoff - a.t) / (tip.t - a.t) : 0
    ctx.moveTo(mix(a.x, tip.x, f), mix(a.y, tip.y, f))
    ctx.lineTo(tip.x, tip.y)
  } else {
    // Adjacent quadratics share a midpoint and tangent. End at the actual cursor.
    let i = end - 1
    while (i > 1 && (points[i - 1].t + points[i].t) / 2 > cutoff) i--
    const a = i === 1 ? points[0] : midpoint(points[i - 1], points[i])
    const b = points[i]
    const c = i === end - 1 ? tip : midpoint(b, points[i + 1])
    // Trim the oldest curve in place so the tail never snaps to the next sample.
    const f = a.t < cutoff ? (cutoff - a.t) / (c.t - a.t) : 0
    const x = mix(b.x, c.x, f),
      y = mix(b.y, c.y, f)
    ctx.moveTo(mix(mix(a.x, b.x, f), x, f), mix(mix(a.y, b.y, f), y, f))
    ctx.quadraticCurveTo(x, y, c.x, c.y)
    for (i++; i < end; i++) {
      const p = points[i]
      const next = i === end - 1 ? tip : midpoint(p, points[i + 1])
      ctx.quadraticCurveTo(p.x, p.y, next.x, next.y)
    }
  }

  ctx.globalAlpha = Math.min(1, (tip.t - cutoff) / lifetime)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.shadowBlur = 12
  ctx.shadowColor = '#00efff'
  ctx.strokeStyle = '#26ecff'
  ctx.lineWidth = 7
  ctx.stroke()
  ctx.shadowBlur = 0
  ctx.strokeStyle = 'white'
  ctx.lineWidth = 2.8
  ctx.stroke()
  ctx.restore()
  return true
}
