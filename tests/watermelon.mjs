import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const url = process.env.GAME_URL || 'http://127.0.0.1:5173/'
const errors = []
try {
  for (const mobile of [false, true]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 }
    const page = await browser.newPage({ locale: 'zh-CN', viewport, hasTouch: mobile, isMobile: mobile })
    page.setDefaultTimeout(7000)
    page.on('pageerror', (e) => errors.push(e))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    const button = (name) => page.getByRole('button', { name, exact: true })
    const scene = page.locator('#scene')
    const ready = () => page.waitForSelector('#scene[data-ready=true]')
    await page.goto(new URL('?seed=2026', url).href)
    await ready()
    assert.match(await page.locator('.logo').getAttribute('src'), /citrus_arc/)
    await button('主页').click()
    assert.match(await page.locator('.title').getAttribute('src'), /citrus_arc/)
    await page.getByText(/编号 2026/).waitFor()
    await button('继续游戏').click()
    const dev = await page.evaluate(() => !!document.querySelector('script[src="/@vite/client"]'))
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, ...points) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      })
    const x = viewport.width / 2
    const y = mobile ? 220 : 95
    const end = mobile ? 600 : 550
    // The extension of this stroke would hit the fruit, but the segment misses.
    if (mobile) {
      await touch('touchStart', [x, 144])
      await touch('touchMove', [x, 255])
      await touch('touchEnd')
    } else {
      await page.mouse.move(120, 300)
      await page.keyboard.down('Space')
      await page.mouse.move(320, 300, { steps: 5 })
      await page.keyboard.up('Space')
    }
    await page.getByText(/挥空了/).waitFor()
    assert.equal(await page.locator('#trail').getAttribute('data-sweep'), null)
    if (mobile) {
      await touch('touchStart', [x, y])
      await touch('touchMove', [x, 330])
      await touch('touchStart', [x, 330], [x + 60, 350])
      await touch('touchMove', [x, 455], [x + 60, 425])
      await touch('touchEnd')
      await button('重置视角 R').tap()
    } else {
      await page.mouse.move(x, y)
      await page.keyboard.down('Space')
      await page.mouse.move(x, 295, { steps: 6 })
      await page.keyboard.press('Escape')
      await page.keyboard.up('Space')
    }
    await page.waitForTimeout(250)
    assert.equal(await scene.getAttribute('data-ready'), 'true')
    assert.equal(await scene.getAttribute('data-cut'), null)
    if (mobile) await touch('touchStart', [x, y])
    else {
      await page.mouse.move(x - 4, y)
      await page.keyboard.down('Space')
      await page.mouse.move(x, y)
      await page.waitForTimeout(140)
    }
    for (let i = 1; i <= 20; i++) {
      const py = y + ((end - y) * i) / 20
      if (mobile) await touch('touchMove', [x, py])
      else await page.mouse.move(x, py)
      await page.waitForTimeout(27)
    }
    // A full crossing must register before the key/finger is released.
    assert.equal(await scene.getAttribute('data-ready'), 'false')
    if (mobile) await touch('touchEnd')
    else await page.keyboard.up('Space')
    if (dev) assert.equal(JSON.parse(await scene.getAttribute('data-stroke')).trigger, 'exit')
    const result = async () => {
      await button('跳过称重').click()
      await button('再切一次').waitFor()
      const grams = await page.locator('output').allTextContents()
      return { grams, score: await page.locator('.scale h3').innerText() }
    }
    const first = await result()
    const metrics = await page.evaluate(() =>
      performance
        .getEntriesByType('measure')
        .filter((e) => e.name.startsWith('bisect'))
        .map((e) => [e.name, e.duration.toFixed(1)]),
    )
    console.log(mobile ? 'Emulated touch' : 'Desktop', first, metrics)
    const cg = first.grams.reduce((a, b) => a + Math.round(parseFloat(b) * 100), 0)
    assert.equal(cg, 423199)
    assert.equal(await page.evaluate(() => localStorage.getItem('best')), null)
    const bestKey = 'best:watermelon:2026'
    assert.ok(await page.evaluate((k) => localStorage.getItem(k), bestKey))
    await button('再切一次').click()
    await ready()
    if (dev) {
      const snapshot = JSON.parse(await scene.getAttribute('data-cut'))
      assert.equal(snapshot.fruit.total, cg)
      assert.equal(snapshot.fruit.seed, 2026)
      await page.evaluate((k) => localStorage.removeItem(k), bestKey)
      await page.reload()
      await ready()
      await page.setViewportSize({ width: viewport.height, height: viewport.width })
      await button('设置').click()
      await button(mobile ? '精细' : '流畅').click()
      await button('关闭').click()
      await button('俯视 T').click()
      await page.keyboard.press('l')
      assert.deepEqual(await result(), first)
      assert.equal(await page.evaluate((k) => localStorage.getItem(k), bestKey), null)
      await button('再切一次').click()
      await ready()
    }
    await button('主页').click()
    await page.getByText('换一颗西瓜').click()
    await ready()
    const other = new URL(page.url()).searchParams.get('seed')
    assert.ok(other && other !== '2026' && other !== '42')
    await button('主页').click()
    await page.getByRole('link', { name: '返回物品选择' }).click()
    await page.locator('.practice-view').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('view'), 'practice')
    console.log(dev ? 'Replay and seed switch verified' : 'Production seed switch verified')
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
