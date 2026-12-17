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
    async function swipe(x1, y1, x2, y2) {
      if (mobile) {
        await touch('touchStart', [x1, y1])
        await touch('touchMove', [(x1 + x2) / 2, (y1 + y2) / 2])
        await touch('touchMove', [x2, y2])
        await touch('touchEnd')
      } else {
        await page.mouse.move(x1, y1)
        await page.keyboard.down('Space')
        await page.mouse.move(x2, y2, { steps: 9 })
        await page.keyboard.up('Space')
      }
    }
    async function slice(x = viewport.width / 2) {
      await swipe(x, mobile ? 220 : 120, x, mobile ? 620 : 580)
    }
    async function result() {
      try {
        await button('跳过称重', 'Skip weighing').click()
      } catch (error) {
        console.error('Carrot weighing failed', await scene.evaluate((e) => ({ ...e.dataset })), errors)
        throw error
      }
      await button('再切一次', 'Slice again').waitFor()
      const cg = (await page.locator('output').allTextContents()).map((w) =>
        Math.round(parseFloat(w) * 100),
      )
      let lost = 0
      if (await page.locator('.loss').count()) {
        const text = await page.locator('.loss').innerText()
        const match = text.match(/(\d+\.\d{2}) g/)
        if (match) lost = Math.round(Number(match[1]) * 100)
      }
      return {
        cg,
        lost,
        stars: await page.locator('.stars svg:not(.dim)').count(),
        points: parseFloat((await page.locator('.scale h3').innerText()).split(' ')[1]),
      }
    }
    await page.goto(new URL('?item=carrot', url).href)
    await ready()
    assert.equal(new URL(page.url()).searchParams.get('item'), 'carrot')
    assert.match(await page.locator('.level').innerText(), /1-3[\s\S]*52\.5/)
    // A graze past the narrow tip misses cleanly without consuming the cut.
    await swipe(mobile ? 355 : 960, mobile ? 340 : 140, mobile ? 355 : 960, mobile ? 620 : 540)
    await page.getByText(mobile ? /Missed/ : /挥空了/).waitFor()
    assert.equal(await page.locator('#trail').getAttribute('data-sweep'), null)
    assert.equal(await scene.getAttribute('data-ready'), 'true')
    // Geometric midpoint cut demonstrates the thick-end taper bias.
    await slice()
    const mid = await result()
    assert.deepEqual(mid, { cg: [17427, 6634], lost: 0, stars: 0, points: 28.43 })
    const best = () => page.evaluate(() => localStorage.getItem('best:carrot:42'))
    assert.equal(await best(), '28.43')
    assert.equal(await page.evaluate(() => localStorage.getItem('best')), null)
    await retry()
    await button('设置', 'Settings').click()
    await button('流畅', 'Low').click()
    await button('关闭', 'Close').click()
    // Three-star cut shifted toward the thicker crown shoulder under Low graphics.
    const starX = mobile ? 151 : 578
    const expectedStar = mobile
      ? { cg: [12044, 12017], lost: 0, stars: 3, points: 148.4 }
      : { cg: [12036, 12025], lost: 0, stars: 3, points: 149.26 }
    await slice(starX)
    const starCut = await result()
    assert.deepEqual(starCut, expectedStar)
    assert.ok(starCut.points > 135 && starCut.points <= 150)
    assert.equal(await best(), String(expectedStar.points))
    console.log(
      mobile ? 'Carrot touch' : 'Carrot desktop',
      starCut,
      await page.evaluate(() =>
        performance
          .getEntriesByType('measure')
          .filter((e) => e.name.startsWith('bisect'))
          .map((e) => [e.name, e.duration.toFixed(1)]),
      ),
    )
    await retry()
    const snapshot = await scene.getAttribute('data-cut')
    if (snapshot) {
      const saved = JSON.parse(snapshot)
      assert.equal(saved.fruit.id, 'carrot')
      assert.equal(saved.fruit.massUnit, 'cg')
      assert.equal(saved.fruit.total, 24061)
      await page.evaluate(() => localStorage.removeItem('best:carrot:42'))
      await page.reload()
      await ready()
      await button('俯视 T', 'Top view T').click()
      await page.keyboard.press('l')
      assert.deepEqual(await result(), expectedStar)
      assert.equal(await best(), null)
      await retry()
    }
    // Thick shoulder cut, narrow tip cut and oblique cut each conserve total mass.
    await slice(mobile ? 120 : 527)
    const thick = await result()
    assert.equal(thick.cg[0] + thick.cg[1] + thick.lost, 24061)
    assert.ok(thick.cg[0] > 17000 && thick.cg[1] < 7500)
    await retry()
    await slice(mobile ? 257 : 724)
    const tip = await result()
    assert.equal(tip.cg[0] + tip.cg[1] + tip.lost, 24061)
    assert.ok(tip.cg[1] < 3500)
    await retry()
    if (mobile) await swipe(112, 230, 198, 610)
    else await swipe(523, 140, 636, 560)
    const oblique = await result()
    assert.equal(oblique.cg[0] + oblique.cg[1] + oblique.lost, 24061)
    if (!mobile) assert.equal(oblique.stars, 3)
    await retry()
    await home()
    await page.getByRole('link', { name: mobile ? 'New carrot' : '换一根胡萝卜' }).click()
    await ready()
    const next = new URL(page.url()).searchParams
    assert.equal(next.get('item'), 'carrot')
    assert.ok(next.has('seed') && next.get('seed') !== '42')
    // Challenging curved seed: old replay snapshot must not fire; rotation + slice preserves total mass.
    await page.goto(new URL('?item=carrot&seed=1874783856', url).href)
    await ready()
    if (snapshot) {
      await page.keyboard.press('l')
      await page.waitForTimeout(250)
      assert.equal(await scene.getAttribute('data-ready'), 'true')
    }
    await button('摆放', 'Place').click()
    await button('旋转', 'Rotate').click()
    if (mobile) {
      await touch('touchStart', [185, 415])
      await touch('touchMove', [245, 405])
      await touch('touchEnd')
    } else {
      await page.mouse.move(620, 350)
      await page.mouse.down()
      await page.mouse.move(720, 355, { steps: 6 })
      await page.mouse.up()
    }
    await page.waitForTimeout(170)
    await ready()
    await button('切割', 'Slice').click()
    await slice(mobile ? 175 : 610)
    const rotated = await result()
    assert.equal(rotated.cg[0] + rotated.cg[1] + rotated.lost, 29610)
    if (snapshot) assert.ok(Math.abs(JSON.parse(await scene.getAttribute('data-cut')).rotation[1]) > 0.1)
    await retry()
    await home()
    await page.getByRole('link', { name: mobile ? 'Back to items' : '返回物品选择' }).click()
    await page.locator('.practice-view').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('view'), 'practice')
    console.log(
      mobile ? 'Carrot mobile full flow verified' : 'Carrot desktop full flow verified',
      { thick: thick.cg, tip: tip.cg, oblique: oblique.cg, challenging: rotated.cg },
    )
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
