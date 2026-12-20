import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Download,
  LayoutGrid,
  LogOut,
  Minus,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react'
import { type ChangeEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Brand } from '../components/auth/Brand'
import { FloorPlanCanvas } from '../components/venue/FloorPlanCanvas'
import { useAuth } from '../contexts/AuthContext'
import { getApiError } from '../services/api'
import { eventsService } from '../services/events'
import { layoutsService } from '../services/layouts'
import { invokeSeatingLambda } from '../services/seatingLambda'
import type { WeddingEvent } from '../types/events'
import type { GuestRecord, LambdaResponse, SeatingAssignment, VenueTableRecord } from '../types/seating'
import type { VenueLayout, VenueObject } from '../types/venue'
import { parseVenueCsv } from '../utils/venueCsv'
import { pixelsPerWorldUnit, venuePixels, worldToCanvas } from '../utils/worldCoordinates'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import html2canvas from 'html2canvas'

type Unit = 'feet' | 'metres'

interface SeatTable {
  id: string // the table_id sent to the optimizer
  name: string // what people see, e.g. T01
  capacity: number
  accessible: boolean
  draught: boolean
  nearStage: boolean
  available: boolean
  object: VenueObject
  cx: number // centre, in canvas pixels
  cy: number
}

interface Overrides {
  accessible?: boolean
  draught?: boolean
  available?: boolean
}

interface PlanSummary {
  status: string
  seconds: number
  penalty: number
  best_bound: number
  split_families: number
  moved_guests: number
  declined_guests?: number
}

interface PlanChecks {
  capacity: boolean
  accessibility: boolean
  draught: boolean
  separation: boolean
}

interface SavedPlan {
  assignments: SeatingAssignment[]
  summary?: PlanSummary
  validation?: PlanChecks
  generatedAt: string
}

type SeatingResponse = LambdaResponse & { summary?: PlanSummary; validation?: PlanChecks }

const FEET_PER_METRE = 3.28084

const isDiningTable = (o: VenueObject) =>
  o.category === 'Dining' &&
  (o.type.startsWith('round_table') || o.type.startsWith('rect_table') || o.type === 'banquet_table')

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage is full or blocked; the plan just will not be remembered.
  }
}

// Centre of an object in canvas pixels. Konva rotates a group around its top-left corner.
function centreOf(item: VenueObject, unit: Unit) {
  const scale = pixelsPerWorldUnit(unit)
  const w = item.width * scale
  const h = item.height * scale
  const a = (item.rotation * Math.PI) / 180
  return {
    x: worldToCanvas(item.x, unit) + (w / 2) * Math.cos(a) - (h / 2) * Math.sin(a),
    y: worldToCanvas(item.y, unit) + (w / 2) * Math.sin(a) + (h / 2) * Math.cos(a),
  }
}

// Every dining table drawn in the Venue Designer becomes an optimizer table.
function tablesFromLayout(objects: VenueObject[], unit: Unit): SeatTable[] {
  const perMetre = pixelsPerWorldUnit(unit) * (unit === 'feet' ? FEET_PER_METRE : 1)
  const doors = objects.filter((o) => o.type === 'entrance' || o.type === 'exit').map((o) => centreOf(o, unit))
  const stages = objects.filter((o) => o.type === 'stage_platform' || o.type === 'mandap').map((o) => centreOf(o, unit))
  const drawn = objects.filter(isDiningTable)
  // If the designer marked any table as wheelchair accessible, only those count.
  const strict = drawn.some((o) => o.accessibility === true)

  return drawn
    .map((object) => ({ object, c: centreOf(object, unit) }))
    .sort((a, b) => Math.round(a.c.y / (4 * perMetre)) - Math.round(b.c.y / (4 * perMetre)) || a.c.x - b.c.x)
    .map(({ object, c }, index) => {
      const near = (points: { x: number; y: number }[], metres: number) =>
        points.some((p) => Math.hypot(p.x - c.x, p.y - c.y) <= metres * perMetre)
      const seats = object.chairCount ?? (object as VenueObject & { chair_count?: number }).chair_count ?? object.capacity ?? 8
      return {
        id: object.id,
        name: `T${String(index + 1).padStart(2, '0')}`,
        capacity: Math.max(1, Math.round(seats)),
        accessible: strict ? object.accessibility === true : object.accessibility !== false,
        draught: near(doors, 3.5),
        nearStage: near(stages, 8),
        available: true,
        object,
        cx: c.x,
        cy: c.y,
      }
    })
}

// Fallback: tables imported from venue.csv, drawn as round tables.
function tablesFromCsv(records: VenueTableRecord[], length: number, width: number, unit: Unit): SeatTable[] {
  const scale = pixelsPerWorldUnit(unit)
  const diameter = 1.8 * (unit === 'feet' ? FEET_PER_METRE : 1)
  const points = records.map((r) => ({ x: Number(r.x_coordinate), y: Number(r.y_coordinate) }))
  const usable =
    records.length > 1 &&
    points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.y >= 0 && p.x <= length && p.y <= width) &&
    new Set(points.map((p) => `${p.x},${p.y}`)).size > 1
  const cols = Math.max(1, Math.ceil(Math.sqrt(records.length * (length / Math.max(width, 1)))))
  const rows = Math.ceil(records.length / cols)

  return records.map((r, i) => {
    const centre = usable
      ? points[i]
      : { x: ((i % cols) + 0.5) * (length / cols), y: (Math.floor(i / cols) + 0.5) * (width / rows) }
    const object: VenueObject = {
      id: `csv-${r.table_id}`,
      type: 'round_table',
      name: r.table_name || r.table_id,
      category: 'Dining',
      x: Math.max(0, centre.x - diameter / 2),
      y: Math.max(0, centre.y - diameter / 2),
      width: diameter,
      height: diameter,
      rotation: 0,
      fill: '#F8F5EF',
      accent: '#C6A46A',
      chairCount: r.capacity,
      chairArrangement: 'around',
      unit,
    }
    return {
      id: r.table_id,
      name: r.table_name || r.table_id,
      capacity: r.capacity,
      accessible: r.wheelchair_accessible,
      draught: r.draught_zone,
      nearStage: r.near_stage,
      available: r.table_status === 'available',
      object,
      cx: (object.x + diameter / 2) * scale,
      cy: (object.y + diameter / 2) * scale,
    }
  })
}

// Layouts saved by older versions of the designer may hold canvas pixels instead of venue units.
function normaliseObjects(layout: VenueLayout, unit: Unit): { objects: VenueObject[]; converted: boolean } {
  const space = layout.metadata?.coordinateSpace
  const scale = pixelsPerWorldUnit(unit)
  const overflows = layout.objects.some(
    (o) => o.x + o.width > layout.venue.length * 1.2 || o.y + o.height > layout.venue.width * 1.2,
  )
  const inPixels = space === 'canvas-pixels' || (space === 'legacy-unverified' && overflows)
  if (!inPixels) return { objects: layout.objects, converted: false }
  return {
    converted: true,
    objects: layout.objects.map((o) => ({
      ...o,
      x: o.x / scale,
      y: o.y / scale,
      width: o.width / scale,
      height: o.height / scale,
    })),
  }
}

// Seat positions around a table, relative to its centre, in screen pixels.
function seatDots(table: SeatTable, zoom: number, unit: Unit): { x: number; y: number; r: number }[] {
  const scale = pixelsPerWorldUnit(unit) * zoom
  const w = table.object.width * scale
  const h = table.object.height * scale
  const count = Math.min(table.capacity, 40)
  const r = Math.max(3, Math.min(9, Math.min(w, h) * 0.07))
  const gap = r + 2
  if (table.object.type.startsWith('round_table')) {
    const orbit = Math.min(w, h) / 2 + gap
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 - Math.PI / 2
      return { x: Math.cos(a) * orbit, y: Math.sin(a) * orbit, r }
    })
  }
  const W = w + 2 * gap
  const H = h + 2 * gap
  const perimeter = 2 * (W + H)
  return Array.from({ length: count }, (_, i) => {
    const d = ((i + 0.5) / count) * perimeter
    let x: number
    let y: number
    if (d < W) { x = d - W / 2; y = -H / 2 }
    else if (d < W + H) { x = W / 2; y = d - W - H / 2 }
    else if (d < 2 * W + H) { x = W / 2 - (d - W - H); y = H / 2 }
    else { x = -W / 2; y = H / 2 - (d - 2 * W - H) }
    return { x, y, r }
  })
}

export function SeatingPlanPage() {
  const { eventId } = useParams<{ eventId: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, signOut } = useAuth()

  const initialEvent = (location.state as { event?: WeddingEvent } | null)?.event ?? null
  const [event, setEvent] = useState<WeddingEvent | null>(initialEvent)
  const [layout, setLayout] = useState<VenueLayout | null>(null)
  const [layoutLoaded, setLayoutLoaded] = useState(false)
  const [guests, setGuests] = useState<GuestRecord[]>([])
  const [csvTables, setCsvTables] = useState<VenueTableRecord[]>([])
  const [overrides, setOverrides] = useState<Record<string, Overrides>>({})
  const [plan, setPlan] = useState<SavedPlan | null>(null)
  const [busy, setBusy] = useState(false)
  const [banner, setBanner] = useState<{ kind: 'ok' | 'warn' | 'error'; text: string; details?: string[] } | null>(null)
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [keepExisting, setKeepExisting] = useState(false)
  const [timeLimit, setTimeLimit] = useState(30)
  const [zoom, setZoom] = useState(0.8)
  const [autoFit, setAutoFit] = useState(false)
  const [host, setHost] = useState({ w: 800, h: 520 })
  const [offset, setOffset] = useState({ left: 0, top: 0 })
  const [signingOut, setSigningOut] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!eventId) return
    setGuests(readJson<GuestRecord[]>(`samanvaya:guests:${eventId}`, []))
    setCsvTables(readJson<VenueTableRecord[]>(`samanvaya:tables:${eventId}`, []))
    setOverrides(readJson<Record<string, Overrides>>(`samanvaya:seating-flags:${eventId}`, {}))
    setPlan(readJson<SavedPlan | null>(`samanvaya:seating:${eventId}`, null))
    void eventsService.get(eventId).then(setEvent).catch(() => {})
    void layoutsService
      .get(eventId)
      .then(setLayout)
      .catch((error) => setBanner({ kind: 'warn', text: getApiError(error, 'Your saved floor plan could not be loaded.') }))
      .finally(() => setLayoutLoaded(true))
  }, [eventId])

  const unit: Unit = layout?.venue.unit ?? (event?.venue_unit as Unit | undefined) ?? 'feet'
  const venueLength = layout?.venue.length ?? event?.venue_length ?? 120
  const venueWidth = layout?.venue.width ?? event?.venue_width ?? 90
  const [venuePxW, venuePxH] = venuePixels(venueLength, venueWidth, unit)

  const layoutView = useMemo(() => (layout ? normaliseObjects(layout, unit) : null), [layout, unit])
  const layoutTables = useMemo(() => (layoutView ? tablesFromLayout(layoutView.objects, unit) : []), [layoutView, unit])
  const source: 'layout' | 'csv' | 'none' = layoutTables.length ? 'layout' : csvTables.length ? 'csv' : 'none'

  const tables = useMemo(() => {
    const base =
      source === 'layout' ? layoutTables : source === 'csv' ? tablesFromCsv(csvTables, venueLength, venueWidth, unit) : []
    return base.map((t) => ({
      ...t,
      accessible: overrides[t.id]?.accessible ?? t.accessible,
      draught: overrides[t.id]?.draught ?? t.draught,
      available: overrides[t.id]?.available ?? t.available,
    }))
  }, [source, layoutTables, csvTables, venueLength, venueWidth, unit, overrides])

  const sourceObjects = useMemo(
    () => (source === 'layout' && layoutView ? layoutView.objects : tables.map((t) => t.object)),
    [source, layoutView, tables],
  )
  const extent = useMemo(() => {
    const scale = pixelsPerWorldUnit(unit)
    let maxX = venuePxW
    let maxY = venuePxH
    sourceObjects.forEach((o) => {
      const w = o.width * scale
      const h = o.height * scale
      const a = (o.rotation * Math.PI) / 180
      const x0 = worldToCanvas(o.x, unit)
      const y0 = worldToCanvas(o.y, unit)
      for (const [dx, dy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
        maxX = Math.max(maxX, x0 + dx * Math.cos(a) - dy * Math.sin(a))
        maxY = Math.max(maxY, y0 + dx * Math.sin(a) + dy * Math.cos(a))
      }
    })
    const beyond = maxX > venuePxW * 1.02 || maxY > venuePxH * 1.02
    return { w: beyond ? Math.ceil(maxX) + 12 : venuePxW, h: beyond ? Math.ceil(maxY) + 12 : venuePxH, beyond }
  }, [sourceObjects, unit, venuePxW, venuePxH])
  const canvasW = extent.w
  const canvasH = extent.h

  const guestById = useMemo(() => new Map(guests.map((g) => [g.guest_id, g])), [guests])
  const assignments = useMemo(() => plan?.assignments ?? [], [plan])
  const seatedByTable = useMemo(() => {
    const map = new Map<string, GuestRecord[]>()
    assignments.forEach((a) => {
      const guest = guestById.get(a.guest_id)
      if (guest) map.set(a.table_id, [...(map.get(a.table_id) ?? []), guest])
    })
    return map
  }, [assignments, guestById])

  const tableIds = useMemo(() => new Set(tables.map((t) => t.id)), [tables])
  const stale = assignments.some((a) => !tableIds.has(a.table_id) || !guestById.has(a.guest_id))
  const seatedIds = useMemo(() => new Set(assignments.map((a) => a.guest_id)), [assignments])
  const attending = guests.filter((g) => g.rsvp_status !== 'declined')
  const unseated = attending.filter((g) => !seatedIds.has(g.guest_id))
  const declinedCount = guests.length - attending.length

  const selectedTable = tables.find((t) => t.id === selectedTableId) ?? null
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return []
    return guests.filter((g) => g.name.toLowerCase().includes(q) || g.guest_id.toLowerCase().includes(q)).slice(0, 6)
  }, [guests, search])
  const highlightTableId =
    matches.length === 1 ? (assignments.find((a) => a.guest_id === matches[0].guest_id)?.table_id ?? null) : null

  const canvasObjects = useMemo(() => {
    const objects = sourceObjects
    const byObject = new Map(tables.map((t) => [t.object.id, t]))
    return objects.map((o): VenueObject => {
      const table = byObject.get(o.id)
      if (!table) return { ...o, locked: true } // read-only: nothing can be dragged here
      const count = seatedByTable.get(table.id)?.length ?? 0
      const fill = !table.available
        ? '#E4E0DA'
        : count === 0
          ? '#F8F5EF'
          : count > table.capacity
            ? '#F2C9C4'
            : count === table.capacity
              ? '#E8D5A8'
              : '#DCE5CF'
      return {
        ...o,
        locked: true,
        label: '',
        fill,
        chairCount: table.capacity,
        chairArrangement: o.chairArrangement === 'none' || !o.chairArrangement ? 'around' : o.chairArrangement,
        accent: table.id === highlightTableId ? '#C0392B' : o.accent,
      }
    })
  }, [sourceObjects, tables, seatedByTable, highlightTableId])

  // Line the HTML table labels up exactly with the Konva canvas.
  useLayoutEffect(() => {
    const measure = () => {
      const wrap = wrapRef.current
      const canvas = wrap?.querySelector('canvas')
      if (!wrap || !canvas) return
      const w = wrap.getBoundingClientRect()
      const c = canvas.getBoundingClientRect()
      const next = { left: Math.round(c.left - w.left), top: Math.round(c.top - w.top) }
      setOffset((prev) => (prev.left === next.left && prev.top === next.top ? prev : next))
    }
    measure()
    const timer = window.setTimeout(measure, 120)
    window.addEventListener('resize', measure)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', measure)
    }
  }, [zoom, canvasW, canvasH, tables.length, layoutLoaded])

  useEffect(() => {
    const update = () => {
      const w = scrollRef.current?.clientWidth ?? 800
      const h = Math.min(900, Math.max(360, window.innerHeight - 270))
      setHost((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    }
    update()
    const el = scrollRef.current
    const observer = el ? new ResizeObserver(update) : null
    if (el && observer) observer.observe(el)
    window.addEventListener('resize', update)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [layoutLoaded, source])

  const fitValue = Math.min(5, Math.max(0.1, Math.min((host.w - 16) / canvasW, (host.h - 16) / canvasH)))
  useEffect(() => {
    if (autoFit) setZoom(Number(fitValue.toFixed(3)))
  }, [autoFit, fitValue])


  function tableRecords(): VenueTableRecord[] {
    return tables.map((t) => ({
      table_id: t.id,
      table_name: t.name,
      capacity: t.capacity,
      zone: 'main',
      x_coordinate: Math.round(t.cx),
      y_coordinate: Math.round(t.cy),
      wheelchair_accessible: t.accessible,
      draught_zone: t.draught,
      near_stage: t.nearStage,
      table_status: t.available ? 'available' : 'reserved',
    }))
  }

  
  useEffect(() => {
    if (!eventId || tables.length === 0) return
    writeJson(`samanvaya:tables:${eventId}`, tableRecords())
  }, [eventId, tables])
  
  function setOverride(tableId: string, patch: Overrides) {
    const next = { ...overrides, [tableId]: { ...overrides[tableId], ...patch } }
    setOverrides(next)
    if (eventId) writeJson(`samanvaya:seating-flags:${eventId}`, next)
  }

  async function handleOptimise() {
    if (!eventId) return
    setBusy(true)
    setBanner(null)
    const nameToId = new Map<string, string>()
    tables.forEach((t) => {
      nameToId.set(t.name.toLowerCase(), t.id)
      nameToId.set(t.id.toLowerCase(), t.id)
    })
    // A guest's "locked table" may be typed as a table name such as T05.
    const guestPayload = guests.map((g) => ({
      ...g,
      existing_table_id: nameToId.get((g.existing_table_id ?? '').trim().toLowerCase()) ?? '',
    }))
    try {
      const res = (await invokeSeatingLambda({
        action: 'generate_seating',
        event_id: eventId,
        guests: guestPayload,
        tables: tableRecords(),
        assignments: keepExisting ? assignments : undefined,
        time_limit_seconds: timeLimit,
      })) as SeatingResponse
      if (!res.ok || !res.assignments) {
        setBanner({ kind: 'error', text: res.message ?? 'Could not create a seating plan.', details: res.errors })
        return
      }
      const saved: SavedPlan = {
        assignments: res.assignments,
        summary: res.summary,
        validation: res.validation,
        generatedAt: new Date().toISOString(),
      }
      setPlan(saved)
      writeJson(`samanvaya:seating:${eventId}`, saved)
      setBanner({ kind: 'ok', text: res.message ?? 'Seating plan ready.' })
    } catch (error) {
      setBanner({ kind: 'error', text: getApiError(error, 'Could not reach the seating service. Check that the API is running.') })
    } finally {
      setBusy(false)
    }
  }

  function handleImportVenueCsv(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !eventId) return
    void file.text().then((text) => {
      const records = parseVenueCsv(text)
      if (records.length === 0) {
        setBanner({ kind: 'warn', text: 'No table rows found in that venue.csv.' })
        return
      }
      setCsvTables(records)
      writeJson(`samanvaya:tables:${eventId}`, records)
      setBanner({ kind: 'ok', text: `Imported ${records.length} table(s) from ${file.name}.` })
    })
  }

  async function exportPlanPdf() {
  const doc = new jsPDF()
  const title = event?.name ? `${event.name} — Seating Plan` : 'Seating Plan'
  const totalTables = new Set(assignments.map((a) => a.table_id)).size

  // --- Page 1: Title + Floor Plan Snapshot (with T01 / 13/16 badges) ---
  doc.setFontSize(16)
  doc.setTextColor(0)
  doc.text(title, 14, 18)
  doc.setFontSize(10)
  doc.setTextColor(100)
  doc.text(
    `${assignments.length} guests seated at ${totalTables} tables · Exported ${new Date().toLocaleDateString()}`,
    14,
    25,
  )

  // <--- It goes right here --->
  if (wrapRef.current) {
    const snapshot = await html2canvas(wrapRef.current, { backgroundColor: '#FFFEFA', scale: 2 })
    const imgData = snapshot.toDataURL('image/png')
    const pageW = doc.internal.pageSize.getWidth() - 28
    const pageH = doc.internal.pageSize.getHeight() - 45
    const ratio = Math.min(pageW / snapshot.width, pageH / snapshot.height)
    const imgW = snapshot.width * ratio
    const imgH = snapshot.height * ratio
    doc.addImage(imgData, 'PNG', 14, 32, imgW, imgH)
    doc.addPage() // Start the guest list on Page 2
  }

  // --- Page 2+: Guest List by Table ---
  const rows: string[][] = []
  const sortedTables = [...tables].sort((a, b) => a.name.localeCompare(b.name))

  sortedTables.forEach((t) => {
    const guestsHere = seatedByTable.get(t.id) ?? []
    if (guestsHere.length === 0) return

    const guestList = guestsHere
      .map((g) => {
        const flags = [
          g.wheelchair ? 'wheelchair' : '',
          g.age_group === 'senior' ? 'senior' : '',
        ]
          .filter(Boolean)
          .join(', ')
        return flags ? `${g.name} (${flags})` : g.name
      })
      .join('\n')

    rows.push([
      t.name,
      `${guestsHere.length} / ${t.capacity}`,
      guestList,
    ])
  })

  autoTable(doc, {
    startY: wrapRef.current ? 18 : 32,
    head: [['Table', 'Seats', 'Guests']],
    body: rows,
    styles: { fontSize: 9, cellPadding: 3, valign: 'top' },
    headStyles: { fillColor: [168, 134, 67] },
    columnStyles: {
      0: { cellWidth: 22, fontStyle: 'bold' },
      1: { cellWidth: 22 },
      2: { cellWidth: 'auto' },
    },
  })

  doc.save('seating_plan.pdf')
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

  const seatedGuests = selectedTable ? (seatedByTable.get(selectedTable.id) ?? []) : []
  const checks: [string, boolean][] = plan?.validation
    ? [
        ['Table capacity', plan.validation.capacity],
        ['Wheelchair access', plan.validation.accessibility],
        ['Seniors away from draughts', plan.validation.draught],
        ['Guests kept apart', plan.validation.separation],
      ]
    : []

  return (
    <main className="dashboard-page">
      <header className="dashboard-header events-scene-header">
        <Brand />
        <nav className="dashboard-nav" aria-label="Main navigation">
          <button className="dashboard-nav-item" type="button" onClick={() => navigate('/dashboard')}>Home</button>
          <button className="dashboard-nav-item" type="button" onClick={() => navigate('/dashboard#events-gallery')}>Events</button>
          <button className="dashboard-nav-item active" type="button">Seating</button>
          <details className="profile-menu">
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

      <style>{`.seating-host .venue-stage-wrap { position: relative !important; inset: auto !important; width: auto !important; height: auto !important; min-width: 0 !important; max-width: none !important; margin: 0 !important; transform: none !important; }`}</style>
      <section className="event-workspace-section" style={{ paddingTop: 112 }}>
        <div className="event-workspace-inner">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, alignItems: 'flex-end', marginBottom: 16 }}>
            <div>
              <button type="button" className="event-bottom-back" onClick={() => navigate(`/events/${eventId}`, { state: { event } })}>
                <ArrowLeft size={15} /> Back to {event?.name ?? 'celebration'}
              </button>
              <span className="form-kicker" style={{ display: 'block', marginTop: 10 }}>04 · SEATING OPTIMISATION</span>
              <h1 style={{ margin: '4px 0' }}>Seating plan</h1>
              <p style={{ margin: 0, opacity: 0.8 }}>
                {attending.length} attending · {declinedCount} declined · {tables.length} tables ·{' '}
                {tables.filter((t) => t.available).reduce((n, t) => n + t.capacity, 0)} seats
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                <input type="checkbox" checked={keepExisting} onChange={(e) => setKeepExisting(e.target.checked)} disabled={assignments.length === 0} />
                Keep current seats where possible
              </label>
              <select value={timeLimit} onChange={(e) => setTimeLimit(Number(e.target.value))} aria-label="Time limit" disabled={busy}>
                <option value={15}>Up to 15 s</option>
                <option value={30}>Up to 30 s</option>
                <option value={60}>Up to 60 s</option>
              </select>
              <button type="button" className="event-edit-button" disabled={busy || tables.length === 0 || attending.length === 0} onClick={() => void handleOptimise()}>
                <Sparkles size={15} /> {busy ? 'Optimising…' : assignments.length ? 'Re-optimise seating' : 'Optimise seating'}
              </button>
            </div>
          </div>

          {banner && (
            <div className="workspace-modal-box" role="status" style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {banner.kind === 'ok' ? <CheckCircle2 size={17} /> : <ShieldAlert size={17} />}
                <span>{banner.text}</span>
              </div>
              {banner.details?.map((d, i) => <p key={i} className="form-error" style={{ margin: '6px 0 0' }}>{d}</p>)}
            </div>
          )}
          {extent.beyond && source === 'layout' && (
            <div className="workspace-modal-box" role="status" style={{ marginBottom: 14 }}>
              Some tables or items are drawn larger than the venue (or outside it), so the whole area is shown here.
              If it looks stretched, check the item sizes and venue size in the Venue Designer.
            </div>
          )}
          {layoutView?.converted && (
            <div className="workspace-modal-box" role="status" style={{ marginBottom: 14 }}>
              This floor plan was saved in an older format, so positions were converted for display. Open it in the Venue
              Designer and save it again to be sure it matches.
            </div>
          )}
          {stale && (
            <div className="workspace-modal-box" role="status" style={{ marginBottom: 14 }}>
              The floor plan or guest list changed since the last optimisation. Re-optimise to refresh the plan.
            </div>
          )}
          {assignments.length > 0 && unseated.length > 0 && (
            <div className="workspace-modal-box" role="status" style={{ marginBottom: 14 }}>
              {unseated.length} attending guest(s) have no seat yet (added after the last plan). Re-optimise to seat them.
            </div>
          )}
          <input ref={fileInputRef} type="file" accept=".csv,text/csv" hidden onChange={handleImportVenueCsv} />

          {layoutLoaded && source === 'none' ? (
            <div className="workspace-feature-card" style={{ textAlign: 'center', padding: 40 }}>
              <LayoutGrid size={28} style={{ opacity: 0.6, marginBottom: 8 }} />
              <h3 style={{ margin: 0 }}>No tables to seat guests at yet</h3>
              <p style={{ opacity: 0.75, margin: '6px 0 16px' }}>
                Draw dining tables in the Venue Designer, or import a <code>venue.csv</code> if you have not drawn them.
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="event-edit-button" onClick={() => navigate(`/events/${eventId}/venue-designer`, { state: { event } })}>
                  <LayoutGrid size={15} /> Open Venue Designer
                </button>
                <button type="button" className="event-bottom-back" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={15} /> Import venue.csv
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(290px, 370px)', gap: 20, alignItems: 'start' }}>
              <div className="workspace-feature-card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontSize: 13, opacity: 0.8 }}>
                    {source === 'layout' ? 'Tables from your Venue Designer floor plan' : 'Tables from venue.csv (none are drawn in the Venue Designer)'}
                  </span>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <button type="button" className="event-bottom-back" onClick={() => { setAutoFit(false); setZoom((z) => Math.max(0.1, Number((z / 1.2).toFixed(3)))) }} aria-label="Zoom out"><Minus size={14} /></button>
                    <span style={{ fontSize: 13, minWidth: 40, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
                    <button type="button" className="event-bottom-back" onClick={() => { setAutoFit(false); setZoom((z) => Math.min(5, Number((z * 1.2).toFixed(3)))) }} aria-label="Zoom in"><Plus size={14} /></button>
                    <button
  type="button"
  className="event-bottom-back"
  onClick={() => {
    setAutoFit(false)
    setZoom(0.8)
  }}
>
  Fit to screen
</button>
                    {source === 'csv' && (
                      <button type="button" className="event-bottom-back" onClick={() => fileInputRef.current?.click()}>
                        <Upload size={14} /> Replace venue.csv
                      </button>
                    )}
                    <button type="button" className="event-bottom-back" disabled={assignments.length === 0} onClick={() => void exportPlanPdf()}>
  <Download size={14} /> Download PDF
</button>
                  </div>
                </div>

                <div
                  ref={scrollRef}
                  className="seating-host"
                  style={{ position: 'relative', overflow: 'auto', height: host.h, contain: 'layout paint', isolation: 'isolate', borderRadius: 12, background: '#FFFEFA', textAlign: 'center' }}
                >
                  <div ref={wrapRef} style={{ position: 'relative', display: 'inline-block', textAlign: 'left', verticalAlign: 'top' }}>
                    <FloorPlanCanvas
                      objects={canvasObjects}
                      selectedId={selectedTable?.object.id ?? null}
                      venueWidth={canvasW}
                      venueHeight={canvasH}
                      zoom={zoom}
                      snapToGrid={false}
                      panMode={false}
                      unit={unit}
                      onSelect={(id) => setSelectedTableId(tables.find((t) => t.object.id === id)?.id ?? null)}
                      onChange={() => {}}
                      onDrop={() => {}}
                    />
                    <div style={{ position: 'absolute', left: offset.left, top: offset.top, width: canvasW * zoom, height: canvasH * zoom, pointerEvents: 'none' }}>
                      {tables.map((t) => {
                        const guestsHere = seatedByTable.get(t.id) ?? []
                        const picked = t.id === selectedTableId || t.id === highlightTableId
                        const dots = seatDots(t, zoom, unit)
                        return (
                          <div key={t.id}>
                            <svg
                              width={1}
                              height={1}
                              style={{ position: 'absolute', left: t.cx * zoom, top: t.cy * zoom, overflow: 'visible', pointerEvents: 'none', transform: `rotate(${t.object.rotation}deg)` }}
                              aria-hidden="true"
                            >
                              {dots.map((d, i) => {
                                const guest = guestsHere[i]
                                const found = guest && matches.length === 1 && matches[0].guest_id === guest.guest_id
                                return (
                                  <circle
                                    key={i}
                                    cx={d.x}
                                    cy={d.y}
                                    r={d.r}
                                    fill={found ? '#C0392B' : guest ? '#A88643' : '#FFFDF8'}
                                    stroke={t.available ? '#BDA675' : '#C9C3B8'}
                                    strokeWidth={1}
                                    style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                                    onClick={() => setSelectedTableId(t.id)}
                                  >
                                    <title>{guest ? guest.name : 'Empty seat'}</title>
                                  </circle>
                                )
                              })}
                            </svg>
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTableId(t.id)}
                            title={`${t.name}: ${guestsHere.length}/${t.capacity} seated`}
                            style={{
                              position: 'absolute',
                              left: t.cx * zoom,
                              top: t.cy * zoom,
                              transform: 'translate(-50%, -50%)',
                              pointerEvents: 'auto',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              lineHeight: 1.15,
                              fontSize: 10,
                              padding: '1px 5px',
                              borderRadius: 8,
                              cursor: 'pointer',
                              background: 'rgba(255,253,248,0.93)',
                              border: `1px solid ${picked ? '#A88643' : '#D9CBB0'}`,
                              boxShadow: picked ? '0 0 0 2px rgba(168,134,67,0.35)' : 'none',
                              color: '#44362F',
                            }}
                          >
                            <strong>{t.name}</strong>
                            <span style={{ color: guestsHere.length > t.capacity ? '#B03A2E' : undefined }}>{guestsHere.length}/{t.capacity}</span>
                          </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 10, fontSize: 12, opacity: 0.85 }}>
                  {[['#F8F5EF', 'Empty'], ['#DCE5CF', 'Partly seated'], ['#E8D5A8', 'Full'], ['#F2C9C4', 'Over capacity'], ['#E4E0DA', 'Not in use']].map(([color, label]) => (
                    <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <i style={{ width: 12, height: 12, borderRadius: 4, background: color, border: '1px solid #C9BFAF' }} /> {label}
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gap: 14 }}>
                <div className="workspace-feature-card" style={{ padding: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Search size={16} />
                    <input placeholder="Find a guest…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: '100%' }} />
                  </div>
                  {matches.map((g) => {
                    const tableId = assignments.find((a) => a.guest_id === g.guest_id)?.table_id
                    const table = tables.find((t) => t.id === tableId)
                    return (
                      <button
                        key={g.guest_id}
                        type="button"
                        className="event-bottom-back"
                        style={{ width: '100%', justifyContent: 'space-between', marginTop: 8 }}
                        onClick={() => tableId && setSelectedTableId(tableId)}
                      >
                        <span>{g.name} ({g.guest_id})</span>
                        <strong>{table ? table.name : g.rsvp_status === 'declined' ? 'Declined' : 'Not seated'}</strong>
                      </button>
                    )
                  })}
                </div>

                {selectedTable ? (
                  <div className="workspace-feature-card" style={{ padding: 16 }}>
                    <span className="workspace-priority-pill">{selectedTable.name}</span>
                    <h2 style={{ margin: '8px 0 2px', fontSize: '1.2rem' }}>
                      {seatedGuests.length} of {selectedTable.capacity} seats filled
                    </h2>
                    <div style={{ display: 'grid', gap: 6, margin: '10px 0' }}>
                      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <input type="checkbox" checked={selectedTable.accessible} onChange={(e) => setOverride(selectedTable.id, { accessible: e.target.checked })} />
                        Wheelchair accessible
                      </label>
                      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <input type="checkbox" checked={selectedTable.draught} onChange={(e) => setOverride(selectedTable.id, { draught: e.target.checked })} />
                        Draught zone (seniors are kept away)
                      </label>
                      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <input type="checkbox" checked={selectedTable.available} onChange={(e) => setOverride(selectedTable.id, { available: e.target.checked })} />
                        Use this table
                      </label>
                      {selectedTable.nearStage && <small style={{ opacity: 0.7 }}>Close to the stage.</small>}
                    </div>
                    <p style={{ fontSize: 12, opacity: 0.7, margin: '0 0 8px' }}>Changes apply the next time you optimise.</p>
                    {seatedGuests.length === 0 ? (
                      <p style={{ opacity: 0.75, margin: 0 }}>No guests seated here yet.</p>
                    ) : (
                      <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
                        {seatedGuests.map((g) => (
                          <li key={g.guest_id}>
                            {g.name} <small style={{ opacity: 0.65 }}>
                              {g.family_id}{g.wheelchair ? ' · wheelchair' : ''}{g.age_group === 'senior' ? ' · senior' : ''}
                            </small>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <div className="workspace-feature-card" style={{ padding: 16 }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Plan summary</h2>
                    {!plan ? (
                      <p style={{ opacity: 0.75 }}>Press “Optimise seating” to create a plan, then click any table to see who sits there.</p>
                    ) : (
                      <>
                        <p style={{ margin: '8px 0', fontSize: 14 }}>
                          {assignments.length} guests seated at {new Set(assignments.map((a) => a.table_id)).size} tables
                          {plan.summary ? ` · ${plan.summary.status.toLowerCase()} · ${plan.summary.seconds}s` : ''}
                        </p>
                        {plan.summary && (
                          <p style={{ margin: '0 0 8px', fontSize: 14 }}>
                            {plan.summary.split_families} split famil{plan.summary.split_families === 1 ? 'y' : 'ies'} · {plan.summary.moved_guests} guest(s) moved
                          </p>
                        )}
                        <div style={{ display: 'grid', gap: 4 }}>
                          {checks.map(([label, ok]) => (
                            <span key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                              {ok ? <CheckCircle2 size={15} /> : <ShieldAlert size={15} />} {label}
                            </span>
                          ))}
                        </div>
                        <p style={{ fontSize: 12, opacity: 0.65, margin: '10px 0 0' }}>
                          Last optimised {new Date(plan.generatedAt).toLocaleString()}
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}

export default SeatingPlanPage