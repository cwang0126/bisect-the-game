import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const url = process.env.GAME_URL || 'http://127.0.0.1:5173/'
const errors = []

async function swipeVertical(page, x) {
  await page.waitForSelector('#scene[data-ready=true]')
  await page.mouse.move(x, 110)
  await page.keyboard.down('Space')
  await page.mouse.move(x, 580, { steps: 9 })
  await page.keyboard.up('Space')
}

try {
  // 1. Desktop zh-CN: Setup validation, 2-team Quick Match secrecy, reload recovery at every phase,
  //    live leader, skip-team, multi-team Review switching, and JSON export/import.
  const page = await browser.newPage({
    locale: 'zh-CN',
    viewport: { width: 1280, height: 720 },
    acceptDownloads: true,
  })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (err) => errors.push(String(err)))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().includes('Too many active WebGL contexts'))
      errors.push(msg.text())
  })

  await page.goto(url)
  await page.locator('.menu-view').waitFor()
  assert.equal(await page.locator('.lang-pill').count(), 0, 'Language toggle must live only in Settings')
  const dev = await page.evaluate(() => !!document.querySelector('script[src="/@vite/client"]'))

  await page.getByRole('button', { name: /本地多人/ }).click()
  await page.locator('.match-view').waitFor()
  assert.ok(await page.locator('.match-view').evaluate((el) => el.scrollWidth <= el.clientWidth))

  // Uneven roster validation (3 players into 2 teams must be rejected).
  await page.getByRole('button', { name: '随机分组' }).click()
  await page.getByRole('button', { name: '+ 加一人' }).click()
  await page.locator('.match-banner.error').waitFor()
  assert.match(await page.locator('.match-banner.error').innerText(), /整除/)
  assert.equal(await page.locator('.start-match-btn').isDisabled(), true)
  // Adding 1 more makes 4 players / 2 teams valid.
  await page.getByRole('button', { name: '+ 加一人' }).click()
  assert.equal(await page.locator('.match-banner.error').count(), 0)
  await page.getByRole('button', { name: '立即随机分队' }).click()
  assert.equal(await page.locator('.team-card .member-row').count(), 4)

  // Check lineup preview when rounds < teamSize (2 teams x 3 players, 2 rounds, shuffle).
  await page.getByRole('button', { name: '手动分组' }).click()
  await page.getByRole('button', { name: '增加每队人数' }).click() // 2 -> 3
  await page.getByRole('button', { name: '减少轮数' }).click() // 3 -> 2
  await page.getByRole('button', { name: '随机轮换' }).click()
  await page.locator('.preview-table').waitFor()
  assert.equal(await page.locator('.preview-table tbody tr').count(), 2)

  // Default pool selects all 20 items; deselecting all must be rejected.
  await page.getByRole('tab', { name: /快捷赛/ }).click()
  assert.equal(await page.locator('.pool-chips button[aria-pressed="true"]').count(), 20)
  await page.getByRole('button', { name: '取消全选', exact: true }).click()
  await page.locator('.match-banner.error').waitFor()
  assert.equal(await page.locator('.start-match-btn').isDisabled(), true)
  // Clicking Select all restores all 20 items, then narrow to Watermelon only for deterministic E2E.
  await page.getByRole('button', { name: '全选', exact: true }).click()
  assert.equal(await page.locator('.pool-chips button[aria-pressed="true"]').count(), 20)
  await page.getByRole('button', { name: '取消全选', exact: true }).click()
  await page.locator('.pool-chips').getByRole('button', { name: '西瓜', exact: true }).click()
  await page.getByRole('button', { name: '减少轮数' }).click() // 3 -> 2
  await page.getByRole('button', { name: '减少轮数' }).click() // 2 -> 1
  assert.equal(await page.locator('.start-match-btn').isEnabled(), true)

  // Start match -> Handoff for Team 1 with live left-side Leaderboard.
  await page.locator('.start-match-btn').click()
  await page.locator('[data-phase="handoff"]').waitFor()
  assert.equal(await page.locator('#scene').count(), 0)
  assert.match(await page.locator('.handoff-card').innerText(), /红队[\s\S]*Player 1/)
  await page.locator('.match-leaderboard').waitFor()
  assert.equal(await page.locator('.match-leaderboard .lb-row').count(), 2)
  assert.equal(await page.locator('.handoff-toast').count(), 0)

  // Reload during handoff: must land cleanly on same handoff with zero leak.
  await page.reload()
  await page.locator('[data-phase="handoff"]').waitFor()
  assert.match(await page.locator('.handoff-card').innerText(), /红队[\s\S]*Player 1/)

  // Ready -> Active blind turn for Team 1 (pre-settled immediately + live leaderboard visible).
  await page.getByRole('button', { name: '准备好了' }).click()
  await page.waitForSelector('#scene[data-ready=true]')
  await page.locator('.match-leaderboard').waitFor()
  await page.waitForTimeout(350)
  const beforeReloadMs = Number(await page.locator('.timer').getAttribute('data-remaining-ms'))

  // Reload mid-turn -> must land behind opaque paused mask with remaining time preserved!
  await page.reload()
  await page.locator('[data-phase="paused-mask"]').waitFor()
  await page.getByRole('button', { name: '继续操作' }).click()
  await page.waitForSelector('#scene[data-ready=true]')
  const afterReloadMs = Number(await page.locator('.timer').getAttribute('data-remaining-ms'))
  assert.ok(afterReloadMs <= beforeReloadMs + 1200, `Timer should not reset on reload (${beforeReloadMs} -> ${afterReloadMs})`)

  // Verify real-time leaderboard sits cleanly below the top-left Logo with zero overlap.
  const logoBox = await page.locator('.logo').boundingBox()
  const lbBox = await page.locator('.match-leaderboard').boundingBox()
  assert.ok(logoBox && lbBox, 'Logo and leaderboard must be visible during turn')
  assert.ok(
    lbBox.y >= logoBox.y + logoBox.height - 1,
    `Leaderboard (y=${lbBox.y}) must sit below logo bottom (${logoBox.y + logoBox.height})`,
  )

  // Team 1 performs real center swipe -> cut animation plays and settles on board (no Scale shown!), then transitions to Team 2 handoff with pop-up toast!
  await swipeVertical(page, 640)
  await page.waitForSelector('#scene[data-ready=false]')
  assert.equal(await page.locator('.scale').count(), 0)
  await page.locator('[data-phase="handoff"]').waitFor({ timeout: 10000 })
  assert.equal(await page.locator('#scene').count(), 0)
  assert.equal(await page.locator('.scale').count(), 0)
  assert.equal(await page.locator('[data-phase="turn-locked"]').count(), 0)
  await page.locator('.handoff-toast').waitFor()
  const toastText = await page.locator('.handoff-toast').innerText()
  assert.match(toastText, /请换人|交接设备/)
  assert.ok(!/\d+\.\d\d\s*g/.test(toastText), 'Handoff toast must never leak weights')

  const handoff2 = await page.locator('.handoff-card').innerText()
  assert.match(handoff2, /蓝队[\s\S]*Player 2/)
  assert.ok(!handoff2.includes('红队'), 'Team 2 handoff card must not mention Team 1')

  // Left leaderboard marks Red Team as done (✓) without leaking any score/weights!
  const lbTextBeforeReveal = await page.locator('.match-leaderboard').innerText()
  assert.match(lbTextBeforeReveal, /红队[\s\S]*✓/)
  assert.ok(!/\d+\.\d\d/.test(lbTextBeforeReveal), 'Leaderboard must not leak unrevealed round scores in PK mode')

  // Reload during Team 2 handoff -> stays on Team 2 handoff, Team 1 cannot re-slice!
  await page.reload()
  await page.locator('[data-phase="handoff"]').waitFor()
  assert.match(await page.locator('.handoff-card').innerText(), /蓝队[\s\S]*Player 2/)

  // Team 2 plays an off-center cut -> settles on board, then jumps straight to weighing-only batch reveal (zero cut replay screen)!
  await page.getByRole('button', { name: '准备好了' }).click()
  await swipeVertical(page, 735)
  await page.locator('.live-leader').waitFor({ timeout: 10000 })
  await page.locator('.scale').waitFor()
  assert.equal(await page.locator('.reveal-bar').count(), 0, 'Batch reveal must show weighing only, no cut replay bar')
  assert.equal(await page.locator('.live-leader').getAttribute('data-revealed'), '0')

  // Skip Team 1 weigh-in -> locked Scale + live leader & left leaderboard update to Red Team.
  await page.getByRole('button', { name: '跳过本队' }).click()
  await page.locator('.scale[data-stage="result"]').waitFor()
  assert.match(await page.locator('.scale .loss').innerText(), /无损耗/)
  assert.equal(await page.locator('.live-leader').getAttribute('data-revealed'), '1')
  assert.match(await page.locator('.live-leader').innerText(), /红队/)
  assert.equal(await page.locator('.match-leaderboard').getAttribute('data-revealed'), '1')
  assert.equal(await page.locator('.match-leaderboard .lb-tag.revealed').count(), 1)

  // Next team -> Team 2 weigh-in -> skip Team 2 -> live leader still Red Team & both scores shown in leaderboard.
  await page.getByRole('button', { name: '下一队' }).click()
  await page.getByRole('button', { name: '跳过本队' }).click()
  await page.locator('.scale[data-stage="result"]').waitFor()
  assert.equal(await page.locator('.live-leader').getAttribute('data-revealed'), '2')
  assert.match(await page.locator('.live-leader').innerText(), /红队/)
  assert.equal(await page.locator('.match-leaderboard .lb-tag.revealed').count(), 2)

  // Proceed to Round Results -> verify standings and reload idempotency (no double-scoring).
  await page.getByRole('button', { name: '查看本轮排名' }).click()
  await page.locator('[data-phase="round-result"]').waitFor()
  const roundBoard = await page.locator('[data-phase="round-result"]').innerText()
  assert.match(roundBoard, /红队[\s\S]*\+1 胜/)
  assert.match(roundBoard, /蓝队[\s\S]*\+0 胜/)

  const standingsBefore = await page.locator('.board-table').nth(1).innerText()
  await page.reload()
  await page.locator('[data-phase="round-result"]').waitFor()
  const standingsAfter = await page.locator('.board-table').nth(1).innerText()
  assert.equal(standingsAfter, standingsBefore, 'Reloading settled round must not double-score')

  // Open multi-team Review and switch between Red Team and Blue Team cuts!
  await page.getByRole('button', { name: '复盘本轮刀法' }).click()
  await page.waitForSelector('.reference[aria-busy=false]')
  const redWeights = await page.locator('.review-weights b').allTextContents()
  assert.equal(await page.locator('.review-team-btn').count(), 2)
  await page.locator('.review-team-btn').nth(1).click()
  await page.waitForSelector('.reference[aria-busy=false]')
  const blueWeights = await page.locator('.review-weights b').allTextContents()
  assert.notDeepEqual(blueWeights, redWeights, 'Switching teams in Review must update cut weights')
  await page.getByRole('button', { name: '返回成绩' }).click()

  // Finish to Match Summary.
  await page.getByRole('button', { name: '查看最终颁奖' }).click()
  await page.locator('[data-phase="summary"]').waitFor()
  assert.match(await page.locator('[data-phase="summary"]').innerText(), /最终冠军[\s\S]*红队/)
  console.log('Verified 2-team secrecy, reload recovery, live leader, skip-team, and multi-team Review')

  // 2. JSON Save Export, Corrupted Import Protection, and Valid Import Recovery (SAVE-01).
  await page.getByRole('button', { name: '主菜单' }).click()
  await page.locator('.menu-view').waitFor()
  await page.getByRole('button', { name: '设置' }).click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出存档' }).click()
  const download = await downloadPromise
  const exportPath = path.join(os.tmpdir(), 'bisect-test-export-' + Date.now() + '.json')
  await download.saveAs(exportPath)
  const exportedRaw = await readFile(exportPath, 'utf8')
  const exportedObj = JSON.parse(exportedRaw)
  assert.equal(exportedObj.app, 'bisect')
  assert.equal(exportedObj.version, 2)
  assert.equal(exportedObj.matchHistory.length, 1)
  assert.equal(exportedObj.matchHistory[0].winnerName, '红队')

  // Corrupted import must be rejected and preserve existing storage.
  const badPath = path.join(os.tmpdir(), 'bisect-test-bad-' + Date.now() + '.json')
  await writeFile(badPath, JSON.stringify({ app: 'bisect', version: 99, levels: {} }), 'utf8')
  const storedBeforeBad = await page.evaluate(() => localStorage.getItem('bisect:save:v1'))
  await page.getByTestId('save-import-input').setInputFiles(badPath)
  await page.locator('.save-msg.err').waitFor()
  const storedAfterBad = await page.evaluate(() => localStorage.getItem('bisect:save:v1'))
  assert.equal(storedAfterBad, storedBeforeBad, 'Invalid import must not alter existing save')

  // Wipe localStorage, reload, then import the exported JSON -> history restored cleanly!
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.locator('.menu-view').waitFor()
  await page.getByRole('button', { name: '设置' }).click()
  await page.getByTestId('save-import-input').setInputFiles(exportPath)
  await page.locator('.save-msg.ok').waitFor()
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await page.getByRole('button', { name: /本地多人/ }).click()
  await page.locator('.history-card').waitFor()
  assert.match(await page.locator('.history-card').innerText(), /历史战绩（1 场）/)

  // Verify Settings "Reset progress" two-step confirmation clears match history & progress cleanly.
  await page.getByRole('button', { name: '设置' }).click()
  await page.getByRole('button', { name: '重置进度', exact: true }).click()
  await page.locator('.reset-confirm').waitFor()
  await page.getByRole('button', { name: '确认清空', exact: true }).click()
  await page.locator('.save-msg.ok').waitFor()
  await page.locator('.dialog .close button').click()
  assert.equal(await page.locator('.history-card').count(), 0, 'Reset progress must clear match history')
  await page.reload()
  await page.locator('.match-view').waitFor()
  assert.equal(await page.locator('.history-card').count(), 0, 'Cleared history must stay empty after reload')
  console.log('Verified JSON export, corrupted-import rejection, valid import recovery, and Settings reset progress')

  // 3. 3-team x 2-player Shuffle PK with Timeout, Skip-Round, Starting-Team Rotation, and Tiebreaker!
  await page.goto(new URL('?view=match&matchTime=3', url).href)
  await page.locator('.match-view').waitFor()
  if (dev) {
    // Discard prior summary activeMatch if shown.
    const discard = page.getByRole('button', { name: '放弃旧局' })
    if (await discard.count()) await discard.click()

    await page.getByRole('tab', { name: /团队赛/ }).click()
    await page.getByRole('button', { name: '增加队伍' }).click() // 2 -> 3 teams (each 2 players)
    // Set 2 rounds so each team's 2 members play once in Shuffle order!
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '减少轮数' }).click() // 5 -> 2
    await page.getByRole('button', { name: '随机轮换' }).click()
    // Keep Watermelon only for predictable real swipes.
    await page.getByRole('button', { name: '取消全选', exact: true }).click()
    await page.locator('.pool-chips').getByRole('button', { name: '西瓜', exact: true }).click()
    await page.locator('.start-match-btn').click()

    const playedByTeam = new Map([
      ['红队', new Set()],
      ['蓝队', new Set()],
      ['绿队', new Set()],
    ])

    // Round 1: starts with 红队 -> 红队 slices (wins +1), 蓝队 times out, 绿队 times out.
    await page.locator('[data-phase="handoff"]').waitFor()
    const r1First = await page.locator('.handoff-team').innerText()
    assert.match(r1First, /红队/)
    for (let t = 0; t < 3; t++) {
      await page.locator('[data-phase="handoff"]').waitFor({ timeout: 12000 })
      const teamLabel = (await page.locator('.handoff-team span').innerText()).trim()
      const playerLabel = (await page.locator('.handoff-player').innerText()).trim()
      playedByTeam.get(teamLabel)?.add(playerLabel)
      await page.getByRole('button', { name: '准备好了' }).click()
      if (teamLabel === '红队') {
        await swipeVertical(page, 640)
      }
      // Others let 3s timer expire! Next phase is either next team's handoff or batch reveal.
      if (t < 2) await page.locator('[data-phase="handoff"]').waitFor({ timeout: 12000 })
      else await page.locator('.live-leader').waitFor({ timeout: 12000 })
    }
    // Use Skip Round directly!
    await page.getByRole('button', { name: '跳过整轮' }).click()
    await page.locator('[data-phase="round-result"]').waitFor()
    assert.match(await page.locator('[data-phase="round-result"]').innerText(), /本轮第一：[\s\S]*红队/)

    // Round 2: starting team MUST rotate to 蓝队! 蓝队 slices (wins +1), 红队 & 绿队 time out -> 红队 1W, 蓝队 1W, 绿队 0W!
    await page.getByRole('button', { name: '进入第 2 轮' }).click()
    await page.locator('[data-phase="handoff"]').waitFor()
    const r2First = await page.locator('.handoff-team').innerText()
    assert.match(r2First, /蓝队/, 'Starting team must rotate to Blue Team in Round 2')
    // Left leaderboard must already reflect Round 1 standings (红队 1胜)!
    assert.match(await page.locator('.match-leaderboard').innerText(), /红队[\s\S]*1胜/)
    for (let t = 0; t < 3; t++) {
      await page.locator('[data-phase="handoff"]').waitFor({ timeout: 12000 })
      const teamLabel = (await page.locator('.handoff-team span').innerText()).trim()
      const playerLabel = (await page.locator('.handoff-player').innerText()).trim()
      playedByTeam.get(teamLabel)?.add(playerLabel)
      await page.getByRole('button', { name: '准备好了' }).click()
      if (teamLabel === '蓝队') {
        await swipeVertical(page, 640)
      }
      if (t < 2) await page.locator('[data-phase="handoff"]').waitFor({ timeout: 12000 })
      else await page.locator('.live-leader').waitFor({ timeout: 12000 })
    }
    await page.getByRole('button', { name: '跳过整轮' }).click()
    await page.locator('[data-phase="round-result"]').waitFor()

    // Every team's 2 members must have both appeared across the 2 shuffled rounds!
    for (const [tName, seen] of playedByTeam.entries()) {
      assert.equal(seen.size, 2, `${tName} must cycle both members across 2 shuffled rounds`)
    }

    // Tiebreaker must include ONLY the 2 tied teams (红队 & 蓝队), excluding 绿队!
    await page.getByRole('button', { name: /进入加赛第 1 轮（2 队）/ }).click()
    const tbTeams = []
    for (let t = 0; t < 2; t++) {
      await page.locator('[data-phase="handoff"]').waitFor()
      const teamLabel = (await page.locator('.handoff-team span').innerText()).trim()
      tbTeams.push(teamLabel)
      await page.getByRole('button', { name: '准备好了' }).click()
      // Give 蓝队 center cut (640) and 红队 off-center cut (735) so 蓝队 wins tiebreaker!
      await swipeVertical(page, teamLabel === '蓝队' ? 640 : 735)
      if (t === 0) await page.locator('[data-phase="handoff"]').waitFor()
      else await page.locator('.live-leader').waitFor()
    }
    assert.deepEqual(tbTeams.sort(), ['红队', '蓝队'], 'Tiebreaker must exclude non-tied Green Team')
    await page.getByRole('button', { name: '跳过整轮' }).click()
    await page.locator('[data-phase="round-result"]').waitFor()
    await page.getByRole('button', { name: '查看最终颁奖' }).click()
    await page.locator('[data-phase="summary"]').waitFor()
    const summaryText = await page.locator('[data-phase="summary"]').innerText()
    assert.match(summaryText, /蓝队/)
    assert.match(summaryText, /加赛决胜/)
    assert.match(summaryText, /加赛 #1/)
    console.log('Verified 3x2 shuffle cycle, rotation, timeout, skip-round, and 2-team tiebreaker')
  } else {
    // Production MUST ignore dev ?matchTime=3 and show default 45s.
    assert.equal((await page.getByTestId('time-limit').innerText()).trim(), '45s')
    console.log('Verified production ignores ?matchTime dev override')
  }
  await page.close()

  // 4. Mobile & compact responsive checks (390x844 en-US, 320x568, 667x375): zero overflow!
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
    m.setDefaultTimeout(12000)
    m.on('pageerror', (err) => errors.push(String(err)))
    m.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    await m.goto(new URL('?view=match', url).href)
    await m.locator('.match-view').waitFor()
    assert.ok(
      await m.locator('.match-view').evaluate((el) => el.scrollWidth <= el.clientWidth),
      `MatchSetup horizontal overflow at ${width}x${height}`,
    )
    if (width === 390) {
      await m.locator('.start-match-btn').click()
      await m.locator('[data-phase="handoff"]').waitFor()
      assert.ok(
        await m.locator('.match-curtain').evaluate((el) => el.scrollWidth <= el.clientWidth),
        `Handoff horizontal overflow at ${width}x${height}`,
      )
    }
    await m.close()
  }

  assert.deepEqual(errors, [])
  console.log('All local multiplayer, secrecy, tiebreaker, save recovery and responsive tests passed')
} finally {
  await browser.close()
}
