import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Flower2,
  MapPin,
  UsersRound,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { getApiError } from '../../services/api'
import { eventsService } from '../../services/events'
import { InvitationCard } from './InvitationCard'
import {
  createEventDraft,
  eventDraftToRequest,
  eventTypes,
  validateEventStep,
  type EventDraft,
  type EventErrors,
  type EventField,
  type EventRequest,
  type WeddingEvent,
} from '../../types/events'

const steps = ['The celebration', 'Date & time', 'The venue', 'The gathering', 'Special details', 'Invitation']
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function localDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function Field({
  label,
  id,
  error,
  optional = false,
  children,
}: {
  label: string
  id?: string
  error?: string
  optional?: boolean
  children: ReactNode
}) {
  return (
    <div className={`event-field${error ? ' event-field-error' : ''}`}>
      <label htmlFor={id}>
        {label} {optional && <span>Optional</span>}
      </label>
      {children}
      {error && <span className="event-error" role="alert">{error}</span>}
    </div>
  )
}

interface EventWizardProps {
  event?: WeddingEvent | null
  onClose: () => void
  onSaved: () => Promise<void>
}

export function EventWizard({ event = null, onClose, onSaved }: EventWizardProps) {
  const dialogRef = useRef<HTMLElement>(null)
  const [draft, setDraft] = useState<EventDraft>(() => createEventDraft(event))
  const [step, setStep] = useState(0)
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const date = new Date(`${createEventDraft(event).event_date}T12:00:00`)
    return new Date(date.getFullYear(), date.getMonth(), 1)
  })
  const [errors, setErrors] = useState<EventErrors>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    dialogRef.current?.focus()
    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, saving])

  function update<K extends EventField>(key: K, value: EventDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
    setFormError('')
  }

  function moveToStep(nextStep: number) {
    if (nextStep <= step) {
      setStep(nextStep)
      setErrors({})
      setFormError('')
      return
    }
    for (let index = step; index < nextStep; index += 1) {
      const stepErrors = validateEventStep(index, draft)
      if (Object.keys(stepErrors).length) {
        setStep(index)
        setErrors(stepErrors)
        return
      }
    }
    setStep(nextStep)
    setErrors({})
  }

  async function saveEvent() {
    for (let index = 0; index < 5; index += 1) {
      const stepErrors = validateEventStep(index, draft)
      if (Object.keys(stepErrors).length) {
        setStep(index)
        setErrors(stepErrors)
        return
      }
    }

    setSaving(true)
    setFormError('')
    try {
      const request: EventRequest = eventDraftToRequest(draft)
      if (event) await eventsService.update(event.id, request)
      else await eventsService.create(request)
      await onSaved()
      onClose()
    } catch (error) {
      setFormError(getApiError(error, 'We could not save your celebration. Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1)
  const firstCalendarDay = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth(),
    1 - firstDay.getDay(),
  )
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(firstCalendarDay)
    day.setDate(firstCalendarDay.getDate() + index)
    return day
  })
  const today = localDateString(new Date())
  const title = event ? 'Refine your celebration' : 'Let’s begin your story'

  return (
    <div
      className="event-wizard-backdrop"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget && !saving) onClose()
      }}
    >
      {/* Scoped overrides inside EventWizard.tsx so index.css stays untouched */}
      <style>{`
        .event-wizard .wizard-eyebrow { font-size: 11px; letter-spacing: 1.8px; }
        .event-wizard .wizard-header .wizard-script { font-size: 38px; line-height: 1.1; }
        .event-wizard .wizard-header p { font-size: 13.5px; line-height: 1.45; }
        .event-wizard .wizard-progress-step > span { width: 32px; height: 32px; font-size: 12px; font-weight: 600; }
        .event-wizard .wizard-progress-step:not(:last-child)::after { top: 15px; left: calc(50% + 19px); width: calc(100% - 38px); }
        .event-wizard .wizard-progress-step small { font-size: 11px; }
        .event-wizard .wizard-step { gap: 18px; }
        .event-wizard .wizard-step-title > span { font-size: 11px; letter-spacing: 1.6px; }
        .event-wizard .wizard-step-title h3 { font-size: 36px; line-height: 1.05; }
        .event-wizard .wizard-step-title p { font-size: 13.5px; line-height: 1.5; }
        .event-wizard .event-field > label { font-size: 13px; margin-bottom: 7px; }
        .event-wizard .event-field > label span { font-size: 11.5px; }
        .event-wizard .event-field input,
        .event-wizard .event-field select,
        .event-wizard .event-field textarea,
        .event-wizard .wizard-input-icon { font-size: 14.5px; }
        .event-wizard .event-field input,
        .event-wizard .event-field select,
        .event-wizard .wizard-input-icon { min-height: 45px; }
        .event-wizard .event-field textarea { min-height: 82px; }
        .event-wizard .event-field input::placeholder,
        .event-wizard .event-field textarea::placeholder { font-size: 13.5px; }
        .event-wizard .event-error { font-size: 12px; }
        .event-wizard .event-choice { min-height: 38px; padding: 0 14px; font-size: 13px; }
        .event-wizard .calendar-weekdays { font-size: 11px; }
        .event-wizard .calendar-grid:not(.calendar-weekdays) button { width: 36px; height: 36px; font-size: 12.5px; }
        .event-wizard .venue-setting-card { font-size: 14px; }
        .event-wizard .guest-count-copy { font-size: 14.5px; font-weight: 500; }
        .event-wizard .guest-stepper { gap: 10px; }
        .event-wizard .guest-stepper button { width: 38px; height: 38px; font-size: 20px; }
        .event-wizard .guest-count-input {
          width: 84px;
          height: 40px;
          padding: 0 8px;
          border: 1px solid #d8cab3;
          border-radius: 7px;
          background: #fff;
          color: #3d362d;
          font-family: var(--serif);
          font-size: 22px;
          font-weight: 600;
          text-align: center;
          -moz-appearance: textfield;
        }
        .event-wizard .guest-count-input::-webkit-outer-spin-button,
        .event-wizard .guest-count-input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        .event-wizard .guest-count-input:focus {
          border-color: #b69a68;
          outline: 3px solid rgba(174, 144, 85, 0.14);
        }
        .event-wizard .wizard-back,
        .event-wizard .wizard-next { min-height: 42px; padding: 0 18px; font-size: 13.5px; }
        .event-wizard .wizard-step-count { font-size: 12px; }
        .event-wizard .event-form-error { font-size: 13px; }
        @media (max-width: 740px) {
          .event-wizard .wizard-progress-step small { max-width: 62px; font-size: 9.5px; }
        }
      `}</style>

      <section
        className="event-wizard"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-wizard-title"
        tabIndex={-1}
        ref={dialogRef}
      >
        <div className="wizard-decoration wizard-decoration-top" aria-hidden="true"><Flower2 /></div>
        <div className="wizard-decoration wizard-decoration-bottom" aria-hidden="true"><Flower2 /></div>
        <header className="wizard-header">
          <div>
            <span className="wizard-eyebrow">A DAY TO REMEMBER</span>
            <h2 className="wizard-script" id="event-wizard-title">{title}</h2>
            <p>A few thoughtful details are all it takes to bring it to life.</p>
          </div>
          <button className="wizard-close" type="button" onClick={onClose} disabled={saving} aria-label="Close event form">
            <X size={19} />
          </button>
        </header>

        <nav className="wizard-progress" aria-label="Event creation steps">
          {steps.map((stepName, index) => (
            <button
              className={`wizard-progress-step${index === step ? ' is-current' : ''}${index < step ? ' is-complete' : ''}`}
              type="button"
              key={stepName}
              onClick={() => moveToStep(index)}
              aria-current={index === step ? 'step' : undefined}
              aria-label={`Step ${index + 1}: ${stepName}`}
            >
              <span>{index < step ? <Check size={13} /> : index + 1}</span>
              <small>{stepName}</small>
            </button>
          ))}
        </nav>

        <div className="wizard-content" key={step}>
          {step === 0 && (
            <div className="wizard-step">
              <StepTitle kicker="FIRST, THE LOVELY DETAILS" title="The celebration" description="Give this gathering a name and tell us who is bringing everyone together." />
              <Field label="Celebration name" id="event-name" error={errors.name}>
                <input id="event-name" value={draft.name} onChange={(change) => update('name', change.target.value)} placeholder="e.g. Ananya & Arjun’s wedding" maxLength={120} />
              </Field>
              <Field label="What are we celebrating?" id="event-type">
                <div className="event-type-grid">
                  {eventTypes.map((type) => (
                    <button className={`event-choice${draft.event_type === type ? ' selected' : ''}`} type="button" key={type} onClick={() => update('event_type', type)}>
                      {type}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Host names" id="event-hosts" error={errors.host_names}>
                <input id="event-hosts" value={draft.host_names} onChange={(change) => update('host_names', change.target.value)} placeholder="The names to celebrate" maxLength={200} />
              </Field>
              <Field label="A few words about your day" id="event-description" optional>
                <textarea id="event-description" rows={3} value={draft.description} onChange={(change) => update('description', change.target.value)} placeholder="Share a little of what makes this gathering yours…" maxLength={1200} />
              </Field>
            </div>
          )}

          {step === 1 && (
            <div className="wizard-step">
              <StepTitle kicker="MARK THE MOMENT" title="Date & time" description="Choose the day you’ll remember and the hours you’ll spend celebrating." />
              <div className="invitation-calendar">
                <div className="calendar-heading">
                  <button type="button" aria-label="Previous month" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}>
                    <ChevronLeft size={18} />
                  </button>
                  <span className="wizard-script">{calendarMonth.toLocaleDateString('en', { month: 'long', year: 'numeric' })}</span>
                  <button type="button" aria-label="Next month" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}>
                    <ChevronRight size={18} />
                  </button>
                </div>
                <div className="calendar-grid calendar-weekdays" aria-hidden="true">
                  {weekdays.map((weekday) => <span key={weekday}>{weekday}</span>)}
                </div>
                <div className="calendar-grid">
                  {calendarDays.map((day) => {
                    const value = localDateString(day)
                    const isCurrentMonth = day.getMonth() === calendarMonth.getMonth()
                    const selected = value === draft.event_date
                    return (
                      <button
                        key={value}
                        type="button"
                        disabled={!isCurrentMonth || value < today}
                        className={`${isCurrentMonth ? '' : 'outside-month'}${selected ? ' selected-day' : ''}`}
                        aria-label={day.toLocaleDateString('en-IN', { dateStyle: 'full' })}
                        aria-pressed={selected}
                        onClick={() => {
                          update('event_date', value)
                          setErrors((current) => ({ ...current, event_date: undefined }))
                        }}
                      >
                        {day.getDate()}
                      </button>
                    )
                  })}
                </div>
              </div>
              {errors.event_date && <span className="event-error" role="alert">{errors.event_date}</span>}
              <div className="wizard-two-column time-fields">
                <Field label="Gathering begins" id="event-start-time">
                  <input id="event-start-time" type="time" value={draft.start_time} onChange={(change) => update('start_time', change.target.value)} />
                </Field>
                <Field label="Until" id="event-end-time" error={errors.end_time}>
                  <input id="event-end-time" type="time" value={draft.end_time} onChange={(change) => update('end_time', change.target.value)} />
                </Field>
              </div>
              <Field label="Time zone" id="event-timezone">
                <select id="event-timezone" value={draft.timezone} onChange={(change) => update('timezone', change.target.value)}>
                  <option value="Asia/Kolkata">Asia/Kolkata — India</option>
                  <option value="Asia/Dubai">Asia/Dubai</option>
                  <option value="Europe/London">Europe/London</option>
                  <option value="Europe/Paris">Europe/Paris</option>
                  <option value="America/New_York">America/New_York</option>
                </select>
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="wizard-step">
              <StepTitle kicker="A PLACE FOR EVERYONE" title="The venue" description="Tell us where the celebration happens and how much room you have." />
              <Field label="Venue name" id="venue-name" error={errors.venue_name}>
                <input id="venue-name" value={draft.venue_name} onChange={(change) => update('venue_name', change.target.value)} placeholder="The name of your venue" maxLength={160} />
              </Field>
              <Field label="Venue address or location" id="venue-address" error={errors.venue_address}>
                <div className="wizard-input-icon"><MapPin size={16} /><input id="venue-address" value={draft.venue_address} onChange={(change) => update('venue_address', change.target.value)} placeholder="City, region or full address" maxLength={500} /></div>
              </Field>
              <Field label="Setting">
                <div className="venue-setting-options">
                  {(['Indoor', 'Outdoor'] as const).map((setting) => (
                    <button className={`venue-setting-card${draft.venue_setting === setting ? ' selected' : ''}`} type="button" key={setting} onClick={() => update('venue_setting', setting)}>
                      <span className="venue-setting-illustration" aria-hidden="true">{setting === 'Outdoor' ? '☼' : '⌂'}</span>
                      <span>{setting}</span>
                    </button>
                  ))}
                </div>
              </Field>
              <div className="wizard-three-column">
                <Field label="Length" id="venue-length" error={errors.venue_length}>
                  <input id="venue-length" type="number" inputMode="decimal" min="0.1" step="0.1" value={draft.venue_length} onChange={(change) => update('venue_length', change.target.value)} placeholder="120" />
                </Field>
                <Field label="Width" id="venue-width" error={errors.venue_width}>
                  <input id="venue-width" type="number" inputMode="decimal" min="0.1" step="0.1" value={draft.venue_width} onChange={(change) => update('venue_width', change.target.value)} placeholder="90" />
                </Field>
                <Field label="Unit" id="venue-unit">
                  <select id="venue-unit" value={draft.venue_unit} onChange={(change) => update('venue_unit', change.target.value as EventDraft['venue_unit'])}>
                    <option value="feet">Feet</option>
                    <option value="metres">Metres</option>
                  </select>
                </Field>
              </div>
              <Field label="Venue capacity" id="venue-capacity" error={errors.venue_capacity}>
                <input id="venue-capacity" type="number" inputMode="numeric" min="1" value={draft.venue_capacity} onChange={(change) => update('venue_capacity', change.target.value)} placeholder="How many guests can the venue welcome?" />
              </Field>
            </div>
          )}

          {step === 3 && (
            <div className="wizard-step">
              <StepTitle kicker="GATHER AROUND" title="The gathering" description="Let’s make room for the people who make the day meaningful." />
              <div className="guest-count-panel">
                <div className="guest-count-copy"><UsersRound size={20} /><span>Guests expected</span></div>
                <div className="guest-stepper">
                  <button type="button" aria-label="Remove one guest" onClick={() => update('expected_guest_count', Math.max(1, draft.expected_guest_count - 1))}>−</button>
                  <input
                    type="number"
                    inputMode="numeric"
                    className="guest-count-input"
                    aria-label="Expected guest count"
                    min={1}
                    max={50000}
                    value={draft.expected_guest_count === 0 ? '' : draft.expected_guest_count}
                    onChange={(e) => {
                      const val = e.target.value
                      if (val === '') {
                        update('expected_guest_count', 0)
                        return
                      }
                      const num = parseInt(val, 10)
                      if (!Number.isNaN(num)) {
                        update('expected_guest_count', Math.min(50000, Math.max(0, num)))
                      }
                    }}
                    onBlur={() => {
                      if (!draft.expected_guest_count || draft.expected_guest_count < 1) {
                        update('expected_guest_count', 1)
                      }
                    }}
                  />
                  <button type="button" aria-label="Add one guest" onClick={() => update('expected_guest_count', Math.min(50000, draft.expected_guest_count + 1))}>+</button>
                </div>
              </div>
              {errors.expected_guest_count && <span className="event-error" role="alert">{errors.expected_guest_count}</span>}
              <Field label="A table style that feels like you">
                <div className="seating-options">
                  {(['Round', 'Long', 'Mixed', 'Undecided'] as const).map((preference) => (
                    <button className={`event-choice${draft.seating_preference === preference ? ' selected' : ''}`} type="button" key={preference} onClick={() => update('seating_preference', preference)}>
                      {preference}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Preferred seats at each table" id="table-capacity" error={errors.preferred_table_capacity}>
                <input id="table-capacity" type="number" inputMode="numeric" min="1" max="100" value={draft.preferred_table_capacity || ''} onChange={(change) => update('preferred_table_capacity', Number(change.target.value))} />
              </Field>
              <Field label="Dining & dietary wishes" id="dining-requirements" optional>
                <textarea id="dining-requirements" rows={3} value={draft.dining_requirements} onChange={(change) => update('dining_requirements', change.target.value)} placeholder="Vegetarian, allergies or dining notes…" maxLength={1200} />
              </Field>
            </div>
          )}

          {step === 4 && (
            <div className="wizard-step">
              <StepTitle kicker="THOUGHTFUL TOUCHES" title="Special details" description="A little guidance helps us make the day feel welcoming for everyone." />
              <Field label="Accessibility & mobility" id="accessibility-requirements" optional>
                <textarea id="accessibility-requirements" rows={3} value={draft.accessibility_requirements} onChange={(change) => update('accessibility_requirements', change.target.value)} placeholder="Step-free access, nearby seating, quiet spaces…" maxLength={1200} />
              </Field>
              <Field label="VIP seating" id="vip-seating-requirements" optional>
                <textarea id="vip-seating-requirements" rows={3} value={draft.vip_seating_requirements} onChange={(change) => update('vip_seating_requirements', change.target.value)} placeholder="Family members, wedding party or honoured guests…" maxLength={1200} />
              </Field>
              <Field label="Family considerations" id="family-considerations" optional>
                <textarea id="family-considerations" rows={3} value={draft.family_considerations} onChange={(change) => update('family_considerations', change.target.value)} placeholder="Notes to help everyone feel at ease…" maxLength={1200} />
              </Field>
              <Field label="Anything else to remember" id="additional-notes" optional>
                <textarea id="additional-notes" rows={3} value={draft.additional_notes} onChange={(change) => update('additional_notes', change.target.value)} placeholder="Any other details close to your heart…" maxLength={2000} />
              </Field>
            </div>
          )}

          {step === 5 && (
            <div className="wizard-step invitation-preview-step">
              <StepTitle kicker="A FIRST LOOK AT YOUR DAY" title="The invitation" description="Everything is just as you entered it. You can revisit any detail before saving." />
              <InvitationCard data={draft} />
              <div className="preview-edit-links">
                {[0, 1, 2, 3, 4].map((previousStep) => (
                  <button type="button" key={previousStep} onClick={() => moveToStep(previousStep)}>Edit {steps[previousStep]}</button>
                ))}
              </div>
            </div>
          )}
        </div>

        {formError && <p className="event-form-error" role="alert">{formError}</p>}
        <footer className="wizard-footer">
          <button className="wizard-back" type="button" onClick={() => step === 0 ? onClose() : setStep((current) => current - 1)}>
            {step === 0 ? <X size={16} /> : <ArrowLeft size={16} />}
            {step === 0 ? 'Cancel' : 'Previous'}
          </button>
          <span className="wizard-step-count">{String(step + 1).padStart(2, '0')} <span>/</span> 06</span>
          {step < 5 ? (
            <button className="wizard-next" type="button" onClick={() => moveToStep(step + 1)}>
              Continue <ArrowRight size={16} />
            </button>
          ) : (
            <button className="wizard-next" type="button" onClick={saveEvent} disabled={saving}>
              {saving ? <><span className="wizard-spinner" /> Saving…</> : <>{event ? 'Save changes' : 'Create celebration'} <Check size={16} /></>}
            </button>
          )}
        </footer>
      </section>
    </div>
  )
}

function StepTitle({ kicker, title, description }: { kicker: string; title: string; description: string }) {
  return (
    <div className="wizard-step-title">
      <span>{kicker}</span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  )
}