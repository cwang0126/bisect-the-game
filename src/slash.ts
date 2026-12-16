import type { Kind } from './scenario'
import type { Sample } from './model'

type Point = { x: number; y: number }
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// The fitted line is unoriented. Restore hand direction and project the
// fruit center onto the stroke so a short swipe still cuts all the way through.
export function slashPath(line: Point[], samples: Sample[], center: Point, diameter: number) {
  const [a, b] = line
  const first = samples[0],
    last = samples[samples.length - 1]
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const direction = (last.x - first.x) * (b.x - a.x) + (last.y - first.y) * (b.y - a.y) < 0 ? -1 : 1
  const x = (direction * (b.x - a.x)) / length,
    y = (direction * (b.y - a.y)) / length
  const distance = (center.x - a.x) * x + (center.y - a.y) * y
  return { x: a.x + x * distance, y: a.y + y * distance, angle: Math.atan2(y, x), diameter }
}
export type SlashPath = ReturnType<typeof slashPath>

export function strike(ctx: CanvasRenderingContext2D, path: SlashPath, kind: Kind, light: boolean) {
  const yellow = kind === 'banana'
  const apple = kind === 'apple'
  const carrot = kind === 'carrot'
  const avocado = kind === 'avocado'
  const start = performance.now()
  const { angle, x, y, diameter: d } = path
  const particles = Array.from(
    {
      length: reduced.matches
        ? 0
        : light
          ? 13
          : avocado
            ? 24
            : carrot
              ? 26
              : apple
                ? 27
                : yellow
                  ? 24
                  : 38,
    },
    (_, i) => {
      const sign = i % 2 ? 1 : -1
      const speed = (0.23 + Math.random() * 0.72) * d * (avocado ? 0.86 : 1)
      const hand = (Math.random() - 0.5) * d * 0.87
      return {
        x: x + Math.cos(angle) * hand,
        y: y + Math.sin(angle) * hand,
        vx: -sign * Math.sin(angle) * speed + (Math.random() - 0.5) * d * 0.84,
        vy: sign * Math.cos(angle) * speed - (0.22 + Math.random() * 0.62) * d,
        crumb: carrot ? i % 4 !== 0 : (yellow || apple || avocado) && i % 3 !== 0,
        coreChip: carrot && i % 5 === 0,
        pitChip: avocado && i % 6 === 0,
        skinChip: avocado && i % 6 === 1,
        radius: (0.004 + Math.random() ** 2 * 0.018) * d,
        delay: Math.random() * 0.045,
      }
    },
  )
  return (time: number) => {
    const t = Math.max(0, (time - start) / 1000)
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    if (t > (reduced.matches ? 0.22 : 0.72)) return false
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    const progress = Math.min(1, t / (yellow ? 0.2 : carrot ? 0.21 : avocado ? 0.22 : 0.22))
    const sweep = 1 - (1 - progress) ** 3
    const tip = reduced.matches ? 0.36 : -0.22 + sweep * 1.54
    if (t < 0.42) {
      ctx.save()
      ctx.scale(d, d)
      ctx.globalAlpha = Math.max(0, Math.min(1, (0.42 - t) / 0.22))
      const tail = tip - 1.65
      const paint = ctx.createLinearGradient(tail, 0, tip, 0)
      paint.addColorStop(0, '#00bee100')
      paint.addColorStop(0.48, yellow ? '#73ffe6ba' : '#20e4ffb0')
      paint.addColorStop(0.84, '#edffff')
      paint.addColorStop(1, 'white')
      ctx.fillStyle = paint
      ctx.beginPath()
      ctx.moveTo(tail, -0.14)
      ctx.quadraticCurveTo(tip - 0.84, 0.07, tip, 0.012)
      ctx.quadraticCurveTo(tip - 0.69, 0.16, tail, -0.14)
      ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.moveTo(tail + 0.22, -0.073)
      ctx.quadraticCurveTo(tip - 0.66, 0.066, tip, 0.02)
      ctx.quadraticCurveTo(tip - 0.68, 0.111, tail + 0.22, -0.073)
      ctx.fill()
      ctx.restore()
    }
    ctx.restore()
    if (reduced.matches) return true
    for (const p of particles) {
      const age = t - 0.015 - p.delay
      if (age < 0) continue
      const life = Math.max(0, 1 - age / 0.62)
      if (!life) continue
      const r = p.radius * Math.sqrt(life)
      ctx.save()
      ctx.translate(p.x + p.vx * age, p.y + p.vy * age + 1.56 * d * age ** 2)
      ctx.rotate(Math.atan2(p.vy + 3.12 * d * age, p.vx))
      ctx.globalAlpha = Math.min(1, life * 3)
      ctx.fillStyle = yellow ? '#ffbd26' : carrot ? '#ff640c' : avocado ? '#9ad42c' : '#f41d2a'
      ctx.strokeStyle = yellow ? '#bb6711' : carrot ? '#8a2d04' : avocado ? '#2a5111' : '#8d081b'
      ctx.lineWidth = Math.max(1, r * 0.18)
      ctx.beginPath()
      if (p.crumb) {
        ctx.rotate(age * 11)
        ctx.fillStyle = carrot
          ? p.coreChip
            ? '#ffca59'
            : '#ff841a'
          : avocado
            ? p.pitChip
              ? '#9a5428'
              : p.skinChip
                ? '#2d4e18'
                : '#eceb72'
            : apple
              ? '#fff6cc'
              : '#ffecac'
        ctx.moveTo(-r, -r)
        ctx.lineTo(r * 1.35, -0.55 * r)
        ctx.lineTo(r, r)
        ctx.lineTo(-r, 0.8 * r)
        ctx.closePath()
      } else ctx.ellipse(0, 0, r * (1 + life * 0.84), r, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#fff4d6'
      ctx.beginPath()
      ctx.ellipse(0.5 * r, -0.35 * r, 0.38 * r, 0.22 * r, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    return true
  }
}
