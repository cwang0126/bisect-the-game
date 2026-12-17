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
    const width = mobile ? 390 : 1280,
      height = mobile ? 844 : 720
    const page = await browser.newPage({
      locale: mobile ? 'en-US' : 'zh-CN',
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
    })
    page.on('pageerror', (error) => errors.push(error))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    const canvas = page.locator('#scene')
    const ready = () => page.waitForSelector('#scene[data-ready=true]', { timeout: 6000 })
    const button = (zh, en) => page.getByRole('button', { name: mobile ? en : zh, exact: true })
    const link = (zh, en) => page.getByRole('link', { name: mobile ? en : zh, exact: true })
    const cdp = await page.context().newCDPSession(page)
    async function swipe(x1, y1, x2, y2) {
      if (mobile) {
        const touch = (type, points) =>
          cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
        await touch('touchStart', [{ x: x1, y: y1 }])
        await touch('touchMove', [{ x: (x1 + x2) / 2, y: (y1 + y2) / 2 }])
        await touch('touchMove', [{ x: x2, y: y2 }])
        await touch('touchEnd', [])
      } else {
        await page.mouse.move(x1, y1)
        await page.keyboard.down('Space')
        await page.mouse.move(x2, y2, { steps: 10 })
        await page.keyboard.up('Space')
      }
    }
    await page.goto(url)
    await page.evaluate(() => localStorage.setItem('best:banana:42', '99.99'))
    const home = () => button('主页', 'Home').click()
    await page.goto(new URL('?item=banana', url).href)
    await ready()
    assert.match(await page.locator('.level').innerText(), /1-5[\s\S]*70/)
    const best = () => page.evaluate(() => localStorage.getItem('best:banana:v1:42'))
    assert.equal(await best(), null)
    const retry = async () => {
      await button('再切一次', 'Slice again').click()
      await ready()
    }
    async function result(total, cross = false) {
      await button('跳过称重', 'Skip weighing').click({ timeout: 6000 })
      await button('再切一次', 'Slice again').waitFor()
      const grams = await page.locator('output').allTextContents()
      for (const weight of grams) assert.match(weight, /^\d+\.\d{2} g$/)
      const [a, b] = grams.map((g) => Math.round(parseFloat(g) * 100))
      assert.ok(a >= b && b > 0)
      let lost = 0
      let deduction = 0
      if (cross) {
        const loss = await page.locator('.loss').innerText({ timeout: 1500 })
        assert.match(loss, /共 3 块|3 pieces/)
        lost = Math.round(Number(loss.match(/(?:碎块|Scraps) (\d+\.\d{2}) g/)[1]) * 100)
        deduction = Number(loss.match(/(?:−|扣 )(\d+\.\d{2})/)[1])
        assert.ok(lost > 0 && lost <= b)
      } else assert.equal(await page.locator('.loss').count(), 0)
      assert.equal(a + b + lost, total)
      const points = Number((await page.locator('.scoreline h3').innerText()).match(/\d+\.\d+/)[0])
      const base = 95 / (1 + 20 * ((a - b) / (a + b)) ** 2) + 5 / (1 + (a - b) / 100)
      assert.equal(deduction, Number((2 * base * .2 * lost / total).toFixed(2)))
      assert.equal(points, Number((2 * base * (1 - .2 * lost / total)).toFixed(2)))
      const stars = await page.locator('.stars svg:not(.dim)').count()
      console.log(width, { a, b, lost, deduction, points, stars })
      return { a, b, lost, deduction, points, stars }
    }
    const vertical = (x) => swipe(x, height * .18, x, height * .72)
    const horizontal = async (y) => {
      await button('俯视 T', 'Top view T').click()
      await page.waitForTimeout(100)
      await swipe(width * .06, y, width * .94, y)
    }
    await vertical(width / 2)
    const first = await result(18911)
    assert.deepEqual(first, { a: 9834, b: 9077, lost: 0, deduction: 0, points: 185.27, stars: 3 })
    assert.equal(await best(), '185.27')
    await retry()
    await horizontal(height / 2)
    const cross = await result(18911, true)
    assert.deepEqual(cross, { a: 13896, b: 2634, lost: 2381, deduction: 0.47, points: 18.1, stars: 0 })
    await retry()
    await button('设置', 'Settings').click()
    await button('流畅', 'Low').click()
    await button('关闭', 'Close').click()
    await horizontal(height / 2)
    assert.deepEqual(await result(18911, true), cross)
    await retry()
    const snapshot = await canvas.getAttribute('data-cut')
    if (snapshot) {
      const { fruit } = JSON.parse(snapshot)
      assert.equal(fruit.id, 'banana')
      assert.equal(fruit.version, 1)
      assert.equal(fruit.total, 18911)
      assert.equal(fruit.massUnit, 'cg')
      await page.evaluate(() => localStorage.removeItem('best:banana:v1:42'))
      await page.reload()
      await ready()
      await page.keyboard.press('l')
      assert.deepEqual(await result(18911, true), cross)
      assert.equal(await best(), null)
      await retry()
    }
    await home()
    await link('换一根香蕉', 'New banana').click()
    await ready()
    const next = new URL(page.url()).searchParams
    assert.equal(next.get('item'), 'banana')
    assert.ok(next.has('seed') && next.get('seed') !== '42')
    await page.goto(new URL('?item=banana&seed=30346', url).href)
    await ready()
    assert.match(await page.locator('.level').innerText(), /香蕉练习|Practice/)
    if (snapshot) {
      await page.keyboard.press('l')
      await page.waitForTimeout(250)
      assert.equal(await canvas.getAttribute('data-ready'), 'true')
    }
    await horizontal(mobile ? 452 : 403)
    const hard = await result(32448, true)
    assert.deepEqual(hard, mobile
      ? { a: 17692, b: 8628, lost: 6128, deduction: 2.13, points: 54.32, stars: 0 }
      : { a: 17546, b: 8709, lost: 6193, deduction: 2.23, points: 56.07, stars: 0 })
    await retry()
    await vertical(mobile ? 213 : 665)
    assert.equal((await result(32448)).stars, 3)
    assert.equal(await best(), snapshot ? null : '185.27')
    assert.equal(await page.evaluate(() => localStorage.getItem('best:banana:42')), '99.99')
    await retry()
    await home()
    await link('返回物品选择', 'Back to items').click()
    await page.locator('.practice-view').waitFor()
    assert.equal(new URL(page.url()).searchParams.has('seed'), false)
    assert.equal(new URL(page.url()).searchParams.get('view'), 'practice')
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
