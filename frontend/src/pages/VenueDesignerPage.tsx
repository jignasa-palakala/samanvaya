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
import type { LayoutGenerationSummary, VenueLayout, VenueObject } from '../types/venue'
import { validateLayout, type LayoutWarning } from '../utils/layoutValidation'
import { canvasToWorld, venuePixels } from '../utils/worldCoordinates'

export function VenueDesignerPage() {
  const { eventId } = useParams<{ eventId: string }>()
  const navigate = useNavigate()
  const canvasRef = useRef<FloorPlanCanvasHandle>(null)
  const canvasScrollRef = useRef<HTMLDivElement>(null)
  const dragItemRef = useRef<FurnitureDefinition | null>(null)
  const [event, setEvent] = useState<WeddingEvent | null>(null)
  const [objects, setObjects] = useState<VenueObject[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(0.9)
  const [snap, setSnap] = useState(true)
  const [panMode, setPanMode] = useState(false)
  const [placementNotice, setPlacementNotice] = useState('')
  const [pendingGenerated, setPendingGenerated] = useState<VenueObject[] | null>(null)
  const [pendingGeneration, setPendingGeneration] = useState<LayoutGenerationSummary | null>(null)
  const [pendingAccessibilityRequirements, setPendingAccessibilityRequirements] = useState('')
  const [layoutAccessibilityRequirements, setLayoutAccessibilityRequirements] = useState('')
  const [setupOpen, setSetupOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [validationOpen, setValidationOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved' | 'error'>('unsaved')
  const [saveError, setSaveError] = useState('')
  const [legacyCoordinatesNeedReview, setLegacyCoordinatesNeedReview] = useState(false)
  const [history, setHistory] = useState<VenueObject[][]>([])
  const [future, setFuture] = useState<VenueObject[][]>([])
  const [aiText, setAiText] = useState('')
  const [aiGuests, setAiGuests] = useState(300)
  const [aiTableCapacity, setAiTableCapacity] = useState(10)
  const [aiMode, setAiMode] = useState<'Round' | 'Long' | 'Mixed'>('Round')
  const [aiStagePosition, setAiStagePosition] = useState<'North' | 'South' | 'East' | 'West'>('North')
  const [aiMandap, setAiMandap] = useState(false)
  const [aiDanceFloor, setAiDanceFloor] = useState(true)
  const [aiBuffet, setAiBuffet] = useState(true)
  const [generating, setGenerating] = useState(false)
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
        setAiTableCapacity(Math.min(12, freshEvent.preferred_table_capacity))
        setLayoutAccessibilityRequirements(freshEvent.accessibility_requirements || '')
        setSetup({
          name: freshEvent.venue_name,
          venueType: freshEvent.venue_setting,
          shape: 'Rectangle',
          length: freshEvent.venue_length,
          width: freshEvent.venue_width,
          unit: freshEvent.venue_unit,
          capacity: freshEvent.venue_capacity,
          entrance: 'South',
          exit: 'North',
        })
        if (saved) {
          setLegacyCoordinatesNeedReview(saved.metadata.legacyCoordinateReview === true)
          setLayoutAccessibilityRequirements(
            saved.metadata.accessibilityRequirements ?? freshEvent.accessibility_requirements ?? '',
          )
          const objectUnit = saved.venue.unit ?? 'feet'
          setObjects(saved.objects.map((item) => {
            const sourceUnit = item.unit ?? objectUnit
            const factor = sourceUnit === objectUnit ? 1 : objectUnit === 'feet' ? 3.28084 : 0.3048
            return {
              ...item,
              x: item.x * factor,
              y: item.y * factor,
              width: item.width * factor,
              height: item.height * factor,
              unit: objectUnit,
            }
          }))
          setSetup((previous) => ({
            ...previous,
            name: saved.venue.name || previous.name,
            length: saved.venue.length,
            width: saved.venue.width,
            unit: saved.venue.unit,
            venueType: saved.venue.venueType,
          }))
          setSaveStatus('saved')
        } else {
          setLegacyCoordinatesNeedReview(false)
          setSaveStatus('unsaved')
        }
      })
      .catch((error) => setSaveError(getApiError(error, 'Could not load the venue designer.')))
  }, [eventId])

  const [venueWidth, venueHeight] = venuePixels(setup.length, setup.width, setup.unit)
  const selected = objects.find((item) => item.id === selectedId) ?? null

  const fitCanvasToView = useCallback(() => {
    const viewport = canvasScrollRef.current
    if (!viewport || venueWidth <= 0 || venueHeight <= 0) return
    const availableWidth = Math.max(1, viewport.clientWidth - 80)
    const availableHeight = Math.max(1, viewport.clientHeight - 130)
    const fittedZoom = Math.min(1.25, availableWidth / venueWidth, availableHeight / venueHeight)
    setZoom(Math.max(0.4, Math.min(2, fittedZoom)))
    canvasRef.current?.fit()
  }, [venueHeight, venueWidth])

  useEffect(() => {
    fitCanvasToView()
  }, [fitCanvasToView])

  const commit = useCallback((next: VenueObject[]) => {
    setHistory((previous) => [...previous.slice(-49), objects])
    setFuture([])
    setObjects(next)
    setSaveStatus('unsaved')
  }, [objects])

  const undo = useCallback(() => {
    const previous = history.at(-1)
    if (!previous) return
    setFuture((current) => [objects, ...current])
    setHistory((current) => current.slice(0, -1))
    setObjects(previous)
    setSaveStatus('unsaved')
  }, [history, objects])

  const redo = useCallback(() => {
    const next = future[0]
    if (!next) return
    setHistory((current) => [...current, objects])
    setFuture((current) => current.slice(1))
    setObjects(next)
    setSaveStatus('unsaved')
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
      metadata: {
        zoom,
        snapToGrid: snap,
        layoutVersion: legacyCoordinatesNeedReview ? 1 : 2,
        coordinateSpace: legacyCoordinatesNeedReview ? 'legacy-unverified' : 'venue-units',
        canonicalUnit: 'metres',
        accessibilityRequirements: layoutAccessibilityRequirements,
        ...(legacyCoordinatesNeedReview ? { legacyCoordinateReview: true } : {}),
      },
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
    const generated = generateTemplate(templateId, setup.length, setup.width, aiGuests, aiTableCapacity, setup.unit)
    commit(generated)
    setTemplateOpen(false)
  }

  function saveVenueSetup(next: VenueSetup) {
    const factor = setup.unit === next.unit ? 1 : next.unit === 'feet' ? 3.28084 : 0.3048
    if (factor !== 1) {
      commit(objects.map((item) => ({
        ...item,
        x: item.x * factor,
        y: item.y * factor,
        width: item.width * factor,
        height: item.height * factor,
        unit: next.unit,
      })))
    } else {
      setSaveStatus('unsaved')
    }
    setSetup(next)
    setSetupOpen(false)
  }

  async function generateTemplateLayout() {
    if (!eventId) return
    setGenerating(true)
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
        mandap: aiMandap,
        dance_floor: aiDanceFloor,
        buffet: aiBuffet,
        entrance_location: setup.entrance,
        exit_location: setup.exit,
        accessibility_requirements: event?.accessibility_requirements || '',
        instructions: aiText,
      })
      const normalized = generated.objects.map((item): VenueObject => {
        const factor = item.unit === setup.unit ? 1 : setup.unit === 'feet' ? 3.28084 : 0.3048
        return {
          ...item,
          chairCount: item.chair_count,
          chairArrangement: item.chair_arrangement,
          x: item.x * factor,
          y: item.y * factor,
          width: item.width * factor,
          height: item.height * factor,
          unit: setup.unit,
        }
      })
      setPendingGenerated(normalized)
      setPendingGeneration(generated.generation)
      setPendingAccessibilityRequirements(generated.metadata.accessibilityRequirements)
      setAiOpen(false)
    } catch (error) {
      setSaveError(getApiError(error, 'Could not generate a layout. Try a template instead.'))
    } finally {
      setGenerating(false)
    }
  }

  async function runValidation() {
    if (!eventId) return
    const layout: VenueLayout = {
      event_id: eventId,
      venue: { name: setup.name, length: setup.length, width: setup.width, unit: setup.unit, venueType: setup.venueType },
      objects,
      metadata: {
        zoom,
        snapToGrid: snap,
        layoutVersion: 2,
        coordinateSpace: 'venue-units',
        canonicalUnit: 'metres',
        accessibilityRequirements: layoutAccessibilityRequirements,
      },
    }
    try {
      const result = await layoutsService.validate(eventId, layout)
      setWarnings(result.warnings)
    } catch (error) {
      setWarnings([
        {
          level: 'warning',
          title: 'Server validation unavailable',
          detail: getApiError(error, 'Could not verify the layout with the geometry validator.'),
        },
        ...validateLayout(objects, setup.length, setup.width),
      ])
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
  function printFloorPlan() {
    const dataUrl = canvasRef.current?.toDataURL()
    if (!dataUrl) return

    const printWindow = window.open('', '_blank', 'width=1100,height=800')
    if (!printWindow) return

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${event?.name || 'Venue Layout'}</title>
          <style>
            @page { size: landscape; margin: 16mm; }
            body {
              margin: 0;
              font-family: "DM Sans", "Segoe UI", sans-serif;
              color: #39352f;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
            }
            .header {
              width: 100%;
              display: flex;
              justify-content: space-between;
              align-items: baseline;
              border-bottom: 1px solid #e5ddd0;
              padding-bottom: 8px;
              margin-bottom: 16px;
            }
            .header h1 { margin: 0; font-size: 20px; font-weight: 600; }
            .header span { font-size: 12px; color: #756d63; }
            img {
              max-width: 100%;
              max-height: 80vh;
              object-fit: contain;
              border: 1px solid #e5ddd0;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${event?.name || 'Venue Layout'}</h1>
            <span>${setup.name || 'Venue'} · ${setup.length} × ${setup.width} ${setup.unit} · ${setup.venueType}</span>
          </div>
          <img src="${dataUrl}" alt="Venue floor plan" />
          <script>
            const img = document.querySelector('img');
            img.onload = () => { window.print(); window.close(); };
          </script>
        </body>
      </html>
    `)
    printWindow.document.close()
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
            <button type="button" onClick={() => { setZoom((value) => Math.max(0.4, value - 0.1)); setSaveStatus('unsaved') }}><Minus size={14} /></button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => { setZoom((value) => Math.min(2, value + 0.1)); setSaveStatus('unsaved') }}><Plus size={14} /></button>
          </div>
          <button type="button" className="venue-save" onClick={saveLayout} disabled={saveStatus === 'saving'}>
            {saveStatus === 'saved' ? <Check size={15} /> : <Save size={15} />}
            {saveStatus === 'saving' ? 'Saving…' : saveStatus === 'saved' ? 'Saved' : 'Save layout'}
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
          {legacyCoordinatesNeedReview && (
            <div className="venue-warning warning" role="alert">
              <strong>Legacy coordinates need review</strong>
              <p>Original positions were preserved because their units could not be verified. Review or correct the layout before saving it as current.</p>
              <button type="button" onClick={() => { setLegacyCoordinatesNeedReview(false); setSaveStatus('unsaved') }}>
                I reviewed and corrected the coordinates
              </button>
            </div>
          )}
          <div className="venue-canvas-controls">
            <button type="button" onClick={() => setSetupOpen(true)}><Grid3X3 size={15} /> {setup.length} × {setup.width} {setup.unit}</button>
            <button type="button" className={snap ? 'is-active' : ''} onClick={() => { setSnap((value) => !value); setSaveStatus('unsaved') }}>Snap to grid</button>
            <button type="button" className={panMode ? 'is-active' : ''} onClick={() => setPanMode((value) => !value)}><Hand size={14} /> Pan</button>
            <button type="button" onClick={() => { fitCanvasToView(); setSaveStatus('unsaved') }}><Maximize2 size={14} /> Fit</button>
            <button type="button" onClick={() => setTemplateOpen(true)}>Templates</button>
            <button type="button" onClick={runValidation}>Validation</button>
          </div>
          <div
            className="venue-canvas-scroll"
            ref={canvasScrollRef}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              if (dragItemRef.current) addObject(dragItemRef.current)
            }}
          >
            <div className="venue-canvas-ruler">
                Scale {setup.unit === 'metres' ? '1 px = 0.125 m' : '1 px = 0.410 ft'} · {setup.length} × {setup.width} {setup.unit} · {setup.venueType}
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

      {setupOpen && <VenueSetupDialog initial={setup} onClose={() => setSetupOpen(false)} onSave={saveVenueSetup} />}

      {aiOpen && (
        <div className="venue-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setAiOpen(false)}>
          <section className="venue-modal venue-ai-modal" role="dialog" aria-modal="true">
            <button type="button" className="venue-modal-close" onClick={() => setAiOpen(false)}><X size={18} /></button>
            <span className="venue-panel-kicker">Smart design + geometry</span>
            <h2>Generate a venue plan</h2>
            <p className="venue-ai-note">No paid API or key is needed. Local interpretation reads supported preferences from your description, then creates an editable plan and checks the geometry. You can also set up OpenAI separately if you want to.</p>
            <label className="venue-ai-text">Natural-language requirements<textarea value={aiText} onChange={(event) => setAiText(event.target.value)} placeholder="Elegant Indian wedding reception for 300 guests, stage at the north, dance floor in the centre…" /></label>
            <div className="venue-modal-grid">
              <label>Expected guests<input type="number" min={1} value={aiGuests} onChange={(event) => setAiGuests(Number(event.target.value))} /></label>
              <label>Seating arrangement<select value={aiMode} onChange={(event) => setAiMode(event.target.value as typeof aiMode)}><option>Round</option><option>Long</option><option>Mixed</option></select></label>
              <label>Preferred table capacity<input type="number" min={1} max={12} value={aiTableCapacity} onChange={(event) => setAiTableCapacity(Number(event.target.value))} /></label>
              <label>Venue setting<select value={setup.venueType} onChange={(event) => setSetup({ ...setup, venueType: event.target.value as VenueSetup['venueType'] })}><option>Indoor</option><option>Outdoor</option><option>Mixed</option></select></label>
              <label>Stage position<select value={aiStagePosition} onChange={(event) => setAiStagePosition(event.target.value as typeof aiStagePosition)}><option>North</option><option>South</option><option>East</option><option>West</option></select></label>
              <label>Mandap<select value={aiMandap ? 'Yes' : 'No'} onChange={(event) => setAiMandap(event.target.value === 'Yes')}><option>No</option><option>Yes</option></select></label>
              <label>Dance floor<select value={aiDanceFloor ? 'Yes' : 'No'} onChange={(event) => setAiDanceFloor(event.target.value === 'Yes')}><option>Yes</option><option>No</option></select></label>
              <label>Buffet zone<select value={aiBuffet ? 'Yes' : 'No'} onChange={(event) => setAiBuffet(event.target.value === 'Yes')}><option>Yes</option><option>No</option></select></label>
            </div>
            <button type="button" className="venue-primary" onClick={generateTemplateLayout} disabled={generating}>
              <Sparkles size={15} /> {generating ? 'Interpreting requirements…' : 'Generate editable floor plan'}
            </button>
          </section>
        </div>
      )}

      {pendingGenerated && pendingGeneration && (
        <div className="venue-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            setPendingGenerated(null)
            setPendingGeneration(null)
            setPendingAccessibilityRequirements('')
          }
        }}>
          <section className="venue-modal" role="dialog" aria-modal="true" aria-label="Generated layout review">
            <button type="button" className="venue-modal-close" onClick={() => {
              setPendingGenerated(null)
              setPendingGeneration(null)
              setPendingAccessibilityRequirements('')
            }}><X size={18} /></button>
            <span className="venue-panel-kicker">
              {pendingGeneration.method === 'llm+geometry'
                ? 'OpenAI interpretation + geometry'
                : pendingGeneration.method === 'local+geometry'
                  ? 'Local interpretation + geometry'
                  : 'Form selections + geometry'}
            </span>
            <h2>Apply this layout?</h2>
            {pendingGeneration.estimated_capacity < pendingGeneration.guest_count && (
              <div className="venue-warning error" role="alert">
                <strong>Not enough seating</strong>
                <p>
                  This layout seats {pendingGeneration.estimated_capacity} of {pendingGeneration.guest_count} guests.
                  Increase the venue size, reduce the guest count, or adjust the venue zones before applying.
                </p>
              </div>
            )}
            <p className="venue-ai-note">
              {pendingGeneration.feasible ? 'Geometry checks found a feasible layout.' : 'Geometry checks found issues; review the warnings before applying.'}
              {' '}Estimated capacity: {pendingGeneration.estimated_capacity} of {pendingGeneration.guest_count} guests.
              {' '}{pendingGeneration.placed_tables} of {pendingGeneration.required_tables} required tables placed.
              {' '}This layout has {pendingGenerated.length} editable objects and is not saved until you save it.
            </p>
            {pendingGeneration.style_summary && <p>{pendingGeneration.style_summary}</p>}
            {pendingGeneration.arrangement_notes && <p>{pendingGeneration.arrangement_notes}</p>}
            {pendingGeneration.warnings.filter((warning) => !warning.startsWith('Insufficient capacity:')).length > 0 && (
              <div className="venue-warning-list">
                {pendingGeneration.warnings.filter((warning) => !warning.startsWith('Insufficient capacity:')).map((warning, index) => (
                  <div className="venue-warning warning" key={`${index}-${warning}`}><p>{warning}</p></div>
                ))}
              </div>
            )}
            <div className="venue-export-actions">
              <button type="button" onClick={() => {
                setPendingGenerated(null)
                setPendingGeneration(null)
                setPendingAccessibilityRequirements('')
              }}>Keep current layout</button>
              <button type="button" className="venue-primary" onClick={() => {
                commit(pendingGenerated)
                setSelectedId(pendingGenerated[0]?.id ?? null)
                setLayoutAccessibilityRequirements(pendingAccessibilityRequirements)
                setPendingGenerated(null)
                setPendingGeneration(null)
                setPendingAccessibilityRequirements('')
                setPlacementNotice('Generated layout applied')
                window.setTimeout(() => setPlacementNotice(''), 1800)
              }}>{pendingGeneration.feasible ? 'Apply generated layout' : 'Apply layout anyway'}</button>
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
    <style>{`
      .venue-export-actions button {
        cursor: pointer;
        transition: background 150ms ease, border-color 150ms ease, transform 120ms ease;
      }
      .venue-export-actions button:hover {
        background: #f5eee2;
        border-color: #b49965;
      }
      .venue-export-actions button:active {
        transform: translateY(1px);
      }
    `}</style>
    <section className="venue-modal venue-export-modal" role="dialog" aria-modal="true">
      <button type="button" className="venue-modal-close" onClick={() => setExportOpen(false)}><X size={18} /></button>
      <span className="venue-panel-kicker">Layout output</span><h2>Preview & export</h2>
      <div className="venue-export-summary">
        <strong>{event.name}</strong><span>{setup.name}</span><span>{setup.length} × {setup.width} {setup.unit}</span>
      </div>
      <div className="venue-export-actions">
        <button type="button" onClick={downloadPNG}><Download size={16} /> Export PNG</button>
        <button type="button" onClick={printFloorPlan}><Download size={16} /> Print / Export PDF</button>
      </div>
    </section>
  </div>
)}

      {saveError && <div className="venue-save-toast" role="alert">{saveError}<button type="button" onClick={() => setSaveError('')}><X size={14} /></button></div>}
      {placementNotice && <div className="venue-placement-toast" role="status"><Check size={14} /> {placementNotice}</div>}
    </main>
  )
}
