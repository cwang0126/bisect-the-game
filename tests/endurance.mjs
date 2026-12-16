import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

// Run separately from the interactive regression suite to avoid GPU contention.
const url = process.env.GAME_URL || 'http://127.0.0.1:4173/'
const cycles = Number(process.env.CYCLES || 3)
const items = ['watermelon', 'apple', 'carrot', 'avocado', 'banana']
const only = process.env.ITEM
assert.ok(!only || items.includes(only))
assert.ok(Number.isSafeInteger(cycles) && cycles >= 2)
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
const round = (n) => Math.round(n * 10) / 10
function stats(intervals) {
  const sorted = intervals.slice().sort((a, b) => a - b)
  return {
    frames: sorted.length,
    fps: round(1000 * sorted.length / sorted.reduce((a, b) => a + b, 0)),
    p95: round(sorted[Math.floor(sorted.length * .95)]),
    p99: round(sorted[Math.floor(sorted.length * .99)]),
    over50ms: sorted.filter(ms => ms > 50).length,
  }
}

try {
  for (const item of only ? [only] : items) {
    const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1280, height: 720 } })
    page.setDefaultTimeout(12000)
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.text().includes('Too many active WebGL contexts'))
        errors.push(msg.text())
    })
    const cdp = await page.context().newCDPSession(page)
    const ready = () => page.locator('#scene[data-ready=true]').waitFor()
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    await page.goto(new URL('?item=' + item, url).href)
    await ready()
    const renderer = await page.evaluate(() => {
      const gl = document.querySelector('#scene').getContext('webgl2')
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
    })
    console.log(browser.version(), renderer, item)
    if (process.env.LOW) {
      await click('Settings')
      await click('Low')
      await click('Close')
      await ready()
    }
    const phases = { separation: [], weighing: [], review: [] }
    const memory = []
    let expected
    for (let cycle = 1; cycle <= cycles; cycle++) {
      if (item === 'banana') await click('Top view T')
      await page.evaluate(() => {
        window.samples = { separation: [], weighing: [], review: [] }
        window.dragging = false
        let previous, last
        function frame(now) {
          const stage = document.querySelector('.scale')?.dataset.stage
          const phase = window.dragging ? 'review'
            : stage === '1' || stage === '2' ? 'weighing'
            : !stage && document.querySelector('#scene')?.dataset.ready === 'false' ? 'separation' : ''
          if (phase && phase === previous && now > last) window.samples[phase].push(now - last)
          previous = phase
          last = now
          window.nextFrame = requestAnimationFrame(frame)
        }
        window.nextFrame = requestAnimationFrame(frame)
      })
      const across = item === 'banana'
      await page.mouse.move(across ? 80 : 640, across ? 360 : 125)
      await page.keyboard.down('Space')
      await page.mouse.move(across ? 1200 : 640, across ? 360 : 540, { steps: 8 })
      await page.keyboard.up('Space')
      await page.locator('.scale[data-stage=result]').waitFor()
      const result = await page.locator('.scale').innerText()
      if (cycle === 1) expected = result
      assert.equal(result, expected)
      await click('Review')
      await page.locator('.reference[aria-busy=false]').waitFor()
      await click('Density')
      const box = await page.locator('.review-stage canvas').boundingBox()
      await page.mouse.move(box.x + box.width * .25, box.y + box.height * .5)
      await page.mouse.down()
      await page.evaluate(() => { window.dragging = true })
      await page.mouse.move(box.x + box.width * .75, box.y + box.height * .7, { steps: 45 })
      await page.mouse.up()
      const sample = await page.evaluate(() => {
        cancelAnimationFrame(window.nextFrame)
        const separation = performance.getEntriesByName('bisect:separation').at(-1)
        return { times: window.samples, latency: separation?.duration }
      })
      for (const phase of Object.keys(phases)) {
        assert.ok(sample.times[phase].length > 0, phase)
        phases[phase].push(...sample.times[phase])
      }
      await page.locator('.review .active').click()
      await ready()
      assert.equal(await page.locator('.review, .scale').count(), 0)
      assert.equal(await page.locator('canvas').count(), 2)
      assert.ok(page.workers().length <= (item === 'watermelon' ? 0 : 1))
      await cdp.send('HeapProfiler.collectGarbage')
      const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage')
      const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters')
      const measurement = {
        cycle, heapMiB: round(usedSize / 1048576), backingMiB: round(backingStorageSize / 1048576),
        nodes, jsEventListeners, separationMs: round(sample.latency),
      }
      assert.ok(Number.isFinite(measurement.separationMs))
      memory.push(measurement)
      console.log(JSON.stringify(measurement))
    }
    console.log(item, 'P95 separation ms', memory.map(m => m.separationMs).sort((a,b) => a - b)[Math.floor(cycles * .95)])
    console.log(item, JSON.stringify(Object.fromEntries(
      Object.entries(phases).map(([phase, times]) => [phase, stats(times)]),
    )))
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
