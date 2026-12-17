import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

// Run against `pnpm preview` (production build) to validate PWA, offline play, quality invariance, and WebGL recovery.
const url = process.env.GAME_URL || 'http://127.0.0.1:4173/'
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []

async function swipeVertical(page, x = 640, y0 = 125, y1 = 540) {
  await page.mouse.move(x, y0)
  await page.keyboard.down('Space')
  await page.mouse.move(x, y1, { steps: 10 })
  await page.keyboard.up('Space')
}

try {
  const context = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 1280, height: 720 },
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push('console: ' + msg.text())
  })

  // 1. Verify Web App Manifest, icons, and offline-manifest.json
  await page.goto(url)
  const manifestCheck = await page.evaluate(async () => {
    const mRes = await fetch('./manifest.webmanifest')
    const manifest = await mRes.json()
    const iconStatuses = []
    for (const icon of manifest.icons) {
      const r = await fetch(icon.src)
      iconStatuses.push({ src: icon.src, status: r.status, type: r.headers.get('content-type') })
    }
    const oRes = await fetch('./offline-manifest.json')
    const offlineManifest = await oRes.json()
    return { status: mRes.status, manifest, iconStatuses, offlineStatus: oRes.status, offlineManifest }
  })
  assert.equal(manifestCheck.status, 200)
  assert.equal(manifestCheck.manifest.display, 'standalone')
  assert.equal(manifestCheck.manifest.start_url, './')
  for (const ic of manifestCheck.iconStatuses) {
    assert.equal(ic.status, 200, `icon ${ic.src}`)
    assert.ok(ic.type?.includes('image/png'), `icon type ${ic.type}`)
  }
  assert.equal(manifestCheck.offlineStatus, 200)
  assert.ok(manifestCheck.offlineManifest.all.includes('./ink-rind.jpg'))
  assert.ok(manifestCheck.offlineManifest.all.includes('./wood.jpg'))
  assert.ok(manifestCheck.offlineManifest.all.includes('./seaside.jpg'))
  assert.ok(manifestCheck.offlineManifest.all.some((f) => f.includes('slice.worker')))
  assert.ok(manifestCheck.offlineManifest.all.some((f) => f.includes('reference.worker')))
  assert.ok(manifestCheck.offlineManifest.all.some((f) => f.includes('physics')))

  // 2. Wait for Service Worker registration & verified full cache readiness in Settings
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    if (!reg.active) throw new Error('SW not active')
  })
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.locator('.pwa-status[data-offline-ready="true"]').waitFor({ timeout: 15000 })
  const statusText = await page.locator('.pwa-status').innerText()
  assert.ok(statusText.includes('Ready for offline play'), statusText)
  await page.getByRole('button', { name: 'Close', exact: true }).click()

  // 3. Disconnect network completely and verify offline Solo (1-1 + Review) and offline Local Match
  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.menu-primary').waitFor()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  assert.ok((await page.locator('.pwa-status').innerText()).includes('Offline mode'))
  await page.getByRole('button', { name: 'Close', exact: true }).click()

  // 3a. Offline Solo 1-1 + Weighing + 3D Review (including reference worker)
  await page.locator('.menu-primary').click()
  await page.locator('#scene[data-ready="true"]').waitFor()
  await swipeVertical(page, 640)
  await page.locator('.scale[data-stage="result"]').waitFor({ timeout: 15000 })
  const soloOfflineText = await page.locator('.scale').innerText()
  assert.ok(soloOfflineText.includes('97.30'), soloOfflineText)
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  await page.locator('.reference[aria-busy="false"]').waitFor({ timeout: 15000 })
  await page.getByRole('button', { name: 'Back to results', exact: true }).click()
  await page.locator('.scale[data-stage="result"]').waitFor()

  // 3b. Offline Local Multiplayer (2 teams x 1 round -> reveal -> summary)
  await page.goto(new URL('?view=match', url).href, { waitUntil: 'domcontentloaded' })
  await page.locator('.match-shell').waitFor()
  await page.getByRole('tab', { name: /Custom/i }).click()
  while ((await page.getByTestId('rounds-value').innerText()).trim() !== '1') {
    await page.getByRole('button', { name: 'Fewer rounds', exact: true }).click()
  }
  await page.locator('.start-match-btn').click()

  for (let t = 0; t < 2; t++) {
    await page.locator('[data-phase="handoff"]').waitFor()
    await page.locator('.handoff-cta').click()
    await page.locator('#scene[data-ready="true"]').waitFor()
    await swipeVertical(page, t === 0 ? 640 : 615)
  }
  await page.locator('.scale').waitFor({ timeout: 20000 })
  await page.getByRole('button', { name: 'Skip round', exact: true }).click()
  await page.locator('[data-phase="round-result"]').waitFor({ timeout: 15000 })
  await page.locator('[data-phase="round-result"] .active').click()
  await page.locator('[data-phase="summary"]').waitFor({ timeout: 15000 })
  await page.getByRole('button', { name: 'Main menu', exact: true }).click()

  await context.setOffline(false)

  // 4. Quality persistence & Low vs Auto identical physics/scoring invariance
  await page.goto(new URL('?item=apple', url).href)
  await page.locator('#scene[data-ready="true"]').waitFor()
  await swipeVertical(page, 640)
  await page.locator('.scale[data-stage="result"]').waitFor()
  const autoResult = await page.locator('.scale').innerText()

  await page.getByRole('button', { name: 'Slice again', exact: true }).click()
  await page.locator('#scene[data-ready="true"]').waitFor()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('button', { name: 'Low', exact: true }).click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()

  // Reload and verify quality='low' persisted
  await page.reload()
  await page.locator('#scene[data-ready="true"]').waitFor()
  assert.equal(await page.locator('main.light').count(), 1, 'Low quality should persist across reload')
  await swipeVertical(page, 640)
  await page.locator('.scale[data-stage="result"]').waitFor()
  const lowResult = await page.locator('.scale').innerText()
  assert.equal(lowResult, autoResult, 'Low quality must produce identical weights and score')

  // Restore auto quality
  await page.getByRole('button', { name: 'Slice again', exact: true }).click()
  await page.locator('#scene[data-ready="true"]').waitFor()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('button', { name: 'Auto', exact: true }).click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()

  // 5. WebGL context loss & restoration graceful UI
  const prevented = await page.evaluate(() => {
    const canvas = document.querySelector('#scene')
    const ev = new Event('webglcontextlost', { cancelable: true })
    canvas.dispatchEvent(ev)
    return ev.defaultPrevented
  })
  assert.equal(prevented, true, 'webglcontextlost must call preventDefault()')
  await page.getByRole('alertdialog').waitFor()
  assert.ok((await page.getByRole('alertdialog').innerText()).includes('WebGL context lost'))

  await page.evaluate(() => {
    const canvas = document.querySelector('#scene')
    canvas.dispatchEvent(new Event('webglcontextrestored'))
  })
  await page.getByRole('alertdialog').waitFor({ state: 'detached' })

  assert.deepEqual(errors, [])
  console.log('PWA, offline solo + multiplayer, quality persistence/invariance, and WebGL recovery: PASS')
} finally {
  await browser.close()
}
