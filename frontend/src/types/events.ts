export const eventTypes = [
  'Wedding',
  'Reception',
  'Engagement',
  'Sangeet',
  'Mehendi',
  'Haldi',
  'Other',
] as const

export type EventType = (typeof eventTypes)[number]
export type VenueSetting = 'Indoor' | 'Outdoor'
export type SeatingPreference = 'Round' | 'Long' | 'Mixed' | 'Undecided'
export type VenueUnit = 'feet' | 'metres'

export interface EventDraft {
  name: string
  event_type: EventType
  host_names: string
  description: string
  event_date: string
  start_time: string
  end_time: string
  timezone: string
  venue_name: string
  venue_address: string
  venue_setting: VenueSetting
  venue_length: string
  venue_width: string
  venue_unit: VenueUnit
  venue_capacity: string
  expected_guest_count: number
  seating_preference: SeatingPreference
  preferred_table_capacity: number
  dining_requirements: string
  accessibility_requirements: string
  vip_seating_requirements: string
  family_considerations: string
  additional_notes: string
}

export interface WeddingEvent extends Omit<EventDraft, 'venue_length' | 'venue_width' | 'venue_capacity'> {
  id: string
  organiser_id: string
  venue_length: number
  venue_width: number
  venue_capacity: number
  created_at: string
  updated_at: string
}

export interface EventRequest extends Omit<EventDraft, 'venue_length' | 'venue_width' | 'venue_capacity'> {
  venue_length: number
  venue_width: number
  venue_capacity: number
}

export type EventField = keyof EventDraft
export type EventErrors = Partial<Record<EventField, string>>

export const defaultEventType: EventType = 'Wedding'

function localDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function createEventDraft(event?: WeddingEvent | null): EventDraft {
  if (event) {
    return {
      ...event,
      start_time: event.start_time.slice(0, 5),
      end_time: event.end_time.slice(0, 5),
      venue_length: String(event.venue_length),
      venue_width: String(event.venue_width),
      venue_capacity: String(event.venue_capacity),
    }
  }
  const date = new Date()
  date.setDate(date.getDate() + 90)
  return {
    name: '',
    event_type: defaultEventType,
    host_names: '',
    description: '',
    event_date: localDateString(date),
    start_time: '16:00',
    end_time: '23:00',
    timezone: 'Asia/Kolkata',
    venue_name: '',
    venue_address: '',
    venue_setting: 'Outdoor',
    venue_length: '',
    venue_width: '',
    venue_unit: 'feet',
    venue_capacity: '',
    expected_guest_count: 100,
    seating_preference: 'Undecided',
    preferred_table_capacity: 10,
    dining_requirements: '',
    accessibility_requirements: '',
    vip_seating_requirements: '',
    family_considerations: '',
    additional_notes: '',
  }
}

export function eventDraftToRequest(draft: EventDraft): EventRequest {
  return {
    ...draft,
    venue_length: Number(draft.venue_length),
    venue_width: Number(draft.venue_width),
    venue_capacity: Number(draft.venue_capacity),
  }
}

export function validateEventStep(step: number, draft: EventDraft): EventErrors {
  const errors: EventErrors = {}
  if (step === 0) {
    if (draft.name.trim().length < 2) errors.name = 'Add a name for your celebration.'
    if (draft.host_names.trim().length < 2) errors.host_names = 'Add the names of your hosts.'
  }
  if (step === 1) {
    const today = new Date()
    const localToday = localDateString(today)
    if (!draft.event_date || draft.event_date < localToday) {
      errors.event_date = 'Choose a date that is today or later.'
    }
    if (!draft.start_time || !draft.end_time || draft.end_time <= draft.start_time) {
      errors.end_time = 'Choose an end time after your start time.'
    }
  }
  if (step === 2) {
    if (draft.venue_name.trim().length < 2) errors.venue_name = 'Add the name of your venue.'
    if (draft.venue_address.trim().length < 3) errors.venue_address = 'Add the venue location.'
    if (!Number.isFinite(Number(draft.venue_length)) || Number(draft.venue_length) <= 0) {
      errors.venue_length = 'Enter a length greater than zero.'
    }
    if (!Number.isFinite(Number(draft.venue_width)) || Number(draft.venue_width) <= 0) {
      errors.venue_width = 'Enter a width greater than zero.'
    }
    if (!Number.isInteger(Number(draft.venue_capacity)) || Number(draft.venue_capacity) < 1) {
      errors.venue_capacity = 'Enter a venue capacity of at least one.'
    }
  }
  if (step === 3) {
    if (draft.expected_guest_count < 1) errors.expected_guest_count = 'Invite at least one guest.'
    if (draft.expected_guest_count > Number(draft.venue_capacity)) {
      errors.expected_guest_count = 'Guest count cannot exceed venue capacity.'
    }
    if (
      !Number.isInteger(draft.preferred_table_capacity) ||
      draft.preferred_table_capacity < 1 ||
      draft.preferred_table_capacity > 100
    ) {
      errors.preferred_table_capacity = 'Enter between 1 and 100 seats per table.'
    }
  }
  return errors
}
