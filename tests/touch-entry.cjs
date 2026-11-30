// Actual app + Chromium touch input. Start npm run dev before running this file.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',args:['--no-sandbox']})
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 const page=await context.newPage(), errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5173')
 const title='Smoking, Alcohol, Weight Management, Drug  and Substance Abuse'
 const card=page.getByRole('button',{name:title,exact:true});await card.scrollIntoViewIfNeeded();await card.tap()
 await page.waitForSelector('.directory-grid.is-open')
 assert.match(await page.locator('.segment-status').textContent(),/1 \/ 5/)
 const panel=page.locator('.segment-window')
 await panel.evaluate(el=>{const scroll=el.querySelector('.segment-pane:not([inert]) .segment-scroll');scroll.scrollTop=scroll.scrollHeight})
 const box=await panel.boundingBox(),x=box.x+box.width*.5,y=box.y+box.height*.85
 const cdp=await context.newCDPSession(page)
 const touch=(type,pos)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pos===undefined?[]:[{x,y:pos,id:1}]})
 await touch('touchStart',y);await touch('touchMove',y-box.height*.25);await page.waitForTimeout(30)
 const peek=await panel.evaluate(el=>parseFloat(el.style.getPropertyValue('--segment-offset')))
 assert.ok(peek < -box.height*.15,'The next pane must visibly track before touch release')
 await touch('touchMove',y-box.height*.1);await page.waitForTimeout(30)
 assert.ok(await panel.evaluate(el=>parseFloat(el.style.getPropertyValue('--segment-offset'))) > peek,'Reverse while still touching')
 await touch('touchMove',y-box.height*.7);await touch('touchEnd');await page.waitForTimeout(70)
 assert.match(await page.locator('.segment-status').textContent(),/2 \/ 5/)
 await page.setViewportSize({width:390,height:780});await page.waitForTimeout(80)
 assert.equal(await page.locator('.directory-grid.is-open').count(),1,'Height-only change must not close the listing')
 await page.getByRole('button',{name:'Return',exact:true}).tap();await page.waitForSelector('.directory-grid:not(.has-selection)')
 assert.deepEqual(errors,[])
 console.log('PASS actual phone entry: renamed category, touch peek/reversal before release, majority settling, height-only resize and Return')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
