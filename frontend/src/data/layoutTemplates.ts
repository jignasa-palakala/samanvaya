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

export function generateTemplate(id: string, width: number, height: number, guestCount: number, tableCapacity: number): VenueObject[] {
  const centerX = width / 2
  const stage = createVenueObject(def('stage_platform'), centerX - 150, 35)
  const entrance = createVenueObject(def('entrance'), 15, height - 38)
  const exit = createVenueObject(def('exit'), width - 135, height - 38)
  const objects: VenueObject[] = [stage, entrance, exit]

  if (id === 'mandap') {
    objects.push(createVenueObject(def('mandap'), centerX - 110, height * 0.24))
  } else if (id === 'garden') {
    objects.push(createVenueObject(def('walkway'), centerX - 140, height - 140))
    for (let i = 0; i < 5; i += 1) objects.push(createVenueObject(def('planter'), 30 + i * 90, height - 92))
  } else {
    objects.push(createVenueObject(def('dance_floor'), centerX - 130, height * 0.42))
  }

  const tableCount = Math.min(24, Math.max(4, Math.ceil(guestCount / Math.max(1, tableCapacity))))
  const cols = Math.max(2, Math.ceil(Math.sqrt(tableCount * width / height)))
  const startX = 60
  const startY = height * 0.72
  for (let i = 0; i < tableCount; i += 1) {
    const col = i % cols
    const row = Math.floor(i / cols)
    const table = createVenueObject(def('round_table'), startX + col * 125, startY + row * 125)
    table.capacity = tableCapacity
    table.label = `T${i + 1}`
    objects.push(table)
  }
  return objects
}
