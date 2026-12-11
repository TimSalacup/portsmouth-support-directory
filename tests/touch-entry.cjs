// Actual app + browser. Start npm run dev before running this file.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')

;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] })
  const baseURL = process.env.BASE_URL || 'http://127.0.0.1:5173'
  const errors = []
  async function open(context) {
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(baseURL)
    const card = page.getByRole('button', { name: 'Paediatrics', exact: true })
    await card.scrollIntoViewIfNeeded()
    await card.click()
    await page.waitForSelector('.directory-grid.is-open')
    return page
  }
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 630 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    const phone = await open(context)
    assert.equal(await phone.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches), true)
    const list = phone.getByRole('region', { name: 'Paediatrics listings' })
    const status = phone.locator('.segment-status')
    assert.match(await status.textContent(), /1 \/ 14/)
    assert.equal(await list.getByRole('heading', { level: 2 }).count(), 14)
    assert.equal(await phone.locator('.segment-arrow,.segment-window').count(), 0)
    assert.equal(await list.evaluate(element => getComputedStyle(element).touchAction), 'auto')
    const first = list.locator('.touch-list-item').first()
    assert.match(await first.getByRole('heading', { level: 2 }).textContent(), /Hampshire Specialist CAMHS/)
    assert.ok(await first.evaluate(element => element.offsetHeight) > (await list.boundingBox()).height)
    const website = first.getByRole('link', { name: /hampshirecamhs/ })
    assert.match(await website.getAttribute('href'), /hampshirecamhs/)
    const box = await list.boundingBox(), startY = box.y + box.height * .8
    const fixedStatus = (await status.boundingBox()).y
    const session = await context.newCDPSession(phone)
    const x = box.x + box.width * .55
    async function swipe() {
      const send = (type, y) => session.send('Input.dispatchTouchEvent', { type, touchPoints: y == null ? [] : [{ x, y, id: 1 }] })
      await send('touchStart', startY)
      for (let i = 1; i <= 10; i++) await send('touchMove', startY - box.height * .06 * i)
      await send('touchEnd')
    }
    for (let i = 0; i < 4 && /1 \/ 14$/.test(await status.textContent()); i++) {
      await swipe()
      await phone.waitForTimeout(240)
    }
    assert.doesNotMatch(await status.textContent(), /1 \/ 14$/)
    assert.equal((await status.boundingBox()).y, fixedStatus)
    await list.evaluate(element => { element.scrollTop = element.scrollHeight })
    await phone.waitForFunction(() => document.querySelector('.segment-status').textContent.endsWith('14 / 14'))
    await list.evaluate(element => { element.scrollTop = 0 })
    await phone.waitForFunction(() => document.querySelector('.segment-status').textContent.endsWith('1 / 14'))
    await phone.getByRole('button', { name: 'Return', exact: true }).tap()
    await phone.waitForSelector('.directory-grid:not(.has-selection)')
    await context.close()

    const mouse = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
    const desktop = await open(mouse)
    assert.equal(await desktop.locator('.touch-list-scroll').count(), 0)
    const wheel = desktop.locator('.segment-window')
    await wheel.evaluate(panel => {
      const text = panel.querySelector('.segment-pane:not([inert]) .segment-scroll')
      text.scrollTop = text.scrollHeight
      panel.dispatchEvent(new WheelEvent('wheel', { deltaY: panel.clientHeight * .65, bubbles: true, cancelable: true }))
    })
    await desktop.waitForFunction(() => document.querySelector('.segment-status').textContent.endsWith('2 / 14'))
    assert.match(await wheel.getByRole('heading', { level: 2 }).textContent(), /Barnardo/)
    assert.deepEqual(errors, [])
    console.log('PASS app entry: native long list and counter on touch, desktop wheel preserved')
  } finally {
    await browser.close()
  }
})().catch(error => { console.error(error); process.exitCode = 1 })
