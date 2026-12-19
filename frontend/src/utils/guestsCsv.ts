import type { GuestRecord } from '../types/seating'

// Splits CSV text into rows of cells. Keeps empty cells in their position,
// and handles quoted cells, escaped quotes ("") and Windows/Mac line endings.
export function parseCsvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

function parseBool(raw: string | undefined): boolean {
  return ['true', '1', 'yes', 'y'].includes((raw ?? '').trim().toLowerCase())
}

export function parseGuestsCsv(text: string): GuestRecord[] {
  const rows = parseCsvRows(text)
  if (rows.length < 2) return []

  const headers = rows[0].map((h) => h.trim().toLowerCase())
  const get = (cols: string[], name: string) => {
    const index = headers.indexOf(name)
    return index === -1 ? '' : (cols[index] ?? '').trim()
  }

  return rows.slice(1).map((cols, i) => {
    const family = get(cols, 'family_id')
    return {
      guest_id: get(cols, 'guest_id') || `G${String(i + 1).padStart(3, '0')}`,
      name: get(cols, 'name') || `Guest ${i + 1}`,
      family_id: family,
      age_group: (get(cols, 'age_group').toLowerCase() || 'adult') as GuestRecord['age_group'],
      wheelchair: parseBool(get(cols, 'wheelchair')),
      rsvp_status: (get(cols, 'rsvp_status').toLowerCase() || 'pending') as GuestRecord['rsvp_status'],
      preferred_group: get(cols, 'preferred_group') || family,
      special_requirements: get(cols, 'special_requirements'),
      avoid_guest_ids: get(cols, 'avoid_guest_ids')
        .split(/[;|]/)
        .map((s) => s.trim())
        .filter(Boolean),
      table_preference: get(cols, 'table_preference'),
      priority: (get(cols, 'priority').toLowerCase() || 'medium') as GuestRecord['priority'],
      existing_table_id: get(cols, 'existing_table_id'),
    }
  })
}