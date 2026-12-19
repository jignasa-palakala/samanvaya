import { jsPDF } from 'jspdf'
import type { WeddingEvent } from '../types/events'
import type { GuestRecord, LambdaResponse, VenueTableRecord } from '../types/seating'
import type { TaskItem } from '../types/tasks'

export interface ReportPayload {
  event: WeddingEvent
  guests: GuestRecord[]
  tables: VenueTableRecord[]
  assignments: NonNullable<LambdaResponse['assignments']>
  tasks: TaskItem[]
  rsvpCounts: {
    confirmed: number
    pending: number
    declined: number
  }
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'celebration'
  )
}

function formatLongDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function downloadSeatingAssignmentsCsv(
  eventName: string,
  assignments: NonNullable<LambdaResponse['assignments']>,
  guests: GuestRecord[],
  tables: VenueTableRecord[],
) {
  const guestMap = new Map(guests.map((g) => [g.guest_id, g]))
  const tableMap = new Map(tables.map((t) => [t.table_id, t]))

  const header = ['guest_id', 'guest_name', 'family_id', 'rsvp_status', 'table_id', 'table_name', 'seat_number']
  const rows = assignments.map((a) => {
    const g = guestMap.get(a.guest_id)
    const t = tableMap.get(a.table_id)
    return [
      a.guest_id,
      g?.name ?? '',
      g?.family_id ?? '',
      g?.rsvp_status ?? '',
      a.table_id,
      t?.table_name ?? '',
      a.seat_number ?? '',
    ]
      .map((val) => `"${String(val).replace(/"/g, '""')}"`)
      .join(',')
  })

  triggerDownload(
    `${slugify(eventName)}-seating.csv`,
    [header.join(','), ...rows].join('\n'),
    'text/csv;charset=utf-8',
  )
}

export function downloadTextBrief(payload: ReportPayload) {
  const { event, guests, tables, assignments, tasks, rsvpCounts } = payload
  const estimatedTables = Math.max(
    1,
    Math.ceil(event.expected_guest_count / Math.max(1, event.preferred_table_capacity)),
  )
  const completedTasks = tasks.filter((t) => t.completed).length
  const pendingHigh = tasks.filter((t) => !t.completed && t.priority === 'high')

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
    `LIVE RSVP & GUEST SUMMARY`,
    `----------------------------------------`,
    `Expected:    ${event.expected_guest_count}`,
    `Recorded:    ${guests.length} guests`,
    `Confirmed:   ${rsvpCounts.confirmed}`,
    `Pending:     ${rsvpCounts.pending}`,
    `Declined:    ${rsvpCounts.declined}`,
    ``,
    `SEATING & TABLES`,
    `----------------------------------------`,
    `Table style: ${event.seating_preference} (${event.preferred_table_capacity} seats/table, ~${estimatedTables} est.)`,
    `Tables set:  ${tables.length}`,
    `Assigned:    ${assignments.length} guests`,
    ``,
    `CHECKLIST PROGRESS`,
    `----------------------------------------`,
    `Completed:   ${completedTasks} of ${tasks.length}`,
    ...(pendingHigh.length > 0
      ? [`High priority pending:`, ...pendingHigh.map((t) => `  • ${t.title}`)]
      : [`All high-priority milestones completed.`]),
    ``,
    `THOUGHTFUL TOUCHES`,
    `----------------------------------------`,
    `Dining:        ${event.dining_requirements || 'None specified'}`,
    `Accessibility: ${event.accessibility_requirements || 'None specified'}`,
    `VIP seating:   ${event.vip_seating_requirements || 'None specified'}`,
    `Family notes:  ${event.family_considerations || 'None specified'}`,
    `Extra notes:   ${event.additional_notes || 'None specified'}`,
  ]

  triggerDownload(
    `${slugify(event.name)}-brief.txt`,
    lines.join('\n'),
    'text/plain;charset=utf-8',
  )
}

export function downloadPdfBrief(payload: ReportPayload) {
  const { event, guests, tables, assignments, tasks, rsvpCounts } = payload
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 48
  const contentWidth = pageWidth - margin * 2
  let y = 52

  const estimatedTables = Math.max(
    1,
    Math.ceil(event.expected_guest_count / Math.max(1, event.preferred_table_capacity)),
  )
  const completedTasks = tasks.filter((t) => t.completed).length

  // Warm ivory header banner
  doc.setFillColor(252, 248, 242)
  doc.setDrawColor(214, 198, 174)
  doc.roundedRect(margin, y, contentWidth, 88, 10, 10, 'FD')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(140, 109, 70)
  doc.text('SAMANVAYA  ·  CELEBRATION BRIEF', margin + 20, y + 26)

  doc.setFont('times', 'bold')
  doc.setFontSize(22)
  doc.setTextColor(59, 47, 34)
  doc.text(event.name, margin + 20, y + 52)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10.5)
  doc.setTextColor(111, 90, 62)
  doc.text(
    `Hosted by ${event.host_names}  ·  ${formatLongDate(event.event_date)}`,
    margin + 20,
    y + 72,
  )
  y += 116

  const addSectionTitle = (title: string) => {
    if (y > 740) {
      doc.addPage()
      y = 52
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(140, 109, 70)
    doc.text(title.toUpperCase(), margin, y)
    doc.setDrawColor(228, 216, 197)
    doc.line(margin, y + 6, pageWidth - margin, y + 6)
    y += 22
  }

  const addRow = (label: string, value: string) => {
    if (y > 760) {
      doc.addPage()
      y = 52
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(91, 72, 48)
    doc.text(label, margin, y)

    doc.setFont('helvetica', 'normal')
    doc.setTextColor(59, 47, 34)
    const wrapped = doc.splitTextToSize(value || 'None specified', contentWidth - 130)
    doc.text(wrapped, margin + 130, y)
    y += Math.max(16, wrapped.length * 13 + 3)
  }

  // Live snapshot boxes
  const boxGap = 10
  const boxWidth = (contentWidth - boxGap * 3) / 4
  const stats = [
    { label: 'CONFIRMED', value: String(rsvpCounts.confirmed), bg: [236, 253, 243], txt: [22, 101, 52] },
    { label: 'PENDING', value: String(rsvpCounts.pending), bg: [254, 252, 232], txt: [133, 77, 14] },
    { label: 'TABLES', value: String(tables.length || `~${estimatedTables}`), bg: [247, 241, 231], txt: [91, 72, 48] },
    { label: 'TASKS DONE', value: `${completedTasks}/${tasks.length}`, bg: [247, 241, 231], txt: [91, 72, 48] },
  ]
  stats.forEach((st, idx) => {
    const x = margin + idx * (boxWidth + boxGap)
    doc.setFillColor(st.bg[0], st.bg[1], st.bg[2])
    doc.setDrawColor(220, 210, 194)
    doc.roundedRect(x, y, boxWidth, 52, 8, 8, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(16)
    doc.setTextColor(st.txt[0], st.txt[1], st.txt[2])
    doc.text(st.value, x + boxWidth / 2, y + 26, { align: 'center' })
    doc.setFontSize(7.5)
    doc.text(st.label, x + boxWidth / 2, y + 41, { align: 'center' })
  })
  y += 74

  addSectionTitle('Event & Schedule')
  addRow('Celebration Type', event.event_type)
  addRow('Date', formatLongDate(event.event_date))
  addRow('Time', `${event.start_time.slice(0, 5)} – ${event.end_time.slice(0, 5)} (${event.timezone})`)
  addRow('Expected Guests', `${event.expected_guest_count} expected (${guests.length} recorded)`)
  y += 8

  addSectionTitle('Venue Details')
  addRow('Venue Name', event.venue_name)
  addRow('Address', event.venue_address)
  addRow('Setting', event.venue_setting)
  addRow('Dimensions', `${event.venue_length} × ${event.venue_width} ${event.venue_unit}`)
  addRow('Capacity', `${event.venue_capacity} guests`)
  y += 8

  addSectionTitle('RSVP & Seating')
  addRow('Confirmed / Pending', `${rsvpCounts.confirmed} confirmed  ·  ${rsvpCounts.pending} pending  ·  ${rsvpCounts.declined} declined`)
  addRow('Table Style', `${event.seating_preference} (${event.preferred_table_capacity} seats/table)`)
  addRow('Tables & Assignments', `${tables.length} tables configured  ·  ${assignments.length} guests assigned`)
  y += 8

  addSectionTitle('Thoughtful Touches & Notes')
  addRow('Dining & Dietary', event.dining_requirements || 'None specified')
  addRow('Accessibility', event.accessibility_requirements || 'None specified')
  addRow('VIP Seating', event.vip_seating_requirements || 'None specified')
  addRow('Family Notes', event.family_considerations || 'None specified')
  addRow('Additional Notes', event.additional_notes || 'None specified')
  y += 8

  if (tasks.length > 0) {
    addSectionTitle(`Checklist (${completedTasks} of ${tasks.length} Completed)`)
    tasks.forEach((t) => {
      const prefix = t.completed ? '[x]' : '[ ]'
      addRow(t.category, `${prefix} ${t.title} (${t.priority})`)
    })
  }

  doc.save(`${slugify(event.name)}-brief.pdf`)
}