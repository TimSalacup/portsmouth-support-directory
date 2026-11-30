import assert from 'node:assert/strict'
import fs from 'node:fs'
import {attachSegmentNavigation} from '../src/segment-navigation.mjs'
import data from '../src/directory-data.json' with {type:'json'}
class Target extends EventTarget {
 clientHeight=400;clientWidth=300;scrollHeight=400;_top=0;values={};captured=false
 style={setProperty:(key,value)=>{this.values[key]=value}}
 get scrollTop(){return this._top}set scrollTop(v){this._top=Math.max(0,Math.min(this.scrollHeight-this.clientHeight,v))}
 closest(){return null}focus(){}hasPointerCapture(){return this.captured}
 releasePointerCapture(){this.captured=false;emit('lostpointercapture',{target:this})}
 setPointerCapture(){if(!this.captured){this.captured=true;emit('lostpointercapture',{target:child})}}
}
const panel=new Target(),view=new Target(),child=new Target(),steps=[]
let onResize
const media=Object.assign(new EventTarget(),{matches:true})
globalThis.window=Object.assign(new EventTarget(),{matchMedia:()=>media})
globalThis.ResizeObserver=class {constructor(fn){onResize=fn}observe(){}disconnect(){}}
globalThis.requestAnimationFrame=fn=>setTimeout(()=>fn(performance.now()),1)
globalThis.cancelAnimationFrame=clearTimeout
const api=attachSegmentNavigation(view,n=>{steps.push(n);panel.style.setProperty('--segment-offset','0px')},{eventTarget:panel,hasPrevious:true,hasNext:true})
function emit(type,props={}){const event=new Event(type,{cancelable:true});for(const [key,value]of Object.entries(props))Object.defineProperty(event,key,{value});panel.dispatchEvent(event);return event}
const offset=()=>parseFloat(panel.values['--segment-offset'])||0
const down=(target=child)=>emit('pointerdown',{target,button:0,pointerType:'touch',isPrimary:true,pointerId:9,clientX:50,clientY:350})
const move=y=>emit('pointermove',{target:panel,pointerId:9,clientX:50,clientY:y})
const up=()=>emit('pointerup',{pointerId:9})
down();move(270);assert.equal(offset(),-80,'Implicit child capture loss must not erase the peek')
move(230);assert.equal(offset(),-120,'Tracking must continue while finger stays down')
move(290);assert.equal(offset(),-60,'A phone swipe can reverse before release')
up();assert.equal(offset(),0);assert.deepEqual(steps,[])
down();move(100);assert.equal(offset(),-250)
panel.clientHeight=320;onResize();assert.equal(offset(),-200,'Height-only resize preserves the visible proportion')
move(80);assert.equal(offset(),-220);up();assert.deepEqual(steps,[1])
// A touch beginning on a link remains a tap if it does not become a drag.
await new Promise(r=>setTimeout(r,410))
const link=new Target();link.closest=selector=>selector==='a'?link:null
down(link);up();assert.equal(emit('click',{target:link}).defaultPrevented,false)
down(link);move(250);assert.equal(offset(),-100);up();assert.equal(emit('click',{target:link}).defaultPrevented,true)
view.scrollHeight=1000;down();move(250);assert.equal(view.scrollTop,100);assert.equal(offset(),0);up()
view.scrollTop=view.scrollHeight;down();move(250);assert.equal(offset(),-100)
panel.captured=false;emit('lostpointercapture',{target:panel});assert.equal(offset(),0,'Actual panel capture loss cancels safely')
api.destroy()
const source=fs.readFileSync(new URL('../src/App.jsx',import.meta.url),'utf8')
const definition=source.match(/const categories = (\[[\s\S]*?\n\])/)[1].replace(/categoryImage\d+/g,'null')
const categories=Function('return '+definition)()
assert.equal(new Set(categories.map(c=>c.id)).size,12)
for(const category of categories){assert.ok(data[category.id]?.length);category.title='Any renamed display label';assert.ok(data[category.id]?.length)}
assert.match(source,/segments=\{directoryData\[categories\[selectedIndex\]\.id\]\}/)
assert.match(source,/Smoking, Alcohol, Weight Management, Drug  and Substance Abuse/)
console.log('PASS faithful touch capture transfer, continuous/reversing peek, majority release, height resize, link taps/swipes, long reading, own capture loss and all 12 stable category IDs')
