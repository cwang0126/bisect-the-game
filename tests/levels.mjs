import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const url = process.env.GAME_URL || 'http://127.0.0.1:5173/'
const errors = []

// Verified real user-gesture vertical swipe x coordinates at 1280x720 for all 25 levels.
const campaignPlan = [
  { id: '1-1', goal: '35', x: 640, tools: '∞', timed: false },
  { id: '1-2', goal: '35', x: 640, tools: '∞', timed: false },
  { id: '1-3', goal: '35', x: 630, tools: '∞', timed: false },
  { id: '1-4', goal: '35', x: 700, tools: '∞', timed: false },
  { id: '1-5', goal: '35', x: 580, tools: '∞', timed: false },
  { id: '2-1', goal: '45', x: 620, tools: '3', timed: false },
  { id: '2-2', goal: '45', x: 680, tools: '3', timed: false },
  { id: '2-3', goal: '45', x: 640, tools: '3', timed: false },
  { id: '2-4', goal: '45', x: 640, tools: '2', timed: false },
  { id: '2-5', goal: '45', x: 640, tools: '2', timed: false },
  { id: '3-1', goal: '55', x: 610, tools: '2', timed: false },
  { id: '3-2', goal: '55', x: 705, tools: '2', timed: false },
  { id: '3-3', goal: '55', x: 660, tools: '2', timed: false },
  { id: '3-4', goal: '55', x: 645, tools: '1', timed: false },
  { id: '3-5', goal: '55', x: 650, tools: '1', timed: false },
  { id: '4-1', goal: '65', x: 635, tools: '2', timed: false },
  { id: '4-2', goal: '65', x: 630, tools: '2', timed: false },
  { id: '4-3', goal: '65', x: 660, tools: '1', timed: false },
  { id: '4-4', goal: '65', x: 615, tools: '2', timed: false },
  { id: '4-5', goal: '65', x: 637, tools: '1', timed: false },
  { id: '5-1', goal: '70', x: 640, tools: '1', timed: true },
  { id: '5-2', goal: '70', x: 645, tools: '1', timed: true },
  { id: '5-3', goal: '70', x: 665, tools: '1', timed: true },
  { id: '5-4', goal: '70', x: 638, tools: '1', timed: true },
  { id: '5-5', goal: '70', x: 640, tools: '0', timed: true },
]

try {
  // 1. Desktop zh-CN full menu, lock guard, 15-level sequential 3-star campaign & timer check.
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (err) => errors.push(String(err)))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().includes('Too many active WebGL contexts'))
      errors.push(msg.text())
  })

  const ready = () => page.waitForSelector('#scene[data-ready=true]')
  const btn = (name) => page.getByRole('button', { name, exact: true })

  await page.goto(url)
  await page.locator('.menu-view').waitFor()
  assert.ok(await page.locator('.menu-view').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await page.getByRole('button', { name: /开始闯关 · 1-1/ }).waitFor()
  assert.equal(await page.getByRole('button', { name: /本地多人/ }).isEnabled(), true)

  // Check initial Level Select unlock state: only 1-1 open, 1-2..5-5 locked.
  await page.getByRole('button', { name: /关卡选择/ }).click()
  await page.locator('.levels-view').waitFor()
  assert.equal(await page.locator('[data-level="1-1"]').isEnabled(), true)
  assert.equal(await page.locator('[data-level="1-2"]').isDisabled(), true)
  await page.getByRole('tab', { name: /第二章/ }).click()
  assert.equal(await page.locator('[data-level="2-1"]').isDisabled(), true)
  await page.getByRole('tab', { name: /第三章/ }).click()
  assert.equal(await page.locator('[data-level="3-1"]').isDisabled(), true)
  await page.getByRole('tab', { name: /第四章/ }).click()
  assert.equal(await page.locator('[data-level="4-1"]').isDisabled(), true)
  await page.getByRole('tab', { name: /第五章/ }).click()
  assert.equal(await page.locator('[data-level="5-1"]').isDisabled(), true)

  // Locked direct ?level=2-1 must redirect to Level Select with locked notice.
  await page.goto(new URL('?level=2-1', url).href)
  await page.locator('.locked-banner').waitFor()
  assert.match(await page.locator('.locked-banner').innerText(), /2-1/)
  assert.equal(await page.locator('#scene').count(), 0)

  // Return to Main Menu and start sequential 15-level run with real user swipes.
  await page.getByRole('button', { name: '主菜单' }).click()
  await page.getByRole('button', { name: /开始闯关 · 1-1/ }).click()

  const dev = await page.evaluate(() => !!document.querySelector('script[src="/@vite/client"]'))

  for (let i = 0; i < campaignPlan.length; i++) {
    const step = campaignPlan[i]
    const next = campaignPlan[i + 1]
    await ready()
    const badge = await page.locator('.level').innerText()
    assert.ok(badge.includes(step.id), `Expected level ${step.id} in "${badge}"`)
    assert.ok(badge.includes(step.goal), `Expected goal ${step.goal} in "${badge}"`)

    // Verify finite & zero tool budgets in-game.
    if (step.id === '2-1' || step.id === '3-4' || step.id === '4-4' || step.id === '5-5') {
      await btn('观察').click()
      assert.match(await page.locator('.instruments span').innerText(), new RegExp('0 \\/ ' + step.tools))
      if (step.tools === '0') {
        assert.equal(await btn('平衡支点').isDisabled(), true)
        assert.equal(await btn('倾斜菜板').isDisabled(), true)
      }
      await btn('切割').click()
    }

    // Verify Chapter 5 countdown ticks and pauses while Settings modal is open.
    if (step.timed) {
      await page.locator('.timer').waitFor()
      if (step.id === '5-1') {
        const t0 = Number(await page.locator('.timer').getAttribute('data-remaining-ms'))
        await page.waitForTimeout(350)
        const t1 = Number(await page.locator('.timer').getAttribute('data-remaining-ms'))
        assert.ok(t1 < t0, `Timer should count down (${t0} -> ${t1})`)
        await btn('设置').click()
        const pausedAt = Number(await page.locator('.timer').count())
        assert.equal(pausedAt, 0)
        await page.waitForTimeout(450)
        await btn('关闭').click()
        const t2 = Number(await page.locator('.timer').getAttribute('data-remaining-ms'))
        assert.ok(t1 - t2 < 250, `Timer should pause during settings (${t1} vs ${t2})`)
      }
    } else {
      assert.equal(await page.locator('.timer').count(), 0)
    }

    // Perform real Space + mouse vertical swipe.
    await page.mouse.move(step.x, 110)
    await page.keyboard.down('Space')
    await page.mouse.move(step.x, 580, { steps: 9 })
    await page.keyboard.up('Space')

    await btn('跳过称重').click()
    await btn('再切一次').waitFor()
    const stars = await page.locator('.stars svg:not(.dim)').count()
    const points = (await page.locator('.scale h3').innerText()).trim()
    assert.equal(stars, 3, `Level ${step.id} expected 3 stars, got ${stars} (${points})`)

    const toast = await page.locator('.result-toast').innerText()
    assert.match(toast, /新纪录/)
    if (next) {
      assert.match(toast, new RegExp(next.id))
      await page.getByRole('button', { name: '下一关 ' + next.id }).click()
    }
    console.log(`Cleared ${step.id} (${points}, 3★)`)
  }

  // Reload and verify 75 / 75 stars & records persisted cleanly.
  await page.goto(new URL('?view=levels', url).href)
  await page.locator('.levels-view').waitFor()
  assert.match(await page.locator('.star-counter').innerText(), /75 \/ 75/)
  for (const ch of ['第一章', '第二章', '第三章', '第四章', '第五章']) {
    const tab = page.getByRole('tab', { name: new RegExp(ch) })
    assert.match(await tab.innerText(), /15 \/ 15/)
    await tab.click()
    const cards = page.locator('.level-card')
    assert.equal(await cards.count(), 5)
    for (let k = 0; k < 5; k++) {
      assert.equal(await cards.nth(k).isEnabled(), true)
      assert.equal(await cards.nth(k).locator('.card-stars svg:not(.dim)').count(), 3)
      assert.match(await cards.nth(k).locator('.card-record').innerText(), /最小差/)
    }
  }

  // Timeout check (2s dev override in dev build; verify 20s un-overridden in production).
  await page.goto(new URL('?level=5-5&time=2', url).href)
  await ready()
  if (dev) {
    await page.locator('.timeout-dialog').waitFor({ timeout: 5000 })
    assert.match(await page.locator('.timeout-dialog').innerText(), /时间到[\s\S]*0\.00 分/)
    assert.equal(await page.locator('.timeout-dialog .stars svg:not(.dim)').count(), 0)
    await btn('再切一次').click()
    await ready()
    await page.mouse.move(640, 110)
    await page.keyboard.down('Space')
    await page.mouse.move(640, 580, { steps: 9 })
    await page.keyboard.up('Space')
    await btn('跳过称重').click()
    assert.equal(await page.locator('.stars svg:not(.dim)').count(), 3)
    console.log('Timeout and retry verified')
  } else {
    const remaining = Number(await page.locator('.timer').getAttribute('data-remaining-ms'))
    assert.ok(remaining > 15000, `Production must ignore ?time=2 override (got ${remaining}ms)`)
  }
  await page.close()

  // 2. Mobile en-US + compact viewports (390x844, 320x568, 667x375): Menu, Levels & Quick Practice.
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [667, 375],
  ]) {
    const m = await browser.newPage({
      locale: 'en-US',
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
    })
    m.setDefaultTimeout(10000)
    m.on('pageerror', (err) => errors.push(String(err)))
    m.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    await m.goto(url)
    await m.locator('.menu-view').waitFor()
    assert.ok(
      await m.locator('.menu-view').evaluate((el) => el.scrollWidth <= el.clientWidth),
      `Menu horizontal overflow at ${width}x${height}`,
    )
    // Verify home menu buttons are stacked in a single vertical column (including Quick Practice).
    const menuBoxes = await m.locator('.menu-actions button').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect()
        return { x: Math.round(r.x), y: Math.round(r.y) }
      }),
    )
    assert.equal(menuBoxes.length, 4)
    for (let i = 1; i < menuBoxes.length; i++) {
      assert.ok(menuBoxes[i].y > menuBoxes[i - 1].y, `Menu buttons must stack vertically at ${width}x${height}`)
      assert.ok(Math.abs(menuBoxes[i].x - menuBoxes[0].x) <= 2, `Menu buttons must share one column at ${width}x${height}`)
    }
    if (width === 390) {
      // Quick Practice opens dedicated item selection page, then launches random-seed apple directly.
      await m.getByRole('button', { name: /Quick Practice/ }).click()
      await m.locator('.practice-view').waitFor()
      assert.ok(
        await m.locator('.practice-view').evaluate((el) => el.scrollWidth <= el.clientWidth),
        `Practice view horizontal overflow at ${width}x${height}`,
      )
      assert.equal(await m.locator('.practice-card').count(), 20)
      await m.locator('[data-practice-kind="apple"]').click()
      await m.waitForSelector('#scene[data-ready=true]')
      const sp = new URL(m.url()).searchParams
      assert.equal(sp.get('item'), 'apple')
      assert.ok(sp.has('seed') && sp.get('seed') !== '42')
      assert.match(await m.locator('.level').innerText(), /Practice/)
      await m.goto(url)
      await m.locator('.menu-view').waitFor()
    }
    await m.getByRole('button', { name: /Levels/ }).click()
    await m.locator('.levels-view').waitFor()
    assert.ok(
      await m.locator('.levels-view').evaluate((el) => el.scrollWidth <= el.clientWidth),
      `Levels horizontal overflow at ${width}x${height}`,
    )
    await m.close()
  }

  assert.deepEqual(errors, [])
  console.log('All 25 levels, 5 chapters, unlocks, timer, timeout and responsive menus verified')
} finally {
  await browser.close()
}
