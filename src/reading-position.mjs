// Track the section at the top of the reading area, not the biggest section
// on screen. Near the bottom, a short final section might never reach that line.
export function activeReadingIndex(sectionTops, scrollTop, viewportHeight, scrollHeight) {
  const limit = scrollHeight - viewportHeight
  if (sectionTops.length < 2 || viewportHeight <= 0 || limit <= 1 || scrollTop <= 0) return 0
  if (scrollTop >= limit - 1) return sectionTops.length - 1
  const readingLine = scrollTop + Math.min(24, viewportHeight * .1)
  for (let i = sectionTops.length - 1; i > 0; i--) {
    if (sectionTops[i] <= readingLine) return i
  }
  return 0
}

export function observeReadingPosition(viewport, list, onIndex) {
  let frame = null
  let previous
  const update = () => {
    frame = null
    const top = viewport.scrollTop
    const viewportTop = viewport.getBoundingClientRect().top + viewport.clientTop
    const sectionTops = Array.from(list.children, section => section.getBoundingClientRect().top - viewportTop + top)
    const index = activeReadingIndex(sectionTops, top, viewport.clientHeight, viewport.scrollHeight)
    if (index !== previous) {
      previous = index
      onIndex(index)
    }
  }
  const schedule = () => {
    if (frame === null) frame = requestAnimationFrame(update)
  }
  const observer = new ResizeObserver(schedule)
  observer.observe(viewport)
  observer.observe(list)
  for (const section of list.children) observer.observe(section)
  viewport.addEventListener('scroll', schedule, { passive: true })
  update()
  return () => {
    if (frame !== null) cancelAnimationFrame(frame)
    observer.disconnect()
    viewport.removeEventListener('scroll', schedule)
  }
}
