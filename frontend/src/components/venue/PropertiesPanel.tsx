import { Copy, Lock, Trash2, Unlock } from 'lucide-react'
import type { VenueObject } from '../../types/venue'

interface Props {
  object: VenueObject | null
  unit: string
  onChange: (object: VenueObject) => void
  onDuplicate: () => void
  onDelete: () => void
}

export function PropertiesPanel({ object, unit, onChange, onDuplicate, onDelete }: Props) {
  if (!object) {
    return (
      <aside className="venue-properties venue-properties-empty">
        <span className="venue-panel-kicker">Properties</span>
        <div>
          <strong>Select an object</strong>
          <p>Choose furniture or a venue element to edit its position and finish.</p>
        </div>
      </aside>
    )
  }

  const numberChange = (field: 'x' | 'y' | 'width' | 'height' | 'rotation', value: string) => {
    onChange({ ...object, [field]: Number(value) })
  }
  const isSeatingTable = object.type.startsWith('round_table')
    || object.type.startsWith('rect_table')
    || object.type === 'banquet_table'

  return (
    <aside className="venue-properties">
      <div className="venue-properties-heading">
        <div>
          <span className="venue-panel-kicker">Selected object</span>
          <strong>{object.name}</strong>
          <small>{object.category}</small>
        </div>
        <button type="button" className="venue-icon-button" onClick={() => onChange({ ...object, locked: !object.locked })} title={object.locked ? 'Unlock object' : 'Lock object'}>
          {object.locked ? <Lock size={16} /> : <Unlock size={16} />}
        </button>
      </div>
      <div className="venue-property-grid">
        <label>X <span>{unit}</span><input type="number" value={Math.round(object.x)} onChange={(event) => numberChange('x', event.target.value)} /></label>
        <label>Y <span>{unit}</span><input type="number" value={Math.round(object.y)} onChange={(event) => numberChange('y', event.target.value)} /></label>
        <label>Width <span>{unit}</span><input type="number" value={Math.round(object.width)} onChange={(event) => numberChange('width', event.target.value)} /></label>
        <label>Height <span>{unit}</span><input type="number" value={Math.round(object.height)} onChange={(event) => numberChange('height', event.target.value)} /></label>
        <label className="venue-property-wide">Rotation <span>degrees</span><input type="number" value={Math.round(object.rotation)} onChange={(event) => numberChange('rotation', event.target.value)} /></label>
      </div>
      <label className="venue-property-name">Object name<input value={object.name} onChange={(event) => onChange({ ...object, name: event.target.value })} /></label>
      <div className="venue-color-row">
        <label>Fill<input type="color" value={object.fill} onChange={(event) => onChange({ ...object, fill: event.target.value })} /></label>
        <label>Accent<input type="color" value={object.accent} onChange={(event) => onChange({ ...object, accent: event.target.value })} /></label>
      </div>
      {isSeatingTable && (
        <div className="venue-table-settings">
          <strong>Table seating</strong>
          <label>Capacity<input type="number" min={1} max={16} value={object.capacity ?? 0} onChange={(event) => onChange({ ...object, capacity: Number(event.target.value) })} /></label>
          <label>Chair count<input type="number" min={0} max={16} value={object.chairCount ?? 0} onChange={(event) => onChange({ ...object, chairCount: Number(event.target.value) })} /></label>
          <label>Chair arrangement<select value={object.chairArrangement ?? 'none'} onChange={(event) => onChange({ ...object, chairArrangement: event.target.value as VenueObject['chairArrangement'] })}>
            <option value="around">Around table</option><option value="paired">Paired sides</option><option value="none">No chairs</option>
          </select></label>
        </div>
      )}
      <div className="venue-properties-actions">
        <button type="button" onClick={onDuplicate}><Copy size={15} /> Duplicate</button>
        <button type="button" className="danger" onClick={onDelete}><Trash2 size={15} /> Delete</button>
      </div>
    </aside>
  )
}
