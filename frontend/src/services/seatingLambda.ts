import axios from 'axios'
import type {
  GuestRecord,
  LambdaAction,
  LambdaResponse,
  SeatingAssignment,
  VenueTableRecord,
} from '../types/seating'

const LAMBDA_ENDPOINT =
  (import.meta.env.VITE_SEATING_LAMBDA_URL as string | undefined) ?? '/api/seating/lambda'

export function parseCsvIds(raw: string): string[] {
  return raw
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
}

export function formatCsvBool(value: boolean): 'TRUE' | 'FALSE' {
  return value ? 'TRUE' : 'FALSE'
}

export function guestsToCsv(guests: GuestRecord[]): string {
  const headers = [
    'guest_id',
    'name',
    'family_id',
    'age_group',
    'wheelchair',
    'rsvp_status',
    'preferred_group',
    'special_requirements',
    'avoid_guest_ids',
    'table_preference',
    'priority',
    'existing_table_id',
  ]
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`
  const rows = guests.map((g) =>
    [
      g.guest_id,
      g.name,
      g.family_id,
      g.age_group,
      formatCsvBool(g.wheelchair),
      g.rsvp_status,
      g.preferred_group,
      g.special_requirements,
      g.avoid_guest_ids.join(';'),
      g.table_preference,
      g.priority,
      g.existing_table_id,
    ]
      .map((cell) => escape(String(cell ?? '')))
      .join(','),
  )
  return [headers.join(','), ...rows].join('\n')
}

export function tablesToCsv(tables: VenueTableRecord[]): string {
  const headers = [
    'table_id',
    'table_name',
    'capacity',
    'zone',
    'x_coordinate',
    'y_coordinate',
    'wheelchair_accessible',
    'draught_zone',
    'near_stage',
    'table_status',
  ]
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`
  const rows = tables.map((t) =>
    [
      t.table_id,
      t.table_name,
      t.capacity,
      t.zone,
      t.x_coordinate,
      t.y_coordinate,
      formatCsvBool(t.wheelchair_accessible),
      formatCsvBool(t.draught_zone),
      formatCsvBool(t.near_stage),
      t.table_status,
    ]
      .map((cell) => escape(String(cell ?? '')))
      .join(','),
  )
  return [headers.join(','), ...rows].join('\n')
}

export async function invokeSeatingLambda(payload: {
  action: LambdaAction
  event_id: string
  guests?: GuestRecord[]
  tables?: VenueTableRecord[]
  rsvp_update?: { guest_id: string; rsvp_status: GuestRecord['rsvp_status'] }
  assignments?: SeatingAssignment[]
  time_limit_seconds?: number
}): Promise<LambdaResponse> {
  const { data } = await axios.post<LambdaResponse>(LAMBDA_ENDPOINT, payload)
  return data
}