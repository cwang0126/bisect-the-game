import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
const url = process.env.GAME_URL || 'http://127.0.0.1:5173/'
const ready = (page) => page.waitForSelector('#scene[data-ready=true]', { timeout: 8000 })
async function page(mobile) {
  const p = await browser.newPage({
    locale: 'zh-CN',
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    hasTouch: mobile,
    isMobile: mobile,
  })
  p.on('pageerror', (err) => errors.push(err))
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await p.goto(new URL('?level=1-1', url).href)
  await ready(p)
  return p
}
async function result(p, skip = false) {
  if (skip) await p.getByText('跳过称重').click({ timeout: 3500 })
  await p.getByText('再切一次').waitFor({ timeout: 9500 })
  const visible = await p.locator('.tray canvas').evaluateAll((trays) =>
    trays.map((tray) => {
      const pixels = tray.getContext('2d').getImageData(0, 0, tray.width, tray.height).data
      return pixels.some((v, i) => i % 4 === 3 && v > 0)
    }),
  )
  assert.deepEqual(visible, [true, true])
  const grams = await p.locator('output').allTextContents()
  assert.equal(grams.length, 2)
  for (const weight of grams) assert.match(weight, /^\d+\.\d{2} g$/)
  const [a, b] = grams.map((v) => Math.round(parseFloat(v) * 100))
  assert.equal(a + b, 427106)
  assert.ok((await p.locator('.machine b').innerText()).includes((Math.abs(a - b) / 100).toFixed(2)))
  console.log('Mass and difference verified', grams)
  await p.getByText('再切一次').click()
  await ready(p)
  return Math.abs(a - b)
}
try {
  const p = await page(false)
  const frames = await p.evaluate(
    () =>
      new Promise((resolve) => {
        const intervals = []
        let start = performance.now(),
          last = start
        function tick(now) {
          if (now > last) intervals.push(now - last)
          last = now
          if (now - start < 2200) requestAnimationFrame(tick)
          else resolve(intervals)
        }
        requestAnimationFrame(tick)
      }),
  )
  console.log(
    'Desktop idle FPS, P95 ms',
    Math.round((frames.length * 1000) / frames.reduce((a, b) => a + b)),
    frames.sort((a, b) => a - b)[Math.floor(frames.length * 0.95)].toFixed(2),
  )
  const click = (label) => p.getByRole('button', { name: label, exact: true }).click({ timeout: 3000 })
  await click('操作说明')
  await click('知道了')
  await click('设置')
  await click('流畅')
  await click('关闭')
  await click('关闭音效')
  await click('开启音效')
  await click('观察')
  await p.mouse.move(530, 300)
  await p.mouse.down()
  await p.mouse.move(620, 345, { steps: 5 })
  await p.mouse.up()
  await p.mouse.wheel(0, 40)
  await click('俯视 T')
  await click('重置视角 R')
  await click('摆放')
  const aim = p.locator('#aim')
  // Three sparse mouse positions should form a continuous arc to the aim dot.
  await p.mouse.move(100, 330)
  await p.keyboard.down('Space')
  const arc = await p.evaluate(async () => {
    const scene = document.querySelector('#scene')
    for (const [clientX, clientY] of [
      [200, 180],
      [300, 330],
    ]) {
      scene.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX, clientY }))
    }
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const ctx = document.querySelector('#trail').getContext('2d')
    return [
      [200, 255],
      [200, 180],
      [300, 330],
    ].map(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3])
  })
  assert.ok(arc[0] > 0 && arc[1] === 0 && arc[2] > 0)
  await p.keyboard.press('Escape')
  await p.keyboard.up('Space')
  assert.ok(await aim.isHidden())
  assert.equal(
    await p.locator('#trail').evaluate((c) => c.getContext('2d').getImageData(200, 255, 1, 1).data[3]),
    0,
  )
  await p.mouse.move(520, 250)
  await p.keyboard.down('Space')
  for (const x of [520, 535]) {
    await p.mouse.move(x, 250)
    await p.waitForTimeout(150)
    const box = await aim.boundingBox()
    assert.ok(box && box.x + box.width / 2 === x && box.y + box.height / 2 === 250)
  }
  await p.keyboard.up('Space')
  assert.ok(await aim.isHidden())
  await p.getByRole('button', { name: '旋转', exact: true }).waitFor({ timeout: 2500 })
  for (const button of ['left', 'right']) {
    await p.mouse.move(640, 290)
    await p.mouse.down({ button })
    await p.mouse.move(703, 345, { steps: 6 })
    await p.mouse.up({ button })
    await p.waitForTimeout(200)
    await ready(p)
    console.log(button, 'drag settled')
  }
  await click('主页')
  await click('重新开始')
  await ready(p)
  async function pacedCut(interval) {
    await p.mouse.move(600, 220)
    await p.keyboard.down('Space')
    for (let x = 600; x <= 760; x += 16) {
      await p.mouse.move(x, 220)
      if (x < 760) await p.waitForTimeout(interval)
    }
    await p.keyboard.up('Space')
  }
  await pacedCut(75)
  await p.getByText(/再快一点/).waitFor({ timeout: 1250 })
  await pacedCut(36)
  await result(p, true)
  assert.equal(await p.locator('#trail').getAttribute('data-sweep'), null)
  async function centerCut(skip, reverse = false) {
    await p.mouse.move(640, reverse ? 500 : 100)
    await p.keyboard.down('Space')
    await p.mouse.move(640, reverse ? 490 : 110)
    await p.mouse.move(640, reverse ? 100 : 500, { steps: 4 })
    await p.keyboard.up('Space')
    await p.waitForSelector('#trail[data-sweep]', { timeout: 750 })
    const angle = Number(await p.locator('#trail').getAttribute('data-sweep'))
    assert.ok(Math.abs(angle - ((reverse ? -1 : 1) * Math.PI) / 2) < 0.01)
    return result(p, skip)
  }
  const baseline = await centerCut(true)
  assert.equal(await centerCut(false, true), baseline)
  await click('摆放')
  await click('旋转')
  await p.mouse.move(640, 280)
  await p.mouse.down()
  // Reproduce a burst of pointer samples within one physics step.
  await p.evaluate(() => {
    const canvas = document.querySelector('#scene')
    for (let x = 641; x <= 800; x++)
      canvas.dispatchEvent(
        new PointerEvent('pointermove', {
          clientX: x,
          clientY: 280,
          pointerId: 1,
          pointerType: 'mouse',
          buttons: 1,
        }),
      )
  })
  await p.mouse.up()
  await p.waitForTimeout(150)
  await ready(p)
  assert.notEqual(await centerCut(true), baseline)
  await p.close()
  const m = await page(true)
  const c = await m.context().newCDPSession(m)
  const touch = (type, ...pts) =>
    c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  await touch('touchStart', [95, 341], [242, 364])
  await touch('touchMove', [107, 372], [278, 410])
  await touch('touchEnd')
  await m.getByRole('button', { name: '重置视角 R' }).tap()
  async function touchCut() {
    await touch('touchStart', [195, 199])
    await touch('touchMove', [195, 320])
    await touch('touchMove', [195, 570])
    await touch('touchEnd')
    return result(m)
  }
  const mobileBaseline = await touchCut()
  await m.getByRole('button', { name: '摆放', exact: true }).tap()
  await m.getByRole('button', { name: '旋转', exact: true }).tap()
  await touch('touchStart', [195, 365])
  await touch('touchMove', [300, 365])
  await touch('touchEnd')
  await m.waitForTimeout(150)
  await ready(m)
  await m.getByRole('button', { name: '切割', exact: true }).tap()
  assert.notEqual(await touchCut(), mobileBaseline)
  assert.deepEqual(errors, [])
  console.log('Browser flows passed')
} finally {
  await browser.close()
}
