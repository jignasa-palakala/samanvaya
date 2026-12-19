import type { VenueTableRecord } from '../types/seating'
import { parseCsvRows } from './guestsCsv'

function parseBool(raw: string): boolean {
  return ['true', '1', 'yes', 'y'].includes(raw.trim().toLowerCase())
}

// Reads venue.csv (table_id, table_name, capacity, zone, x_coordinate, y_coordinate,
// wheelchair_accessible, draught_zone, near_stage, table_status).
export function parseVenueCsv(text: string): VenueTableRecord[] {
  const rows = parseCsvRows(text)
  if (rows.length < 2) return []
  const headers = rows[0].map((h) => h.trim().toLowerCase())
  const get = (cols: string[], name: string) => {
    const index = headers.indexOf(name)
    return index === -1 ? '' : (cols[index] ?? '').trim()
  }
  return rows.slice(1).map((cols, i) => {
    const id = get(cols, 'table_id') || `T${String(i + 1).padStart(2, '0')}`
    return {
      table_id: id,
      table_name: get(cols, 'table_name') || id,
      capacity: Math.max(1, Math.round(Number(get(cols, 'capacity')) || 8)),
      zone: get(cols, 'zone') || 'main',
      x_coordinate: Number(get(cols, 'x_coordinate')) || 0,
      y_coordinate: Number(get(cols, 'y_coordinate')) || 0,
      wheelchair_accessible: parseBool(get(cols, 'wheelchair_accessible')),
      draught_zone: parseBool(get(cols, 'draught_zone')),
      near_stage: parseBool(get(cols, 'near_stage')),
      table_status: (get(cols, 'table_status').toLowerCase() || 'available') as VenueTableRecord['table_status'],
    }
  })
}