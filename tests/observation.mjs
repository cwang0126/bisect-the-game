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
    const width = mobile ? 390 : 1280
    const height = mobile ? 844 : 720
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
      locale: mobile ? 'en-US' : 'zh-CN',
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.setDefaultTimeout(7000)
    const button = (zh, en) => page.getByRole('button', { name: mobile ? en : zh, exact: true })
    const slider = (zh, en) => page.getByRole('slider', { name: mobile ? en : zh })
    const ready = () => page.waitForSelector('#scene[data-ready=true]')
    const canvas = page.locator('#scene')
    const pose = async () => JSON.parse(await canvas.getAttribute('data-pose'))
    const balance = button('平衡支点', 'Fulcrum')
    const apply = button('启用工具', 'Apply')
    const retract = button('撤回工具', 'Retract')
    const uses = page.locator('.instruments span')
    await page.goto(new URL('?item=carrot&tools=2', url).href)
    await ready()
    const original = await pose()
    await button('观察', 'View').click()
    await balance.click()
    await slider('位置', 'Position').fill('15')
    await button('取消', 'Cancel').click()
    assert.match(await uses.innerText(), /0 \/ /)
    await balance.click()
    await apply.click()
    await retract.waitFor()
    await page.waitForTimeout(620)
    assert.equal(await canvas.getAttribute('data-ready'), 'false')
    if (original) {
      const raised = await pose()
      assert.ok(raised.support[1] > 0.09)
      assert.ok(raised.position[1] > original.position[1] + 0.06)
    }
    await page.keyboard.down('Space')
    assert.equal(await page.locator('#aim').isVisible(), false)
    await page.keyboard.up('Space')
    assert.ok(await retract.isVisible(), 'Space must not withdraw a just-deployed tool')
    await slider('方向', 'Direction').fill('20')
    await slider('位置', 'Position').fill('-10')
    await page.waitForTimeout(300)
    await retract.click()
    assert.equal(await canvas.getAttribute('data-ready'), 'false')
    await ready()
    assert.match(await uses.innerText(), /1 \/ /)
    if (original) assert.equal((await pose()).support, null)

    await button('倾斜菜板', 'Tilt board').click()
    await slider('倾角', 'Slope').fill('0')
    assert.equal(await apply.isDisabled(), true)
    await slider('倾角', 'Slope').fill('8')
    await slider('方向', 'Direction').fill('35')
    await apply.click()
    await page.waitForTimeout(470)
    assert.equal(await canvas.getAttribute('data-ready'), 'false')
    if (original) assert.ok(Math.abs((await pose()).board[2]) > 0.04)
    await retract.click()
    await ready()
    if (original) assert.deepEqual((await pose()).board, [0, 0, 0, 1])
    assert.match(await uses.innerText(), /2 \/ /)
    assert.equal(await balance.isDisabled(), !!original)
    await button('切割', 'Slice').click()
    if (mobile) {
      const cdp = await page.context().newCDPSession(page)
      for (const y of [0.32, 0.49, 0.68]) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: y === 0.32 ? 'touchStart' : 'touchMove',
          touchPoints: [{ x: width / 2, y: height * y }],
        })
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      await page.mouse.move(width / 2, height * 0.22)
      await page.keyboard.down('Space')
      await page.mouse.move(width / 2, height * 0.74, { steps: 8 })
      await page.keyboard.up('Space')
    }
    await button('跳过称重', 'Skip weighing').click()
    const weights = await page.locator('output').allTextContents()
    assert.equal(weights.reduce((s, w) => s + Math.round(parseFloat(w) * 100), 0), 24061)
    await button('再切一次', 'Slice again').click()
    await ready()
    await button('观察', 'View').click()
    assert.match(await uses.innerText(), /0 \/ /)
    assert.ok(await balance.isEnabled())
    console.log('Observation, retraction, cut and retry', width, weights)
    if (!mobile) {
      await page.goto(new URL('?tools=2', url).href)
      await ready()
      await page.mouse.move(640, 350)
      await page.mouse.down()
      await page.mouse.move(735, 350, { steps: 8 })
      // Hold the target through a physics step before releasing the melon.
      await page.waitForTimeout(100)
      await page.mouse.up()
      await page.waitForSelector('#scene[data-ready=true]', { timeout: 12000 })
      const saved = await pose()
      if (saved) assert.ok(saved.position[0] > 0.3)
      await button('观察').click()
      await button('倾斜菜板').click()
      await slider('方向').fill('90')
      await slider('倾角').fill('16')
      await apply.click()
      await retract.waitFor()
      await page.getByText('西瓜已放回菜板').waitFor()
      await ready()
      if (saved) {
        const restored = await pose()
        assert.ok(restored.position.every((v, i) => Math.abs(v - saved.position[i]) < 1e-5))
        assert.ok(restored.rotation.every((v, i) => Math.abs(v - saved.rotation[i]) < 1e-5))
      }
      await uses.waitFor()
      assert.match(await uses.innerText(), /1 \/ /)
      console.log('Drop restores the last stable pose without refunding the tool')
    }
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
