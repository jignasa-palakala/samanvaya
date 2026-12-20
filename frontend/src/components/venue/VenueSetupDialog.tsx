import { useState } from 'react'
import { X } from 'lucide-react'

export interface VenueSetup {
  name: string
  venueType: 'Indoor' | 'Outdoor' | 'Mixed'
  shape: 'Rectangle' | 'Square' | 'Custom'
  length: number
  width: number
  unit: 'feet' | 'metres'
  capacity: number
  entrance: 'North' | 'South' | 'East' | 'West'
  exit: 'North' | 'South' | 'East' | 'West'
}

interface Props {
  initial: VenueSetup
  onClose: () => void
  onSave: (setup: VenueSetup) => void
}

function estimateVenueCapacity(length: number, width: number, unit: VenueSetup['unit']): number {
  const squareMetres = length * width * (unit === 'feet' ? 0.09290304 : 1)
  return Math.max(1, Math.min(50000, Math.floor(squareMetres / 2)))
}

export function VenueSetupDialog({ initial, onClose, onSave }: Props) {
  const [setup, setSetup] = useState(() => ({
    ...initial,
    capacity: estimateVenueCapacity(initial.length, initial.width, initial.unit),
  }))
  const changeDimension = (dimension: 'length' | 'width', value: number) => {
    setSetup((current) => {
      const next = { ...current, [dimension]: value }
      return {
        ...next,
        capacity: estimateVenueCapacity(next.length, next.width, next.unit),
      }
    })
  }
  const changeUnit = (unit: VenueSetup['unit']) => {
    if (unit === setup.unit) return
    const factor = unit === 'feet' ? 1 / 0.3048 : 0.3048
    setSetup((current) => {
      const next = { ...current, unit, length: current.length * factor, width: current.width * factor }
      return {
        ...next,
        capacity: estimateVenueCapacity(next.length, next.width, next.unit),
      }
    })
  }
  return (
    <div className="venue-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="venue-modal" role="dialog" aria-modal="true" aria-label="Venue configuration">
        <button type="button" className="venue-modal-close" onClick={onClose}><X size={18} /></button>
        <span className="venue-panel-kicker">Venue configuration</span>
        <h2>Set the space</h2>
        <div className="venue-modal-grid">
          <label className="wide">Venue name<input value={setup.name} onChange={(event) => setSetup({ ...setup, name: event.target.value })} /></label>
          <label>Venue type<select value={setup.venueType} onChange={(event) => setSetup({ ...setup, venueType: event.target.value as VenueSetup['venueType'] })}><option>Indoor</option><option>Outdoor</option><option>Mixed</option></select></label>
          <label>Venue shape<select value={setup.shape} onChange={(event) => setSetup({ ...setup, shape: event.target.value as VenueSetup['shape'] })}><option>Rectangle</option><option>Square</option><option>Custom</option></select></label>
          <label>Length<input type="number" min={1} value={setup.length} onChange={(event) => changeDimension('length', Number(event.target.value))} /></label>
          <label>Width<input type="number" min={1} value={setup.width} onChange={(event) => changeDimension('width', Number(event.target.value))} /></label>
          <label>Units<select value={setup.unit} onChange={(event) => changeUnit(event.target.value as VenueSetup['unit'])}><option value="feet">Feet</option><option value="metres">Metres</option></select></label>
          <label>Estimated maximum capacity<input type="number" min={1} value={setup.capacity} onChange={(event) => setSetup({ ...setup, capacity: Number(event.target.value) })} /><small>Auto-estimated at roughly 1 guest per 2 m²; you can adjust it.</small></label>
          <label>Entrance location<select value={setup.entrance} onChange={(event) => setSetup({ ...setup, entrance: event.target.value as VenueSetup['entrance'] })}><option>North</option><option>South</option><option>East</option><option>West</option></select></label>
          <label>Exit location<select value={setup.exit} onChange={(event) => setSetup({ ...setup, exit: event.target.value as VenueSetup['exit'] })}><option>North</option><option>South</option><option>East</option><option>West</option></select></label>
        </div>
        <button type="button" className="venue-primary" onClick={() => onSave(setup)}>Apply venue configuration</button>
      </section>
    </div>
  )
}
