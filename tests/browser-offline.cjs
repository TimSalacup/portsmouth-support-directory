// Isolated DOM/CSS checks, not a full React render. Install Playwright or set PLAYWRIGHT_MODULE.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const root = path.join(__dirname, '..')
;(async () => {
 const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] })
 try {
 const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' })
 await page.setContent('<style>*{box-sizing:border-box}body{margin:0}#panel{height:160px;overflow:auto}#long{height:1000px}</style><div style="height:400px"></div><div id="panel" tabindex="0"><div id="record">Short record</div></div><button id="return">Return</button><div style="height:1500px"></div>')
 const module = fs.readFileSync(path.join(root, 'src/segment-navigation.mjs'), 'utf8').replace(/^export /gm, '')
 await page.addScriptTag({ content: module + '\nwindow.api={attachSegmentNavigation,lockDocumentScroll};' })
 const result = await page.evaluate(async () => {
  const panel = document.getElementById('panel')
  const assertions=[]
  window.scrollTo(0,300)
  const oldBody=document.body.getAttribute('style'), oldRoot=document.documentElement.getAttribute('style')
  const before=panel.getBoundingClientRect();const release=window.api.lockDocumentScroll()
  const locked=panel.getBoundingClientRect()
  assertions.push(document.body.style.position==='fixed' && Math.abs(before.left-locked.left)<1 && Math.abs(before.top-locked.top)<1)
  release();release()
  assertions.push((document.body.getAttribute('style')||'')===(oldBody||'') && (document.documentElement.getAttribute('style')||'')===(oldRoot||'') && window.scrollY===300)
  return { assertions, lockState: {body:document.body.getAttribute('style'),root:document.documentElement.getAttribute('style'),y:window.scrollY,oldBody,oldRoot} }
 })
 assert.ok(result.assertions.every(Boolean), JSON.stringify(result))
 console.log('PASS actual DOM module: scroll-lock geometry and idempotent restoration')
 const css=fs.readFileSync(path.join(root,'src/index.css'),'utf8').replace('@import "tailwindcss";','')
 for(const [width,height] of [[320,568],[390,844],[768,600],[1440,900],[800,360]]) {
  await page.setViewportSize({width,height})
  const mobile=width<640
  await page.setContent(`<style>*{box-sizing:border-box}.p-8{padding:32px}.rounded-2xl{border-radius:16px}${css}</style><main class="directory-content"><div class="directory-grid has-selection is-open"><ul class="category-list"><li class="category-slot is-selected" style="grid-row:1;grid-column:1"><button class="category-card p-8"><span class="category-title">Mental Wellbeing Resources</span></button></li></ul><section class="category-detail is-visible" style="grid-row:${mobile?2:1};grid-column:${mobile?1:'2 / -1'}"><p class="segment-status">Mental Wellbeing Resources · 1 / 9</p><div class="segment-window has-content-below"><div class="segment-scroll" tabindex="0"><article class="segment-content"><h2>Long record</h2><p>${'Long content '.repeat(400)}</p><a href="#contact">Contact</a></article></div></div><div class="detail-controls"><button class="previous-segment">Previous</button><button class="return-button">Return</button></div><button class="next-segment">Next</button></section></div></main><div style="height:1500px"></div>`)
  const geometry=await page.evaluate(()=>{const card=document.querySelector('.is-selected').getBoundingClientRect(),detail=document.querySelector('.category-detail').getBoundingClientRect();const mobile=innerWidth<640;const rowTop=mobile?card.top:Math.min(card.top,detail.top-52);const total=Math.max(card.bottom,detail.bottom+52)-rowTop;window.scrollTo(0,scrollY+rowTop-Math.max(12,(innerHeight-total)/2));const button=document.querySelector('.return-button').getBoundingClientRect(),next=document.querySelector('.next-segment').getBoundingClientRect(),scroller=document.querySelector('.segment-scroll');return {fits:button.bottom<=innerHeight&&button.top>=0&&next.bottom<=innerHeight,scrolls:scroller.scrollHeight>scroller.clientHeight&&scroller.clientHeight>40,noHorizontal:document.documentElement.scrollWidth<=innerWidth}})
  assert.ok(geometry.fits&&geometry.scrolls&&geometry.noHorizontal,JSON.stringify({width,height,geometry}))
  console.log('PASS isolated actual CSS: controls visible and long record scrollable',width,height)
 }
 } finally { await browser.close() }
})().catch(error=>{console.error(error);process.exitCode=1})
