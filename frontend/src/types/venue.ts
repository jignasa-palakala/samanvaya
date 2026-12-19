export type FurnitureCategory =
  | 'Stage'
  | 'Dining'
  | 'Lounge'
  | 'Decor'
  | 'Food & service'
  | 'Venue'

export interface VenueObject {
  id: string
  type: string
  name: string
  category: FurnitureCategory
  x: number
  y: number
  width: number
  height: number
  rotation: number
  fill: string
  accent: string
  locked?: boolean
  capacity?: number
  chairCount?: number
  chairArrangement?: 'around' | 'paired' | 'none'
  accessibility?: boolean
  label?: string
  unit?: 'feet' | 'metres'
  parent_id?: string | null
}

export interface VenueLayout {
  event_id: string
  venue: {
    name: string
    length: number
    width: number
    unit: 'feet' | 'metres'
    venueType: 'Indoor' | 'Outdoor' | 'Mixed'
  }
  objects: VenueObject[]
  metadata: {
    zoom?: number
    snapToGrid?: boolean
  }
  created_at?: string
  updated_at?: string
}
