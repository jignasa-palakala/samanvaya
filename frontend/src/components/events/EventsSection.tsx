import { ArrowDown, ArrowRight, CalendarDays, MapPin, Plus, UsersRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { WeddingEvent } from '../../types/events'

interface EventsSectionProps {
  events: WeddingEvent[]
  loading: boolean
  error: string
  onAddEvent: () => void
  onSelectEvent: (event: WeddingEvent) => void
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value))
}

function seg(progress: number, start: number, end: number): number {
  if (end <= start) return progress >= end ? 1 : 0
  return clamp((progress - start) / (end - start))
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

export function EventsSection({
  events,
  loading,
  error,
  onAddEvent,
  onSelectEvent,
}: EventsSectionProps) {
  const areaRef = useRef<HTMLElement>(null)
  const storyRef = useRef<HTMLDivElement>(null)
  const galleryRef = useRef<HTMLElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const emptyRef = useRef<HTMLDivElement>(null)
  const openTimerRef = useRef<number | null>(null)
  const [openingEventId, setOpeningEventId] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const area = areaRef.current
    const story = storyRef.current
    const gallery = galleryRef.current
    if (!area || !story || !gallery) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) {
      area.style.setProperty('--bg-p', '1')
      story.style.setProperty('--kicker-in', '1')
      story.style.setProperty('--heading-in', '1')
      story.style.setProperty('--msg1-in', '1')
      story.style.setProperty('--msg2-in', '1')
      story.style.setProperty('--cue-in', '1')
      story.style.setProperty('--story-out', '0')
      gallery.style.setProperty('--g-kicker', '1')
      gallery.style.setProperty('--g-title', '1')
      gallery.style.setProperty('--g-sub', '1')
      gallery.style.setProperty('--g-btn', '1')
      if (gridRef.current) {
        Array.from(gridRef.current.children).forEach((child) => {
          ;(child as HTMLElement).style.setProperty('--card-p', '1')
        })
      }
      if (emptyRef.current) {
        emptyRef.current.style.setProperty('--empty-p', '1')
        emptyRef.current.style.setProperty('--empty-flower-p', '1')
        emptyRef.current.style.setProperty('--empty-copy-p', '1')
        emptyRef.current.style.setProperty('--empty-btn-p', '1')
      }
      return
    }

    let rafId = 0

    const updateScrollProgress = () => {
      rafId = 0
      const vh = window.innerHeight || 800

      const areaRect = area.getBoundingClientRect()
      const bgP = easeOutCubic(clamp((vh - areaRect.top) / (vh * 0.65)))
      area.style.setProperty('--bg-p', bgP.toFixed(4))

      const storyRect = story.getBoundingClientRect()
      const startTop = vh * 0.96
      const endTop = -(storyRect.height - vh * 0.16)
      const storyP = clamp((startTop - storyRect.top) / Math.max(startTop - endTop, 1))

      story.style.setProperty('--kicker-in', easeOutCubic(seg(storyP, 0.03, 0.18)).toFixed(4))
      story.style.setProperty('--heading-in', easeOutCubic(seg(storyP, 0.06, 0.23)).toFixed(4))
      story.style.setProperty('--msg1-in', easeOutCubic(seg(storyP, 0.14, 0.29)).toFixed(4))
      story.style.setProperty('--msg2-in', easeOutCubic(seg(storyP, 0.20, 0.34)).toFixed(4))
      story.style.setProperty('--cue-in', easeOutCubic(seg(storyP, 0.24, 0.35)).toFixed(4))
      story.style.setProperty('--story-out', easeInOutCubic(seg(storyP, 0.48, 0.80)).toFixed(4))

      const galleryRect = gallery.getBoundingClientRect()
      const galleryP = clamp((vh * 0.94 - galleryRect.top) / (vh * 0.56))
      gallery.style.setProperty('--g-kicker', easeOutCubic(seg(galleryP, 0.0, 0.46)).toFixed(4))
      gallery.style.setProperty('--g-title', easeOutCubic(seg(galleryP, 0.10, 0.64)).toFixed(4))
      gallery.style.setProperty('--g-sub', easeOutCubic(seg(galleryP, 0.22, 0.78)).toFixed(4))
      gallery.style.setProperty('--g-btn', easeOutCubic(seg(galleryP, 0.28, 0.88)).toFixed(4))

      const grid = gridRef.current
      if (grid) {
        const colSpec = window.getComputedStyle(grid).gridTemplateColumns
        const colCount = Math.max(1, colSpec ? colSpec.split(' ').filter(Boolean).length : 1)
        const cards = Array.from(grid.children) as HTMLElement[]
        cards.forEach((card, index) => {
          const cardRect = card.getBoundingClientRect()
          const raw = clamp((vh * 0.98 - cardRect.top) / (vh * 0.40))
          const col = index % colCount
          const stagger = Math.min(col * 0.10, 0.22)
          const cardP =
            cardRect.top <= vh * 0.42
              ? 1
              : easeOutCubic(clamp((raw - stagger) / (1 - stagger)))
          card.style.setProperty('--card-p', cardP.toFixed(4))
        })
      }

      const emptyEl = emptyRef.current
      if (emptyEl) {
        const emptyRect = emptyEl.getBoundingClientRect()
        const emptyP = clamp((vh * 0.95 - emptyRect.top) / (vh * 0.46))
        emptyEl.style.setProperty('--empty-p', easeOutCubic(seg(emptyP, 0.0, 0.62)).toFixed(4))
        emptyEl.style.setProperty('--empty-flower-p', easeOutCubic(seg(emptyP, 0.12, 0.74)).toFixed(4))
        emptyEl.style.setProperty('--empty-copy-p', easeOutCubic(seg(emptyP, 0.24, 0.88)).toFixed(4))
        emptyEl.style.setProperty('--empty-btn-p', easeOutCubic(seg(emptyP, 0.36, 1.0)).toFixed(4))
      }
    }

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScrollProgress)
      }
    }

    updateScrollProgress()
    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.addEventListener('resize', scheduleUpdate, { passive: true })
    return () => {
      window.removeEventListener('scroll', scheduleUpdate)
      window.removeEventListener('resize', scheduleUpdate)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [events.length, loading, error])

  function scrollToGallery(clickEvent: React.MouseEvent<HTMLAnchorElement>) {
    clickEvent.preventDefault()
    document.getElementById('events-gallery')?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    })
  }

  function handleEnvelopeClick(event: WeddingEvent) {
    if (openingEventId) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onSelectEvent(event)
      return
    }
    setOpeningEventId(event.id)
    openTimerRef.current = window.setTimeout(() => {
      onSelectEvent(event)
    }, 640)
  }

  return (
    <section className="events-area" id="events" ref={areaRef} aria-labelledby="events-title">
      <div className="events-fixed-backdrop" aria-hidden="true">
        <div className="events-fixed-backdrop-image" />
      </div>

      <div className="events-story-section" id="events-story" ref={storyRef}>
        <div className="events-cinematic">
          <div className="events-story-copy">
            <span className="events-story-kicker">A NEW CHAPTER BEGINS</span>
            <h2 id="events-title"><span>Events</span></h2>
            <p className="events-story-messages">
              <span className="events-story-line events-story-line--first">Every celebration holds a story.</span>
              <span className="events-story-line events-story-line--second">Let’s make room for yours.</span>
            </p>
          </div>
          <a className="events-scroll-cue" href="#events-gallery" onClick={scrollToGallery}>
            <span>SCROLL TO YOUR CELEBRATIONS</span>
            <ArrowDown size={16} />
          </a>
        </div>
      </div>

      <section
        className="events-gallery"
        id="events-gallery"
        ref={galleryRef}
        aria-label="Your events"
      >
        <div className="events-gallery-inner">
          <header className="events-gallery-header">
            <div className="events-gallery-heading-group">
              <span className="events-gallery-kicker">THE DAYS YOU’LL TREASURE</span>
              <h2>Your celebrations</h2>
              <p>Each gathering, thoughtfully sealed and ready to open.</p>
            </div>
            <button className="new-event-button" type="button" onClick={onAddEvent}>
              <Plus size={17} /> Add New Event
            </button>
          </header>

          {error ? (
            <p className="events-load-error" role="alert">{error}</p>
          ) : loading ? (
            <div className="events-loading" role="status">Gathering your celebrations…</div>
          ) : events.length ? (
            <div className="event-cards-grid" ref={gridRef}>
              {events.map((event) => {
                const isOpening = openingEventId === event.id
                return (
                  <article
                    className={`event-card event-envelope${isOpening ? ' is-opening' : ''}`}
                    key={event.id}
                  >
                    <button
                      className="event-card-open"
                      type="button"
                      onClick={() => handleEnvelopeClick(event)}
                      aria-label={`Open invitation for ${event.name}`}
                      disabled={Boolean(openingEventId)}
                    >
                      <span className="envelope-back" aria-hidden="true" />
                      <span className="envelope-letter" aria-hidden="true">
                        <span className="envelope-letter-kicker">{event.event_type}</span>
                        <span className="envelope-letter-title">{event.name}</span>
                        <span className="envelope-letter-line" />
                      </span>
                      <span className="envelope-flap" aria-hidden="true">
                        <span className="envelope-flap-seal">✿</span>
                      </span>
                      <span className="envelope-pocket">
                        <span className="envelope-meta-top">
                          <span className="event-type-badge">{event.event_type}</span>
                          <span className="envelope-postmark">{event.venue_setting}</span>
                        </span>
                        <span className="event-card-title">{event.name}</span>
                        <span className="envelope-details">
                          <span className="event-card-date"><CalendarDays size={13} /> {formatEventDate(event.event_date)}</span>
                          <span className="event-card-venue"><MapPin size={13} /> {event.venue_name} · {cityFromAddress(event.venue_address)}</span>
                          <span className="event-card-guests"><UsersRound size={13} /> {event.expected_guest_count} guests</span>
                        </span>
                        <span className="event-card-view">
                          {isOpening ? 'Opening invitation…' : 'Open invitation'} <ArrowRight size={14} />
                        </span>
                      </span>
                    </button>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="events-empty-state" ref={emptyRef}>
              <span className="empty-flower" aria-hidden="true">✿</span>
              <div className="events-empty-copy">
                <span className="events-gallery-kicker">A BEAUTIFUL BEGINNING</span>
                <h3>Your first celebration is waiting.</h3>
                <p>Start with a date, a place, and the people you love.</p>
              </div>
              <button className="new-event-button" type="button" onClick={onAddEvent}>
                <Plus size={17} /> Add Your First Event
              </button>
            </div>
          )}
        </div>
      </section>
    </section>
  )
}

function formatEventDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function cityFromAddress(value: string): string {
  const parts = value.split(',').map((part) => part.trim()).filter(Boolean)
  return parts[parts.length - 1] ?? value
}
