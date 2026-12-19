// src/types/seating.ts
export type RsvpStatus = 'confirmed' | 'pending' | 'declined'
export type AgeGroup = 'adult' | 'child' | 'senior' | 'infant'
export type PriorityLevel = 'high' | 'medium' | 'low'
export type TableStatus = 'available' | 'reserved' | 'locked' | 'full'

export interface GuestRecord {
  guest_id: string
  name: string
  family_id: string
  age_group: AgeGroup
  wheelchair: boolean
  rsvp_status: RsvpStatus
  preferred_group: string
  special_requirements: string
  avoid_guest_ids: string[]
  table_preference: string
  priority: PriorityLevel
  existing_table_id: string
}

export interface VenueTableRecord {
  table_id: string
  table_name: string
  capacity: number
  zone: string
  x_coordinate: number
  y_coordinate: number
  wheelchair_accessible: boolean
  draught_zone: boolean
  near_stage: boolean
  table_status: TableStatus
}

export type LambdaAction =
  | 'update_rsvp'
  | 'validate_guests'
  | 'validate_seating'
  | 'generate_seating'

export interface SeatingAssignment {
  guest_id: string
  table_id: string
  seat_number?: number
  warnings?: string[]
}

export interface LambdaResponse {
  ok: boolean
  action: LambdaAction
  message?: string
  errors?: string[]
  warnings?: string[]
  guests?: GuestRecord[]
  tables?: VenueTableRecord[]
  assignments?: SeatingAssignment[]
}