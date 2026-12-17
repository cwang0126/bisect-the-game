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
        console.error('Avocado weighing failed', await scene.evaluate((e) => ({ ...e.dataset })), errors)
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

    await page.goto(new URL('?item=avocado', url).href)
    await ready()
    assert.equal(new URL(page.url()).searchParams.get('item'), 'avocado')
    assert.match(await page.locator('.level').innerText(), /3-3[\s\S]*55/)

    // A miss swipe past the narrow stem neck does not consume the slice.
    await swipe(mobile ? 355 : 960, mobile ? 340 : 140, mobile ? 355 : 960, mobile ? 620 : 540)
    await page.getByText(mobile ? /Missed/ : /挥空了/).waitFor()
    assert.equal(await page.locator('#trail').getAttribute('data-sweep'), null)
    assert.equal(await scene.getAttribute('data-ready'), 'true')

    // Center-screen vertical cut reflects the forward-tipped belly and eccentric pit.
    await slice()
    const mid = await result()
    assert.deepEqual(mid, { cg: [16354, 10155], lost: 0, stars: 0, points: 48.09 })
    const best = () => page.evaluate(() => localStorage.getItem('best:avocado:42'))
    assert.equal(await best(), '48.09')
    assert.equal(await page.evaluate(() => localStorage.getItem('best')), null)
    await retry()

    // Switch to Low graphics and verify a three-star pit-bisecting cut on the 180-point scale.
    await button('设置', 'Settings').click()
    await button('流畅', 'Low').click()
    await button('关闭', 'Close').click()
    const starX = mobile ? 207 : 658
    const expectedStar = mobile
      ? { cg: [13405, 13104], lost: 0, stars: 3, points: 96.51 }
      : { cg: [13296, 13213], lost: 0, stars: 3, points: 99.02 }
    await slice(starX)
    const starCut = await result()
    assert.deepEqual(starCut, expectedStar)
    assert.ok(starCut.points > 90 && starCut.points <= 100)
    assert.equal(await best(), String(expectedStar.points))
    console.log(
      mobile ? 'Avocado touch' : 'Avocado desktop',
      starCut,
      await page.evaluate(() =>
        performance
          .getEntriesByType('measure')
          .filter((e) => e.name.startsWith('bisect'))
          .map((e) => [e.name, e.duration.toFixed(1)]),
      ),
    )
    await retry()

    // Dev-mode local-plane replay must reproduce the exact cut from Top view without overwriting best.
    const snapshot = await scene.getAttribute('data-cut')
    if (snapshot) {
      const saved = JSON.parse(snapshot)
      assert.equal(saved.fruit.id, 'avocado')
      assert.equal(saved.fruit.massUnit, 'cg')
      assert.equal(saved.fruit.total, 26509)
      await page.evaluate(() => localStorage.removeItem('best:avocado:42'))
      await page.reload()
      await ready()
      await button('俯视 T', 'Top view T').click()
      await page.keyboard.press('l')
      assert.deepEqual(await result(), expectedStar)
      assert.equal(await best(), null)
      await retry()
    }

    // Pit-avoiding neck cut, pit-grazing cut, oblique cut, and lengthwise top-view pit-bisecting cut.
    await slice(mobile ? 271 : 763)
    const avoid = await result()
    assert.equal(avoid.cg[0] + avoid.cg[1] + avoid.lost, 26509)
    assert.ok(avoid.cg[1] < 2500)
    await retry()

    await slice(mobile ? 247 : 723)
    const graze = await result()
    assert.equal(graze.cg[0] + graze.cg[1] + graze.lost, 26509)
    assert.ok(graze.cg[1] > 2500 && graze.cg[1] < 6500)
    await retry()

    if (mobile) await swipe(155, 235, 255, 595)
    else await swipe(556, 140, 756, 560)
    const oblique = await result()
    assert.equal(oblique.cg[0] + oblique.cg[1] + oblique.lost, 26509)
    assert.equal(oblique.stars, mobile ? 1 : 2)
    await retry()

    if (!mobile) {
      await button('俯视 T', 'Top view T').click()
      await swipe(440, 360, 860, 360)
      const lengthwise = await result()
      assert.deepEqual(lengthwise, { cg: [13276, 13233], lost: 0, stars: 3, points: 99.49 })
      await retry()
    }

    // Seed practice link creates a new avocado seed.
    await home()
    await page.getByRole('link', { name: mobile ? 'New avocado' : '换一颗牛油果' }).click()
    await ready()
    const next = new URL(page.url()).searchParams
    assert.equal(next.get('item'), 'avocado')
    assert.ok(next.has('seed') && next.get('seed') !== '42')

    // Challenging deep-pit eccentric seed (3846089650, 295.44 g): old replay snapshot must not fire.
    await page.goto(new URL('?item=avocado&seed=3846089650', url).href)
    await ready()
    if (snapshot) {
      await page.keyboard.press('l')
      await page.waitForTimeout(250)
      assert.equal(await scene.getAttribute('data-ready'), 'true')
    }
    await button('摆放', 'Place').click()
    await button('旋转', 'Rotate').click()
    if (mobile) {
      await touch('touchStart', [190, 415])
      await touch('touchMove', [255, 395])
      await touch('touchEnd')
    } else {
      await page.mouse.move(630, 350)
      await page.mouse.down()
      await page.mouse.move(730, 330, { steps: 6 })
      await page.mouse.up()
    }
    await page.waitForTimeout(170)
    await ready()
    await button('切割', 'Slice').click()
    await slice(mobile ? 190 : 620)
    const rotated = await result()
    assert.equal(rotated.cg[0] + rotated.cg[1] + rotated.lost, 29544)
    if (snapshot) assert.ok(Math.abs(JSON.parse(await scene.getAttribute('data-cut')).rotation[1]) > 0.1)
    await retry()

    await home()
    await page.getByRole('link', { name: mobile ? 'Back to items' : '返回物品选择' }).click()
    await page.locator('.practice-view').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('view'), 'practice')
    console.log(
      mobile ? 'Avocado mobile full flow verified' : 'Avocado desktop full flow verified',
      { avoid: avoid.cg, graze: graze.cg, oblique: oblique.cg, challenging: rotated.cg },
    )
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
