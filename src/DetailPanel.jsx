import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { attachSegmentNavigation } from './segment-navigation.mjs'
import { observeReadingPosition } from './reading-position.mjs'
import { canLinkContact, CRISIS_SOURCE_NOTE } from './verbatim-content.mjs'

// Use primary input, not width: a narrow desktop window still uses the
// wheel, and a touch-first tablet uses the list even in landscape.
const touchModeQuery = '(hover: none) and (pointer: coarse)'
const getTouchMode = () => window.matchMedia(touchModeQuery).matches
const subscribeTouchMode = listener => {
  const media = window.matchMedia(touchModeQuery)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}
const desktopOnServer = () => false

function SegmentContent({ segment, category, headingRef }) {
  return <><article className="segment-content">
    <h2 ref={headingRef} tabIndex={-1}>{segment?.title || category}</h2>
    {segment?.description && <p className="segment-description">{segment.description}</p>}
    {segment?.contacts?.length > 0 && <div className="segment-contact-block"><h3 className="segment-contact-heading">Contact details</h3><ul className="segment-contacts">{segment.contacts.map((contact, i) => <li key={`${contact.label}-${i}`}>
      {canLinkContact(category, contact) ? <a href={contact.href}>{contact.label}</a> : <span>{contact.label}</span>}
    </li>)}</ul></div>}
  </article>
    {category === 'Mental Health in Crisis' && <aside className="crisis-source-note">{CRISIS_SOURCE_NOTE}</aside>}
  </>
}

function ReturnControl({ close }) {
  return <div className="detail-controls">
    <button type="button" className="return-button" onClick={close}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m10 5-7 7 7 7M3 12h18" /></svg>Return
    </button>
  </div>
}

function TouchDetail({ category, segments, close, active }) {
  const [index, setIndex] = useState(0)
  const viewport = useRef(null)
  const list = useRef(null)
  const firstHeading = useRef(null)
  useLayoutEffect(() => {
    if (!active) return
    firstHeading.current?.focus({ preventScroll: true })
    return observeReadingPosition(viewport.current, list.current, setIndex)
  }, [active])
  return <>
    <p className="segment-status">{category}{segments.length > 1 ? ` · ${index + 1} / ${segments.length}` : ''}</p>
    <div ref={viewport} className="touch-list-scroll" role="region" aria-label={`${category} listings`} tabIndex={0}>
      <ol ref={list} role="list" className="touch-list-items">
        {segments.map((segment, i) => <li key={i} className="touch-list-item">
          <SegmentContent segment={segment} category={category} headingRef={i === 0 ? firstHeading : undefined} />
        </li>)}
      </ol>
    </div>
    <ReturnControl close={close} />
  </>
}

function DesktopDetail({ category, segments, close, active }) {
  const [index, setIndex] = useState(0)
  const [moving, setMoving] = useState(false)
  const windowRef = useRef(null)
  const viewport = useRef(null)
  const heading = useRef(null)
  const navigation = useRef(null)
  const [edges, setEdges] = useState({ top: false, bottom: false })
  const step = direction => navigation.current?.step(direction)
  useEffect(() => {
    if (!active) return
    const controller = attachSegmentNavigation(viewport.current, direction => setIndex(current => current + direction), {
      eventTarget: windowRef.current, hasPrevious: index > 0, hasNext: index < segments.length - 1,
      onMoving: setMoving,
    })
    navigation.current = controller
    return () => { controller.destroy(); navigation.current = null }
  }, [active, index, segments.length])
  useLayoutEffect(() => {
    if (!active) return
    windowRef.current.style.setProperty('--segment-offset', '0px')
    const element = viewport.current
    element.scrollTo({ top: 0, behavior: 'instant' })
    heading.current?.focus({ preventScroll: true })
    const update = () => setEdges({ top: element.scrollTop > 2, bottom: element.scrollTop + element.clientHeight < element.scrollHeight - 2 })
    const observer = new ResizeObserver(update)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    element.addEventListener('scroll', update, { passive: true })
    const frame = requestAnimationFrame(update)
    return () => { cancelAnimationFrame(frame); observer.disconnect(); element.removeEventListener('scroll', update) }
  }, [index, active])
  return (
    <>
      <p className="segment-status" aria-live="polite" aria-atomic="true">{category}{segments.length > 1 ? ` · ${index + 1} / ${segments.length}` : ''}</p>
      <div ref={windowRef} tabIndex={-1} aria-label={`${category} segment transition`}
        className={`segment-window ${moving ? 'is-dragging' : ''} ${edges.top || moving ? 'has-content-above' : ''} ${edges.bottom || moving ? 'has-content-below' : ''}`}>
        {[-1, 0, 1].map(position => segments[index + position] && <div key={index + position}
          className="segment-pane" style={{ transform: `translateY(calc(${position * 100}% + var(--segment-offset, 0px)))` }}
          inert={position !== 0 || moving || undefined} aria-hidden={position !== 0 || moving || undefined}>
          <div className="segment-scroll" ref={position === 0 ? viewport : undefined} tabIndex={position === 0 && !moving ? 0 : -1} aria-label={`${category} details`}>
            <SegmentContent segment={segments[index + position]} category={category} headingRef={position === 0 ? heading : undefined} />
          </div>
        </div>)}
      </div>
      <ReturnControl close={close} />
      <button type="button" className="previous-segment segment-arrow" hidden={index === 0} aria-disabled={moving} onClick={() => step(-1)} aria-label="Previous segment">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m5 15 7-7 7 7" /></svg>
      </button>
      <button type="button" className="next-segment segment-arrow" hidden={index >= segments.length - 1} aria-disabled={moving} onClick={() => step(1)} aria-label="Next segment">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m5 9 7 7 7-7" /></svg>
      </button>
    </>
  )
}

export default function DetailPanel(props) {
  const touch = useSyncExternalStore(subscribeTouchMode, getTouchMode, desktopOnServer)
  return touch ? <TouchDetail {...props} /> : <DesktopDetail {...props} />
}
