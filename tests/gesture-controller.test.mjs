import assert from 'node:assert/strict'
import { attachSegmentNavigation } from '../src/segment-navigation.mjs'
class Target extends EventTarget {
 clientHeight=400; scrollHeight=400; _top=0; values={}; style={setProperty:(key,value)=>{this.values[key]=value}}
 get scrollTop(){return this._top} set scrollTop(value){this._top=Math.max(0,Math.min(this.scrollHeight-this.clientHeight,value))}
 focus(){} scrollBy({top}){this.scrollTop+=top} setPointerCapture(){} hasPointerCapture(){return false}
 closest(){return null}
}
const media=Object.assign(new EventTarget(),{matches:true})
globalThis.window={matchMedia:()=>media}
let resize
 globalThis.ResizeObserver=class {constructor(callback){resize=callback}observe(){}disconnect(){}}
globalThis.requestAnimationFrame=fn=>setTimeout(()=>fn(performance.now()),1)
globalThis.cancelAnimationFrame=clearTimeout
const panel=new Target(), view=new Target(), steps=[]
const api=attachSegmentNavigation(view,n=>{steps.push(n);panel.style.setProperty("--segment-offset","0px")},{eventTarget:panel,hasPrevious:true,hasNext:true})
function emit(type,props){const e=new Event(type,{cancelable:true});for(const [k,v]of Object.entries(props))Object.defineProperty(e,k,{value:v});panel.dispatchEvent(e);return e}
const wheel=deltaY=>emit('wheel',{deltaY,deltaX:0,deltaMode:0})
const offset=()=>parseFloat(panel.values['--segment-offset'])||0
wheel(140);assert.equal(offset(),-140)
wheel(-70);assert.equal(offset(),-70)
await new Promise(r=>setTimeout(r,200));assert.deepEqual(steps,[]);assert.equal(offset(),0)
wheel(150);wheel(100);assert.equal(offset(),-250)
await new Promise(r=>setTimeout(r,200));assert.deepEqual(steps,[1])
emit('pointerdown',{button:0,isPrimary:true,pointerId:1,clientY:20,clientX:20})
emit('pointermove',{pointerId:1,clientY:280,clientX:20});assert.equal(offset(),260)
emit('pointerup',{pointerId:1});assert.deepEqual(steps,[1,-1])
wheel(120)
emit('pointerdown',{button:0,isPrimary:true,pointerId:2,clientY:20,clientX:20})
emit('pointerup',{pointerId:2})
assert.equal(offset(),0,'A click after a wheel peek must settle the pending offset')
view.scrollHeight=1200;wheel(700);assert.equal(view.scrollTop,700);assert.equal(offset(),0)
wheel(200);assert.equal(view.scrollTop,800);assert.equal(offset(),-100)
wheel(-100);assert.equal(offset(),0);wheel(-60);assert.equal(view.scrollTop,740)
view.scrollTop=800;wheel(230);resize();assert.equal(offset(),-230);emit('pointercancel',{});assert.equal(offset(),0)
api.step(-1);assert.deepEqual(steps,[1,-1,-1])
wheel(300);api.destroy();await new Promise(r=>setTimeout(r,200));assert.deepEqual(steps,[1,-1,-1])
console.log('PASS controller event integration: continuous travel, reversal, majority settlement, pointer drag, nested reading, resize, buttons, reduced motion and disposal')
