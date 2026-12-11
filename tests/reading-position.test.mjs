import assert from 'node:assert/strict'
import test from 'node:test'
import { activeReadingIndex, observeReadingPosition } from '../src/reading-position.mjs'

test('the reading line follows uneven listings in both directions', () => {
  const sections = [0, 500, 565, 1050]
  assert.deepEqual([0, 320, 478, 548, 580, 500, 400].map(
    top => activeReadingIndex(sections, top, 300, 1200),
  ), [0, 0, 1, 2, 2, 1, 0])
})

test('a short last listing counts at the bottom even below the reading line', () => {
  assert.equal(activeReadingIndex([0, 380, 680], 407, 300, 750), 1)
  assert.equal(activeReadingIndex([0, 380, 680], 449.5, 300, 750), 2)
  assert.equal(activeReadingIndex([0, 380, 680], 465, 300, 750), 2)
  assert.equal(activeReadingIndex([0, 40], 0, 300, 300), 0)
  assert.equal(activeReadingIndex([], 0, 300, 300), 0)
})

test('the observer updates on native scroll and reflow without intercepting either', () => {
  const frames = new Map(), updates = []
  let nextFrame = 0, onResize, disconnected = false
  globalThis.ResizeObserver = class {
    constructor(fn) { onResize = fn }
    observe() {}
    disconnect() { disconnected = true }
  }
  globalThis.requestAnimationFrame = fn => { frames.set(++nextFrame, fn); return nextFrame }
  globalThis.cancelAnimationFrame = id => frames.delete(id)
  const flush = () => {
    for (const [id, fn] of frames) { frames.delete(id); fn() }
  }
  const viewport = Object.assign(new EventTarget(), {
    clientTop: 1, clientHeight: 300, scrollHeight: 980, scrollTop: 0,
    getBoundingClientRect: () => ({ top: 110 }),
  })
  const list = { children: [0, 400, 720].map(top => ({
    getBoundingClientRect: () => ({ top: 111 + top - viewport.scrollTop }),
  })) }
  const stop = observeReadingPosition(viewport, list, index => updates.push(index))
  assert.deepEqual(updates, [0])
  viewport.scrollTop = 402
  const nativeScroll = new Event('scroll', { cancelable: true })
  viewport.dispatchEvent(nativeScroll)
  viewport.dispatchEvent(new Event('scroll'))
  assert.equal(nativeScroll.defaultPrevented, false)
  assert.equal(frames.size, 1)
  flush()
  assert.deepEqual(updates, [0, 1])
  viewport.clientHeight = 578
  onResize()
  flush()
  assert.deepEqual(updates, [0, 1, 2])
  viewport.scrollTop = 0
  viewport.dispatchEvent(new Event('scroll'))
  flush()
  assert.deepEqual(updates, [0, 1, 2, 0])
  viewport.dispatchEvent(new Event('scroll'))
  stop()
  assert.equal(frames.size, 0)
  assert.equal(disconnected, true)
  viewport.dispatchEvent(new Event('scroll'))
  assert.equal(frames.size, 0)
})
