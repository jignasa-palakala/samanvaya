import axios from 'axios'
import { ArrowUpRight, CalendarDays, ChevronDown, LogOut, UsersRound } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Brand } from '../components/auth/Brand'
import { WelcomeCollage } from '../components/dashboard/WelcomeCollage'
import { EventsSection } from '../components/events/EventsSection'
import { EventWizard } from '../components/events/EventWizard'
import { useAuth } from '../contexts/AuthContext'
import { getApiError } from '../services/api'
import { eventsService } from '../services/events'
import type { WeddingEvent } from '../types/events'

export function DashboardPage() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const pageRef = useRef<HTMLElement>(null)
  const profileMenuRef = useRef<HTMLDetailsElement>(null)
  const [error, setError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [events, setEvents] = useState<WeddingEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [eventsError, setEventsError] = useState('')
  const [eventsScene, setEventsScene] = useState(false)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState<WeddingEvent | null>(null)

  const refreshEvents = useCallback(async () => {
    setEventsLoading(true)
    setEventsError('')
    try {
      setEvents(await eventsService.list())
    } catch (requestError) {
      const message =
        axios.isAxiosError(requestError) && requestError.response?.status === 404
          ? 'The Events API is missing from this backend. Restart FastAPI to load the event routes.'
          : getApiError(requestError, 'Your celebrations could not be loaded. Please try again.')
      setEventsError(message)
    } finally {
      setEventsLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshEvents()
  }, [refreshEvents])

  useEffect(() => {
    if (!location.hash) return
    const targetId = location.hash.slice(1)
    const timer = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'start',
      })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [location.hash])

  useEffect(() => {
    const eventsSection = document.getElementById('events')
    const header = document.querySelector('.dashboard-header')
    if (!eventsSection || !header) return

    let observer: IntersectionObserver | undefined
    const observeHeaderScene = () => {
      observer?.disconnect()
      const sceneBandHeight = Math.min(window.innerHeight, header.getBoundingClientRect().height + 24)
      observer = new IntersectionObserver(([entry]) => {
        setEventsScene(entry.isIntersecting)
      }, {
        rootMargin: `0px 0px -${window.innerHeight - sceneBandHeight}px 0px`,
      })
      observer.observe(eventsSection)
    }

    observeHeaderScene()
    window.addEventListener('resize', observeHeaderScene)
    return () => {
      window.removeEventListener('resize', observeHeaderScene)
      observer?.disconnect()
    }
  }, [])

  useEffect(() => {
    const page = pageRef.current
    if (!page) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      page.style.setProperty('--welcome-p', '0')
      return
    }

    let rafId = 0
    const updateWelcomeParallax = () => {
      rafId = 0
      const maxTravel = Math.max(window.innerHeight * 0.85, 520)
      const progress = Math.min(1, Math.max(0, window.scrollY / maxTravel))
      page.style.setProperty('--welcome-p', progress.toFixed(4))
    }

    const scheduleUpdate = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateWelcomeParallax)
    }

    updateWelcomeParallax()
    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.addEventListener('resize', scheduleUpdate, { passive: true })
    return () => {
      window.removeEventListener('scroll', scheduleUpdate)
      window.removeEventListener('resize', scheduleUpdate)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [])

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const menu = profileMenuRef.current
      if (menu?.open && !menu.contains(event.target as Node)) {
        menu.open = false
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && profileMenuRef.current?.open) {
        profileMenuRef.current.open = false
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  async function handleSignOut() {
    setError('')
    setSigningOut(true)
    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch (requestError) {
      setError(getApiError(requestError, 'We could not sign you out. Please try again.'))
    } finally {
      setSigningOut(false)
    }
  }

  function openCreateEvent() {
    setEditingEvent(null)
    setWizardOpen(true)
  }

  function handleOpenEventPage(event: WeddingEvent) {
    navigate(`/events/${event.id}`, { state: { event } })
  }

  function openGuestPlanning() {
    if (events.length > 0) {
      navigate(`/events/${events[0].id}#event-workspace`, { state: { event: events[0] } })
      return
    }
    scrollTo('events')
  }

  async function handleEventSaved() {
    await refreshEvents()
    window.requestAnimationFrame(() => {
      document.getElementById('events-gallery')?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'start',
      })
    })
  }

  function scrollTo(sectionId: string) {
    if (profileMenuRef.current?.open) profileMenuRef.current.open = false
    if (sectionId === 'welcome') {
      window.scrollTo({
        top: 0,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
      return
    }
    document.getElementById(sectionId)?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    })
  }

  return (
    <main className="dashboard-page" ref={pageRef}>
      <header className={`dashboard-header${eventsScene ? ' events-scene-header' : ''}`} id="home">
        <Brand />
        <nav className="dashboard-nav" aria-label="Main navigation">
          <button className={`dashboard-nav-item${!eventsScene ? ' active' : ''}`} type="button" onClick={() => scrollTo('welcome')}>Home</button>
          <button className={`dashboard-nav-item${eventsScene ? ' active' : ''}`} type="button" onClick={() => scrollTo('events')}>Events</button>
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
              {error && <span className="form-error" role="alert">{error}</span>}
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

      <WelcomeCollage />

      <div className="dashboard-welcome-parallax">
        <section className="dashboard-welcome" id="welcome" aria-labelledby="welcome-title">
          <div className="welcome-inline-doodle" aria-hidden="true">
            <svg viewBox="0 0 64 42" fill="none">
              <path d="M8 31C18 19 32 14 48 16" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              <path d="M46 11L53 16L46 21" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M22 10C22.5 14 24 15.5 28 16C24 16.5 22.5 18 22 22C21.5 18 20 16.5 16 16C20 15.5 21.5 14 22 10Z" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="form-kicker">YOUR WEDDING, BEAUTIFULLY IN HAND</span>
          <h1 id="welcome-title">Good things are coming, {user?.name.split(' ')[0]}.</h1>
          <p>Your planning space is ready whenever you are.</p>
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>
      </div>

      <div className="dashboard-cards-parallax">
        <section className="dashboard-cards" aria-label="Planning tools">
          <article className="dashboard-card">
            <span className="dashboard-card-icon"><CalendarDays size={21} /></span>
            <span className="dashboard-card-label">YOUR CELEBRATION</span>
            <h2>Plan the details</h2>
            <p>Gather your date, venue ideas and all the thoughtful touches in one place.</p>
            <button className="dashboard-card-cta" type="button" onClick={openCreateEvent}>
              Start planning <ArrowUpRight size={15} />
            </button>
          </article>
          <article className="dashboard-card">
            <span className="dashboard-card-icon sage-icon"><UsersRound size={21} /></span>
            <span className="dashboard-card-label">THE PEOPLE YOU LOVE</span>
            <h2>Bring everyone together</h2>
            <p>Make room for every guest with a seating plan that feels just right.</p>
            <button className="dashboard-card-cta" type="button" onClick={openGuestPlanning}>
              Manage guests & seating <ArrowUpRight size={15} />
            </button>
          </article>
        </section>
      </div>

      <EventsSection
        events={events}
        loading={eventsLoading}
        error={eventsError}
        onAddEvent={openCreateEvent}
        onSelectEvent={handleOpenEventPage}
      />

      <footer className="dashboard-footer">
        <div className="dashboard-footer-inner">
          <div className="dashboard-footer-brand">
            <Brand />
            <p>Thoughtful planning for the days you’ll treasure.</p>
          </div>
          <nav className="dashboard-footer-nav" aria-label="Footer navigation">
            <button type="button" onClick={() => scrollTo('welcome')}>Home</button>
            <button type="button" onClick={() => scrollTo('events')}>Events</button>
          </nav>
          <span className="dashboard-footer-note">Made with care for your once-in-a-lifetime day</span>
          <span className="dashboard-footer-copy">© {new Date().getFullYear()} Samanvaya</span>
        </div>
      </footer>
      {wizardOpen && (
        <EventWizard
          event={editingEvent}
          onClose={() => setWizardOpen(false)}
          onSaved={handleEventSaved}
        />
      )}
    </main>
  )
}

export default DashboardPage