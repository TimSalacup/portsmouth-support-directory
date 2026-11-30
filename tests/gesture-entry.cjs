// Run against the actual Vite entry point after npm ci and npm run dev.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',args:['--no-sandbox']})
 try {
 for(const width of [390,1024,1440]){
 const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'})
 await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5173')
 const card=page.locator('.category-card').first();await card.scrollIntoViewIfNeeded();await card.click()
 await page.waitForSelector('.directory-grid.is-open')
 const panel=page.locator('.segment-window')
 await panel.evaluate(el=>{const s=el.querySelector('.segment-pane:not([inert]) .segment-scroll');s.scrollTop=s.scrollHeight})
 const box=await panel.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
 await page.mouse.wheel(0,box.height*.3);await page.waitForTimeout(35)
 assert.ok(Math.abs(await panel.evaluate(el=>parseFloat(el.style.getPropertyValue('--segment-offset'))))>0)
 await page.waitForTimeout(230);assert.match(await page.locator('.segment-status').textContent(),/1 \/ 9/)
 await page.mouse.wheel(0,box.height*.7);await page.waitForTimeout(230)
 assert.match(await page.locator('.segment-status').textContent(),/2 \/ 9/)
 assert.equal(await panel.evaluate(el=>el.style.getPropertyValue('--segment-offset')),'0px')
 await page.getByRole('button',{name:'Previous segment',exact:true}).click()
 await page.waitForTimeout(50);assert.match(await page.locator('.segment-status').textContent(),/1 \/ 9/)
 await page.keyboard.press('Escape');await page.waitForSelector('.directory-grid:not(.has-selection)')
 assert.equal(await card.evaluate(el=>el===document.activeElement),true)
 assert.notEqual(await page.evaluate(()=>document.body.style.position),'fixed')
 await page.close();console.log('PASS actual entry: open, peek, majority settle, arrows, Escape/focus, scroll release',width)
 }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
