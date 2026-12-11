import assert from 'node:assert/strict'
import test from 'node:test'
import { attachSegmentNavigation } from '../src/segment-navigation.mjs'

const media = Object.assign(new EventTarget(), { matches: true })
globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => media })

function setup({ overflow = 300, previous = true, next = true } = {}) {
  const panel = Object.assign(new EventTarget(), { clientHeight: 280, focus() {} })
  let scrollTop = 0, offset = 0, clock = 0, frame, resize
  globalThis.ResizeObserver = class {
    constructor(callback) { resize = callback }
    observe() {}
    disconnect() {}
  }
  globalThis.requestAnimationFrame = callback => { frame = callback; return 1 }
  globalThis.cancelAnimationFrame = () => { frame = null }
  const view = {
    clientHeight: 280, clientWidth: 300, scrollHeight: 280 + overflow,
    closest() { return null },
    getBoundingClientRect() { return { left: 0, right: 308 } },
    get scrollTop() { return scrollTop },
    set scrollTop(value) { scrollTop = Math.max(0, Math.min(overflow, Math.round(value))) },
  }
  panel.style = { setProperty: (name, value) => { offset = parseFloat(value) } }
  const commits = []
  const api = attachSegmentNavigation(view, direction => { commits.push(direction) }, {
    eventTarget: panel, hasPrevious: previous, hasNext: next,
  })
  function emit(type, props, delay = 100) {
    clock += delay
    const event = new Event(type, { cancelable: true })
    Object.defineProperty(event, 'timeStamp', { value: clock })
    for (const [key, value] of Object.entries(props)) Object.defineProperty(event, key, { value })
    panel.dispatchEvent(event)
  }
  const down = (y, x = 40) => emit('pointerdown', {
    button: 0, pointerId: 1, pointerType: 'touch', isPrimary: true, clientY: y, clientX: x, target: view,
  })
  const drag = (y, x = 40, delay) => emit('pointermove', { pointerId: 1, clientY: y, clientX: x }, delay)
  const up = delay => emit('pointerup', { pointerId: 1 }, delay)
  const cancel = () => emit('pointercancel', { pointerId: 1 })
  const resizeTo = size => { panel.clientHeight = size; resize() }
  const finishAnimation = () => frame?.(performance.now() + 300)
  return { view, commits, down, drag, up, cancel, resizeTo, finishAnimation, offset: () => offset, destroy: api.destroy }
}

test('overflow reads to the final line, then the same swipe can advance', () => {
  const h = setup()
  h.view.scrollTop = 250
  h.down(240)
  h.drag(210.4)
  h.drag(200)
  assert.equal(h.view.scrollTop, 290)
  assert.equal(h.offset(), 0, 'Rounding is not slide movement while more text remains')
  h.drag(175)
  assert.equal(h.view.scrollTop, 300)
  assert.equal(h.offset(), -24, 'Only the movement past the last line peeks into the next listing')
  h.drag(90)
  assert.ok(h.offset() < -140)
  assert.deepEqual(h.commits, [], 'Do not change service while the finger is held')
  h.up()
  assert.deepEqual(h.commits, [1])
  h.destroy()
})

test('a second swipe at the bottom works, including beside the inner scrollbar', () => {
  const h = setup()
  h.view.scrollTop = 270
  h.down(220); h.drag(190); h.up()
  assert.equal(h.view.scrollTop, 300)
  h.down(225, 304); h.drag(125, 304); h.up()
  assert.deepEqual(h.commits, [1])
  h.destroy()
})

test('a brief peek snaps back, and a fast reversal reads the same listing again', () => {
  const h = setup()
  h.view.scrollTop = 300
  h.down(180); h.drag(160); h.up()
  assert.deepEqual(h.commits, [])
  assert.equal(h.view.scrollTop, 300)
  h.down(180); h.drag(160)
  assert.equal(h.offset(), -32)
  h.drag(195)
  assert.equal(h.offset(), 0)
  assert.equal(h.view.scrollTop, 285)
  h.up()
  assert.deepEqual(h.commits, [])
  h.destroy()
})

test('short listings keep one-to-one travel, and the final listing has no next pane', () => {
  const short = setup({ overflow: 0 })
  short.down(220); short.drag(120)
  assert.equal(short.offset(), -100)
  short.drag(60); short.up()
  assert.deepEqual(short.commits, [1])
  short.destroy()
  const last = setup({ next: false })
  last.view.scrollTop = 270
  last.down(220); last.drag(40); last.up()
  assert.equal(last.view.scrollTop, 300)
  assert.deepEqual(last.commits, [])
  last.destroy()
})

test('a quick flick can advance after the last line with less than half visible', () => {
  const h = setup()
  h.view.scrollTop = 270
  h.down(220)
  h.drag(190, 40, 30)
  assert.equal(h.offset(), 0, 'A quick scroll through text is not a flick between listings')
  h.drag(165, 40, 25)
  assert.equal(h.offset(), -40)
  h.up(10)
  assert.deepEqual(h.commits, [1])
  h.destroy()
})

test('a pause, a reversal, or a cancellation does not turn a peek into an advance', () => {
  const h = setup()
  h.view.scrollTop = 300
  h.down(220); h.drag(190, 40, 20); h.up(150)
  h.down(220); h.drag(190, 40, 20); h.drag(199, 40, 10); h.up(5)
  h.down(220); h.drag(190, 40, 20); h.cancel(); h.up(5)
  assert.deepEqual(h.commits, [])
  h.destroy()
  const short = setup({ overflow: 0 })
  short.down(220); short.drag(190, 40, 20); short.up(5)
  assert.deepEqual(short.commits, [])
  short.destroy()
})

test('a backward edge flick keeps the chosen destination during an animated resize', () => {
  media.matches = false
  const h = setup()
  try {
    h.down(50); h.drag(80, 40, 30); h.up(5)
    assert.deepEqual(h.commits, [], 'The animation settles before committing')
    h.resizeTo(260)
    h.finishAnimation()
    assert.deepEqual(h.commits, [-1])
  } finally {
    h.destroy()
    media.matches = true
  }
})
