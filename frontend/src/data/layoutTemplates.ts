import { createVenueObject, FURNITURE } from './furniture'
import type { VenueObject } from '../types/venue'

export interface LayoutTemplate {
  id: string
  name: string
  description: string
}

export const LAYOUT_TEMPLATES: LayoutTemplate[] = [
  { id: 'royal', name: 'Royal Indian Wedding', description: 'Stage, mandap and intimate dining.' },
  { id: 'reception', name: 'Elegant Reception', description: 'Central dance floor and round tables.' },
  { id: 'mandap', name: 'Traditional Mandap Ceremony', description: 'Ceremonial mandap with guest seating.' },
  { id: 'minimal', name: 'Modern Minimal Wedding', description: 'Clean geometry and open walkways.' },
  { id: 'garden', name: 'Garden Wedding', description: 'Lounge, planters and floral elements.' },
  { id: 'intimate', name: 'Intimate Wedding', description: 'Compact seating for a close gathering.' },
]

function def(type: string) {
  return FURNITURE.find((item) => item.type === type)!
}

export function generateTemplate(
  id: string,
  length: number,
  width: number,
  guestCount: number,
  tableCapacity: number,
  unit: 'feet' | 'metres',
): VenueObject[] {
  const metresToUnit = unit === 'feet' ? 1 / 0.3048 : 1
  const lengthMetres = unit === 'feet' ? length * 0.3048 : length
  const widthMetres = unit === 'feet' ? width * 0.3048 : width
  const place = (type: string, xMetres: number, yMetres: number) => {
    const object = createVenueObject(def(type), xMetres * metresToUnit, yMetres * metresToUnit)
    object.width *= metresToUnit
    object.height *= metresToUnit
    object.unit = unit
    return object
  }
  const centerX = lengthMetres / 2
  const stage = place('stage_platform', Math.max(0, centerX - 4), 1.5)
  const entrance = place('entrance', Math.max(0, centerX - 0.75), Math.max(0, widthMetres - 0.3))
  const exit = place('exit', Math.max(0, centerX - 0.75), 0)
  const objects: VenueObject[] = [stage, entrance, exit]

  if (id === 'mandap') {
    objects.push(place('mandap', Math.max(0, centerX - 3), widthMetres * 0.28))
  } else if (id === 'garden') {
    objects.push(place('walkway', Math.max(0, centerX - 3), Math.max(0, widthMetres - 1.5)))
    for (let i = 0; i < 5; i += 1) {
      objects.push(place('planter', 1 + i * 1.5, Math.max(0, widthMetres - 1)))
    }
  } else {
    objects.push(place('dance_floor', Math.max(0, centerX - 3), widthMetres * 0.42))
  }

  const cols = Math.max(1, Math.floor(Math.max(1, lengthMetres - 3) / 4.5))
  const rows = Math.max(1, Math.floor(Math.max(1, widthMetres - 4) / 4.5))
  const maxTables = cols * rows
  const tableCount = Math.min(
    24,
    maxTables,
    Math.max(1, Math.ceil(guestCount / Math.max(1, tableCapacity))),
  )
  const startX = 1.5
  const startY = Math.max(2, widthMetres * 0.55)
  for (let i = 0; i < tableCount; i += 1) {
    const col = i % cols
    const row = Math.floor(i / cols)
    const table = place('round_table', startX + col * 4.5, startY + row * 4.5)
    table.capacity = tableCapacity
    table.label = `T${i + 1}`
    objects.push(table)
  }
  return objects
}
