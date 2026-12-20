import {
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Table2,
  Users,
  X,
} from 'lucide-react'
import { guestsToCsv, tablesToCsv } from '../../services/seatingLambda'
import {
  downloadPdfBrief,
  downloadSeatingAssignmentsCsv,
  downloadTextBrief,
  triggerDownload,
  type ReportPayload,
} from '../../utils/exportReports'

interface ReportsExportsModalProps {
  payload: ReportPayload
  onClose: () => void
}

function getTableLabel(
  table: ReportPayload['tables'][number],
  fallbackIndex: number,
): string {
  const name = (table as { table_name?: string }).table_name?.trim()
  if (name) return name
  const id = String(table.table_id || '')
  return id.length > 10 ? `T${String(fallbackIndex + 1).padStart(2, '0')}` : id
}

function renderVenueCanvas(
  tables: ReportPayload['tables'],
  assignments: ReportPayload['assignments'],
  eventName: string,
): string | null {
  if (tables.length === 0) return null

  const canvas = document.createElement('canvas')
  const width = 1200
  const height = 760
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Background
  ctx.fillStyle = '#fcf8f2'
  ctx.fillRect(0, 0, width, height)

  // Subtle grid
  ctx.strokeStyle = '#efe7da'
  ctx.lineWidth = 1
  for (let x = 0; x <= width; x += 40) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, height)
    ctx.stroke()
  }
  for (let y = 0; y <= height; y += 40) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(width, y)
    ctx.stroke()
  }

  // Title bar
  ctx.fillStyle = '#3b2f22'
  ctx.font = 'bold 26px Georgia, serif'
  ctx.fillText(`${eventName} — Venue Seating Plan`, 36, 46)
  ctx.fillStyle = '#7b6851'
  ctx.font = '14px sans-serif'
  ctx.fillText(
    `${tables.length} tables · ${assignments.length} assigned guests`,
    36,
    70,
  )

  const countByTable = new Map<string, number>()
  assignments.forEach((a) => {
    countByTable.set(a.table_id, (countByTable.get(a.table_id) ?? 0) + 1)
  })

  // Read x_coordinate / y_coordinate saved by SeatingPlanPage (with fallback to x / y)
  const getCoord = (t: ReportPayload['tables'][number]) => {
    const rec = t as {
      x_coordinate?: number
      y_coordinate?: number
      x?: number
      y?: number
    }
    return {
      x: Number(rec.x_coordinate ?? rec.x ?? NaN),
      y: Number(rec.y_coordinate ?? rec.y ?? NaN),
    }
  }

  const coords = tables.map(getCoord)
  const xs = coords.map((c) => c.x).filter((n) => !Number.isNaN(n))
  const ys = coords.map((c) => c.y).filter((n) => !Number.isNaN(n))
  const hasCoords =
    xs.length === tables.length &&
    ys.length === tables.length &&
    (Math.max(...xs) > Math.min(...xs) || Math.max(...ys) > Math.min(...ys))

  const padX = 90
  const padTop = 120
  const padBottom = 70
  const drawW = width - padX * 2
  const drawH = height - padTop - padBottom

  const minX = hasCoords ? Math.min(...xs) : 0
  const maxX = hasCoords ? Math.max(...xs) : 1
  const minY = hasCoords ? Math.min(...ys) : 0
  const maxY = hasCoords ? Math.max(...ys) : 1
  const spanX = Math.max(1, maxX - minX)
  const spanY = Math.max(1, maxY - minY)

  const cols = Math.ceil(Math.sqrt(tables.length))

  tables.forEach((table, idx) => {
    const { x: rawX, y: rawY } = coords[idx]
    const cx = hasCoords
      ? padX + ((rawX - minX) / spanX) * drawW
      : padX + ((idx % cols) + 0.5) * (drawW / cols)
    const cy = hasCoords
      ? padTop + ((rawY - minY) / spanY) * drawH
      : padTop + (Math.floor(idx / cols) + 0.5) * (drawH / Math.ceil(tables.length / cols))

    const assigned = countByTable.get(table.table_id) ?? 0
    const cap = table.capacity ?? 10
    const label = getTableLabel(table, idx)

    ctx.beginPath()
    ctx.arc(cx, cy, 28, 0, Math.PI * 2)
    ctx.fillStyle = assigned >= cap ? '#f3e4c4' : '#fffdf8'
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = assigned > 0 ? '#a68756' : '#c9bda8'
    ctx.stroke()

    ctx.fillStyle = '#3b2f22'
    ctx.font = 'bold 13px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(label, cx, cy - 2)

    ctx.fillStyle = '#7b6851'
    ctx.font = '11px sans-serif'
    ctx.fillText(`${assigned}/${cap}`, cx, cy + 14)
  })

  ctx.textAlign = 'left'
  return canvas.toDataURL('image/png')
}

function downloadSeatingPlanPng(payload: ReportPayload) {
  const dataUrl = renderVenueCanvas(
    payload.tables,
    payload.assignments,
    payload.event.name,
  )
  if (!dataUrl) return
  const link = document.createElement('a')
  link.href = dataUrl
  const slug = (payload.event.name || 'seating-plan')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
  link.download = `${slug}-seating-plan.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
}

function openPrintWindow(title: string, htmlBody: string) {
  const win = window.open('', '_blank', 'width=1100,height=800')
  if (!win) return
  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>${title}</title>
        <style>
          @page { size: landscape; margin: 14mm; }
          body { font-family: "Segoe UI", Arial, sans-serif; color: #3b2f22; margin: 0; }
          h1 { font-family: Georgia, serif; margin: 0 0 4px; font-size: 22px; }
          h2 { font-family: Georgia, serif; margin: 22px 0 8px; font-size: 16px; border-bottom: 1px solid #e2d6c3; padding-bottom: 4px; }
          .meta { color: #7b6851; font-size: 12px; margin-bottom: 14px; }
          .plan-img { width: 100%; max-height: 520px; object-fit: contain; border: 1px solid #e2d6c3; border-radius: 8px; margin-bottom: 18px; }
          table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 18px; }
          th, td { border: 1px solid #e2d6c3; padding: 6px 8px; text-align: left; }
          th { background: #f3ece0; font-weight: 700; color: #5b4830; }
          tr:nth-child(even) { background: #fcf8f2; }
          .badge { display: inline-block; padding: 2px 6px; border-radius: 999px; font-size: 10px; font-weight: 600; }
          .confirmed { background: #ecfdf3; color: #166534; }
          .pending { background: #fefce8; color: #854d0e; }
          .declined { background: #fef2f2; color: #991b1b; }
          @media print { .no-break { page-break-inside: avoid; } }
        </style>
      </head>
      <body>${htmlBody}</body>
    </html>
  `)
  win.document.close()
  win.focus()
  setTimeout(() => win.print(), 250)
}

function downloadSeatingPlanPdf(payload: ReportPayload) {
  const { event, guests, tables, assignments } = payload
  const imgUrl = renderVenueCanvas(tables, assignments, event.name)
  const guestById = new Map(guests.map((g) => [g.guest_id, g]))

  const byTable = new Map<string, string[]>()
  assignments.forEach((a) => {
    const g = guestById.get(a.guest_id)
    const label = g
      ? `${g.name} (${g.guest_id}${g.wheelchair ? ' · Wheelchair' : ''})`
      : a.guest_id
    const list = byTable.get(a.table_id) ?? []
    list.push(label)
    byTable.set(a.table_id, list)
  })

  const sortedTables = tables
    .map((t, idx) => ({ t, label: getTableLabel(t, idx) }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))

  const tableRows = sortedTables
    .map(({ t, label }) => {
      const seated = byTable.get(t.table_id) ?? []
      return `
        <tr class="no-break">
          <td><strong>${label}</strong></td>
          <td>${(t as { zone?: string }).zone ?? '-'}</td>
          <td>${seated.length} / ${t.capacity ?? 10}</td>
          <td>${seated.length ? seated.join(', ') : '<em>Unassigned</em>'}</td>
        </tr>
      `
    })
    .join('')

  const body = `
    <h1>${event.name} — Seating Plan &amp; Guest List</h1>
    <div class="meta">${tables.length} tables · ${assignments.length} assigned guests · Generated ${new Date().toLocaleDateString()}</div>
    ${imgUrl ? `<img class="plan-img" src="${imgUrl}" alt="Venue Seating Plan" />` : ''}
    <h2>Table-by-Table Guest List</h2>
    <table>
      <thead>
        <tr>
          <th style="width:90px;">Table</th>
          <th style="width:120px;">Zone</th>
          <th style="width:90px;">Seats</th>
          <th>Assigned Guests</th>
        </tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table>
  `
  openPrintWindow(`${event.name} — Seating Plan`, body)
}

function downloadGuestListPdf(payload: ReportPayload) {
  const { event, guests, tables, assignments } = payload
  const tableLabelById = new Map(
    tables.map((t, idx) => [t.table_id, getTableLabel(t, idx)]),
  )
  const tableByGuest = new Map(assignments.map((a) => [a.guest_id, a.table_id]))

  const rows = guests
    .map((g) => {
      const status = String(g.rsvp_status || 'pending').toLowerCase()
      const wc = g.wheelchair ? 'Yes' : 'No'
      const rawTableId =
        tableByGuest.get(g.guest_id) ||
        (g as { existing_table_id?: string }).existing_table_id ||
        ''
      const assignedTable = rawTableId
        ? tableLabelById.get(rawTableId) ?? rawTableId
        : '-'
      return `
        <tr>
          <td>${g.guest_id}</td>
          <td><strong>${g.name}</strong></td>
          <td>${g.family_id || '-'}</td>
          <td>${g.age_group || '-'}</td>
          <td>${wc}</td>
          <td><span class="badge ${status}">${status}</span></td>
          <td>${g.special_requirements || '-'}</td>
          <td>${g.table_preference || '-'}</td>
          <td>${g.priority || '-'}</td>
          <td>${assignedTable}</td>
        </tr>
      `
    })
    .join('')

  const body = `
    <h1>${event.name} — Guest List Details</h1>
    <div class="meta">${guests.length} total records · Generated ${new Date().toLocaleDateString()}</div>
    <table>
      <thead>
        <tr>
          <th>ID</th><th>Name</th><th>Family</th><th>Age Group</th>
          <th>Wheelchair</th><th>RSVP</th><th>Special Requirements</th>
          <th>Table Pref</th><th>Priority</th><th>Table</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `
  openPrintWindow(`${event.name} — Guest List`, body)
}

export function ReportsExportsModal({
  payload,
  onClose,
}: ReportsExportsModalProps) {
  const { event, guests, tables, assignments, tasks, rsvpCounts } = payload
  const completedTasks = tasks.filter((t) => t.completed).length

  const pillBtn = (disabled: boolean, primary = false) => ({
    padding: '6px 11px',
    borderRadius: '8px',
    border: primary ? '1px solid #a68756' : '1px solid #dfd3c3',
    background: disabled ? '#efe9df' : primary ? '#a68756' : '#fff',
    color: disabled ? '#9b8f7e' : primary ? '#fff' : '#5b4830',
    fontSize: '0.76rem',
    fontWeight: 600,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.65 : 1,
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
  })

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        overflowY: 'auto',
        padding: '40px 16px',
        background: 'rgba(45, 34, 22, 0.45)',
        backdropFilter: 'blur(3px)',
      }}
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="reports-modal-title"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '680px',
          background: '#fcf8f2',
          border: '1px solid #dfd3c3',
          borderRadius: '20px',
          padding: '28px 24px',
          boxShadow: '0 24px 60px rgba(45, 34, 22, 0.22)',
          margin: 'auto 0',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reports and exports"
          style={{
            position: 'absolute',
            top: '18px',
            right: '18px',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            border: '1px solid #dfd3c3',
            background: '#fff',
            color: '#5b4830',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={18} />
        </button>

        <span className="form-kicker">07 · REPORTS AND EXPORTS</span>
        <h2
          id="reports-modal-title"
          style={{ fontFamily: 'serif', color: '#3b2f22', margin: '4px 0 6px' }}
        >
          Export your celebration hub
        </h2>
        <p style={{ color: '#6f5a3e', fontSize: '0.92rem', margin: '0 0 18px' }}>
          Choose a format for <strong>{event.name}</strong>. Every export pulls
          your latest RSVP, table, and checklist data.
        </p>

        {/* Live Snapshot Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: '8px',
            marginBottom: '18px',
          }}
        >
          {[
            {
              label: 'Confirmed',
              value: rsvpCounts.confirmed,
              bg: '#ecfdf3',
              text: '#166534',
            },
            {
              label: 'Pending',
              value: rsvpCounts.pending,
              bg: '#fefce8',
              text: '#854d0e',
            },
            {
              label: 'Tables',
              value: tables.length,
              bg: '#f3ece0',
              text: '#5b4830',
            },
            {
              label: 'Tasks',
              value: `${completedTasks}/${tasks.length}`,
              bg: '#f3ece0',
              text: '#5b4830',
            },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                background: item.bg,
                borderRadius: '10px',
                padding: '10px 8px',
                textAlign: 'center',
                border: '1px solid #e6dccf',
              }}
            >
              <div
                style={{ fontSize: '1.15rem', fontWeight: 700, color: item.text }}
              >
                {item.value}
              </div>
              <div
                style={{ fontSize: '0.72rem', color: item.text, fontWeight: 600 }}
              >
                {item.label}
              </div>
            </div>
          ))}
        </div>

        {/* 4 Combined Export Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '12px',
          }}
        >
          {/* 1. Celebration Brief */}
          <div
            style={{
              padding: '16px',
              borderRadius: '14px',
              border: '1.5px solid #a68756',
              background: '#faf3e6',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <FileText size={20} color="#8c6d46" />
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  padding: '3px 8px',
                  borderRadius: '999px',
                  background: '#a68756',
                  color: '#fff',
                }}
              >
                Recommended
              </span>
            </div>
            <strong style={{ color: '#3b2f22', fontSize: '0.95rem' }}>
              Celebration Brief
            </strong>
            <span
              style={{ color: '#7b6851', fontSize: '0.8rem', lineHeight: 1.4 }}
            >
              Vendor-ready summary with live RSVP, seating &amp; checklist stats.
            </span>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                marginTop: 'auto',
                paddingTop: '4px',
              }}
            >
              <button
                type="button"
                style={pillBtn(false, true)}
                onClick={() => downloadPdfBrief(payload)}
              >
                PDF
              </button>
              <button
                type="button"
                style={pillBtn(false)}
                onClick={() => downloadTextBrief(payload)}
              >
                .TXT
              </button>
              <button
                type="button"
                style={pillBtn(false)}
                onClick={() => {
                  onClose()
                  setTimeout(() => window.print(), 120)
                }}
              >
                Print
              </button>
            </div>
          </div>

          {/* 2. Seating Plan (PDF + PNG) */}
          <div
            style={{
              padding: '16px',
              borderRadius: '14px',
              border: '1px solid #e2d6c3',
              background: '#fff',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <ImageIcon size={20} color="#8c6d46" />
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  padding: '3px 8px',
                  borderRadius: '999px',
                  background: '#f3ece0',
                  color: '#6f5a3e',
                }}
              >
                Venue Map
              </span>
            </div>
            <strong style={{ color: '#3b2f22', fontSize: '0.95rem' }}>
              Seating Plan
            </strong>
            <span
              style={{ color: '#7b6851', fontSize: '0.8rem', lineHeight: 1.4 }}
            >
              {tables.length > 0
                ? `${tables.length} tables with ${assignments.length} assigned guests.`
                : 'Add tables in Venue Designer / 04 first to export.'}
            </span>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                marginTop: 'auto',
                paddingTop: '4px',
              }}
            >
              <button
                type="button"
                disabled={tables.length === 0}
                style={pillBtn(tables.length === 0, true)}
                onClick={() => downloadSeatingPlanPdf(payload)}
              >
                PDF (Map + Guests)
              </button>
              <button
                type="button"
                disabled={tables.length === 0}
                style={pillBtn(tables.length === 0)}
                onClick={() => downloadSeatingPlanPng(payload)}
              >
                PNG Image
              </button>
            </div>
          </div>

          {/* 3. Guest List (PDF + CSV) */}
          <div
            style={{
              padding: '16px',
              borderRadius: '14px',
              border: '1px solid #e2d6c3',
              background: '#fff',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Users size={20} color="#8c6d46" />
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  padding: '3px 8px',
                  borderRadius: '999px',
                  background: '#f3ece0',
                  color: '#6f5a3e',
                }}
              >
                Guests
              </span>
            </div>
            <strong style={{ color: '#3b2f22', fontSize: '0.95rem' }}>
              Guest List
            </strong>
            <span
              style={{ color: '#7b6851', fontSize: '0.8rem', lineHeight: 1.4 }}
            >
              {guests.length} guest records with RSVP, wheelchair, family &amp;
              notes.
            </span>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                marginTop: 'auto',
                paddingTop: '4px',
              }}
            >
              <button
                type="button"
                disabled={guests.length === 0}
                style={pillBtn(guests.length === 0, true)}
                onClick={() => downloadGuestListPdf(payload)}
              >
                PDF Details
              </button>
              <button
                type="button"
                disabled={guests.length === 0}
                style={pillBtn(guests.length === 0)}
                onClick={() =>
                  triggerDownload(
                    'guests.csv',
                    guestsToCsv(guests),
                    'text/csv;charset=utf-8',
                  )
                }
              >
                guests.csv
              </button>
            </div>
          </div>

          {/* 4. Tables & Assignments CSV */}
          <div
            style={{
              padding: '16px',
              borderRadius: '14px',
              border: '1px solid #e2d6c3',
              background: '#fff',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Table2 size={20} color="#8c6d46" />
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  padding: '3px 8px',
                  borderRadius: '999px',
                  background: '#f3ece0',
                  color: '#6f5a3e',
                }}
              >
                Spreadsheets
              </span>
            </div>
            <strong style={{ color: '#3b2f22', fontSize: '0.95rem' }}>
              Tables &amp; Seating Data
            </strong>
            <span
              style={{ color: '#7b6851', fontSize: '0.8rem', lineHeight: 1.4 }}
            >
              {tables.length > 0
                ? `${tables.length} tables · ${assignments.length} seat assignments.`
                : 'Generate tables/seating in 04 first to export CSVs.'}
            </span>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                marginTop: 'auto',
                paddingTop: '4px',
              }}
            >
              <button
                type="button"
                disabled={tables.length === 0}
                style={pillBtn(tables.length === 0)}
                onClick={() =>
                  triggerDownload(
                    'venue.csv',
                    tablesToCsv(tables),
                    'text/csv;charset=utf-8',
                  )
                }
              >
                <FileSpreadsheet size={13} /> venue.csv
              </button>
              <button
                type="button"
                disabled={assignments.length === 0}
                style={pillBtn(assignments.length === 0)}
                onClick={() =>
                  downloadSeatingAssignmentsCsv(
                    event.name,
                    assignments,
                    guests,
                    tables,
                  )
                }
              >
                <FileSpreadsheet size={13} /> seating.csv
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}