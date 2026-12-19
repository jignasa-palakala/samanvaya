import {
  ArrowLeft, Check, Download, Eye, Grid3X3, Hand, Maximize2, Minus, Plus, Redo2,
  Save, Sparkles, Undo2, X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Brand } from '../components/auth/Brand'
import { FloorPlanCanvas, type FloorPlanCanvasHandle } from '../components/venue/FloorPlanCanvas'
import { FurnitureLibrary } from '../components/venue/FurnitureLibrary'
import { PropertiesPanel } from '../components/venue/PropertiesPanel'
import { VenueSetupDialog, type VenueSetup } from '../components/venue/VenueSetupDialog'
import { createVenueObject, getPhysicalDimensions, type FurnitureDefinition } from '../data/furniture'
import { generateTemplate, LAYOUT_TEMPLATES } from '../data/layoutTemplates'
import { eventsService } from '../services/events'
import { layoutsService } from '../services/layouts'
import { getApiError } from '../services/api'
import type { WeddingEvent } from '../types/events'
import type { VenueLayout, VenueObject } from '../types/venue'
import { validateLayout, type LayoutWarning } from '../utils/layoutValidation'
import { canvasToWorld, venuePixels } from '../utils/worldCoordinates'

export function VenueDesignerPage() {
  const { eventId } = useParams<{ eventId: string }>()
  const navigate = useNavigate()
  const canvasRef = useRef<FloorPlanCanvasHandle>(null)
  const dragItemRef = useRef<FurnitureDefinition | null>(null)
  const [event, setEvent] = useState<WeddingEvent | null>(null)
  const [objects, setObjects] = useState<VenueObject[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(0.9)
  const [snap, setSnap] = useState(true)
  const [panMode, setPanMode] = useState(false)
  const [placementNotice, setPlacementNotice] = useState('')
  const [pendingGenerated, setPendingGenerated] = useState<VenueObject[] | null>(null)
  const [setupOpen, setSetupOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [validationOpen, setValidationOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved')
  const [saveError, setSaveError] = useState('')
  const [history, setHistory] = useState<VenueObject[][]>([])
  const [future, setFuture] = useState<VenueObject[][]>([])
  const [aiText, setAiText] = useState('')
  const [aiGuests, setAiGuests] = useState(300)
  const [aiTableCapacity, setAiTableCapacity] = useState(10)
  const [aiMode, setAiMode] = useState<'Round' | 'Long' | 'Mixed'>('Round')
  const [aiStagePosition, setAiStagePosition] = useState<'North' | 'South' | 'East' | 'West'>('North')
  const [aiDanceFloor, setAiDanceFloor] = useState(true)
  const [aiBuffet, setAiBuffet] = useState(true)
  const [warnings, setWarnings] = useState<LayoutWarning[]>([])
  const [setup, setSetup] = useState<VenueSetup>({
    name: '', venueType: 'Indoor', shape: 'Rectangle', length: 120, width: 90,
    unit: 'feet', capacity: 300, entrance: 'South', exit: 'North',
  })

  useEffect(() => {
    if (!eventId) return
    void Promise.all([eventsService.get(eventId), layoutsService.get(eventId)])
      .then(([freshEvent, saved]) => {
        setEvent(freshEvent)
        setAiGuests(freshEvent.expected_guest_count)
        setAiTableCapacity(freshEvent.preferred_table_capacity)
        setSetup({
          name: freshEvent.venue_name,
          venueType: freshEvent.venue_setting === 'Indoor' ? 'Indoor' : 'Outdoor',
          shape: 'Rectangle',
          length: freshEvent.venue_length,
          width: freshEvent.venue_width,
          unit: freshEvent.venue_unit,
          capacity: freshEvent.venue_capacity,
          entrance: 'South',
          exit: 'North',
        })
        if (saved) {
          setObjects(saved.objects.map((item) => ({
            ...item,
            unit: item.unit ?? saved.venue.unit ?? 'feet',
          })))
          setSetup((previous) => ({ ...previous, name: saved.venue.name || previous.name }))
        }
      })
      .catch((error) => setSaveError(getApiError(error, 'Could not load the venue designer.')))
  }, [eventId])

  const [venueWidth, venueHeight] = venuePixels(setup.length, setup.width, setup.unit)
  const selected = objects.find((item) => item.id === selectedId) ?? null

  const commit = useCallback((next: VenueObject[]) => {
    setHistory((previous) => [...previous.slice(-49), objects])
    setFuture([])
    setObjects(next)
  }, [objects])

  const undo = useCallback(() => {
    const previous = history.at(-1)
    if (!previous) return
    setFuture((current) => [objects, ...current])
    setHistory((current) => current.slice(0, -1))
    setObjects(previous)
  }, [history, objects])

  const redo = useCallback(() => {
    const next = future[0]
    if (!next) return
    setHistory((current) => [...current, objects])
    setFuture((current) => current.slice(1))
    setObjects(next)
  }, [future, objects])

  useEffect(() => {
    const onKey = (keyboardEvent: KeyboardEvent) => {
      if ((keyboardEvent.ctrlKey || keyboardEvent.metaKey) && keyboardEvent.key.toLowerCase() === 'z') {
        keyboardEvent.preventDefault()
        if (keyboardEvent.shiftKey) redo()
        else undo()
      }
      if ((keyboardEvent.ctrlKey || keyboardEvent.metaKey) && keyboardEvent.key.toLowerCase() === 'y') {
        keyboardEvent.preventDefault()
        redo()
      }
      if ((keyboardEvent.ctrlKey || keyboardEvent.metaKey) && keyboardEvent.key.toLowerCase() === 's') {
        keyboardEvent.preventDefault()
        void saveLayout()
      }
      if ((keyboardEvent.key === 'Delete' || keyboardEvent.key === 'Backspace') && selectedId) {
        commit(objects.filter((item) => item.id !== selectedId))
        setSelectedId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function saveLayout() {
    if (!eventId) return
    setSaveStatus('saving')
    setSaveError('')
    const layout: VenueLayout = {
      event_id: eventId,
      venue: { name: setup.name, length: setup.length, width: setup.width, unit: setup.unit, venueType: setup.venueType },
      objects,
      metadata: { zoom, snapToGrid: snap },
    }
    try {
      await layoutsService.save(eventId, layout)
      setSaveStatus('saved')
    } catch (error) {
      setSaveStatus('error')
      setSaveError(getApiError(error, 'Could not save this layout.'))
    }
  }

  function addObject(item: FurnitureDefinition, x = venueWidth / 2, y = venueHeight / 2) {
    const centerWorldX = canvasToWorld(x, setup.unit)
    const centerWorldY = canvasToWorld(y, setup.unit)
    const [physicalWidth, physicalHeight] = getPhysicalDimensions(item)
    const unitWidth = setup.unit === 'feet' ? physicalWidth * 3.28084 : physicalWidth
    const unitHeight = setup.unit === 'feet' ? physicalHeight * 3.28084 : physicalHeight
    const newObject = createVenueObject(
      item,
      Math.max(0, centerWorldX - unitWidth / 2),
      Math.max(0, centerWorldY - unitHeight / 2),
    )
    if (setup.unit === 'feet') {
      newObject.unit = 'feet'
      newObject.width = unitWidth
      newObject.height = unitHeight
    }
    commit([...objects, newObject])
    setSelectedId(newObject.id)
    setPlacementNotice(`${item.name} added and selected`)
    window.setTimeout(() => setPlacementNotice(''), 1800)
  }

  function changeObject(nextObject: VenueObject) {
    commit(objects.map((item) => item.id === nextObject.id ? nextObject : item))
  }

  function duplicateSelected() {
    if (!selected) return
    const copy = { ...selected, id: `${selected.type}-${crypto.randomUUID()}`, x: selected.x + 24, y: selected.y + 24 }
    commit([...objects, copy])
    setSelectedId(copy.id)
  }

  function deleteSelected() {
    if (!selected) return
    commit(objects.filter((item) => item.id !== selected.id))
    setSelectedId(null)
  }

  function applyTemplate(templateId: string) {
    const generated = generateTemplate(templateId, venueWidth, venueHeight, aiGuests, aiTableCapacity)
    commit(generated)
    setTemplateOpen(false)
  }

  async function generateTemplateLayout() {
    if (!eventId) return
    setSaveStatus('saving')
    setSaveError('')
    try {
      const generated = await layoutsService.generate(eventId, {
        venue_name: setup.name,
        length: setup.length,
        width: setup.width,
        unit: setup.unit,
        venue_type: setup.venueType,
        guest_count: aiGuests,
        seating_style: aiMode,
        table_capacity: aiTableCapacity,
        stage_position: aiStagePosition,
        dance_floor: aiDanceFloor,
        buffet: aiBuffet,
        entrance_location: setup.entrance,
        exit_location: setup.exit,
        accessibility_requirements: event?.accessibility_requirements || '',
        instructions: aiText,
      })
      const normalized = generated.objects.map((item) => ({
        ...item,
        category: item.category as VenueObject['category'],
        chairCount: (item as unknown as { chair_count?: number }).chair_count,
        chairArrangement: (item as unknown as { chair_arrangement?: 'around' | 'paired' | 'none' }).chair_arrangement,
        unit: setup.unit,
        ...(setup.unit === 'feet' && item.unit === 'metres'
          ? {
              x: item.x * 3.28084,
              y: item.y * 3.28084,
              width: item.width * 3.28084,
              height: item.height * 3.28084,
            }
          : {}),
      })) as VenueObject[]
      setPendingGenerated(normalized)
      setSaveStatus('saved')
      setAiOpen(false)
    } catch (error) {
      setSaveStatus('error')
      setSaveError(getApiError(error, 'Could not generate a layout. Try a template instead.'))
    }
  }

  async function runValidation() {
    if (!eventId) return
    const layout: VenueLayout = {
      event_id: eventId,
      venue: { name: setup.name, length: setup.length, width: setup.width, unit: setup.unit, venueType: setup.venueType },
      objects,
      metadata: { zoom, snapToGrid: snap },
    }
    try {
      const result = await layoutsService.validate(eventId, layout)
      setWarnings(result.warnings)
    } catch {
      setWarnings(validateLayout(objects, setup.length, setup.width))
    }
    setValidationOpen(true)
  }

  function downloadPNG() {
    const dataUrl = canvasRef.current?.toDataURL()
    if (!dataUrl) return
    const link = document.createElement('a')
    link.href = dataUrl
    const fileName = (setup.name || 'venue-layout').toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'venue-layout'
    link.download = `${fileName}.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  if (!event) {
    return <main className="venue-loading"><span className="callback-spinner" /><p>Preparing the venue studio…</p>{saveError && <p role="alert">{saveError}</p>}</main>
  }

  return (
    <main className="venue-designer">
      <header className="venue-toolbar">
        <div className="venue-toolbar-event">
          <button type="button" className="venue-back" onClick={() => navigate(`/events/${eventId}`)}><ArrowLeft size={16} /> Back to Event</button>
          <div><small>{event.name}</small><strong>Venue Designer</strong></div>
        </div>
        <Brand />
        <div className="venue-toolbar-actions">
          <button type="button" className="venue-icon-button" onClick={undo} disabled={!history.length} title="Undo"><Undo2 size={16} /></button>
          <button type="button" className="venue-icon-button" onClick={redo} disabled={!future.length} title="Redo"><Redo2 size={16} /></button>
          <div className="venue-zoom">
            <button type="button" onClick={() => setZoom((value) => Math.max(0.4, value - 0.1))}><Minus size={14} /></button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((value) => Math.min(2, value + 0.1))}><Plus size={14} /></button>
          </div>
          <button type="button" className="venue-save" onClick={saveLayout} disabled={saveStatus === 'saving'}>
            {saveStatus === 'saved' ? <Check size={15} /> : <Save size={15} />} {saveStatus === 'saving' ? 'Saving…' : 'Save layout'}
          </button>
          <button type="button" className="venue-preview" onClick={() => setExportOpen(true)}><Eye size={15} /> Preview / Export</button>
        </div>
      </header>

      <div className="venue-workspace">
        <FurnitureLibrary
          onDragStart={(dragEvent, item) => {
            dragItemRef.current = item
            dragEvent.dataTransfer.effectAllowed = 'copy'
          }}
          onClickAdd={(item) => addObject(item)}
        />

        <section className="venue-canvas-column">
          <div className="venue-canvas-controls">
            <button type="button" onClick={() => setSetupOpen(true)}><Grid3X3 size={15} /> {setup.length} × {setup.width} {setup.unit}</button>
            <button type="button" className={snap ? 'is-active' : ''} onClick={() => setSnap((value) => !value)}>Snap to grid</button>
            <button type="button" className={panMode ? 'is-active' : ''} onClick={() => setPanMode((value) => !value)}><Hand size={14} /> Pan</button>
            <button type="button" onClick={() => { setZoom(0.9); canvasRef.current?.fit() }}><Maximize2 size={14} /> Fit</button>
            <button type="button" onClick={() => setTemplateOpen(true)}>Templates</button>
            <button type="button" onClick={runValidation}>Validation</button>
          </div>
          <div
            className="venue-canvas-scroll"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              if (dragItemRef.current) addObject(dragItemRef.current)
            }}
          >
            <div className="venue-canvas-ruler">
              Scale {setup.unit === 'metres' ? '1 px = 0.125 m' : '1 px = 0.4 ft'} · {setup.length} × {setup.width} {setup.unit} · {setup.venueType}
            </div>
            <FloorPlanCanvas
              ref={canvasRef}
              objects={objects}
              selectedId={selectedId}
              venueWidth={venueWidth}
              venueHeight={venueHeight}
              zoom={zoom}
              snapToGrid={snap}
              panMode={panMode}
              unit={setup.unit}
              onSelect={setSelectedId}
              onChange={changeObject}
              onDrop={(x, y) => dragItemRef.current && addObject(dragItemRef.current, x, y)}
            />
          </div>
        </section>

        <PropertiesPanel
          object={selected}
          unit={setup.unit}
          onChange={changeObject}
          onDuplicate={duplicateSelected}
          onDelete={deleteSelected}
        />
      </div>

      <button type="button" className="venue-ai-button" onClick={() => setAiOpen(true)}><Sparkles size={16} /> Design with AI</button>

      {setupOpen && <VenueSetupDialog initial={setup} onClose={() => setSetupOpen(false)} onSave={(next) => { setSetup(next); setSetupOpen(false) }} />}

      {aiOpen && (
        <div className="venue-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setAiOpen(false)}>
          <section className="venue-modal venue-ai-modal" role="dialog" aria-modal="true">
            <button type="button" className="venue-modal-close" onClick={() => setAiOpen(false)}><X size={18} /></button>
            <span className="venue-panel-kicker">Template-assisted design</span>
            <h2>Design with AI</h2>
            <p className="venue-ai-note">No AI provider is configured. This tool creates an editable template-based layout, clearly labelled rather than as an AI-generated result.</p>
            <label className="venue-ai-text">Natural-language requirements<textarea value={aiText} onChange={(event) => setAiText(event.target.value)} placeholder="Elegant Indian wedding reception for 300 guests, stage at the north, dance floor in the centre…" /></label>
            <div className="venue-modal-grid">
              <label>Expected guests<input type="number" min={1} value={aiGuests} onChange={(event) => setAiGuests(Number(event.target.value))} /></label>
              <label>Seating arrangement<select value={aiMode} onChange={(event) => setAiMode(event.target.value as typeof aiMode)}><option>Round</option><option>Long</option><option>Mixed</option></select></label>
              <label>Preferred table capacity<input type="number" min={1} value={aiTableCapacity} onChange={(event) => setAiTableCapacity(Number(event.target.value))} /></label>
              <label>Venue setting<select value={setup.venueType} onChange={(event) => setSetup({ ...setup, venueType: event.target.value as VenueSetup['venueType'] })}><option>Indoor</option><option>Outdoor</option><option>Mixed</option></select></label>
              <label>Stage position<select value={aiStagePosition} onChange={(event) => setAiStagePosition(event.target.value as typeof aiStagePosition)}><option>North</option><option>South</option><option>East</option><option>West</option></select></label>
              <label>Dance floor<select value={aiDanceFloor ? 'Yes' : 'No'} onChange={(event) => setAiDanceFloor(event.target.value === 'Yes')}><option>Yes</option><option>No</option></select></label>
              <label>Buffet zone<select value={aiBuffet ? 'Yes' : 'No'} onChange={(event) => setAiBuffet(event.target.value === 'Yes')}><option>Yes</option><option>No</option></select></label>
            </div>
            <button type="button" className="venue-primary" onClick={generateTemplateLayout}><Sparkles size={15} /> Generate editable template layout</button>
          </section>
        </div>
      )}

      {pendingGenerated && (
        <div className="venue-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setPendingGenerated(null)}>
          <section className="venue-modal" role="dialog" aria-modal="true" aria-label="Generated layout review">
            <button type="button" className="venue-modal-close" onClick={() => setPendingGenerated(null)}><X size={18} /></button>
            <span className="venue-panel-kicker">Template-based layout ready</span>
            <h2>Apply this layout?</h2>
            <p className="venue-ai-note">This generated layout contains {pendingGenerated.length} editable furniture and venue objects. Your current canvas has not changed until you confirm.</p>
            <div className="venue-export-actions">
              <button type="button" onClick={() => setPendingGenerated(null)}>Keep current layout</button>
              <button type="button" className="venue-primary" onClick={() => {
                commit(pendingGenerated)
                setSelectedId(pendingGenerated[0]?.id ?? null)
                setPendingGenerated(null)
                setPlacementNotice('Generated layout applied')
                window.setTimeout(() => setPlacementNotice(''), 1800)
              }}>Apply generated layout</button>
            </div>
          </section>
        </div>
      )}

      {templateOpen && (
        <div className="venue-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setTemplateOpen(false)}>
          <section className="venue-modal venue-template-modal" role="dialog" aria-modal="true">
            <button type="button" className="venue-modal-close" onClick={() => setTemplateOpen(false)}><X size={18} /></button>
            <span className="venue-panel-kicker">Starting layouts</span><h2>Choose a template</h2>
            <div className="venue-template-grid">
              {LAYOUT_TEMPLATES.map((template) => (
                <button type="button" key={template.id} onClick={() => applyTemplate(template.id)}>
                  <span className={`template-art template-${template.id}`}><i /><i /><i /></span>
                  <strong>{template.name}</strong><small>{template.description}</small>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {validationOpen && (
        <div className="venue-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setValidationOpen(false)}>
          <section className="venue-modal venue-validation-modal" role="dialog" aria-modal="true">
            <button type="button" className="venue-modal-close" onClick={() => setValidationOpen(false)}><X size={18} /></button>
            <span className="venue-panel-kicker">Layout validation</span><h2>Venue readiness</h2>
            <div className="venue-warning-list">
              {warnings.map((warning, index) => (
                <div className={`venue-warning ${warning.level}`} key={`${warning.title}-${index}`}>
                  <strong>{warning.title}</strong><p>{warning.detail}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {exportOpen && (
        <div className="venue-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setExportOpen(false)}>
          <section className="venue-modal venue-export-modal" role="dialog" aria-modal="true">
            <button type="button" className="venue-modal-close" onClick={() => setExportOpen(false)}><X size={18} /></button>
            <span className="venue-panel-kicker">Layout output</span><h2>Preview & export</h2>
            <div className="venue-export-summary">
              <strong>{event.name}</strong><span>{setup.name}</span><span>{setup.length} × {setup.width} {setup.unit}</span>
            </div>
            <div className="venue-export-actions">
              <button type="button" onClick={downloadPNG}><Download size={16} /> Export PNG</button>
              <button type="button" onClick={() => window.print()}><Download size={16} /> Print / Export PDF</button>
            </div>
          </section>
        </div>
      )}

      {saveError && <div className="venue-save-toast" role="alert">{saveError}<button type="button" onClick={() => setSaveError('')}><X size={14} /></button></div>}
      {placementNotice && <div className="venue-placement-toast" role="status"><Check size={14} /> {placementNotice}</div>}
    </main>
  )
}
