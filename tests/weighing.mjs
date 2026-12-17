import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const url = process.env.GAME_URL || 'http://127.0.0.1:5173/'
const errors = []
try {
  const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (error) => errors.push(error))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const ready = () => page.waitForSelector('#scene[data-ready=true]')
  const stage = (n) => page.waitForSelector('.scale[data-stage="' + n + '"]')
  const retry = async () => {
    await button('Slice again').click()
    await ready()
  }
  async function slice() {
    await page.mouse.move(640, 105)
    await page.keyboard.down('Space')
    await page.mouse.move(640, 510, { steps: 8 })
    await page.keyboard.up('Space')
    await stage(0)
  }
  const results = async () => {
    await stage('result')
    assert.equal(await page.locator('.locked').count(), 2)
    return {
      weights: await page.locator('output').allTextContents(),
      gap: await page.locator('.delta b').innerText(),
      points: await page.locator('.scale h3').innerText(),
      stars: await page.locator('.stars svg:not(.dim)').count(),
      best: await page.evaluate(() => localStorage.getItem('best')),
    }
  }
  await page.addInitScript(() => {
    window.panAudio = []
    window.musicTicks = 0
    for (const type of [AudioBufferSourceNode, OscillatorNode]) {
      const start = type.prototype.start
      type.prototype.start = function (...args) {
        const stage = document.querySelector('.scale')?.dataset.stage
        if (stage && this.type === 'triangle') {
          if (stage === '1' || stage === '2') window.musicTicks++
        } else if (stage) {
          const entry = { stage, type: this.type, ended: false }
          window.panAudio.push(entry)
          this.addEventListener('ended', () => { entry.ended = true }, { once: true })
        }
        return start.apply(this, args)
      }
    }
  })
  await page.goto(new URL('?level=1-1', url).href)
  await ready()
  assert.equal(await page.title(), 'Bisect · Split it evenly')
  await button('Settings').click()
  await button('中文').click()
  await page.getByText('游戏设置').waitFor()
  await page.getByRole('slider').first().fill('12')
  await page.reload()
  await ready()
  await button('设置').click()
  assert.deepEqual(await page.getByRole('slider').evaluateAll((els) => els.map((e) => e.value)), [
    '12',
    '75',
    '0',
  ])
  await button('English').click()
  await button('Close').click()
  await slice()
  // Observe both pans at display cadence, including the last centigrams before lock.
  await page.evaluate(() => {
    window.ramps = [[], []]
    const dialog = document.querySelector('.scale')
    const displays = dialog.querySelectorAll('output')
    function sample(time) {
      const stage = Number(dialog.dataset.stage)
      if (stage === 1 || stage === 2) {
        const value = parseFloat(displays[stage - 1].textContent)
        window.ramps[stage - 1].push([time, value])
      }
      if (stage < 3) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await stage(1)
  assert.equal(await page.locator('.locked').count(), 0)
  await stage(2)
  assert.equal(await page.locator('.locked').count(), 1)
  const left = await page.locator('output').first().textContent()
  assert.match(await page.locator('output').last().textContent(), /^\d+\.\d{2} g$/)
  assert.match(await page.locator('.delta b').innerText(), /—/)
  await stage(3)
  assert.equal(await page.locator('.locked').count(), 2)
  assert.equal(await page.locator('output').first().textContent(), left)
  assert.match(await page.locator('.delta b').innerText(), /61\.58 g/)
  assert.equal(await page.locator('.scale h3').count(), 0)
  const first = await results()
  assert.deepEqual(first.weights, ['2104.74 g', '2166.32 g'])
  await page.waitForFunction(() => window.panAudio.at(-1)?.ended)
  const audio = await page.evaluate(() => window.panAudio)
  assert.deepEqual(audio, [
    { stage: '2', type: 'sine', ended: true },
    { stage: '3', type: 'sine', ended: true },
    { stage: 'result', type: 'sine', ended: true },
  ])
  assert.ok(await page.evaluate(() => window.musicTicks > 0))
  console.log('Music continues, one cue per lock and verdict', audio)
  const ramps = await page.evaluate(() => window.ramps)
  for (const [i, ramp] of ramps.entries()) {
    assert.ok(ramp.length > 20)
    const target = parseFloat(first.weights[i])
    const values = ramp.map(([, value]) => value)
    assert.ok(values[0] < target * 0.05)
    assert.ok(values.at(-1) < target && values.at(-1) > target * 0.98)
    for (let j = 1; j < ramp.length; j++) {
      // The first callback may still sample the initial zero.
      if (values[j] === 0 && j === 1) continue
      assert.ok(values[j] > values[j - 1], 'readout stalled or reversed before lock')
    }
    const start = ramp[0][0]
    const span = ramp.at(-1)[0] - start
    assert.ok(Math.abs(span - 1500) < 100, 'pan readout should take about 1.5 seconds')
    const at = (fraction) => ramp.find(([time]) => time >= start + fraction * span)[1]
    const increments = [at(.25), at(.5) - at(.25), at(.75) - at(.5), target - at(.75)]
    for (let j = 1; j < increments.length; j++) assert.ok(increments[j] < increments[j - 1])
    const intervals = ramp.slice(1).map(([time], j) => time - ramp[j][0]).sort((a, b) => a - b)
    console.log('Pan', i + 1, {
      durationMs: Math.round(span),
      samples: ramp.length,
      p95: intervals[Math.floor(intervals.length * 0.95)].toFixed(1),
      max: intervals.at(-1).toFixed(1),
      gains: increments.map((v) => v.toFixed(2)),
    })
  }
  assert.equal(first.stars, 3)
  assert.match(first.points, /SS.*97\.30/)
  console.log(
    'Full reveal',
    first,
    await page.evaluate(() => performance.getEntriesByName('bisect:weighing')[0]?.detail),
  )
  await retry()
  await button('Settings').click()
  await button('Low').click()
  await button('Close').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => { window.panAudio = [] })
  await slice()
  await stage(2)
  await button('Skip weighing').click()
  await page.waitForFunction(() => window.panAudio[0]?.ended, null, {
    timeout: 1000,
  })
  assert.deepEqual(await results(), first)
  assert.deepEqual(await page.evaluate(() => window.panAudio), [audio[0]])
  assert.equal(
    await page.locator('.scale').evaluate((e) => e.getAnimations({ subtree: true }).length),
    0,
  )
  console.log('Low quality, reduced motion and skip verified')
  if (await page.locator('#scene').getAttribute('data-cut')) {
    await retry()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    // A plane through both ellipsoid centers bisects each density layer.
    await page.locator('#scene').evaluate((canvas) => {
      const cut = JSON.parse(canvas.dataset.cut)
      const [x, y] = cut.fruit.core
      const length = Math.hypot(x, y)
      cut.plane = [y / length, -x / length, 0, 0]
      canvas.dataset.cut = JSON.stringify(cut)
    })
    await page.keyboard.press('l')
    const perfect = await results()
    assert.deepEqual(perfect.weights, ['2135.53 g', '2135.53 g'])
    assert.equal(perfect.gap, 'Gap 0.00 g')
    assert.match(perfect.points, /PERFECT.*100\.00/)
    assert.equal(perfect.stars, 3)
    assert.equal(perfect.best, first.best)
    await retry()
    await page.keyboard.press('l')
    await button('Skip weighing').click()
    assert.deepEqual(await results(), perfect)
    console.log('Perfect reveal, skip and replay verified')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
