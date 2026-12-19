import axios from 'axios'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Compass,
  Download,
  FileText,
  LayoutGrid,
  LogOut,
  MailOpen,
  Pencil,
  Sparkles,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Brand } from '../components/auth/Brand'
import { eventCover } from '../components/events/EventDetailsDialog'
import { EventWizard } from '../components/events/EventWizard'
import { InvitationCard } from '../components/events/InvitationCard'
import { useAuth } from '../contexts/AuthContext'
import { getApiError } from '../services/api'
import { eventsService } from '../services/events'
import type { WeddingEvent } from '../types/events'

const weekdaysShort = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value))
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

function formatLongDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function getDaysCountdown(value: string): string {
  const target = new Date(`${value}T12:00:00`)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0)
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
  if (diffDays === 0) return 'Celebration day is today'
  if (diffDays === 1) return 'Tomorrow'
  if (diffDays > 1) return `${diffDays} days away`
  return `${Math.abs(diffDays)} days ago`
}

function downloadEventBrief(event: WeddingEvent) {
  const estimatedTables = Math.max(
    1,
    Math.ceil(event.expected_guest_count / Math.max(1, event.preferred_table_capacity)),
  )
  const lines = [
    `SAMANVAYA — CELEBRATION BRIEF`,
    `========================================`,
    `Celebration: ${event.name} (${event.event_type})`,
    `Hosted by:   ${event.host_names}`,
    `Date:        ${formatLongDate(event.event_date)}`,
    `Time:        ${event.start_time.slice(0, 5)} – ${event.end_time.slice(0, 5)} (${event.timezone})`,
    ``,
    `VENUE DETAILS`,
    `----------------------------------------`,
    `Venue:       ${event.venue_name}`,
    `Address:     ${event.venue_address}`,
    `Setting:     ${event.venue_setting}`,
    `Dimensions:  ${event.venue_length} × ${event.venue_width} ${event.venue_unit}`,
    `Capacity:    ${event.venue_capacity} guests`,
    ``,
    `GATHERING & SEATING`,
    `----------------------------------------`,
    `Guests:      ${event.expected_guest_count} expected`,
    `Table style: ${event.seating_preference} (${event.preferred_table_capacity} seats/table, ~${estimatedTables} tables)`,
    `Dining:      ${event.dining_requirements || 'None specified'}`,
    ``,
    `THOUGHTFUL TOUCHES`,
    `----------------------------------------`,
    `Accessibility: ${event.accessibility_requirements || 'None specified'}`,
    `VIP seating:   ${event.vip_seating_requirements || 'None specified'}`,
    `Family notes:  ${event.family_considerations || 'None specified'}`,
    `Extra notes:   ${event.additional_notes || 'None specified'}`,
  ]
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${event.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'celebration'}-brief.txt`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

interface EventCalendarCardProps {
  event: WeddingEvent
  onSeeDetails: () => void
}

function EventCalendarCard({ event, onSeeDetails }: EventCalendarCardProps) {
  const eventDateObj = useMemo(() => new Date(`${event.event_date}T12:00:00`), [event.event_date])
  const year = eventDateObj.getFullYear()
  const month = eventDateObj.getMonth()
  const eventDay = eventDateObj.getDate()
  const monthTitle = eventDateObj.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }).toUpperCase()
  const weekdayLabel = eventDateObj.toLocaleDateString('en-IN', { weekday: 'long' })
  const monthLabel = eventDateObj.toLocaleDateString('en-IN', { month: 'long' })

  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const leadingBlanks = new Date(year, month, 1).getDay()
  const now = new Date()
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() === month
  const todayDay = now.getDate()

  const cells: Array<{ key: string; day: number | null }> = []
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push({ key: `blank-${i}`, day: null })
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push({ key: `day-${d}`, day: d })
  }

  return (
    <aside className="event-calendar-widget" aria-label="Celebration date calendar">
      <span className="event-cal-kicker">{monthTitle}</span>
      <div className="event-cal-hero-row">
        <strong className="event-cal-day-number">{eventDay}</strong>
        <p className="event-cal-day-meta">
          {weekdayLabel} in {monthLabel}.
          <span>
            {event.start_time.slice(0, 5)} – {event.end_time.slice(0, 5)} · {event.timezone}
          </span>
        </p>
      </div>
      <div className="event-cal-matrix">
        <div className="event-cal-weekdays" aria-hidden="true">
          {weekdaysShort.map((day, idx) => (
            <span key={`${day}-${idx}`}>{day}</span>
          ))}
        </div>
        <div className="event-cal-dots">
          {cells.map((cell) => {
            if (cell.day === null) {
              return <span className="event-cal-dot is-blank" key={cell.key} aria-hidden="true" />
            }
            const isEventDay = cell.day === eventDay
            const isToday = isCurrentMonth && cell.day === todayDay && !isEventDay
            return (
              <span
                key={cell.key}
                className={`event-cal-dot${isEventDay ? ' is-event-day' : ''}${isToday ? ' is-today' : ''}`}
                title={isEventDay ? `${event.name} — ${formatLongDate(event.event_date)}` : `${monthLabel} ${cell.day}`}
                aria-label={isEventDay ? `Selected celebration date: ${monthLabel} ${cell.day}` : undefined}
              >
                <span className="event-cal-dot-num">{cell.day}</span>
              </span>
            )
          })}
        </div>
      </div>
      <div className="event-cal-footer">
        <span className="event-cal-legend">
          <i aria-hidden="true" /> {getDaysCountdown(event.event_date)}
        </span>
        <button type="button" className="event-cal-link" onClick={onSeeDetails}>
          See event details →
        </button>
      </div>
    </aside>
  )
}

const DEFAULT_CHECKLIST_ITEMS = [
  'Confirm venue walkthrough & floor dimensions',
  'Finalise guest list & household groupings',
  'Send celebration invitations & collect RSVPs',
  'Review VIP, accessibility & dining notes',
  'Generate optimised seating layout & export brief',
]

export function EventDetailPage() {
  const { eventId } = useParams<{ eventId: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, signOut } = useAuth()

  const initialEvent = (location.state as { event?: WeddingEvent } | null)?.event ?? null
  const [event, setEvent] = useState<WeddingEvent | null>(initialEvent)
  const [loading, setLoading] = useState(!initialEvent)
  const [loadError, setLoadError] = useState('')
  const [headerOverHero, setHeaderOverHero] = useState(true)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [invitationExpanded, setInvitationExpanded] = useState(false)
  const [activeToolModal, setActiveToolModal] = useState<null | 'guests' | 'venue' | 'seating' | 'tasks'>(null)
  const [deleting, setDeleting] = useState(false)
  const [actionError, setActionError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [checkedTasks, setCheckedTasks] = useState<Record<number, boolean>>({})

  const pageRef = useRef<HTMLElement>(null)
  const heroStageRef = useRef<HTMLElement>(null)
  const workspaceRef = useRef<HTMLElement>(null)
  const detailsRef = useRef<HTMLElement>(null)
  const profileMenuRef = useRef<HTMLDetailsElement>(null)

  const fetchEvent = useCallback(async () => {
    if (!eventId) {
      setLoadError('Celebration not found.')
      setLoading(false)
      return
    }
    setLoading((prev) => prev && !event)
    setLoadError('')
    try {
      const fresh = await eventsService.get(eventId)
      setEvent(fresh)
    } catch (requestError) {
      const message =
        axios.isAxiosError(requestError) && requestError.response?.status === 404
          ? 'This celebration could not be found or may have been removed.'
          : getApiError(requestError, 'Could not load this celebration. Please try again.')
      setLoadError(message)
      setEvent(null)
    } finally {
      setLoading(false)
    }
  }, [eventId])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    void fetchEvent()
  }, [fetchEvent])

  useEffect(() => {
    if (!eventId) return
    try {
      const stored = window.localStorage.getItem(`samanvaya:tasks:${eventId}`)
      if (stored) setCheckedTasks(JSON.parse(stored) as Record<number, boolean>)
    } catch {
      // Ignore storage errors
    }
  }, [eventId])

  function toggleTask(index: number) {
    setCheckedTasks((prev) => {
      const next = { ...prev, [index]: !prev[index] }
      if (eventId) {
        try {
          window.localStorage.setItem(`samanvaya:tasks:${eventId}`, JSON.stringify(next))
        } catch {
          // Ignore storage errors
        }
      }
      return next
    })
  }

  useEffect(() => {
    const handlePointerDown = (mouseEvent: MouseEvent) => {
      const menu = profileMenuRef.current
      if (menu?.open && !menu.contains(mouseEvent.target as Node)) {
        menu.open = false
      }
    }
    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === 'Escape') {
        if (profileMenuRef.current?.open) profileMenuRef.current.open = false
        if (invitationExpanded) setInvitationExpanded(false)
        if (activeToolModal) setActiveToolModal(null)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [invitationExpanded, activeToolModal])

  useEffect(() => {
    if (!event) return
    const heroStage = heroStageRef.current
    const workspace = workspaceRef.current
    const details = detailsRef.current
    if (!heroStage || !workspace || !details) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reducedMotion) {
      heroStage.style.setProperty('--hero-p', '0')
      workspace.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => el.style.setProperty('--reveal-p', '1'))
      details.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => el.style.setProperty('--reveal-p', '1'))
      return
    }

    let rafId = 0

    const updateScroll = () => {
      rafId = 0
      const vh = window.innerHeight || 800
      const wsRect = workspace.getBoundingClientRect()

      // Switch sticky navbar contrast when cream workspace reaches the header band
      setHeaderOverHero(wsRect.top > 92)

      // Hero scroll progress (0 at top, 1 as workspace rises over the fixed hero)
      const heroTravel = Math.max(vh * 0.78, 420)
      const heroP = clamp(window.scrollY / heroTravel)
      heroStage.style.setProperty('--hero-p', easeOutCubic(heroP).toFixed(4))

      // Bidirectional scroll reveals for workspace option cards & themed detail chapters
      const revealEls = document.querySelectorAll<HTMLElement>('.event-detail-page [data-reveal]')
      revealEls.forEach((el) => {
        const rect = el.getBoundingClientRect()
        const stagger = Number(el.dataset.stagger ?? '0')
        const raw = clamp((vh * 0.96 - rect.top) / (vh * 0.38))
        const p =
          rect.top <= vh * 0.45
            ? 1
            : easeOutCubic(clamp((raw - stagger) / Math.max(1 - stagger, 0.25)))
        el.style.setProperty('--reveal-p', p.toFixed(4))
      })
    }

    const scheduleUpdate = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScroll)
    }

    updateScroll()
    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.addEventListener('resize', scheduleUpdate, { passive: true })
    return () => {
      window.removeEventListener('scroll', scheduleUpdate)
      window.removeEventListener('resize', scheduleUpdate)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [event])

  async function handleSignOut() {
    setActionError('')
    setSigningOut(true)
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch (requestError) {
      setActionError(getApiError(requestError, 'We could not sign you out. Please try again.'))
    } finally {
      setSigningOut(false)
    }
  }

  async function handleDelete() {
    if (!event) return
    if (!window.confirm(`Delete “${event.name}”? This cannot be undone.`)) return
    setDeleting(true)
    setActionError('')
    try {
      await eventsService.remove(event.id)
      navigate('/dashboard#events-gallery', { replace: true })
    } catch (requestError) {
      setActionError(getApiError(requestError, 'We could not delete this event. Please try again.'))
    } finally {
      setDeleting(false)
    }
  }

  function scrollToSection(sectionId: string) {
    document.getElementById(sectionId)?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    })
  }

  const estimatedTables = event
    ? Math.max(1, Math.ceil(event.expected_guest_count / Math.max(1, event.preferred_table_capacity)))
    : 1
  const capacityPct = event
    ? Math.min(100, Math.round((event.expected_guest_count / Math.max(1, event.venue_capacity)) * 100))
    : 0
  const floorRatio = event
    ? clamp(event.venue_width / Math.max(1, event.venue_length), 0.45, 1.45)
    : 0.75

  const workspaceFeatures = event
    ? [
        {
          priority: '01',
          title: 'Event overview and navigation',
          subtitle: 'Live schedule, hosts & quick chapter guide',
          meta: `${formatLongDate(event.event_date)} · ${event.venue_name}`,
          icon: <Compass size={20} />,
          actionLabel: 'Jump to details',
          onAction: () => scrollToSection('event-details-chapters'),
        },
        {
          priority: '02',
          title: 'Guest management',
          subtitle: 'Guest list, households & dietary tracking',
          meta: `${event.expected_guest_count} guests expected`,
          icon: <UsersRound size={20} />,
          actionLabel: 'Open preview',
          onAction: () => setActiveToolModal('guests'),
        },
        {
          priority: '03',
          title: 'Venue designer',
          subtitle: '2D space planning scaled to your venue',
          meta: `${event.venue_length} × ${event.venue_width} ${event.venue_unit} · ${event.venue_setting}`,
          icon: <LayoutGrid size={20} />,
          actionLabel: 'Open designer',
          onAction: () => navigate(`/events/${eventId}/venue-designer`),
        },
        {
          priority: '04',
          title: 'Seating optimisation',
          subtitle: 'Intelligent table layouts & preferences',
          meta: `${event.seating_preference} tables · ~${estimatedTables} tables`,
          icon: <Sparkles size={20} />,
          actionLabel: 'View seating plan',
          onAction: () => setActiveToolModal('seating'),
        },
        {
          priority: '05',
          title: 'Invitations and RSVP',
          subtitle: 'Your crafted invitation & guest response hub',
          meta: `Ready to view & share`,
          icon: <MailOpen size={20} />,
          actionLabel: 'Open invitation',
          onAction: () => setInvitationExpanded(true),
        },
        {
          priority: '06',
          title: 'Tasks and checklist',
          subtitle: 'Milestones leading to your celebration',
          meta: `${Object.values(checkedTasks).filter(Boolean).length} of ${DEFAULT_CHECKLIST_ITEMS.length} completed`,
          icon: <ClipboardList size={20} />,
          actionLabel: 'Open checklist',
          onAction: () => setActiveToolModal('tasks'),
        },
        {
          priority: '07',
          title: 'Reports and exports',
          subtitle: 'Downloadable celebration brief & print view',
          meta: 'Export event summary now',
          icon: <FileText size={20} />,
          actionLabel: 'Download brief',
          onAction: () => downloadEventBrief(event),
        },
      ]
    : []

  return (
    <main className="dashboard-page event-detail-page" ref={pageRef}>
      <header className={`dashboard-header${headerOverHero && event ? ' events-scene-header' : ''}`}>
        <Brand />
        <nav className="dashboard-nav" aria-label="Main navigation">
          <button className="dashboard-nav-item" type="button" onClick={() => navigate('/dashboard')}>Home</button>
          <button className="dashboard-nav-item active" type="button" onClick={() => navigate('/dashboard#events-gallery')}>Events</button>
          <details className="profile-menu" ref={profileMenuRef}>
            <summary className="dashboard-nav-item profile-menu-trigger">
              <span className="dashboard-avatar" aria-hidden="true">{user?.name.charAt(0).toUpperCase()}</span>
              <span>Profile</span>
              <ChevronDown size={14} />
            </summary>
            <div className="profile-menu-panel">
              <span className="profile-menu-label">YOUR ORGANISER PROFILE</span>
              <strong>{user?.name}</strong>
              <span className="profile-menu-email">{user?.email}</span>
              {actionError && <span className="form-error" role="alert">{actionError}</span>}
              <button className="profile-signout" type="button" onClick={handleSignOut} disabled={signingOut}>
                <LogOut size={16} /> {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          </details>
        </nav>
        <div className="dashboard-account">
          <span className="dashboard-user-name">{user?.name}</span>
        </div>
      </header>

      {loading ? (
        <section className="event-detail-status" role="status">
          <span className="callback-spinner" aria-hidden="true" />
          <p>Opening your celebration…</p>
        </section>
      ) : loadError || !event ? (
        <section className="event-detail-status" role="alert">
          <h1>Unable to open this celebration</h1>
          <p>{loadError || 'Celebration not found.'}</p>
          <button className="new-event-button" type="button" onClick={() => navigate('/dashboard#events-gallery')}>
            <ArrowLeft size={16} /> Return to your celebrations
          </button>
        </section>
      ) : (
        <>
          <section className="event-hero-stage" ref={heroStageRef} aria-labelledby="event-hero-title">
            <div className="event-hero-backdrop" aria-hidden="true">
              <div
                className="event-hero-backdrop-image"
                style={{ backgroundImage: `url("${eventCover(event.event_type)}")` }}
              />
              <div className="event-hero-backdrop-vignette" />
            </div>

            <div className="event-hero-inner">
              <div className="event-hero-left">
                <button
                  type="button"
                  className="event-hero-back"
                  onClick={() => navigate('/dashboard#events-gallery')}
                >
                  <ArrowLeft size={14} /> All celebrations
                </button>
                <span className="event-hero-kicker">
                  {event.event_type.toUpperCase()} · {event.venue_name.toUpperCase()} · {event.venue_setting.toUpperCase()}
                </span>
                <h1 id="event-hero-title">{event.name}</h1>
                <p className="event-hero-subtitle">
                  Hosted by {event.host_names}. {event.description || `Celebrating with ${event.expected_guest_count} guests in ${event.venue_name}.`}
                </p>
                <div className="event-hero-actions">
                  <button
                    type="button"
                    className="event-hero-pill event-hero-pill--primary"
                    onClick={() => scrollToSection('event-workspace')}
                  >
                    Planning workspace <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    className="event-hero-pill event-hero-pill--ghost"
                    onClick={() => setWizardOpen(true)}
                  >
                    <Pencil size={14} /> Edit details
                  </button>
                </div>
              </div>

              <div className="event-hero-right">
                <EventCalendarCard
                  event={event}
                  onSeeDetails={() => scrollToSection('event-details-chapters')}
                />

                <div className="event-mini-invitation-wrap">
                  <button
                    type="button"
                    className="event-mini-invitation-trigger"
                    onClick={() => setInvitationExpanded(true)}
                    aria-label="Expand invitation card"
                  >
                    <div className="event-mini-invitation-scaler" aria-hidden="true">
                      <InvitationCard data={event} className="invitation-mini-card" />
                    </div>
                    <span className="event-mini-invitation-caption">
                      <Sparkles size={12} /> Click to enlarge invitation
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section
            className="event-workspace-section"
            id="event-workspace"
            ref={workspaceRef}
            aria-labelledby="event-workspace-title"
          >
            <div className="event-workspace-inner">
              <header className="event-workspace-header" data-reveal data-stagger="0">
                <span className="form-kicker">PLANNING WORKSPACE · PRIORITY SUITE</span>
                <h2 id="event-workspace-title">Everything for {event.name}</h2>
                <p>Choose a tool below to plan guests, design your venue, optimise seating, or export your brief.</p>
              </header>

              <div className="event-workspace-grid">
                {workspaceFeatures.map((feature, idx) => (
                  <article
                    key={feature.priority}
                    className="workspace-feature-card"
                    data-reveal
                    data-stagger={String((idx % 3) * 0.08)}
                  >
                    <div className="workspace-feature-top">
                      <span className="workspace-priority-pill">{feature.priority}</span>
                      <span className="workspace-feature-icon">{feature.icon}</span>
                    </div>
                    <h3>{feature.title}</h3>
                    <p className="workspace-feature-sub">{feature.subtitle}</p>
                    <span className="workspace-feature-meta">{feature.meta}</span>
                    <button type="button" className="workspace-feature-btn" onClick={feature.onAction}>
                      {feature.actionLabel} <ArrowUpRight size={14} />
                    </button>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section
            className="event-details-chapters"
            id="event-details-chapters"
            ref={detailsRef}
            aria-label="Celebration details"
          >
            <div className="event-chapters-inner">
              <header className="event-chapters-intro" data-reveal data-stagger="0">
                <span className="form-kicker">SAVED CELEBRATION DETAILS</span>
                <h2>The complete blueprint</h2>
                <p>Every detail you entered for {event.name}, thoughtfully arranged.</p>
              </header>

              <article className="detail-chapter detail-chapter--story" data-reveal data-stagger="0.04">
                <div className="detail-chapter-label">
                  <span>CHAPTER I</span>
                  <h3>The Celebration & Schedule</h3>
                </div>
                <div className="detail-chapter-grid">
                  <div className="detail-note-card">
                    <span className="detail-mini-kicker">HOSTS & STORY</span>
                    <h4>{event.host_names}</h4>
                    <p>{event.description || 'A warm gathering crafted with care for everyone you love.'}</p>
                  </div>
                  <div className="detail-stats-stack">
                    <div className="detail-stat-row">
                      <span>Celebration Type</span>
                      <strong>{event.event_type}</strong>
                    </div>
                    <div className="detail-stat-row">
                      <span>Celebration Date</span>
                      <strong>{formatLongDate(event.event_date)}</strong>
                    </div>
                    <div className="detail-stat-row">
                      <span>Timing Window</span>
                      <strong>{event.start_time.slice(0, 5)} – {event.end_time.slice(0, 5)}</strong>
                    </div>
                    <div className="detail-stat-row">
                      <span>Time Zone</span>
                      <strong>{event.timezone}</strong>
                    </div>
                  </div>
                </div>
              </article>

              <article className="detail-chapter detail-chapter--venue" data-reveal data-stagger="0.06">
                <div className="detail-chapter-label">
                  <span>CHAPTER II</span>
                  <h3>Venue & Space Proportions</h3>
                </div>
                <div className="detail-chapter-grid">
                  <div className="detail-stats-stack">
                    <div className="detail-stat-row">
                      <span>Venue Name</span>
                      <strong>{event.venue_name}</strong>
                    </div>
                    <div className="detail-stat-row">
                      <span>Location</span>
                      <strong>{event.venue_address}</strong>
                    </div>
                    <div className="detail-stat-row">
                      <span>Setting</span>
                      <strong>{event.venue_setting}</strong>
                    </div>
                    <div className="detail-stat-row">
                      <span>Floor Dimensions</span>
                      <strong>{event.venue_length} × {event.venue_width} {event.venue_unit}</strong>
                    </div>
                  </div>
                  <div className="venue-blueprint-card">
                    <span className="detail-mini-kicker">SCALED FLOOR FOOTPRINT</span>
                    <div className="venue-blueprint-canvas">
                      <div
                        className="venue-blueprint-rect"
                        style={{ aspectRatio: `${1} / ${floorRatio}` }}
                      >
                        <span>{event.venue_length} {event.venue_unit}</span>
                        <small>{event.venue_width} {event.venue_unit}</small>
                      </div>
                    </div>
                    <div className="venue-capacity-meter">
                      <div className="venue-capacity-labels">
                        <span>Guest Occupancy</span>
                        <strong>{event.expected_guest_count} / {event.venue_capacity} ({capacityPct}%)</strong>
                      </div>
                      <div className="venue-capacity-track">
                        <div className="venue-capacity-fill" style={{ width: `${capacityPct}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
              </article>

              <article className="detail-chapter detail-chapter--gathering" data-reveal data-stagger="0.06">
                <div className="detail-chapter-label">
                  <span>CHAPTER III</span>
                  <h3>Gathering, Seating & Dining</h3>
                </div>
                <div className="detail-gathering-cards">
                  <div className="detail-metric-tile">
                    <span>EXPECTED GUESTS</span>
                    <strong>{event.expected_guest_count}</strong>
                    <small>Guests invited to celebrate</small>
                  </div>
                  <div className="detail-metric-tile">
                    <span>TABLE STYLE</span>
                    <strong>{event.seating_preference}</strong>
                    <small>{event.preferred_table_capacity} seats per table</small>
                  </div>
                  <div className="detail-metric-tile">
                    <span>ESTIMATED TABLES</span>
                    <strong>~{estimatedTables}</strong>
                    <small>Based on guest count</small>
                  </div>
                  <div className="detail-metric-tile detail-metric-tile--wide">
                    <span>DINING & DIETARY WISHES</span>
                    <p>{event.dining_requirements || 'No special dining or dietary notes added yet.'}</p>
                  </div>
                </div>
              </article>

              <article className="detail-chapter detail-chapter--touches" data-reveal data-stagger="0.08">
                <div className="detail-chapter-label">
                  <span>CHAPTER IV</span>
                  <h3>Thoughtful Touches & Notes</h3>
                </div>
                <div className="detail-touches-grid">
                  <div className="detail-touch-card">
                    <span>ACCESSIBILITY & MOBILITY</span>
                    <p>{event.accessibility_requirements || 'No specific accessibility notes recorded.'}</p>
                  </div>
                  <div className="detail-touch-card">
                    <span>VIP SEATING</span>
                    <p>{event.vip_seating_requirements || 'No VIP seating notes recorded.'}</p>
                  </div>
                  <div className="detail-touch-card">
                    <span>FAMILY CONSIDERATIONS</span>
                    <p>{event.family_considerations || 'No family considerations recorded.'}</p>
                  </div>
                  <div className="detail-touch-card">
                    <span>ADDITIONAL NOTES</span>
                    <p>{event.additional_notes || 'No additional notes recorded.'}</p>
                  </div>
                </div>
              </article>

              <div className="event-bottom-actions" data-reveal data-stagger="0.04">
                <button
                  type="button"
                  className="event-bottom-back"
                  onClick={() => navigate('/dashboard#events-gallery')}
                >
                  <ArrowLeft size={16} /> Back to all celebrations
                </button>
                <div className="event-bottom-right-actions">
                  <button
                    type="button"
                    className="event-delete-button"
                    onClick={handleDelete}
                    disabled={deleting}
                  >
                    <Trash2 size={15} /> {deleting ? 'Deleting…' : 'Delete celebration'}
                  </button>
                  <button
                    type="button"
                    className="event-edit-button"
                    onClick={() => setWizardOpen(true)}
                    disabled={deleting}
                  >
                    <Pencil size={15} /> Edit celebration
                  </button>
                </div>
              </div>
              {actionError && <p className="form-error" role="alert">{actionError}</p>}
            </div>
          </section>
        </>
      )}

      <footer className="dashboard-footer">
        <div className="dashboard-footer-inner">
          <div className="dashboard-footer-brand">
            <Brand />
            <p>Thoughtful planning for the days you’ll treasure.</p>
          </div>
          <nav className="dashboard-footer-nav" aria-label="Footer navigation">
            <button type="button" onClick={() => navigate('/dashboard')}>Home</button>
            <button type="button" onClick={() => navigate('/dashboard#events-gallery')}>Events</button>
          </nav>
          <span className="dashboard-footer-note">Made with care for your once-in-a-lifetime day</span>
          <span className="dashboard-footer-copy">© {new Date().getFullYear()} Samanvaya</span>
        </div>
      </footer>

      {invitationExpanded && event && (
        <div
          className="invitation-lightbox-backdrop"
          onMouseDown={(mouseEvent) => {
            if (mouseEvent.target === mouseEvent.currentTarget) setInvitationExpanded(false)
          }}
        >
          <div className="invitation-lightbox-dialog" role="dialog" aria-modal="true" aria-label="Expanded invitation card">
            <button
              type="button"
              className="invitation-lightbox-close"
              onClick={() => setInvitationExpanded(false)}
              aria-label="Close invitation"
            >
              <X size={19} />
            </button>
            <InvitationCard data={event} className="invitation-expanded-card" />
          </div>
        </div>
      )}

      {activeToolModal && event && (
        <div
          className="event-dialog-backdrop"
          onMouseDown={(mouseEvent) => {
            if (mouseEvent.target === mouseEvent.currentTarget) setActiveToolModal(null)
          }}
        >
          <section className="workspace-tool-modal" role="dialog" aria-modal="true" aria-labelledby="tool-modal-title">
            <button
              type="button"
              className="workspace-tool-close"
              onClick={() => setActiveToolModal(null)}
              aria-label="Close workspace preview"
            >
              <X size={18} />
            </button>
            {activeToolModal === 'guests' && (
              <>
                <span className="form-kicker">02 · GUEST MANAGEMENT</span>
                <h2 id="tool-modal-title">Guest list & dining readiness</h2>
                <p className="workspace-modal-copy">
                  Prepared for <strong>{event.expected_guest_count} guests</strong> within your {event.venue_capacity}-guest venue capacity.
                </p>
                <div className="workspace-modal-box">
                  <strong>Dietary & dining wishes</strong>
                  <p>{event.dining_requirements || 'No dietary preferences added yet. Edit this celebration to record them.'}</p>
                </div>
                <div className="workspace-modal-actions">
                  <button type="button" className="event-edit-button" onClick={() => { setActiveToolModal(null); setWizardOpen(true) }}>
                    <Pencil size={14} /> Update guest count & dining
                  </button>
                </div>
              </>
            )}
            {activeToolModal === 'venue' && (
              <>
                <span className="form-kicker">03 · VENUE DESIGNER</span>
                <h2 id="tool-modal-title">{event.venue_name}</h2>
                <p className="workspace-modal-copy">
                  {event.venue_setting} space measuring <strong>{event.venue_length} × {event.venue_width} {event.venue_unit}</strong> ({event.venue_address}).
                </p>
                <div className="workspace-modal-box">
                  <strong>Floor capacity overview</strong>
                  <p>{event.expected_guest_count} of {event.venue_capacity} seats planned ({capacityPct}% venue utilisation).</p>
                </div>
                <div className="workspace-modal-actions">
                  <button type="button" className="event-edit-button" onClick={() => { setActiveToolModal(null); setWizardOpen(true) }}>
                    <Pencil size={14} /> Adjust venue dimensions
                  </button>
                </div>
              </>
            )}
            {activeToolModal === 'seating' && (
              <>
                <span className="form-kicker">04 · SEATING OPTIMISATION</span>
                <h2 id="tool-modal-title">Seating configuration</h2>
                <p className="workspace-modal-copy">
                  Configured for <strong>{event.seating_preference}</strong> tables with <strong>{event.preferred_table_capacity}</strong> seats per table (~{estimatedTables} tables for {event.expected_guest_count} guests).
                </p>
                <div className="workspace-modal-box">
                  <strong>Priority seating notes</strong>
                  <p>{event.vip_seating_requirements || event.accessibility_requirements || 'No VIP or accessibility seating notes added yet.'}</p>
                </div>
                <div className="workspace-modal-actions">
                  <button type="button" className="event-edit-button" onClick={() => { setActiveToolModal(null); setWizardOpen(true) }}>
                    <Pencil size={14} /> Refine seating preferences
                  </button>
                </div>
              </>
            )}
            {activeToolModal === 'tasks' && (
              <>
                <span className="form-kicker">06 · TASKS AND CHECKLIST</span>
                <h2 id="tool-modal-title">Celebration milestones</h2>
                <p className="workspace-modal-copy">
                  Keep track of key steps for {event.name} ({getDaysCountdown(event.event_date)}).
                </p>
                <ul className="workspace-checklist">
                  {DEFAULT_CHECKLIST_ITEMS.map((item, index) => {
                    const checked = Boolean(checkedTasks[index])
                    return (
                      <li key={item}>
                        <button
                          type="button"
                          className={`workspace-check-item${checked ? ' is-checked' : ''}`}
                          onClick={() => toggleTask(index)}
                        >
                          <CheckCircle2 size={17} />
                          <span>{item}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <div className="workspace-modal-actions">
                  <button type="button" className="event-edit-button" onClick={() => downloadEventBrief(event)}>
                    <Download size={14} /> Export celebration brief
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {wizardOpen && event && (
        <EventWizard
          event={event}
          onClose={() => setWizardOpen(false)}
          onSaved={fetchEvent}
        />
      )}
    </main>
  )
}

export default EventDetailPage
