export type MeasurementUnit = 'feet' | 'metres'

export function pixelsPerWorldUnit(unit: MeasurementUnit): number {
  return unit === 'metres' ? 8 : 8 * 0.3048
}

export function venuePixels(length: number, width: number, unit: MeasurementUnit): [number, number] {
  const scale = pixelsPerWorldUnit(unit)
  return [Math.round(length * scale), Math.round(width * scale)]
}

export function worldToCanvas(value: number, unit: MeasurementUnit): number {
  return value * pixelsPerWorldUnit(unit)
}

export function canvasToWorld(value: number, unit: MeasurementUnit): number {
  return value / pixelsPerWorldUnit(unit)
}
