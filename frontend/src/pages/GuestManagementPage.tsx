import axios from 'axios'
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Download,
  LogOut,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
  UsersRound,
} from 'lucide-react'
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Brand } from '../components/auth/Brand'
import { useAuth } from '../contexts/AuthContext'
import { getApiError } from '../services/api'
import { eventsService } from '../services/events'
import { guestsToCsv, invokeSeatingLambda } from '../services/seatingLambda'
import type { WeddingEvent } from '../types/events'
import type { GuestRecord, LambdaResponse } from '../types/seating'

interface GuestDraft {
  guest_id: string
  name: string
  family_id: string
  family_label: string
  age_group: GuestRecord['age_group']
  wheelchair: boolean
  rsvp_status: GuestRecord['rsvp_status']
  preferred_group: string
  special_requirements: string
  avoid_guest_ids: string[]
  table_preference: string
  priority: GuestRecord['priority']
  existing_table_id: string
}

const TABLE_PREF_OPTIONS = [
  { value: 'near_stage', label: 'Near stage' },
  { value: 'quiet_zone', label: 'Quiet zone' },
  { value: 'accessible', label: 'Wheelchair accessible' },
  { value: 'center', label: 'Center hall' },
  { value: '', label: 'No preference' },
]

function nextGuestId(existing: GuestRecord[]): string {
  const maxNum = existing.reduce((acc, g) => {
    const match = /^G(\d+)$/i.exec(g.guest_id.trim())
    return match ? Math.max(acc, Number(match[1])) : acc
  }, 0)
  return `G${String(maxNum + 1).padStart(3, '0')}`
}

function nextFamilyId(existing: GuestRecord[]): string {
  const ids = new Set(existing.map((g) => g.family_id.trim()).filter(Boolean))
  let n = 1
  while (ids.has(`F${String(n).padStart(2, '0')}`)) n += 1
  return `F${String(n).padStart(2, '0')}`
}

function makeEmptyDraft(existing: GuestRecord[], defaultFamilyId = ''): GuestDraft {
  const famId = defaultFamilyId || nextFamilyId(existing)
  return {
    guest_id: nextGuestId(existing),
    name: '',
    family_id: famId,
    family_label: '',
    age_group: 'adult',
    wheelchair: false,
    rsvp_status: 'confirmed',
    preferred_group: famId,
    special_requirements: '',
    avoid_guest_ids: [],
    table_preference: 'near_stage',
    priority: 'medium',
    existing_table_id: '',
  }
}

function parseBool(raw: string | undefined): boolean {
  if (!raw) return false
  return ['true', '1', 'yes', 'y'].includes(raw.trim().toLowerCase())
}

function parseGuestsCsv(text: string): GuestRecord[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (lines.length < 2) return []
  const splitRow = (line: string) =>
    line.match(/("([^"]|"")*"|[^,]*)(?=,|$)/g)?.map((c) => c.trim().replace(/^"|"$/g, '').replace(/""/g, '')) ?? []
  const headers = splitRow(lines[0]).map((h) => h.toLowerCase())
  const idx = (name: string) => headers.indexOf(name)

  return lines.slice(1).map((line, i) => {
    const cols = splitRow(line)
    const avoidRaw = cols[idx('avoid_guest_ids')] ?? ''
    const avoidIds = avoidRaw.split(/[;|]/).map((s) => s.trim()).filter(Boolean)
    const fam = cols[idx('family_id')] ?? ''
    return {
      guest_id: cols[idx('guest_id')] || `G${String(i + 1).padStart(3, '0')}`,
      name: cols[idx('name')] || `Guest ${i + 1}`,
      family_id: fam,
      age_group: (cols[idx('age_group')] as GuestRecord['age_group']) || 'adult',
      wheelchair: parseBool(cols[idx('wheelchair')]),
      rsvp_status: (cols[idx('rsvp_status')] as GuestRecord['rsvp_status']) || 'pending',
      preferred_group: cols[idx('preferred_group')] || fam,
      special_requirements: cols[idx('special_requirements')] || '',
      avoid_guest_ids: avoidIds,
      table_preference: cols[idx('table_preference')] || '',
      priority: (cols[idx('priority')] as GuestRecord['priority']) || 'medium',
      existing_table_id: cols[idx('existing_table_id')] || '',
    }
  })
}

export function GuestManagementPage() {
  const { eventId } = useParams<{ eventId: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, signOut } = useAuth()

  const initialEvent = (location.state as { event?: WeddingEvent } | null)?.event ?? null
  const [event, setEvent] = useState<WeddingEvent | null>(initialEvent)
  const [guests, setGuests] = useState<GuestRecord[]>([])
  const [familyNames, setFamilyNames] = useState<Record<string, string>>({})
  const [draft, setDraft] = useState<GuestDraft>(() => makeEmptyDraft([]))
  const [editingId, setEditingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [rsvpFilter, setRsvpFilter] = useState<'all' | GuestRecord['rsvp_status']>('all')
  const [newFamilyName, setNewFamilyName] = useState('')
  const [avoidSearch, setAvoidSearch] = useState('')
  const [statusBanner, setStatusBanner] = useState<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null)
  const [lambdaResult, setLambdaResult] = useState<LambdaResponse | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const profileMenuRef = useRef<HTMLDetailsElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!eventId) return
    void eventsService.get(eventId).then(setEvent).catch(() => {})
    try {
      const rawGuests = window.localStorage.getItem(`samanvaya:guests:${eventId}`)
      const parsedGuests = rawGuests ? (JSON.parse(rawGuests) as GuestRecord[]) : []
      setGuests(parsedGuests)
      const rawFamilies = window.localStorage.getItem(`samanvaya:families:${eventId}`)
      const parsedFamilies = rawFamilies ? (JSON.parse(rawFamilies) as Record<string, string>) : {}
      setFamilyNames(parsedFamilies)
      setDraft(makeEmptyDraft(parsedGuests))
    } catch {
      // Ignore storage errors
    }
  }, [eventId])

  const saveGuests = useCallback(
    (next: GuestRecord[], nextFamilies?: Record<string, string>) => {
      setGuests(next)
      if (!eventId) return
      try {
        window.localStorage.setItem(`samanvaya:guests:${eventId}`, JSON.stringify(next))
        if (nextFamilies) {
          setFamilyNames(nextFamilies)
          window.localStorage.setItem(`samanvaya:families:${eventId}`, JSON.stringify(nextFamilies))
        }
      } catch {
        // Ignore storage errors
      }
    },
    [eventId],
  )

  const families = useMemo(() => {
    const map = new Map<string, string>()
    Object.entries(familyNames).forEach(([id, label]) => {
      if (id) map.set(id, label || id)
    })
    guests.forEach((g) => {
      if (g.family_id && !map.has(g.family_id)) {
        map.set(g.family_id, familyNames[g.family_id] || g.family_id)
      }
    })
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }))
  }, [familyNames, guests])

  const guestNameById = useMemo(() => {
    const m = new Map<string, string>()
    guests.forEach((g) => m.set(g.guest_id, g.name))
    return m
  }, [guests])

  const filteredGuests = useMemo(() => {
    const q = search.trim().toLowerCase()
    return guests.filter((g) => {
      if (rsvpFilter !== 'all' && g.rsvp_status !== rsvpFilter) return false
      if (!q) return true
      const famLabel = (familyNames[g.family_id] || '').toLowerCase()
      return (
        g.guest_id.toLowerCase().includes(q) ||
        g.name.toLowerCase().includes(q) ||
        g.family_id.toLowerCase().includes(q) ||
        famLabel.includes(q) ||
        g.special_requirements.toLowerCase().includes(q)
      )
    })
  }, [guests, familyNames, search, rsvpFilter])

  const candidateAvoidGuests = useMemo(() => {
    const q = avoidSearch.trim().toLowerCase()
    return guests.filter((g) => {
      if (g.guest_id === draft.guest_id) return false
      if (!q) return true
      return g.name.toLowerCase().includes(q) || g.guest_id.toLowerCase().includes(q)
    })
  }, [guests, draft.guest_id, avoidSearch])

  function handleCreateFamily() {
    const label = newFamilyName.trim()
    if (!label) return
    const id = nextFamilyId(guests.concat(Object.keys(familyNames).map((fid) => ({ family_id: fid })) as GuestRecord[]))
    const nextFamilies = { ...familyNames, [id]: label }
    setFamilyNames(nextFamilies)
    if (eventId) {
      try {
        window.localStorage.setItem(`samanvaya:families:${eventId}`, JSON.stringify(nextFamilies))
      } catch {
        // Ignore
      }
    }
    setDraft((prev) => ({
      ...prev,
      family_id: id,
      family_label: label,
      preferred_group: prev.preferred_group || id,
    }))
    setNewFamilyName('')
  }

  function toggleAvoidGuest(targetId: string) {
    setDraft((prev) => {
      const exists = prev.avoid_guest_ids.includes(targetId)
      return {
        ...prev,
        avoid_guest_ids: exists
          ? prev.avoid_guest_ids.filter((id) => id !== targetId)
          : [...prev.avoid_guest_ids, targetId],
      }
    })
  }

  function handleSaveGuest(e: FormEvent) {
    e.preventDefault()
    if (!draft.name.trim()) return

    const famId = draft.family_id.trim()
    const nextFamilies = { ...familyNames }
    if (famId && draft.family_label.trim()) {
      nextFamilies[famId] = draft.family_label.trim()
    }

    const record: GuestRecord = {
      guest_id: editingId ?? nextGuestId(guests),
      name: draft.name.trim(),
      family_id: famId,
      age_group: draft.age_group,
      wheelchair: draft.wheelchair,
      rsvp_status: draft.rsvp_status,
      preferred_group: draft.preferred_group.trim() || famId,
      special_requirements: draft.special_requirements.trim(),
      avoid_guest_ids: draft.avoid_guest_ids.filter((id) => id !== (editingId ?? '')),
      table_preference: draft.table_preference.trim(),
      priority: draft.priority,
      existing_table_id: draft.existing_table_id.trim(),
    }

    const nextGuests = editingId
      ? guests.map((g) => (g.guest_id === editingId ? record : g))
      : [...guests, record]

    saveGuests(nextGuests, nextFamilies)
    setEditingId(null)
    setDraft(makeEmptyDraft(nextGuests, famId))
    setStatusBanner({
      kind: 'ok',
      text: `Saved ${record.name} (${record.guest_id}).`,
    })
  }

  function handleEdit(g: GuestRecord) {
    setEditingId(g.guest_id)
    setDraft({
      guest_id: g.guest_id,
      name: g.name,
      family_id: g.family_id,
      family_label: familyNames[g.family_id] ?? '',
      age_group: g.age_group,
      wheelchair: g.wheelchair,
      rsvp_status: g.rsvp_status,
      preferred_group: g.preferred_group,
      special_requirements: g.special_requirements,
      avoid_guest_ids: g.avoid_guest_ids,
      table_preference: g.table_preference,
      priority: g.priority,
      existing_table_id: g.existing_table_id,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function handleRemove(guestId: string) {
    const cleaned = guests
      .filter((g) => g.guest_id !== guestId)
      .map((g) => ({
        ...g,
        avoid_guest_ids: g.avoid_guest_ids.filter((id) => id !== guestId),
      }))
    saveGuests(cleaned)
    if (editingId === guestId) {
      setEditingId(null)
      setDraft(makeEmptyDraft(cleaned))
    }
  }

  async function handleRsvpChange(guestId: string, rsvp_status: GuestRecord['rsvp_status']) {
    if (!eventId) return
    const next = guests.map((g) => (g.guest_id === guestId ? { ...g, rsvp_status } : g))
    saveGuests(next)
    setBusyAction(`rsvp-${guestId}`)
    try {
      const res = await invokeSeatingLambda({
        action: 'update_rsvp',
        event_id: eventId,
        guests: next,
        rsvp_update: { guest_id: guestId, rsvp_status },
      })
      setLambdaResult(res)
      if (res.guests) saveGuests(res.guests)
      setStatusBanner({ kind: 'ok', text: `Synced RSVP for ${guestId} → ${rsvp_status}.` })
    } catch (err) {
      setStatusBanner({
        kind: 'warn',
        text: `Saved locally, but Lambda RSVP sync is unreachable (${getApiError(err, 'check VITE_SEATING_LAMBDA_URL')}).`,
      })
    } finally {
      setBusyAction(null)
    }
  }

  async function handleValidateGuests() {
    if (!eventId) return
    setBusyAction('validate_guests')
    setLambdaResult(null)
    try {
      const res = await invokeSeatingLambda({
        action: 'validate_guests',
        event_id: eventId,
        guests,
      })
      setLambdaResult(res)
      if (res.guests) saveGuests(res.guests)
      setStatusBanner({
        kind: res.ok ? 'ok' : 'warn',
        text: res.message || (res.ok ? 'All guest records passed validation.' : 'Validation returned warnings/errors.'),
      })
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        text: `Could not reach Lambda validate_guests: ${getApiError(err, 'Network or endpoint error')}.`,
      })
    } finally {
      setBusyAction(null)
    }
  }

  function handleImportCsv(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    void file.text().then((text) => {
      const imported = parseGuestsCsv(text)
      if (imported.length === 0) {
        setStatusBanner({ kind: 'warn', text: 'No valid guest rows found in CSV.' })
        return
      }
      const byId = new Map(guests.map((g) => [g.guest_id, g]))
      imported.forEach((g) => byId.set(g.guest_id, g))
      const merged = Array.from(byId.values())
      saveGuests(merged)
      setDraft(makeEmptyDraft(merged))
      setStatusBanner({ kind: 'ok', text: `Imported ${imported.length} guest(s) from ${file.name}.` })
    })
    e.target.value = ''
  }

  function handleExportCsv() {
    const blob = new Blob([guestsToCsv(guests)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'guests.csv'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
      navigate('/login', { replace: true })
    } finally {
      setSigningOut(false)
    }
  }

  const confirmedCount = guests.filter((g) => g.rsvp_status === 'confirmed').length
  const wheelchairCount = guests.filter((g) => g.wheelchair).length

  return (
    <main className="dashboard-page">
      <header className="dashboard-header events-scene-header">
        <Brand />
        <nav className="dashboard-nav" aria-label="Main navigation">
          <button className="dashboard-nav-item" type="button" onClick={() => navigate('/dashboard')}>Home</button>
          <button className="dashboard-nav-item" type="button" onClick={() => navigate('/dashboard#events-gallery')}>Events</button>
          <button className="dashboard-nav-item active" type="button">Guests</button>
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

      <section className="event-workspace-section" style={{ paddingTop: 112 }}>
        <div className="event-workspace-inner">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 20 }}>
            <div>
              <button
                type="button"
                className="event-bottom-back"
                onClick={() => navigate(`/events/${eventId}`, { state: { event } })}
              >
                <ArrowLeft size={15} /> Back to {event?.name ?? 'celebration'}
              </button>
              <span className="form-kicker" style={{ display: 'block', marginTop: 10 }}>
                GUEST MANAGEMENT · AUTO-ID & SEATING RULES
              </span>
              <h1 style={{ margin: '4px 0' }}>Guest list & households</h1>
              <p style={{ margin: 0, opacity: 0.8 }}>
                {guests.length} total · {confirmedCount} confirmed · {families.length} families · {wheelchairCount} wheelchair-accessible
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <input ref={fileInputRef} type="file" accept=".csv,text/csv" hidden onChange={handleImportCsv} />
              <button type="button" className="event-bottom-back" onClick={() => fileInputRef.current?.click()}>
                <Upload size={15} /> Import guests.csv
              </button>
              <button type="button" className="event-bottom-back" onClick={handleExportCsv}>
                <Download size={15} /> Export guests.csv
              </button>
              <button
                type="button"
                className="event-edit-button"
                disabled={busyAction === 'validate_guests'}
                onClick={() => void handleValidateGuests()}
              >
                <UserCheck size={15} /> {busyAction === 'validate_guests' ? 'Validating…' : 'Validate guests'}
              </button>
            </div>
          </div>

          {statusBanner && (
            <div className="workspace-modal-box" role="status" style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {statusBanner.kind === 'ok' ? <CheckCircle2 size={17} /> : <ShieldAlert size={17} />}
                <span>{statusBanner.text}</span>
              </div>
              {lambdaResult?.errors?.map((err, i) => (
                <p key={i} className="form-error" style={{ margin: '6px 0 0' }}>{err}</p>
              ))}
              {lambdaResult?.warnings?.map((w, i) => (
                <p key={i} style={{ margin: '6px 0 0' }}>{w}</p>
              ))}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 440px) minmax(0, 1fr)', gap: 24, alignItems: 'start' }}>
            <form className="workspace-feature-card" onSubmit={handleSaveGuest}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div>
                  <span className="workspace-priority-pill">
                    {editingId ? `Editing ${editingId}` : `Auto ID: ${draft.guest_id}`}
                  </span>
                  <h2 style={{ margin: '8px 0 0', fontSize: '1.25rem' }}>
                    {editingId ? 'Update guest' : 'Add a guest'}
                  </h2>
                </div>
                {editingId && (
                  <button
                    type="button"
                    className="event-bottom-back"
                    onClick={() => {
                      setEditingId(null)
                      setDraft(makeEmptyDraft(guests))
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gap: 12 }}>
                <label style={{ display: 'grid', gap: 4 }}>
                  <span>Full name *</span>
                  <input
                    required
                    placeholder="e.g. Prakash Garg"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                </label>

                <div className="workspace-modal-box" style={{ display: 'grid', gap: 8 }}>
                  <strong>Family & seating group</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
                    <select
                      value={draft.family_id}
                      onChange={(e) => {
                        const fid = e.target.value
                        setDraft({
                          ...draft,
                          family_id: fid,
                          family_label: familyNames[fid] ?? '',
                          preferred_group: draft.preferred_group || fid,
                        })
                      }}
                    >
                      <option value="">No family group</option>
                      {families.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label} ({f.id})
                        </option>
                      ))}
                    </select>
                    <button type="button" className="event-bottom-back" onClick={() => setDraft({ ...draft, family_id: nextFamilyId(guests) })}>
                      New ID
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
                    <input
                      placeholder="Create named family (e.g. Garg Family)"
                      value={newFamilyName}
                      onChange={(e) => setNewFamilyName(e.target.value)}
                    />
                    <button type="button" className="event-bottom-back" onClick={handleCreateFamily}>
                      <Plus size={14} /> Add
                    </button>
                  </div>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span>Preferred seating group (defaults to family)</span>
                    <input
                      placeholder="e.g. F01 or College Friends"
                      value={draft.preferred_group}
                      onChange={(e) => setDraft({ ...draft, preferred_group: e.target.value })}
                    />
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span>Age group</span>
                    <select
                      value={draft.age_group}
                      onChange={(e) => setDraft({ ...draft, age_group: e.target.value as GuestRecord['age_group'] })}
                    >
                      <option value="adult">Adult</option>
                      <option value="senior">Senior</option>
                      <option value="child">Child</option>
                      <option value="infant">Infant</option>
                    </select>
                  </label>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span>RSVP status</span>
                    <select
                      value={draft.rsvp_status}
                      onChange={(e) => setDraft({ ...draft, rsvp_status: e.target.value as GuestRecord['rsvp_status'] })}
                    >
                      <option value="confirmed">Confirmed</option>
                      <option value="pending">Pending</option>
                      <option value="tentative">Tentative</option>
                      <option value="declined">Declined</option>
                    </select>
                  </label>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span>Priority</span>
                    <select
                      value={draft.priority}
                      onChange={(e) => setDraft({ ...draft, priority: e.target.value as GuestRecord['priority'] })}
                    >
                      <option value="high">High (VIP / Elders)</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </label>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span>Table preference</span>
                    <select
                      value={draft.table_preference}
                      onChange={(e) => setDraft({ ...draft, table_preference: e.target.value })}
                    >
                      {TABLE_PREF_OPTIONS.map((opt) => (
                        <option key={opt.label} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span>Locked table ID (optional)</span>
                    <input
                      placeholder="e.g. T01"
                      value={draft.existing_table_id}
                      onChange={(e) => setDraft({ ...draft, existing_table_id: e.target.value })}
                    />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 20 }}>
                    <input
                      type="checkbox"
                      checked={draft.wheelchair}
                      onChange={(e) => setDraft({ ...draft, wheelchair: e.target.checked })}
                    />
                    Wheelchair access
                  </label>
                </div>

                <label style={{ display: 'grid', gap: 4 }}>
                  <span>Dietary / special requirements</span>
                  <input
                    placeholder="e.g. Jain meal, high chair, no draught"
                    value={draft.special_requirements}
                    onChange={(e) => setDraft({ ...draft, special_requirements: e.target.value })}
                  />
                </label>

                <div className="workspace-modal-box" style={{ display: 'grid', gap: 8 }}>
                  <strong>Do not seat with (avoids)</strong>
                  <input
                    placeholder="Search guest name or ID to avoid…"
                    value={avoidSearch}
                    onChange={(e) => setAvoidSearch(e.target.value)}
                  />
                  {draft.avoid_guest_ids.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {draft.avoid_guest_ids.map((id) => (
                        <button
                          key={id}
                          type="button"
                          className="workspace-priority-pill"
                          onClick={() => toggleAvoidGuest(id)}
                          title="Click to remove"
                        >
                          {guestNameById.get(id) ?? id} ({id}) ×
                        </button>
                      ))}
                    </div>
                  )}
                  <div style={{ maxHeight: 130, overflowY: 'auto', display: 'grid', gap: 4 }}>
                    {candidateAvoidGuests.length === 0 ? (
                      <span style={{ fontSize: 13, opacity: 0.7 }}>No other guests to pick yet.</span>
                    ) : (
                      candidateAvoidGuests.map((g) => {
                        const selected = draft.avoid_guest_ids.includes(g.guest_id)
                        return (
                          <label key={g.guest_id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleAvoidGuest(g.guest_id)}
                            />
                            <span>{g.name} <small style={{ opacity: 0.65 }}>({g.guest_id})</small></span>
                          </label>
                        )
                      })
                    )}
                  </div>
                </div>

                <button type="submit" className="event-edit-button" style={{ justifyContent: 'center' }}>
                  {editingId ? 'Save changes' : 'Add guest to list'}
                </button>
              </div>
            </form>

            <div style={{ display: 'grid', gap: 14 }}>
              <div className="workspace-feature-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 220px' }}>
                    <Search size={16} />
                    <input
                      placeholder="Search by name, ID, family, or diet…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      style={{ width: '100%' }}
                    />
                  </div>
                  <select
                    value={rsvpFilter}
                    onChange={(e) => setRsvpFilter(e.target.value as 'all' | GuestRecord['rsvp_status'])}
                  >
                    <option value="all">All RSVPs</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="pending">Pending</option>
                    <option value="tentative">Tentative</option>
                    <option value="declined">Declined</option>
                  </select>
                </div>
              </div>

              {filteredGuests.length === 0 ? (
                <div className="workspace-feature-card" style={{ textAlign: 'center', padding: 36 }}>
                  <UsersRound size={28} style={{ opacity: 0.6, marginBottom: 8 }} />
                  <h3 style={{ margin: 0 }}>No guests match yet</h3>
                  <p style={{ opacity: 0.75, marginTop: 6 }}>
                    Add your first guest on the left or import an existing <code>guests.csv</code>.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {filteredGuests.map((g) => (
                    <article key={g.guest_id} className="workspace-feature-card" style={{ padding: 16 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
                        <div>
                          <span className="workspace-priority-pill">{g.guest_id}</span>
                          <strong style={{ marginLeft: 8, fontSize: '1.05rem' }}>{g.name}</strong>
                          <span style={{ marginLeft: 8, fontSize: 13, opacity: 0.75 }}>
                            {g.family_id ? `${familyNames[g.family_id] || g.family_id} (${g.family_id})` : 'Solo'} · {g.age_group} · {g.priority}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <select
                            disabled={busyAction === `rsvp-${g.guest_id}`}
                            value={g.rsvp_status}
                            onChange={(e) => void handleRsvpChange(g.guest_id, e.target.value as GuestRecord['rsvp_status'])}
                          >
                            <option value="confirmed">Confirmed</option>
                            <option value="pending">Pending</option>
                            <option value="tentative">Tentative</option>
                            <option value="declined">Declined</option>
                          </select>
                          <button type="button" className="event-bottom-back" onClick={() => handleEdit(g)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className="event-delete-button"
                            onClick={() => handleRemove(g.guest_id)}
                            aria-label={`Remove ${g.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 8, fontSize: 13, opacity: 0.85 }}>
                        {g.wheelchair && <span>Wheelchair</span>}
                        {g.table_preference && <span>Pref: {g.table_preference}</span>}
                        {g.existing_table_id && <span>Locked: {g.existing_table_id}</span>}
                        {g.special_requirements && <span>Notes: {g.special_requirements}</span>}
                        {g.avoid_guest_ids.length > 0 && (
                          <span>
                            Avoids:{' '}
                            {g.avoid_guest_ids.map((id) => guestNameById.get(id) ?? id).join(', ')}
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

export default GuestManagementPage