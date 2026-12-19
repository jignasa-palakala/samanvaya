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
  entrance: string
  exit: string
}

interface Props {
  initial: VenueSetup
  onClose: () => void
  onSave: (setup: VenueSetup) => void
}

export function VenueSetupDialog({ initial, onClose, onSave }: Props) {
  const [setup, setSetup] = useState(initial)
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
          <label>Length<input type="number" min={1} value={setup.length} onChange={(event) => setSetup({ ...setup, length: Number(event.target.value) })} /></label>
          <label>Width<input type="number" min={1} value={setup.width} onChange={(event) => setSetup({ ...setup, width: Number(event.target.value) })} /></label>
          <label>Units<select value={setup.unit} onChange={(event) => setSetup({ ...setup, unit: event.target.value as VenueSetup['unit'] })}><option value="feet">Feet</option><option value="metres">Metres</option></select></label>
          <label>Maximum capacity<input type="number" min={1} value={setup.capacity} onChange={(event) => setSetup({ ...setup, capacity: Number(event.target.value) })} /></label>
          <label>Entrance location<input value={setup.entrance} onChange={(event) => setSetup({ ...setup, entrance: event.target.value })} /></label>
          <label>Exit location<input value={setup.exit} onChange={(event) => setSetup({ ...setup, exit: event.target.value })} /></label>
        </div>
        <button type="button" className="venue-primary" onClick={() => onSave(setup)}>Apply venue configuration</button>
      </section>
    </div>
  )
}
