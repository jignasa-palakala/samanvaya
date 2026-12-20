import axios from 'axios'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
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
  Check,
  Copy,
  ImageDown,
  Link2,
  Search,
} from 'lucide-react'
import {
  downloadInvitationAsPdf,
  downloadInvitationAsPng,
} from '../utils/invitationDownload'
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Brand } from '../components/auth/Brand'
import { eventCover } from '../components/events/EventDetailsDialog'
import { EventWizard } from '../components/events/EventWizard'
import { InvitationCard } from '../components/events/InvitationCard'
import { useAuth } from '../contexts/AuthContext'
import { getApiError } from '../services/api'
import { eventsService } from '../services/events'
import {
  guestsToCsv,
  invokeSeatingLambda,
  parseCsvIds,
  tablesToCsv,
} from '../services/seatingLambda'
import type { WeddingEvent } from '../types/events'
import type { GuestRecord, LambdaResponse, VenueTableRecord } from '../types/seating'
import { TasksChecklistModal } from '../components/events/TasksChecklistModal'
import { DEFAULT_TASKS, type TaskItem } from '../types/tasks'
import { ReportsExportsModal } from '../components/events/ReportsExportsModal'
import { layoutsService } from '../services/layouts'
import type { VenueObject } from '../types/venue'

const weekdaysShort = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

const EMPTY_GUEST_FORM = {
  guest_id: '',
  name: '',
  family_id: '',
  age_group: 'adult' as GuestRecord['age_group'],
  wheelchair: false,
  rsvp_status: 'confirmed' as GuestRecord['rsvp_status'],
  preferred_group: '',
  special_requirements: '',
  avoid_guest_ids_raw: '',
  table_preference: 'near_stage',
  priority: 'medium' as GuestRecord['priority'],
  existing_table_id: '',
}

const EMPTY_TABLE_FORM = {
  table_id: '',
  table_name: '',
  capacity: 8,
  zone: 'north',
  x_coordinate: 100,
  y_coordinate: 150,
  wheelchair_accessible: false,
  draught_zone: false,
  near_stage: false,
  table_status: 'available' as VenueTableRecord['table_status'],
}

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

function triggerCsvDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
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

const RSVP_STATUS_STYLES: Record<
  'confirmed' | 'pending' | 'declined',
  {
    bg: string
    border: string
    text: string
    dot: string
    rowBg: string
    activeBg: string
  }
> = {
  confirmed: {
    bg: '#ecfdf3',
    border: '#bbf7d0',
    text: '#166534',
    dot: '#22c55e',
    rowBg: '#f6fcf8',
    activeBg: '#dcfce7',
  },
  pending: {
    bg: '#fefce8',
    border: '#fde68a',
    text: '#854d0e',
    dot: '#eab308',
    rowBg: '#fffdf5',
    activeBg: '#fef9c3',
  },
  declined: {
    bg: '#fef2f2',
    border: '#fecaca',
    text: '#991b1b',
    dot: '#ef4444',
    rowBg: '#fff8f8',
    activeBg: '#fee2e2',
  },
}

const FEATURE_TONES: Record<
  string,
  {
    cardBg: string
    border: string
    topAccent: string
    pillBg: string
    pillText: string
    iconBg: string
    iconText: string
    metaBg: string
    metaBorder: string
    btnText: string
  }
> = {
  '01': { // Soft Sky
    cardBg: '#F6F9FC',
    border: '#D7E3EE',
    topAccent: '#6B90B0',
    pillBg: '#E6EFF6',
    pillText: '#3A5A78',
    iconBg: '#E6EFF6',
    iconText: '#496E90',
    metaBg: '#EDF3F8',
    metaBorder: '#D7E3EE',
    btnText: '#3A5A78',
  },
  '02': { // Pale Sage Green
    cardBg: '#F5F9F3',
    border: '#D6E4D1',
    topAccent: '#709468',
    pillBg: '#E4EFE0',
    pillText: '#3D5E36',
    iconBg: '#E4EFE0',
    iconText: '#4E7546',
    metaBg: '#ECF3E9',
    metaBorder: '#D6E4D1',
    btnText: '#3D5E36',
  },
  '03': { // Soft Butter Yellow
    cardBg: '#FFFDF2',
    border: '#EDE0B4',
    topAccent: '#C29D3C',
    pillBg: '#FBF2CF',
    pillText: '#785D18',
    iconBg: '#FBF2CF',
    iconText: '#967422',
    metaBg: '#FCF6DE',
    metaBorder: '#EDE0B4',
    btnText: '#785D18',
  },
  '05': { // Soft Lavender
    cardBg: '#F8F6FC',
    border: '#E0D9EC',
    topAccent: '#8673A8',
    pillBg: '#ECE6F5',
    pillText: '#534173',
    iconBg: '#ECE6F5',
    iconText: '#6B5690',
    metaBg: '#F1EDF7',
    metaBorder: '#E0D9EC',
    btnText: '#534173',
  },
  '04': { // Dusty Blush / Rose
    cardBg: '#FDF6F6',
    border: '#EED6D6',
    topAccent: '#BD6E6E',
    pillBg: '#F7E4E4',
    pillText: '#803E3E',
    iconBg: '#F7E4E4',
    iconText: '#9C5252',
    metaBg: '#F9ECEC',
    metaBorder: '#EED6D6',
    btnText: '#803E3E',
  },
  '06': { // Pale Mint
    cardBg: '#F3FAF8',
    border: '#CFE4DE',
    topAccent: '#5C9688',
    pillBg: '#E0F0EB',
    pillText: '#2F6256',
    iconBg: '#E0F0EB',
    iconText: '#407A6C',
    metaBg: '#E9F4F1',
    metaBorder: '#CFE4DE',
    btnText: '#2F6256',
  },
  '07': { // Warm Peach / Terracotta
    cardBg: '#FDF7F2',
    border: '#EBD9C8',
    topAccent: '#C07F52',
    pillBg: '#F7E8DB',
    pillText: '#7D4B28',
    iconBg: '#F7E8DB',
    iconText: '#996038',
    metaBg: '#F9EFE6',
    metaBorder: '#EBD9C8',
    btnText: '#7D4B28',
  },
}


export function EventDetailPage() {
  const [inviteModalTab, setInviteModalTab] = useState<'card' | 'rsvp'>('card')
  const [rsvpFilter, setRsvpFilter] = useState<'all' | GuestRecord['rsvp_status']>('all')
  const [rsvpSearch, setRsvpSearch] = useState('')
  const [copiedRsvpLink, setCopiedRsvpLink] = useState(false)
  const { eventId } = useParams<{ eventId: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, signOut } = useAuth()
  const invitationCaptureRef = useRef<HTMLElement>(null)
  const [downloadingInvite, setDownloadingInvite] = useState<null | 'png' | 'pdf'>(null)
  const [inviteFeedback, setInviteFeedback] = useState('')
  const [copiedInviteText, setCopiedInviteText] = useState(false)

  const initialEvent = (location.state as { event?: WeddingEvent } | null)?.event ?? null
  const [event, setEvent] = useState<WeddingEvent | null>(initialEvent)
  const [loading, setLoading] = useState(!initialEvent)
  const [loadError, setLoadError] = useState('')
  const [headerOverHero, setHeaderOverHero] = useState(true)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [invitationExpanded, setInvitationExpanded] = useState(false)
  const [activeToolModal, setActiveToolModal] = useState<
  null | 'guests' | 'venue' | 'seating' | 'tasks' | 'reports'
>(null)
  const [deleting, setDeleting] = useState(false)
  const [actionError, setActionError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [tasks, setTasks] = useState<TaskItem[]>(DEFAULT_TASKS)

  const [guests, setGuests] = useState<GuestRecord[]>([])
  const [tables, setTables] = useState<VenueTableRecord[]>([])
  const [guestForm, setGuestForm] = useState(EMPTY_GUEST_FORM)
  const [tableForm, setTableForm] = useState(EMPTY_TABLE_FORM)
  const [lambdaBusy, setLambdaBusy] = useState<null | string>(null)
  const [lambdaResult, setLambdaResult] = useState<LambdaResponse | null>(null)
  const [assignments, setAssignments] = useState<LambdaResponse['assignments']>([])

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
      const storedTasks = window.localStorage.getItem(`samanvaya:tasks:${eventId}`)
      if (storedTasks) {
        const parsed = JSON.parse(storedTasks)
        if (Array.isArray(parsed)) {
          setTasks(parsed as TaskItem[])
        } else {
          setTasks(
            DEFAULT_TASKS.map((t, i) => ({
              ...t,
              completed: Boolean((parsed as Record<number, boolean>)[i]),
            })),
          )
        }
      }

      const storedGuests = window.localStorage.getItem(`samanvaya:guests:${eventId}`)
      const parsedGuests = storedGuests ? (JSON.parse(storedGuests) as GuestRecord[]) : []
      setGuests(parsedGuests)
      setGuestForm({ ...EMPTY_GUEST_FORM, guest_id: `G${String(parsedGuests.length + 1).padStart(3, '0')}` })

      // 1. Load saved seating assignments from SeatingPlanPage
      const storedPlan = window.localStorage.getItem(`samanvaya:seating:${eventId}`)
      if (storedPlan) {
        const parsedPlan = JSON.parse(storedPlan) as { assignments?: LambdaResponse['assignments'] }
        if (Array.isArray(parsedPlan.assignments)) {
          setAssignments(parsedPlan.assignments)
        }
      }

      // 2. Load tables from localStorage (venue.csv), or fall back to Venue Designer layout
      const storedTables = window.localStorage.getItem(`samanvaya:tables:${eventId}`)
      const parsedTables = storedTables ? (JSON.parse(storedTables) as VenueTableRecord[]) : []
      if (parsedTables.length > 0) {
        setTables(parsedTables)
        setTableForm({
          ...EMPTY_TABLE_FORM,
          table_id: `T${String(parsedTables.length + 1).padStart(2, '0')}`,
          table_name: `Table ${parsedTables.length + 1}`,
        })
      } else {
        void layoutsService
          .get(eventId)
          .then((savedLayout) => {
            if (!savedLayout?.objects?.length) return
            const isDiningTable = (o: VenueObject) =>
              o.category === 'Dining' &&
              (o.type.startsWith('round_table') || o.type.startsWith('rect_table') || o.type === 'banquet_table')

            const extracted: VenueTableRecord[] = savedLayout.objects
              .filter(isDiningTable)
              .map((obj, index) => ({
                table_id: obj.id,
                table_name: `T${String(index + 1).padStart(2, '0')}`,
                capacity: Math.max(
                  1,
                  Math.round(
                    obj.chairCount ??
                      (obj as VenueObject & { chair_count?: number }).chair_count ??
                      obj.capacity ??
                      8,
                  ),
                ),
                zone: 'main',
                x_coordinate: Math.round(obj.x),
                y_coordinate: Math.round(obj.y),
                wheelchair_accessible: obj.accessibility !== false,
                draught_zone: false,
                near_stage: false,
                table_status: 'available',
              }))

            if (extracted.length > 0) {
              setTables(extracted)
              setTableForm({
                ...EMPTY_TABLE_FORM,
                table_id: `T${String(extracted.length + 1).padStart(2, '0')}`,
                table_name: `Table ${extracted.length + 1}`,
              })
            }
          })
          .catch(() => {
            // Ignore layout fetch errors here
          })
      }
    } catch {
      // Ignore storage errors
    }
  }, [eventId])

  function persistGuests(next: GuestRecord[]) {
    setGuests(next)
    if (eventId) {
      try {
        window.localStorage.setItem(`samanvaya:guests:${eventId}`, JSON.stringify(next))
      } catch {
        // Ignore storage errors
      }
    }
  }

  function persistTables(next: VenueTableRecord[]) {
    setTables(next)
    if (eventId) {
      try {
        window.localStorage.setItem(`samanvaya:tables:${eventId}`, JSON.stringify(next))
      } catch {
        // Ignore storage errors
      }
    }
  }

  function persistTasks(next: TaskItem[]) {
  setTasks(next)
  if (eventId) {
    try {
      window.localStorage.setItem(`samanvaya:tasks:${eventId}`, JSON.stringify(next))
    } catch {
      // Ignore storage errors
    }
  }
}

  function handleSaveGuest(e: FormEvent) {
    e.preventDefault()
    if (!guestForm.name.trim()) return
    const nextId = guestForm.guest_id.trim() || `G${String(guests.length + 1).padStart(3, '0')}`
    const record: GuestRecord = {
      guest_id: nextId,
      name: guestForm.name.trim(),
      family_id: guestForm.family_id.trim(),
      age_group: guestForm.age_group,
      wheelchair: guestForm.wheelchair,
      rsvp_status: guestForm.rsvp_status,
      preferred_group: guestForm.preferred_group.trim() || guestForm.family_id.trim(),
      special_requirements: guestForm.special_requirements.trim(),
      avoid_guest_ids: parseCsvIds(guestForm.avoid_guest_ids_raw),
      table_preference: guestForm.table_preference.trim(),
      priority: guestForm.priority,
      existing_table_id: guestForm.existing_table_id.trim(),
    }
    const idx = guests.findIndex((g) => g.guest_id === nextId)
    const updated = idx >= 0 ? guests.map((g, i) => (i === idx ? record : g)) : [...guests, record]
    persistGuests(updated)
    setGuestForm({ ...EMPTY_GUEST_FORM, guest_id: `G${String(updated.length + 1).padStart(3, '0')}` })
  }

  function handleEditGuest(g: GuestRecord) {
    setGuestForm({
      guest_id: g.guest_id,
      name: g.name,
      family_id: g.family_id,
      age_group: g.age_group,
      wheelchair: g.wheelchair,
      rsvp_status: g.rsvp_status,
      preferred_group: g.preferred_group,
      special_requirements: g.special_requirements,
      avoid_guest_ids_raw: g.avoid_guest_ids.join(', '),
      table_preference: g.table_preference,
      priority: g.priority,
      existing_table_id: g.existing_table_id,
    })
  }

  function handleDeleteGuest(guestId: string) {
    persistGuests(guests.filter((g) => g.guest_id !== guestId))
  }

  function handleSaveTable(e: FormEvent) {
    e.preventDefault()
    const nextId = tableForm.table_id.trim() || `T${String(tables.length + 1).padStart(2, '0')}`
    const record: VenueTableRecord = {
      table_id: nextId,
      table_name: tableForm.table_name.trim() || `Table ${tables.length + 1}`,
      capacity: Math.max(1, Number(tableForm.capacity) || 8),
      zone: tableForm.zone.trim() || 'north',
      x_coordinate: Number(tableForm.x_coordinate) || 0,
      y_coordinate: Number(tableForm.y_coordinate) || 0,
      wheelchair_accessible: tableForm.wheelchair_accessible,
      draught_zone: tableForm.draught_zone,
      near_stage: tableForm.near_stage,
      table_status: tableForm.table_status,
    }
    const idx = tables.findIndex((t) => t.table_id === nextId)
    const updated = idx >= 0 ? tables.map((t, i) => (i === idx ? record : t)) : [...tables, record]
    persistTables(updated)
    setTableForm({
      ...EMPTY_TABLE_FORM,
      table_id: `T${String(updated.length + 1).padStart(2, '0')}`,
      table_name: `Table ${updated.length + 1}`,
    })
  }

  function handleDeleteTable(tableId: string) {
    persistTables(tables.filter((t) => t.table_id !== tableId))
  }

  async function handleRsvpChange(guestId: string, rsvp_status: GuestRecord['rsvp_status']) {
    if (!event) return
    const updated = guests.map((g) => (g.guest_id === guestId ? { ...g, rsvp_status } : g))
    persistGuests(updated)
    setLambdaBusy(`rsvp-${guestId}`)
    try {
      const res = await invokeSeatingLambda({
        action: 'update_rsvp',
        event_id: event.id,
        guests: updated,
        rsvp_update: { guest_id: guestId, rsvp_status },
      })
      setLambdaResult(res)
      if (res.guests) persistGuests(res.guests)
    } catch (err) {
      setLambdaResult({
        ok: false,
        action: 'update_rsvp',
        errors: [getApiError(err, 'Failed to sync RSVP with Lambda.')],
      })
    } finally {
      setLambdaBusy(null)
    }
  }
  async function handleDownloadInvitation(format: 'png' | 'pdf') {
  if (!event || !invitationCaptureRef.current) return
  setDownloadingInvite(format)
  setInviteFeedback('')
  try {
    if (format === 'png') {
      await downloadInvitationAsPng(invitationCaptureRef.current, event.name)
      setInviteFeedback('PNG saved to your downloads.')
    } else {
      await downloadInvitationAsPdf(invitationCaptureRef.current, event.name)
      setInviteFeedback('PDF saved to your downloads.')
    }
  } catch {
    setInviteFeedback('Could not generate the file. Please try again.')
  } finally {
    setDownloadingInvite(null)
  }
}

async function handleCopyInvitationText() {
  if (!event) return
  const text = [
    `With joy in our hearts, you're invited to ${event.name}!`,
    `Hosted by: ${event.host_names}`,
    `Date: ${formatLongDate(event.event_date)}`,
    `Time: ${event.start_time.slice(0, 5)} – ${event.end_time.slice(0, 5)} (${event.timezone})`,
    `Venue: ${event.venue_name}, ${event.venue_address}`,
    ``,
    `Please RSVP here: ${publicRsvpUrl}`,
  ].join('\n')

  try {
    await navigator.clipboard.writeText(text)
    setCopiedInviteText(true)
    setInviteFeedback('Invitation text & RSVP link copied!')
    setTimeout(() => setCopiedInviteText(false), 2500)
  } catch {
    setInviteFeedback('Could not copy text to clipboard.')
  }
}

  async function runLambdaAction(action: 'validate_guests' | 'validate_seating' | 'generate_seating') {
    if (!event) return
    setLambdaBusy(action)
    try {
      const res = await invokeSeatingLambda({
        action,
        event_id: event.id,
        guests,
        tables,
        assignments,
      })
      setLambdaResult(res)
      if (res.assignments) setAssignments(res.assignments)
      if (res.guests) persistGuests(res.guests)
      if (res.tables) persistTables(res.tables)
    } catch (err) {
      setLambdaResult({
        ok: false,
        action,
        errors: [getApiError(err, 'Lambda request failed.')],
      })
    } finally {
      setLambdaBusy(null)
    }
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

      setHeaderOverHero(wsRect.top > 92)

      const heroTravel = Math.max(vh * 0.78, 420)
      const heroP = clamp(window.scrollY / heroTravel)
      heroStage.style.setProperty('--hero-p', easeOutCubic(heroP).toFixed(4))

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

  const rsvpCounts = useMemo(() => {
  return guests.reduce(
    (acc, g) => {
      if (g.rsvp_status === 'confirmed' || g.rsvp_status === 'pending' || g.rsvp_status === 'declined') {
        acc[g.rsvp_status] += 1
      }
      return acc
    },
    { confirmed: 0, pending: 0, declined: 0 },
  )
}, [guests])

const filteredRsvpGuests = useMemo(() => {
  const query = rsvpSearch.trim().toLowerCase()
  return guests.filter((g) => {
    const matchesStatus = rsvpFilter === 'all' || g.rsvp_status === rsvpFilter
    const matchesQuery =
      !query ||
      g.name.toLowerCase().includes(query) ||
      g.guest_id.toLowerCase().includes(query) ||
      (g.family_id && g.family_id.toLowerCase().includes(query))
    return matchesStatus && matchesQuery
  })
}, [guests, rsvpFilter, rsvpSearch])

const publicRsvpUrl = event ? `${window.location.origin}/rsvp/${event.id}` : ''

async function handleCopyRsvpLink() {
  if (!publicRsvpUrl) return
  try {
    await navigator.clipboard.writeText(publicRsvpUrl)
    setCopiedRsvpLink(true)
    setInviteFeedback('Public RSVP link copied!')
    setTimeout(() => setCopiedRsvpLink(false), 2500)
  } catch {
    setInviteFeedback('Could not copy the RSVP link.')
  }
}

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
          meta: guests.length > 0 ? `${guests.length} records · ${event.expected_guest_count} expected` : `${event.expected_guest_count} guests expected`,
          icon: <UsersRound size={20} />,
          actionLabel: 'Open preview',
          onAction: () => navigate(`/events/${event.id}/guests`, { state: { event } }),
        },
        {
          priority: '03',
          title: 'Venue designer',
          subtitle: '2D space planning scaled to your venue',
          meta: tables.length > 0 ? `${tables.length} tables · ${event.venue_setting}` : `${event.venue_length} × ${event.venue_width} ${event.venue_unit} · ${event.venue_setting}`,
          icon: <LayoutGrid size={20} />,
          actionLabel: 'Open designer',
          onAction: () => navigate(`/events/${eventId}/venue-designer`),
        },
        {
          priority: '04',
          title: 'Seating optimisation',
          subtitle: 'Intelligent table layouts & preferences',
          meta: assignments?.length ? `${assignments.length} assigned · ~${estimatedTables} tables` : `${event.seating_preference} tables · ~${estimatedTables} tables`,
          icon: <Sparkles size={20} />,
          actionLabel: 'View seating plan',
          onAction: () => navigate(`/events/${event.id}/seating`, { state: { event } }),
      },
      {
        priority: '05',
        title: 'Invitations and RSVP',
        subtitle: 'Preview, download (PNG/PDF) & track guest responses',
        meta:
          guests.length > 0
            ? `${rsvpCounts.confirmed} confirmed · ${rsvpCounts.pending} pending`
            : 'Ready to view, download & share',
        icon: <MailOpen size={20} />,
        actionLabel: 'Open & manage RSVP',
        onAction: () => {
          setInviteModalTab('card')
          setInvitationExpanded(true)
        },
      },
      // In workspaceFeatures for priority '06':
{
  priority: '06',
  title: 'Tasks and checklist',
  subtitle: 'Milestones leading to your celebration',
  meta: `${tasks.filter((t) => t.completed).length} of ${tasks.length} completed`,
  icon: <ClipboardList size={20} />,
  actionLabel: 'Open checklist',
  onAction: () => setActiveToolModal('tasks'),
},
        {
  priority: '07',
  title: 'Reports and exports',
  subtitle: 'PDF brief, CSV spreadsheets & print view',
  meta: 'Ready to export',
  icon: <FileText size={20} />,
  actionLabel: 'Open exports',
  onAction: () => setActiveToolModal('reports'),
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
  {workspaceFeatures.map((feature, idx) => {
    const tone = FEATURE_TONES[feature.priority] ?? FEATURE_TONES['01']
    return (
      <article
  key={feature.priority}
  className="workspace-feature-card"
  data-reveal
  data-stagger={String((idx % 3) * 0.08)}
  style={{
    background: tone.cardBg,
    borderColor: tone.border,
    borderTop: `4px solid ${tone.topAccent}`,
    gridColumn: feature.priority === '07' ? '2 / 3' : undefined,
  }}
>
        <div className="workspace-feature-top">
          <span
            className="workspace-priority-pill"
            style={{ background: tone.pillBg, color: tone.pillText }}
          >
            {feature.priority}
          </span>
          <span
            className="workspace-feature-icon"
            style={{ background: tone.iconBg, color: tone.iconText }}
          >
            {feature.icon}
          </span>
        </div>
        <h3>{feature.title}</h3>
        <p className="workspace-feature-sub">{feature.subtitle}</p>
        <span
          className="workspace-feature-meta"
          style={{
            background: tone.metaBg,
            borderColor: tone.metaBorder,
            color: tone.pillText,
          }}
        >
          {feature.meta}
        </span>
        <button
          type="button"
          className="workspace-feature-btn"
          onClick={feature.onAction}
          style={{ color: tone.btnText }}
        >
          {feature.actionLabel} <ArrowUpRight size={14} />
        </button>
      </article>
    )
  })}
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

              <article
                className="detail-chapter detail-chapter--story"
                data-reveal
                data-stagger="0.04"
                style={{
                  backgroundImage: `linear-gradient(110deg, rgba(255, 249, 235, 0.9), rgba(255, 253, 249, 0.78)), url("${eventCover(event.event_type)}")`,
                }}
              >
                <div className="detail-chapter-label">
                  <span>CHAPTER I</span>
                  <h3>The Celebration & Schedule</h3>
                </div>
                <div className="detail-chapter-grid">
                  <div className="detail-note-card">
                    <span className="detail-note-sticker" aria-hidden="true">
                      <Sparkles size={17} />
                    </span>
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
                <aside className="venue-blueprint-side-stickers" aria-hidden="true">
                  <span className="venue-blueprint-swoop venue-blueprint-swoop--left">
                    <img
                      src="https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=320&q=85"
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                    <span>LOVE & JOY</span>
                  </span>
                  <span className="venue-blueprint-swoop venue-blueprint-swoop--right">
                    <svg viewBox="0 0 88 88" fill="none">
                      <path d="M44 13C48 25 52 29 65 32C52 35 48 39 44 52C40 39 36 35 23 32C36 29 40 25 44 13Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                      <path d="M64 49C66 55 68 57 75 59C68 61 66 63 64 70C62 63 60 61 53 59C60 57 62 55 64 49Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                      <path d="M18 57C22 66 31 71 41 70" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="3 4" />
                    </svg>
                    <span>MADE OF<br />MEMORIES</span>
                  </span>
                </aside>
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
                    <div className="venue-blueprint-card-header">
                      <div>
                        <span className="detail-mini-kicker">SCALED FLOOR FOOTPRINT</span>
                        <strong className="venue-blueprint-title">A little map of your place</strong>
                      </div>
                      <span className="venue-blueprint-sticker" aria-hidden="true">
                        <Sparkles size={12} /> YOUR PLACE
                      </span>
                    </div>
                    <div className="venue-blueprint-showcase">
                      <div className="venue-blueprint-canvas">
                        <span className="venue-blueprint-doodle" aria-hidden="true">✳</span>
                        <div
                          className="venue-blueprint-rect"
                          style={{ aspectRatio: `${1} / ${floorRatio}` }}
                        >
                          <span>{event.venue_length} {event.venue_unit}</span>
                          <small>{event.venue_width} {event.venue_unit}</small>
                        </div>
                      </div>
                      <div
                        className="venue-photo-sticker"
                        style={{
                          backgroundImage: `linear-gradient(180deg, rgba(35, 25, 16, 0.02) 28%, rgba(35, 25, 16, 0.72) 100%), url("${eventCover(event.event_type)}")`,
                        }}
                        aria-hidden="true"
                      >
                        <span className="venue-photo-caption">THE SETTING</span>
                        <strong>{event.venue_setting}</strong>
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
    <div
  className="invitation-lightbox-dialog"
  role="dialog"
  aria-modal="true"
  aria-label="Invitations and RSVP hub"
  style={{
    width: '92vw',
    maxWidth: inviteModalTab === 'rsvp' ? '680px' : '580px',
    margin: '0 auto',
  }}
>
      <button
        type="button"
        className="invitation-lightbox-close"
        onClick={() => setInvitationExpanded(false)}
        aria-label="Close invitation hub"
      >
        <X size={19} />
      </button>

      {/* Tab Switcher */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          gap: '8px',
          marginBottom: '14px',
        }}
      >
        <button
          type="button"
          className={inviteModalTab === 'card' ? 'event-edit-button' : 'event-bottom-back'}
          onClick={() => setInviteModalTab('card')}
        >
          Invitation Card
        </button>
        <button
          type="button"
          className={inviteModalTab === 'rsvp' ? 'event-edit-button' : 'event-bottom-back'}
          onClick={() => setInviteModalTab('rsvp')}
        >
          RSVP Tracker ({rsvpCounts.confirmed}/{guests.length})
        </button>
      </div>

      {inviteModalTab === 'card' ? (
        <>
          <InvitationCard
            ref={invitationCaptureRef}
            data={event}
            className="invitation-expanded-card"
          />

          <div
            className="invitation-lightbox-actions"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              marginTop: '14px',
            }}
          >
            <button
              type="button"
              className="event-edit-button"
              disabled={downloadingInvite !== null}
              onClick={() => void handleDownloadInvitation('png')}
            >
              <ImageDown size={15} />
              {downloadingInvite === 'png' ? 'Preparing PNG…' : 'Download PNG'}
            </button>
            <button
              type="button"
              className="event-bottom-back"
              disabled={downloadingInvite !== null}
              onClick={() => void handleDownloadInvitation('pdf')}
            >
              <FileText size={15} />
              {downloadingInvite === 'pdf' ? 'Preparing PDF…' : 'Download PDF'}
            </button>
            <button
              type="button"
              className="event-bottom-back"
              onClick={() => void handleCopyInvitationText()}
            >
              {copiedInviteText ? <Check size={15} /> : <Copy size={15} />}
              {copiedInviteText ? 'Copied!' : 'Copy invite + link'}
            </button>
          </div>
        </>
      ) : (
        <div
  className="workspace-modal-box"
  style={{
    background: '#fcf8f2',
    borderRadius: '16px',
    padding: '20px',
    maxHeight: '72vh',
    overflowY: 'auto',
    boxShadow: '0 18px 40px rgba(45, 34, 22, 0.16)',
  }}
>
  {/* Public RSVP Link Bar */}
  <div
    style={{
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '8px',
      padding: '10px 14px',
      borderRadius: '12px',
      background: '#f3ece0',
      border: '1px solid #e4d8c5',
      marginBottom: '14px',
    }}
  >
    <span style={{ fontSize: '0.82rem', color: '#5b4830', wordBreak: 'break-all' }}>
      <Link2 size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />
      {publicRsvpUrl}
    </span>
    <button
      type="button"
      className="event-edit-button"
      onClick={() => void handleCopyRsvpLink()}
    >
      {copiedRsvpLink ? <Check size={14} /> : <Copy size={14} />}
      {copiedRsvpLink ? 'Copied' : 'Copy link'}
    </button>
  </div>

  {/* Color-coded Summary Pills (Only 3 statuses) */}
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      gap: '10px',
      marginBottom: '14px',
    }}
  >
    {(['confirmed', 'pending', 'declined'] as const).map((status) => {
      const style = RSVP_STATUS_STYLES[status]
      const isSelected = rsvpFilter === status
      return (
        <button
          key={status}
          type="button"
          onClick={() => setRsvpFilter(isSelected ? 'all' : status)}
          style={{
            padding: '10px 12px',
            borderRadius: '12px',
            border: isSelected ? `1.5px solid ${style.dot}` : `1px solid ${style.border}`,
            background: isSelected ? style.activeBg : style.bg,
            textAlign: 'center',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: style.text }}>
            {rsvpCounts[status]}
          </div>
          <div
            style={{
              fontSize: '0.75rem',
              fontWeight: 600,
              textTransform: 'capitalize',
              color: style.text,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              marginTop: '2px',
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: style.dot,
                display: 'inline-block',
              }}
            />
            {status}
          </div>
        </button>
      )
    })}
  </div>

  {/* Search & Filter */}
  <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
    <div style={{ position: 'relative', flex: 1 }}>
      <Search
        size={14}
        style={{
          position: 'absolute',
          left: 11,
          top: '50%',
          transform: 'translateY(-50%)',
          color: '#8c6d46',
        }}
      />
      <input
        type="search"
        placeholder="Search guest name, ID or family…"
        value={rsvpSearch}
        onChange={(e) => setRsvpSearch(e.target.value)}
        style={{
          width: '100%',
          padding: '8px 10px 8px 32px',
          borderRadius: '9px',
          border: '1px solid #d7cab8',
          background: '#fff',
          fontSize: '0.88rem',
        }}
      />
    </div>
    <select
      value={rsvpFilter}
      onChange={(e) => setRsvpFilter(e.target.value as 'all' | 'confirmed' | 'pending' | 'declined')}
      style={{
        padding: '8px 12px',
        borderRadius: '9px',
        border: '1px solid #d7cab8',
        background: '#fff',
        fontSize: '0.86rem',
        color: '#3b2f22',
      }}
    >
      <option value="all">All ({guests.length})</option>
      <option value="confirmed">Confirmed ({rsvpCounts.confirmed})</option>
      <option value="pending">Pending ({rsvpCounts.pending})</option>
      <option value="declined">Declined ({rsvpCounts.declined})</option>
    </select>
  </div>

  {/* Guest List */}
  {filteredRsvpGuests.length === 0 ? (
    <p style={{ textAlign: 'center', color: '#7b6851', fontSize: '0.9rem', padding: '18px 0' }}>
      {guests.length === 0
        ? 'No guests added yet. Add guests in 02 Guest management to track RSVPs.'
        : 'No guests match your filter.'}
    </p>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {filteredRsvpGuests.map((g) => {
        const statusKey = (
          g.rsvp_status === 'confirmed' || g.rsvp_status === 'declined'
            ? g.rsvp_status
            : 'pending'
        ) as 'confirmed' | 'pending' | 'declined'
        const s = RSVP_STATUS_STYLES[statusKey]

        return (
          <div
            key={g.guest_id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              padding: '10px 12px',
              borderRadius: '10px',
              background: s.rowBg,
              border: `1px solid ${s.border}`,
              borderLeft: `4px solid ${s.dot}`,
              transition: 'background 0.15s ease',
            }}
          >
            <div>
              <strong style={{ color: '#3b2f22', fontSize: '0.92rem' }}>{g.name}</strong>
              <div style={{ fontSize: '0.75rem', color: '#7b6851', marginTop: '1px' }}>
                {g.guest_id} {g.family_id ? `· Family ${g.family_id}` : ''}
              </div>
            </div>

            <select
              disabled={lambdaBusy === `rsvp-${g.guest_id}`}
              value={statusKey}
              onChange={(e) =>
                void handleRsvpChange(
                  g.guest_id,
                  e.target.value as GuestRecord['rsvp_status'],
                )
              }
              style={{
                padding: '6px 10px',
                borderRadius: '999px',
                border: `1px solid ${s.border}`,
                background: s.bg,
                color: s.text,
                fontSize: '0.82rem',
                fontWeight: 600,
                textTransform: 'capitalize',
                cursor: 'pointer',
              }}
            >
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending</option>
              <option value="declined">Declined</option>
            </select>
          </div>
        )
      })}
    </div>
  )}
</div>
      )}

      {inviteFeedback && (
        <p
          role="status"
          style={{
            textAlign: 'center',
            marginTop: '10px',
            fontSize: '0.85rem',
            color: '#6f5a3e',
            background: 'rgba(252, 248, 242, 0.94)',
            padding: '4px 12px',
            borderRadius: '999px',
          }}
        >
          {inviteFeedback}
        </p>
      )}
    </div>
  </div>
)}

      {activeToolModal && activeToolModal !== 'tasks'&& activeToolModal !== 'reports' && event && (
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
                <span className="form-kicker">02 · GUEST MANAGEMENT (guests.csv)</span>
                <h2 id="tool-modal-title">Guest records & RSVP sync</h2>
                <form className="workspace-modal-box" onSubmit={handleSaveGuest}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                    <input placeholder="guest_id (G001)" value={guestForm.guest_id} onChange={(e) => setGuestForm({ ...guestForm, guest_id: e.target.value })} />
                    <input placeholder="name *" required value={guestForm.name} onChange={(e) => setGuestForm({ ...guestForm, name: e.target.value })} />
                    <input placeholder="family_id (F01)" value={guestForm.family_id} onChange={(e) => setGuestForm({ ...guestForm, family_id: e.target.value })} />
                    <select value={guestForm.age_group} onChange={(e) => setGuestForm({ ...guestForm, age_group: e.target.value as GuestRecord['age_group'] })}>
                      <option value="adult">adult</option>
                      <option value="senior">senior</option>
                      <option value="child">child</option>
                      <option value="infant">infant</option>
                    </select>
                    <select value={guestForm.rsvp_status} onChange={(e) => setGuestForm({ ...guestForm, rsvp_status: e.target.value as GuestRecord['rsvp_status'] })}>
                      <option value="confirmed">confirmed</option>
                      <option value="pending">pending</option>
                      <option value="declined">declined</option>
                    </select>
                    <select value={guestForm.priority} onChange={(e) => setGuestForm({ ...guestForm, priority: e.target.value as GuestRecord['priority'] })}>
                      <option value="high">high</option>
                      <option value="medium">medium</option>
                      <option value="low">low</option>
                    </select>
                    <input placeholder="preferred_group (F01)" value={guestForm.preferred_group} onChange={(e) => setGuestForm({ ...guestForm, preferred_group: e.target.value })} />
                    <input placeholder="special_requirements" value={guestForm.special_requirements} onChange={(e) => setGuestForm({ ...guestForm, special_requirements: e.target.value })} />
                    <input placeholder="avoid_guest_ids (G025, G026)" value={guestForm.avoid_guest_ids_raw} onChange={(e) => setGuestForm({ ...guestForm, avoid_guest_ids_raw: e.target.value })} />
                    <input placeholder="table_preference (near_stage)" value={guestForm.table_preference} onChange={(e) => setGuestForm({ ...guestForm, table_preference: e.target.value })} />
                    <input placeholder="existing_table_id (T01)" value={guestForm.existing_table_id} onChange={(e) => setGuestForm({ ...guestForm, existing_table_id: e.target.value })} />
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input type="checkbox" checked={guestForm.wheelchair} onChange={(e) => setGuestForm({ ...guestForm, wheelchair: e.target.checked })} />
                      wheelchair
                    </label>
                  </div>
                  <div className="workspace-modal-actions" style={{ marginTop: 10 }}>
                    <button type="submit" className="event-edit-button">Save guest</button>
                    <button type="button" className="event-bottom-back" disabled={lambdaBusy === 'validate_guests'} onClick={() => void runLambdaAction('validate_guests')}>
                      {lambdaBusy === 'validate_guests' ? 'Validating…' : 'Validate guests'}
                    </button>
                    <button type="button" className="event-bottom-back" onClick={() => triggerCsvDownload('guests.csv', guestsToCsv(guests))}>
                      <Download size={14} /> Export guests.csv
                    </button>
                  </div>
                </form>

                {guests.length > 0 && (
                  <div className="workspace-modal-box" style={{ maxHeight: 200, overflowY: 'auto' }}>
                    {guests.map((g) => (
                      <div key={g.guest_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '4px 0' }}>
                        <span><strong>{g.guest_id}</strong> · {g.name} ({g.family_id || 'no-fam'})</span>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <select
                            disabled={lambdaBusy === `rsvp-${g.guest_id}`}
                            value={g.rsvp_status}
                            onChange={(e) => void handleRsvpChange(g.guest_id, e.target.value as GuestRecord['rsvp_status'])}
                          >
                            <option value="confirmed">confirmed</option>
                            <option value="pending">pending</option>
                            <option value="declined">declined</option>
                          </select>
                          <button type="button" onClick={() => handleEditGuest(g)}>Edit</button>
                          <button type="button" onClick={() => handleDeleteGuest(g.guest_id)}>Remove</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {lambdaResult && (
                  <div className="workspace-modal-box">
                    <strong>{lambdaResult.action}: {lambdaResult.ok ? 'OK' : 'Issues found'}</strong>
                    {lambdaResult.message && <p>{lambdaResult.message}</p>}
                    {lambdaResult.errors?.map((err, i) => <p key={i} className="form-error">{err}</p>)}
                    {lambdaResult.warnings?.map((w, i) => <p key={i}>{w}</p>)}
                  </div>
                )}
              </>
            )}

            {activeToolModal === 'venue' && (
              <>
                <span className="form-kicker">03 · VENUE DESIGNER (venue.csv)</span>
                <h2 id="tool-modal-title">{event.venue_name}</h2>
                <form className="workspace-modal-box" onSubmit={handleSaveTable}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                    <input placeholder="table_id (T01)" value={tableForm.table_id} onChange={(e) => setTableForm({ ...tableForm, table_id: e.target.value })} />
                    <input placeholder="table_name (Table 1)" value={tableForm.table_name} onChange={(e) => setTableForm({ ...tableForm, table_name: e.target.value })} />
                    <input type="number" min={1} placeholder="capacity" value={tableForm.capacity} onChange={(e) => setTableForm({ ...tableForm, capacity: Number(e.target.value) })} />
                    <input placeholder="zone (north)" value={tableForm.zone} onChange={(e) => setTableForm({ ...tableForm, zone: e.target.value })} />
                    <input type="number" placeholder="x_coordinate" value={tableForm.x_coordinate} onChange={(e) => setTableForm({ ...tableForm, x_coordinate: Number(e.target.value) })} />
                    <input type="number" placeholder="y_coordinate" value={tableForm.y_coordinate} onChange={(e) => setTableForm({ ...tableForm, y_coordinate: Number(e.target.value) })} />
                    <select value={tableForm.table_status} onChange={(e) => setTableForm({ ...tableForm, table_status: e.target.value as VenueTableRecord['table_status'] })}>
                      <option value="available">available</option>
                      <option value="reserved">reserved</option>
                      <option value="locked">locked</option>
                      <option value="full">full</option>
                    </select>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input type="checkbox" checked={tableForm.wheelchair_accessible} onChange={(e) => setTableForm({ ...tableForm, wheelchair_accessible: e.target.checked })} />
                      wheelchair_accessible
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input type="checkbox" checked={tableForm.draught_zone} onChange={(e) => setTableForm({ ...tableForm, draught_zone: e.target.checked })} />
                      draught_zone
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input type="checkbox" checked={tableForm.near_stage} onChange={(e) => setTableForm({ ...tableForm, near_stage: e.target.checked })} />
                      near_stage
                    </label>
                  </div>
                  <div className="workspace-modal-actions" style={{ marginTop: 10 }}>
                    <button type="submit" className="event-edit-button">Save table</button>
                    <button type="button" className="event-bottom-back" onClick={() => triggerCsvDownload('venue.csv', tablesToCsv(tables))}>
                      <Download size={14} /> Export venue.csv
                    </button>
                  </div>
                </form>

                {tables.length > 0 && (
                  <div className="workspace-modal-box" style={{ maxHeight: 180, overflowY: 'auto' }}>
                    {tables.map((t) => (
                      <div key={t.table_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0' }}>
                        <span><strong>{t.table_id}</strong> · {t.table_name} ({t.zone}, cap {t.capacity}, {t.table_status})</span>
                        <button type="button" onClick={() => handleDeleteTable(t.table_id)}>Remove</button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeToolModal === 'seating' && (
              <>
                <span className="form-kicker">04 · SEATING OPTIMISATION</span>
                <h2 id="tool-modal-title">Seating configuration & Lambda runs</h2>
                <p className="workspace-modal-copy">
                  {guests.length} guests · {tables.length} tables · ~{estimatedTables} estimated tables for {event.expected_guest_count} expected guests.
                </p>
                <div className="workspace-modal-actions">
                  <button
                    type="button"
                    className="event-bottom-back"
                    disabled={lambdaBusy === 'validate_seating'}
                    onClick={() => void runLambdaAction('validate_seating')}
                  >
                    {lambdaBusy === 'validate_seating' ? 'Validating…' : 'Validate seating'}
                  </button>
                  <button
                    type="button"
                    className="event-edit-button"
                    disabled={lambdaBusy === 'generate_seating'}
                    onClick={() => void runLambdaAction('generate_seating')}
                  >
                    {lambdaBusy === 'generate_seating' ? 'Generating…' : 'Generate seating'}
                  </button>
                </div>

                {lambdaResult && (
                  <div className="workspace-modal-box" style={{ marginTop: 10 }}>
                    <strong>{lambdaResult.action}: {lambdaResult.ok ? 'OK' : 'Issues found'}</strong>
                    {lambdaResult.message && <p>{lambdaResult.message}</p>}
                    {lambdaResult.errors?.map((err, i) => <p key={i} className="form-error">{err}</p>)}
                    {lambdaResult.warnings?.map((w, i) => <p key={i}>{w}</p>)}
                  </div>
                )}

                {assignments && assignments.length > 0 && (
                  <div className="workspace-modal-box" style={{ marginTop: 10, maxHeight: 200, overflowY: 'auto' }}>
                    {assignments.map((a) => (
                      <div key={`${a.guest_id}-${a.table_id}`}>
                        {a.guest_id} → {a.table_id}{a.seat_number ? ` (seat ${a.seat_number})` : ''}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {activeToolModal === 'tasks' && event && (
        <TasksChecklistModal
          eventName={event.name}
          countdownLabel={getDaysCountdown(event.event_date)}
          tasks={tasks}
          onChangeTasks={persistTasks}
          onExportBrief={() => downloadEventBrief(event)}
          onClose={() => setActiveToolModal(null)}
          hints={{
            'task-guests': guests.length > 0 ? `${guests.length} guests added` : undefined,
            'task-rsvp':
              guests.length > 0
                ? `${rsvpCounts.confirmed} confirmed · ${rsvpCounts.pending} pending`
                : undefined,
            'task-seating':
              assignments && assignments.length > 0
                ? `${assignments.length} assigned`
                : undefined,
          }}
        />
      )}
      {activeToolModal === 'reports' && event && (
  <ReportsExportsModal
    payload={{
      event,
      guests,
      tables,
      assignments: assignments ?? [],
      tasks,
      rsvpCounts,
    }}
    onClose={() => setActiveToolModal(null)}
  />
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