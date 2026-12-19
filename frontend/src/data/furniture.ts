import type { FurnitureCategory, VenueObject } from '../types/venue'

export interface FurnitureDefinition {
  type: string
  name: string
  category: FurnitureCategory
  dimensions: [number, number]
  fill: string
  accent: string
  capacity?: number
  chairCount?: number
  chairArrangement?: 'around' | 'paired' | 'none'
  physicalDimensions?: [number, number]
  physicalUnit?: 'metres'
}

export const FURNITURE: FurnitureDefinition[] = [
  { type: 'stage_sofa', name: 'Royal wedding sofa', category: 'Stage', dimensions: [150, 58], fill: '#F5EFE3', accent: '#C6A46A' },
  { type: 'ivory_settee', name: 'Ivory carved settee', category: 'Stage', dimensions: [140, 64], fill: '#F7F1E5', accent: '#B18B4B' },
  { type: 'stage_chair', name: 'Royal single chair', category: 'Stage', dimensions: [58, 58], fill: '#F3EBDD', accent: '#A88643' },
  { type: 'carved_chair', name: 'Carved throne chair', category: 'Stage', dimensions: [64, 64], fill: '#F3EBDD', accent: '#8D693A' },
  { type: 'curved_loveseat', name: 'Curved loveseat', category: 'Stage', dimensions: [130, 62], fill: '#E9D5D0', accent: '#A79583' },
  { type: 'stage_platform', name: 'Wedding stage platform', category: 'Stage', dimensions: [300, 140], fill: '#E8DDCE', accent: '#C6A46A' },
  { type: 'stage_step', name: 'Decorative stage steps', category: 'Stage', dimensions: [220, 48], fill: '#DCCDB6', accent: '#C6A46A' },
  { type: 'round_table', name: 'Round dining table', category: 'Dining', dimensions: [100, 100], fill: '#F8F5EF', accent: '#C6A46A', capacity: 10, chairCount: 10, chairArrangement: 'around' },
  { type: 'round_table_small', name: 'Round table - 6 seats', category: 'Dining', dimensions: [82, 82], fill: '#FBF8F2', accent: '#C6A46A', capacity: 6, chairCount: 6, chairArrangement: 'around' },
  { type: 'round_table_large', name: 'Round table - 12 seats', category: 'Dining', dimensions: [118, 118], fill: '#F8F5EF', accent: '#B18B4B', capacity: 12, chairCount: 12, chairArrangement: 'around' },
  { type: 'rect_table', name: 'Rectangular dining table', category: 'Dining', dimensions: [180, 80], fill: '#F8F5EF', accent: '#A79583', capacity: 12, chairCount: 12, chairArrangement: 'around' },
  { type: 'rect_table_small', name: 'Rectangular table - 8 seats', category: 'Dining', dimensions: [150, 72], fill: '#FBF8F2', accent: '#A79583', capacity: 8, chairCount: 8, chairArrangement: 'paired' },
  { type: 'chiavari_chair', name: 'Champagne Chiavari chair', category: 'Dining', dimensions: [28, 28], fill: '#D7C296', accent: '#896D35', chairArrangement: 'none' },
  { type: 'ivory_chair', name: 'Ivory upholstered chair', category: 'Dining', dimensions: [32, 32], fill: '#F8F5EF', accent: '#C6A46A', chairArrangement: 'none' },
  { type: 'cane_chair', name: 'Cane-back wedding chair', category: 'Dining', dimensions: [32, 32], fill: '#E6D5B7', accent: '#806B4F', chairArrangement: 'none' },
  { type: 'blush_chair', name: 'Blush dining chair', category: 'Dining', dimensions: [32, 32], fill: '#E9D5D0', accent: '#A79583', chairArrangement: 'none' },
  { type: 'banquet_table', name: 'Banquet table', category: 'Dining', dimensions: [220, 72], fill: '#F4EEE3', accent: '#A79583', capacity: 16, chairArrangement: 'paired' },
  { type: 'curved_sofa', name: 'Curved lounge sofa', category: 'Lounge', dimensions: [150, 70], fill: '#A7AD98', accent: '#6D7460' },
  { type: 'blush_sofa', name: 'Blush velvet sofa', category: 'Lounge', dimensions: [150, 72], fill: '#DDBDB5', accent: '#946E66' },
  { type: 'sectional_sofa', name: 'Luxury sectional sofa', category: 'Lounge', dimensions: [180, 110], fill: '#C9C7B7', accent: '#777B68' },
  { type: 'armchair', name: 'Velvet armchair', category: 'Lounge', dimensions: [68, 68], fill: '#D9BEB7', accent: '#8D746D' },
  { type: 'accent_chair', name: 'Decorative accent chair', category: 'Lounge', dimensions: [62, 62], fill: '#E2CDBA', accent: '#9A7A54' },
  { type: 'coffee_table', name: 'Coffee table', category: 'Lounge', dimensions: [90, 50], fill: '#D9C7A8', accent: '#8E7958' },
  { type: 'gold_table', name: 'Gold accent coffee table', category: 'Lounge', dimensions: [78, 78], fill: '#C6A46A', accent: '#806638' },
  { type: 'side_table', name: 'Side table', category: 'Lounge', dimensions: [42, 42], fill: '#CDBDA5', accent: '#8E7958' },
  { type: 'ottoman', name: 'Decorative ottoman', category: 'Lounge', dimensions: [50, 50], fill: '#A7AD98', accent: '#6D7460' },
  { type: 'floral', name: 'Floral centrepiece', category: 'Decor', dimensions: [42, 42], fill: '#F2DDE1', accent: '#A7AD98' },
  { type: 'flower_arrangement', name: 'Luxury flower arrangement', category: 'Decor', dimensions: [60, 60], fill: '#F4E6E8', accent: '#A7AD98' },
  { type: 'planter', name: 'Decorative planter', category: 'Decor', dimensions: [50, 50], fill: '#A7AD98', accent: '#64705D' },
  { type: 'candle', name: 'Brass candle stand', category: 'Decor', dimensions: [38, 38], fill: '#C6A46A', accent: '#806638' },
  { type: 'candelabra', name: 'Five-arm candelabra', category: 'Decor', dimensions: [48, 48], fill: '#C6A46A', accent: '#806638' },
  { type: 'pedestal', name: 'Decorative pedestal', category: 'Decor', dimensions: [44, 44], fill: '#F3EEE4', accent: '#C6A46A' },
  { type: 'arch', name: 'Floral entrance arch', category: 'Decor', dimensions: [140, 48], fill: '#F2DDE1', accent: '#A7AD98' },
  { type: 'ceremony_arch', name: 'Ceremonial flower arch', category: 'Decor', dimensions: [160, 52], fill: '#F1DDD8', accent: '#A7AD98' },
  { type: 'buffet', name: 'Buffet counter', category: 'Food & service', dimensions: [180, 70], fill: '#DDD0BD', accent: '#A79583' },
  { type: 'beverage', name: 'Beverage counter', category: 'Food & service', dimensions: [140, 64], fill: '#D8CDBB', accent: '#7F7465' },
  { type: 'food_station', name: 'Live food station', category: 'Food & service', dimensions: [170, 76], fill: '#E7D8C5', accent: '#8F7B61' },
  { type: 'dessert', name: 'Dessert counter', category: 'Food & service', dimensions: [150, 68], fill: '#E9D5D0', accent: '#A79583' },
  { type: 'dance_floor', name: 'Dance floor', category: 'Venue', dimensions: [260, 180], fill: '#F1E7D5', accent: '#C6A46A' },
  { type: 'mandap', name: 'Mandap', category: 'Venue', dimensions: [220, 220], fill: '#F3EBDD', accent: '#C6A46A' },
  { type: 'entrance', name: 'Main entrance', category: 'Venue', dimensions: [120, 28], fill: '#A79583', accent: '#44362F' },
  { type: 'exit', name: 'Exit', category: 'Venue', dimensions: [120, 28], fill: '#A79583', accent: '#44362F' },
  { type: 'walkway', name: 'Walkway', category: 'Venue', dimensions: [280, 40], fill: '#EEE7DC', accent: '#C9BFAF' },
  { type: 'pillar', name: 'Venue pillar', category: 'Venue', dimensions: [44, 44], fill: '#DDD3C4', accent: '#A79583' },
]

export const CATEGORIES: FurnitureCategory[] = [
  'Stage', 'Dining', 'Lounge', 'Decor', 'Food & service', 'Venue',
]

export function createVenueObject(definition: FurnitureDefinition, x: number, y: number): VenueObject {
  const metres = getPhysicalDimensions(definition)
  return {
    id: `${definition.type}-${crypto.randomUUID()}`,
    type: definition.type,
    name: definition.name,
    category: definition.category,
    x,
    y,
    rotation: 0,
    fill: definition.fill,
    accent: definition.accent,
    capacity: definition.capacity,
    chairCount: definition.chairCount,
    chairArrangement: definition.chairArrangement ?? 'none',
    unit: 'metres',
    width: metres[0],
    height: metres[1],
    parent_id: null,
  }
}

export function getPhysicalDimensions(definition: FurnitureDefinition): [number, number] {
  if (definition.physicalDimensions) return definition.physicalDimensions
  const type = definition.type
  if (type.startsWith('round_table')) {
    if (type.includes('small')) return [1.5, 1.5]
    if (type.includes('large')) return [2, 2]
    return [1.8, 1.8]
  }
  if (type.startsWith('rect_table')) return [2.4, 1]
  if (type === 'banquet_table') return [3, 0.9]
  if (type.includes('chair') || type.includes('chair') || type.includes('armchair')) return [0.55, 0.55]
  if (type.includes('sofa') || type.includes('loveseat') || type.includes('settee')) return [2.4, 1]
  if (type === 'stage_platform') return [8, 4]
  if (type === 'stage_step') return [6, 0.8]
  if (type === 'dance_floor') return [6, 6]
  if (type === 'mandap') return [6, 6]
  if (type === 'buffet') return [3, 1]
  if (type === 'food_station') return [2, 1]
  if (type === 'beverage') return [2.5, 0.9]
  if (type === 'dessert') return [2.5, 0.9]
  if (type.includes('coffee') || type === 'gold_table') return [1.2, 0.7]
  if (type === 'arch' || type === 'ceremony_arch') return [3, 1]
  if (type === 'entrance' || type === 'exit') return [1.5, 0.3]
  if (type === 'walkway') return [6, 1.5]
  return [definition.dimensions[0] / 100, definition.dimensions[1] / 100]
}
