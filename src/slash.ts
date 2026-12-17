import { items, type Kind } from './scenario'
import type { Sample } from './model'

type MaterialPreset = {
  count: number
  speedScale: number
  dropFill: string
  dropStroke: string
  crumbFills: readonly string[]
  crumbRatio: number
  arcTint: string
}

const effectPresets: Record<string, MaterialPreset> = {
  air: {
    count: 22,
    speedScale: 1.05,
    dropFill: '#f4f7fb',
    dropStroke: '#1e2736',
    crumbFills: ['#ffffff', '#222831', '#dbe7f3'],
    crumbRatio: 0.75,
    arcTint: '#8bf5ffb8',
  },
  fizz: {
    count: 34,
    speedScale: 1.1,
    dropFill: '#4de4ff',
    dropStroke: '#0d5e8c',
    crumbFills: ['#e0faff', '#7ce8ff', '#ffffff'],
    crumbRatio: 0.2,
    arcTint: '#5cf3ffba',
  },
  ceramic: {
    count: 26,
    speedScale: 0.95,
    dropFill: '#7a4522',
    dropStroke: '#3d1e0a',
    crumbFills: ['#fffaf0', '#e7dfd3', '#c8b8a4'],
    crumbRatio: 0.8,
    arcTint: '#8be8ffba',
  },
  fabric: {
    count: 28,
    speedScale: 0.72,
    dropFill: '#fff9ee',
    dropStroke: '#9c6b42',
    crumbFills: ['#fffdf8', '#f5e6d3', '#c68b59', '#ff9b71'],
    crumbRatio: 0.9,
    arcTint: '#ffd99eba',
  },
  petal: {
    count: 30,
    speedScale: 0.85,
    dropFill: '#ffd426',
    dropStroke: '#8f5a08',
    crumbFills: ['#ffdd2b', '#ffba1a', '#593416', '#69b532'],
    crumbRatio: 0.85,
    arcTint: '#ffe875ba',
  },
  bakery: {
    count: 26,
    speedScale: 0.82,
    dropFill: '#ff6d94',
    dropStroke: '#8c2848',
    crumbFills: ['#f6cb7a', '#fff6dc', '#e29d48', '#ff82a8'],
    crumbRatio: 0.78,
    arcTint: '#ffe5a8ba',
  },
  metal: {
    count: 24,
    speedScale: 1.08,
    dropFill: '#ffe374',
    dropStroke: '#735012',
    crumbFills: ['#ffd54a', '#d7e2ec', '#ff6454'],
    crumbRatio: 0.85,
    arcTint: '#fff3a1ba',
  },
  wood: {
    count: 25,
    speedScale: 0.92,
    dropFill: '#e8c493',
    dropStroke: '#75441c',
    crumbFills: ['#f7e4c3', '#d49d62', '#e83838'],
    crumbRatio: 0.85,
    arcTint: '#9ef2ffba',
  },
  rubber: {
    count: 24,
    speedScale: 0.9,
    dropFill: '#ffe033',
    dropStroke: '#a66b08',
    crumbFills: ['#ffea55', '#ff8e2b', '#8ce8ff'],
    crumbRatio: 0.55,
    arcTint: '#8bf5ffba',
  },
}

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
  const effectsKey = 'effects' in items[kind] ? String((items[kind] as { effects?: string }).effects ?? '') : ''
  const preset = effectPresets[effectsKey]
  const start = performance.now()
  const { angle, x, y, diameter: d } = path
  const particles = Array.from(
    {
      length: reduced.matches
        ? 0
        : light
          ? 13
          : preset
            ? preset.count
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
      const speed = (0.23 + Math.random() * 0.72) * d * (preset ? preset.speedScale : avocado ? 0.86 : 1)
      const hand = (Math.random() - 0.5) * d * 0.87
      return {
        x: x + Math.cos(angle) * hand,
        y: y + Math.sin(angle) * hand,
        vx: -sign * Math.sin(angle) * speed + (Math.random() - 0.5) * d * 0.84,
        vy: sign * Math.cos(angle) * speed - (0.22 + Math.random() * 0.62) * d,
        crumb: preset
          ? (i % 10) / 10 < preset.crumbRatio
          : carrot
            ? i % 4 !== 0
            : (yellow || apple || avocado) && i % 3 !== 0,
        crumbColor: preset ? preset.crumbFills[i % preset.crumbFills.length] : null,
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
      paint.addColorStop(0.48, preset ? preset.arcTint : yellow ? '#73ffe6ba' : '#20e4ffb0')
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
      ctx.fillStyle = preset
        ? preset.dropFill
        : yellow
          ? '#ffbd26'
          : carrot
            ? '#ff640c'
            : avocado
              ? '#9ad42c'
              : '#f41d2a'
      ctx.strokeStyle = preset
        ? preset.dropStroke
        : yellow
          ? '#bb6711'
          : carrot
            ? '#8a2d04'
            : avocado
              ? '#2a5111'
              : '#8d081b'
      ctx.lineWidth = Math.max(1, r * 0.18)
      ctx.beginPath()
      if (p.crumb) {
        ctx.rotate(age * 11)
        ctx.fillStyle = p.crumbColor
          ? p.crumbColor
          : carrot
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
