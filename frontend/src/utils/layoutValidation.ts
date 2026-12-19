import type { VenueObject } from '../types/venue'

export interface LayoutWarning {
  level: 'warning' | 'error'
  title: string
  detail: string
}

export function validateLayout(objects: VenueObject[], venueWidth: number, venueHeight: number): LayoutWarning[] {
  const warnings: LayoutWarning[] = []
  const outside = objects.filter((item) =>
    item.x < 0 || item.y < 0 || item.x + item.width > venueWidth || item.y + item.height > venueHeight,
  )
  if (outside.length) {
    warnings.push({
      level: 'error',
      title: 'Objects outside the venue',
      detail: `${outside.length} item${outside.length === 1 ? '' : 's'} extend beyond the venue boundary.`,
    })
  }

  for (let index = 0; index < objects.length; index += 1) {
    for (let next = index + 1; next < objects.length; next += 1) {
      const a = objects[index]
      const b = objects[next]
      if (a.type === 'walkway' || b.type === 'walkway') continue
      const overlap = a.x < b.x + b.width && a.x + a.width > b.x &&
        a.y < b.y + b.height && a.y + a.height > b.y
      if (overlap) {
        warnings.push({
          level: 'warning',
          title: 'Furniture overlap',
          detail: `${a.name} overlaps ${b.name}. Leave clearance to keep circulation comfortable.`,
        })
      }
    }
  }

  if (!objects.some((item) => item.type === 'entrance')) {
    warnings.push({ level: 'warning', title: 'Entrance not placed', detail: 'Add the main entrance to confirm guest arrival circulation.' })
  }
  if (!objects.some((item) => item.type === 'walkway')) {
    warnings.push({ level: 'warning', title: 'Walkway not defined', detail: 'Add a walkway of at least 4 feet for accessible circulation.' })
  }
  if (!objects.some((item) => item.type === 'exit')) {
    warnings.push({ level: 'warning', title: 'Exit not placed', detail: 'Add an exit to complete the venue circulation plan.' })
  }
  if (warnings.length === 0) {
    warnings.push({ level: 'warning', title: 'Layout looks clear', detail: 'No major boundary, entrance, exit, or overlap issues were detected.' })
  }
  return warnings
}
