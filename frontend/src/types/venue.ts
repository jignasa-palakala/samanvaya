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
    layoutVersion?: number
    coordinateSpace?: 'venue-units' | 'legacy-unverified' | 'canvas-pixels'
    canonicalUnit?: 'metres'
    accessibilityRequirements?: string
    [key: string]: unknown
  }
  created_at?: string
  updated_at?: string
}

export interface GeneratedVenueObject extends Omit<VenueObject, 'category' | 'chairCount' | 'chairArrangement'> {
  category: FurnitureCategory
  chair_count?: number
  chair_arrangement?: 'around' | 'paired' | 'none'
}

export interface LayoutGenerationSummary {
  method: 'local+geometry' | 'llm+geometry' | 'algorithmic_fallback'
  guest_count: number
  required_tables: number
  placed_tables: number
  estimated_capacity: number
  feasible: boolean
  warnings: string[]
  style_summary: string
  arrangement_notes: string
}

export interface GeneratedVenueLayout {
  event_id: string
  venue: VenueLayout['venue']
  objects: GeneratedVenueObject[]
  generation: LayoutGenerationSummary
  metadata: VenueLayout['metadata'] & {
    generator: 'deterministic-geometry'
    aiProvider: 'local' | 'openai' | 'none'
    aiModel: string | null
    canonicalUnit: 'metres'
    coordinateSpace: 'venue-units'
    layoutVersion: number
    accessibilityRequirements: string
  }
}
