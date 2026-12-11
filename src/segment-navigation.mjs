// Drag/scroll distance is measured in panel pixels, not wheel ticks.
export function settleDirection(offset, height) {
  return height > 0 && Math.abs(offset) > height / 2 ? -Math.sign(offset) : 0
}

const flickWindow = 100 // ms
const flickSpeed = .45 // CSS pixels per ms, before slide gain

export function attachSegmentNavigation(viewport, commit, {
  eventTarget = viewport, hasPrevious = false, hasNext = false, onMoving = () => {},
} = {}) {
  let offset = 0, timer, animation, landing = null, pointer, destroyed = false, moving = false, suppressClickUntil = 0
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const height = () => eventTarget.clientHeight
  const paint = value => {
    offset = value
    eventTarget.style.setProperty('--segment-offset', `${value}px`)
  }
  const markMoving = value => {
    if (moving === value) return
    moving = value
    if (value) eventTarget.focus({ preventScroll: true })
    onMoving(value)
  }
  const readRoom = direction => direction > 0
    ? viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop
    : viewport.scrollTop
  const finish = direction => {
    animation = null
    landing = null
    // Keep the completed transform until React installs the new pane; its layout
    // effect resets the CSS offset before paint, avoiding an old-content flash.
    if (!direction) paint(0)
    else offset = 0
    markMoving(false)
    if (direction && !destroyed) commit(direction)
  }
  const settle = (direction = settleDirection(offset, height())) => {
    clearTimeout(timer)
    if (animation || destroyed) return
    if ((!hasNext && direction > 0) || (!hasPrevious && direction < 0)) direction = 0
    const end = -direction * height(), start = offset
    if (reduced.matches || Math.abs(end - start) < .5) { finish(direction); return }
    landing = direction
    markMoving(true)
    const started = performance.now()
    const tick = now => {
      const progress = Math.min(1, (now - started) / 240)
      paint(start + (end - start) * (1 - (1 - progress) ** 3))
      if (progress < 1) animation = requestAnimationFrame(tick)
      else finish(direction)
    }
    animation = requestAnimationFrame(tick)
  }
  const move = (delta, slideGain = 1) => {
    if (animation || !delta) return
    // If the drag reverses, put the current listing back in view before moving
    // its text. A single event can cross the seam in either direction.
    if (offset && Math.sign(offset) === Math.sign(delta)) {
      const back = Math.sign(delta) * Math.min(Math.abs(delta), Math.abs(offset) / slideGain)
      const remainingOffset = offset - back * slideGain
      paint(Math.abs(remainingOffset) < 1e-6 ? 0 : remainingOffset)
      delta -= back
    }
    // Only distance beyond the reading boundary belongs to the carousel.
    // Do not use the difference between requested and actual scrollTop:
    // browsers can round that value even when the text is far from an edge.
    if (!offset && delta) {
      const direction = Math.sign(delta)
      const room = Math.max(0, readRoom(direction))
      if (room) {
        const reading = Math.min(room, Math.abs(delta))
        viewport.scrollTop += reading * direction
        delta -= reading * direction
      }
    }
    const next = Math.max(hasNext ? -height() : 0, Math.min(hasPrevious ? height() : 0, offset - delta * slideGain))
    if (next !== offset) { markMoving(true); paint(next) }
  }
  const wheel = event => {
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
    event.preventDefault()
    if (animation || pointer) return
    move(event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height() : 1))
    clearTimeout(timer)
    timer = setTimeout(() => settle(), 180)
  }
  const pointerdown = event => {
    if (animation || event.button !== 0 || event.isPrimary === false || (event.target.closest('button,input,textarea,select') || (event.pointerType !== 'touch' && event.target.closest('a')))) return
    const rect = viewport.getBoundingClientRect?.()
    if (event.pointerType !== 'touch' && rect && event.clientX >= rect.left + viewport.clientWidth) return
    clearTimeout(timer)
    // Leave room for a comfortable continuation after a long listing used
    // the first part of the swipe. Only the pane travel is accelerated, not
    // text scrolling, and release still uses the visible majority.
    const slideGain = event.pointerType === 'touch' && viewport.scrollHeight - viewport.clientHeight > 1 ? 1.6 : 1
    pointer = {
      id: event.pointerId, y: event.clientY, x: event.clientX, moved: false, slideGain,
      lastTime: event.timeStamp, flick: [],
    }
    // Capture only after an actual drag, leaving ordinary clicks/text selection intact.
  }
  const pointermove = event => {
    if (!pointer || pointer.id !== event.pointerId) return
    const delta = pointer.y - event.clientY
    if (!pointer.moved && Math.abs(delta) < 5) return
    if (!pointer.moved && Math.abs(event.clientX - pointer.x) > Math.abs(delta)) { pointer = null; return }
    if (!pointer.moved) {
      pointer.moved = true
      eventTarget.setPointerCapture?.(event.pointerId)
    }
    event.preventDefault()
    const before = offset
    move(delta, pointer.slideGain)
    if (pointer.slideGain > 1) {
      const now = event.timeStamp
      const sameDirection = Math.sign(before) === Math.sign(offset)
      if (!sameDirection || Math.sign(delta) !== -Math.sign(offset)) pointer.flick = []
      const outward = Math.abs(offset) - (sameDirection ? Math.abs(before) : 0)
      if (outward > 0 && Math.sign(delta) === -Math.sign(offset)) {
        pointer.flick.push({ start: pointer.lastTime, end: now, distance: outward / pointer.slideGain })
      }
      pointer.flick = pointer.flick.filter(sample => now - sample.end <= flickWindow)
      pointer.lastTime = now
    }
    pointer.y = event.clientY
  }
  const pointerup = event => {
    if (!pointer || pointer.id !== event.pointerId) return
    const { moved, flick } = pointer
    pointer = null
    if (eventTarget.hasPointerCapture?.(event.pointerId)) eventTarget.releasePointerCapture(event.pointerId)
    if (moved) suppressClickUntil = performance.now() + 400
    if (moved || offset) {
      const recent = flick.filter(sample => event.timeStamp - sample.end <= flickWindow)
      const distance = recent.reduce((sum, sample) => sum + sample.distance, 0)
      const elapsed = recent.length ? Math.max(16, event.timeStamp - recent[0].start) : Infinity
      // A quick, deliberate touch flick past the reading edge can finish the
      // move. Slow drags and all short listings still use visible majority.
      const flicked = distance >= 16 && Math.abs(offset) >= Math.max(24, height() * .07) && distance / elapsed >= flickSpeed
      settle(settleDirection(offset, height()) || (flicked ? -Math.sign(offset) : 0))
    }
  }
  const step = direction => {
    if (animation || pointer) return
    settle(direction)
  }
  const keydown = event => {
    if (event.target.closest('a,button,input,textarea,select') || event.altKey || event.ctrlKey || event.metaKey) return
    const direction = ['ArrowDown', 'PageDown', ' '].includes(event.key) ? (event.shiftKey ? -1 : 1)
      : ['ArrowUp', 'PageUp'].includes(event.key) ? -1 : 0
    if (!direction) return
    event.preventDefault()
    if (event.repeat || animation) return
    if (!offset && readRoom(direction) > 1) viewport.scrollBy({ top: direction * (event.key.startsWith('Arrow') ? 48 : height() * .85), behavior: 'instant' })
    else step(direction)
  }
  const reset = () => {
    clearTimeout(timer)
    cancelAnimationFrame(animation)
    animation = null
    landing = null
    pointer = null
    paint(0)
    markMoving(false)
  }
  let previousHeight = height()
  const observer = new ResizeObserver(() => {
    const nextHeight = height()
    if (nextHeight === previousHeight) return
    const oldHeight = previousHeight
    previousHeight = nextHeight
    if (!nextHeight || !oldHeight) { reset(); return }
    // Keep a phone drag alive when browser chrome changes the available height.
    // Preserve the visible proportion; subsequent movement remains pixel based.
    const destination = landing
    if (animation) { cancelAnimationFrame(animation); animation = null }
    if (offset) paint(offset * nextHeight / oldHeight)
    if (destination !== null) settle(destination)
    else if (!pointer && offset) settle()
  })
  observer.observe(eventTarget)
  const click = event => { if (performance.now() < suppressClickUntil) event.preventDefault() }
  const events = { click, wheel, pointerdown, pointermove, pointerup, pointercancel: reset, lostpointercapture: event => {
    // Touch starts with implicit capture on the touched child. Its bubbling loss
    // during transfer to this panel must not cancel the newly captured gesture.
    if (pointer && event.target === eventTarget && !eventTarget.hasPointerCapture?.(pointer.id)) reset()
  }, keydown }
  for (const [name, handler] of Object.entries(events)) eventTarget.addEventListener(name, handler, { passive: false })
  window.addEventListener?.('pointerup', pointerup)
  reduced.addEventListener('change', reset)
  return { step, destroy() {
    destroyed = true
    reset()
    observer.disconnect()
    window.removeEventListener?.('pointerup', pointerup)
    reduced.removeEventListener('change', reset)
    for (const [name, handler] of Object.entries(events)) eventTarget.removeEventListener(name, handler)
  } }
}

// Keep the existing content width when removing the document scrollbar.
export function lockDocumentScroll() {
  const body = document.body
  const root = document.documentElement
  const y = window.scrollY
  const x = window.scrollX
  const bodyStyle = body.getAttribute('style')
  const rootStyle = root.getAttribute('style')
  const scrollbar = window.innerWidth - root.clientWidth
  const padding = parseFloat(getComputedStyle(body).paddingRight) || 0
  Object.assign(body.style, { position: 'fixed', top: `-${y}px`, left: `-${x}px`, width: '100%',
    boxSizing: 'border-box', paddingRight: `${padding + scrollbar}px`, overflow: 'hidden' })
  root.style.overflow = 'hidden'
  let released = false
  return () => {
    if (released) return
    released = true
    if (bodyStyle === null) body.removeAttribute('style'); else body.setAttribute('style', bodyStyle)
    if (rootStyle === null) root.removeAttribute('style'); else root.setAttribute('style', rootStyle)
    window.scrollTo({ left: x, top: y, behavior: 'instant' })
  }
}
