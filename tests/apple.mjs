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
    const page = await browser.newPage({
      viewport,
      locale: mobile ? 'en-US' : 'zh-CN',
      hasTouch: mobile,
      isMobile: mobile,
    })
    page.setDefaultTimeout(8000)
    page.on('pageerror', (e) => errors.push(e))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    const button = (zh, en) => page.getByRole('button', { name: mobile ? en : zh, exact: true })
    const ready = () => page.waitForSelector('#scene[data-ready=true]')
    const home = () => button('主页', 'Home').click()
    const retry = async () => {
      await button('再切一次', 'Slice again').click()
      await ready()
    }
    const scene = page.locator('#scene')
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, ...points) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      })
    async function slice(x = viewport.width / 2) {
      if (mobile) {
        await touch('touchStart', [x, 220])
        await touch('touchMove', [x, 414])
        await touch('touchMove', [x, 610])
        await touch('touchEnd')
      } else {
        await page.mouse.move(x, 90)
        await page.keyboard.down('Space')
        await page.mouse.move(x, 550, { steps: 9 })
        await page.keyboard.up('Space')
      }
    }
    async function result() {
      try {
        await button('跳过称重', 'Skip weighing').click()
      } catch (error) {
        console.error('Apple weighing failed', await scene.evaluate((e) => ({ ...e.dataset })), errors)
        throw error
      }
      await button('再切一次', 'Slice again').waitFor()
      const cg = (await page.locator('output').allTextContents()).map((w) =>
        Math.round(parseFloat(w) * 100),
      )
      return {
        cg,
        stars: await page.locator('.stars svg:not(.dim)').count(),
        points: parseFloat((await page.locator('h3').innerText()).split(' ')[1]),
      }
    }
    await page.goto(new URL('?item=apple', url).href)
    await ready()
    assert.equal(new URL(page.url()).searchParams.get('item'), 'apple')
    assert.match(await page.locator('.level').innerText(), /1-2[\s\S]*42/)
    await slice()
    const first = await result()
    assert.deepEqual(first, { cg: [8591, 7876], stars: 3, points: 110.59 })
    console.log(
      mobile ? 'Apple touch' : 'Apple desktop',
      first,
      await page.evaluate(() =>
        performance.getEntriesByType('measure').map((e) => [e.name, e.duration.toFixed(1)]),
      ),
    )
    const best = () => page.evaluate(() => localStorage.getItem('best:apple:42'))
    assert.equal(await best(), '110.59')
    assert.equal(await page.evaluate(() => localStorage.getItem('best')), null)
    await retry()
    await button('设置', 'Settings').click()
    await button('流畅', 'Low').click()
    await button('关闭', 'Close').click()
    if (mobile) {
      await slice()
      assert.deepEqual(await result(), first)
    } else {
      await slice(636)
      assert.deepEqual(await result(), { cg: [8262, 8205], stars: 3, points: 117.79 })
      assert.equal(await best(), '117.79')
    }
    await retry()
    const snapshot = await scene.getAttribute('data-cut')
    if (snapshot) {
      const saved = JSON.parse(snapshot)
      assert.equal(saved.fruit.id, 'apple')
      assert.equal(saved.fruit.massUnit, 'cg')
      assert.equal(saved.fruit.total, 16467)
      await page.evaluate(() => localStorage.removeItem('best:apple:42'))
      await page.reload()
      await ready()
      await button('俯视 T', 'Top view T').click()
      await page.keyboard.press('l')
      assert.deepEqual(await result(), mobile ? first : { cg: [8262, 8205], stars: 3, points: 117.79 })
      assert.equal(await best(), null)
      await retry()
    }
    await home()
    await page.getByRole('link', { name: mobile ? 'New apple' : '换一颗苹果' }).click()
    await ready()
    const next = new URL(page.url()).searchParams
    assert.equal(next.get('item'), 'apple')
    assert.ok(next.has('seed') && next.get('seed') !== '42')
    await page.goto(new URL('?item=apple&seed=2676017210', url).href)
    await ready()
    if (snapshot) {
      await page.keyboard.press('l')
      await page.waitForTimeout(250)
      assert.equal(await scene.getAttribute('data-ready'), 'true')
    }
    await button('摆放', 'Place').click()
    await button('旋转', 'Rotate').click()
    if (mobile) {
      await touch('touchStart', [195, 414])
      await touch('touchMove', [258, 408])
      await touch('touchEnd')
    } else {
      await page.mouse.move(640, 315)
      await page.mouse.down()
      await page.mouse.move(740, 320, { steps: 6 })
      await page.mouse.up()
    }
    await page.waitForTimeout(170)
    await ready()
    await button('切割', 'Slice').click()
    await slice()
    const rotated = await result()
    assert.equal(rotated.cg[0] + rotated.cg[1], 25407)
    if (snapshot) assert.ok(Math.abs(JSON.parse(await scene.getAttribute('data-cut')).rotation[1]) > 0.1)
    await retry()
    await home()
    await page.getByRole('link', { name: mobile ? 'Back to items' : '返回物品选择' }).click()
    await page.locator('.practice-view').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('view'), 'practice')
    console.log('Apple retry, seed, rotation and return verified')
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
