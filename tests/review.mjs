import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const url = process.env.GAME_URL || 'http://127.0.0.1:5173/'
const errors = []
try {
  for (const item of ['avocado', 'banana', 'watermelon', 'apple', 'carrot']) {
    const mobile = item === 'banana' || item === 'apple'
    const width = mobile ? 390 : 1280
    const height = mobile ? 844 : 720
    const page = await browser.newPage({
      locale: mobile ? 'en-US' : 'zh-CN',
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
    })
    page.setDefaultTimeout(10000)
    const requests = []
    page.on('request', (request) => requests.push(new URL(request.url()).pathname))
    const reviewRequested = () => requests.some((path) => /\/Review[-.]/.test(path))
    page.on('pageerror', (error) => errors.push(error))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    const button = (zh, en) => page.getByRole('button', { name: mobile ? en : zh, exact: true })
    const shot = async (name) => {
      if (process.env.REVIEW_SHOTS)
        await page.screenshot({ path: process.env.REVIEW_SHOTS + '-' + item + '-' + name + '.png' })
    }
    const ready = () => page.waitForSelector('#scene[data-ready=true]')
    const review = button('复盘', 'Review')
    const heat = button('密度热力图', 'Density')
    const diagram = button('切割分析', 'Analysis')
    const cross = item === 'banana'
    await page.goto(new URL('?item=' + item, url).href)
    await ready()
    if (cross) await button('俯视 T', 'Top view T').click()
    const x = width * (item === 'watermelon' ? 0.55 : 0.5)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    if (mobile) {
      const point = (t) => cross ? { x: width * t, y: height / 2 } : { x, y: height * t }
      await touch('touchStart', [point(cross ? 0.06 : 0.18)])
      await touch('touchMove', [point(0.5)])
      await touch('touchMove', [point(cross ? 0.94 : 0.72)])
      await touch('touchEnd', [])
    } else {
      await page.mouse.move(x, height * .18)
      await page.keyboard.down('Space')
      await page.mouse.move(x, height * .72, { steps: 10 })
      await page.keyboard.up('Space')
    }
    const skip = button('跳过称重', 'Skip weighing')
    await skip.waitFor()
    assert.equal(await review.count(), 0)
    if (item !== 'watermelon') await skip.click()
    await review.waitFor()
    assert.equal(requests.includes('/ink-rind.jpg'), item === 'watermelon')
    assert.equal(reviewRequested(), false)
    const score = await page.locator('.scale').innerText()
    const trays = await page.locator('.scale output').allTextContents()
    await review.click()
    await page.waitForSelector('.reference[aria-busy=false]')
    assert.equal(reviewRequested(), true)
    const weights = await page.locator('.review-weights b').allTextContents()
    assert.deepEqual(weights, cross ? [...trays, '23.81 g'] : trays)
    const guide = await page.locator('.reference').innerText()
    console.log(item, weights, guide)
    if (!cross) assert.match(guide, /\d+\.\d\d mm/)
    await shot('structure')
    await heat.click()
    assert.equal(await heat.getAttribute('aria-pressed'), 'true')
    assert.ok(await page.locator('.review').evaluate((el) =>
      el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight))
    const densities = await page.locator('.tissues b').allTextContents()
    assert.equal(new Set(densities).size, cross || item === 'carrot' ? 1 : densities.length)
    await shot('heat')
    const view = page.locator('.review-stage canvas')
    const before = await view.screenshot()
    const box = await view.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * .7, box.y + box.height * .6, { steps: 5 })
    await page.mouse.up()
    const rotated = await view.screenshot()
    assert.ok(!before.equals(rotated))
    if (mobile) {
      const fingers = (gap) => [-gap, gap].map((dx, id) => ({
        x: box.x + box.width / 2 + dx, y: box.y + box.height / 2, id,
      }))
      await touch('touchStart', fingers(32))
      await touch('touchMove', fingers(60))
      await touch('touchEnd', [])
    } else {
      await page.mouse.wheel(0, -240)
    }
    assert.ok(!rotated.equals(await view.screenshot()))
    await page.locator('.review-stage button').click()
    if (mobile) {
      await page.setViewportSize({ width: 667, height: 375 })
      await shot('landscape')
    }
    assert.ok(await page.locator('.review').evaluate((el) =>
      el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight))
    await diagram.click()
    assert.equal(await page.locator('.review-key').count(), 0)
    await button('内部结构', 'Structure').click()
    assert.ok(await page.locator('.heat-key').isVisible())
    await button('返回成绩', 'Back to results').click()
    assert.equal(await page.locator('.scale').innerText(), score)
    await review.click()
    await diagram.waitFor()
    await page.keyboard.press('Escape')
    await review.click()
    await page.locator('.review .active').click()
    await ready()
    assert.equal(await page.locator('.review, .scale').count(), 0)
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
