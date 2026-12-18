import { CalendarDays, Clock3, MapPin, Pencil, Trash2, UsersRound, X } from 'lucide-react'
import { useState } from 'react'
import { getApiError } from '../../services/api'
import { eventsService } from '../../services/events'
import type { WeddingEvent } from '../../types/events'

interface EventDetailsDialogProps {
  event: WeddingEvent
  onClose: () => void
  onEdit: (event: WeddingEvent) => void
  onDeleted: (eventId: string) => Promise<void>
}

export function EventDetailsDialog({ event, onClose, onEdit, onDeleted }: EventDetailsDialogProps) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    if (!window.confirm(`Delete “${event.name}”? This cannot be undone.`)) return
    setDeleting(true)
    setError('')
    try {
      await eventsService.remove(event.id)
      await onDeleted(event.id)
      onClose()
    } catch (requestError) {
      setError(getApiError(requestError, 'We could not delete this event. Please try again.'))
    } finally {
      setDeleting(false)
    }
  }

  const date = new Date(`${event.event_date}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="event-dialog-backdrop" onMouseDown={(mouseEvent) => {
      if (mouseEvent.target === mouseEvent.currentTarget && !deleting) onClose()
    }}>
      <section className="event-details-dialog" role="dialog" aria-modal="true" aria-labelledby="event-details-title">
        <button className="event-details-close" type="button" onClick={onClose} aria-label="Close event details" disabled={deleting}><X size={19} /></button>
        <div className="event-details-image" style={{ backgroundImage: `linear-gradient(0deg, rgba(38,31,24,.76), rgba(38,31,24,.05)), url("${eventCover(event.event_type)}")` }}>
          <span>{event.event_type}</span>
          <h2 id="event-details-title">{event.name}</h2>
        </div>
        <div className="event-details-content">
          <p className="event-details-hosts">Hosted by {event.host_names}</p>
          {event.description && <p className="event-details-description">{event.description}</p>}
          <div className="event-detail-row"><CalendarDays size={17} /><span>{date}</span></div>
          <div className="event-detail-row"><Clock3 size={17} /><span>{event.start_time.slice(0, 5)} – {event.end_time.slice(0, 5)} · {event.timezone}</span></div>
          <div className="event-detail-row"><MapPin size={17} /><span>{event.venue_name}<small>{event.venue_address}</small></span></div>
          <div className="event-detail-row"><UsersRound size={17} /><span>{event.expected_guest_count} expected guests · {event.venue_setting}</span></div>
          {error && <p className="event-form-error" role="alert">{error}</p>}
          <div className="event-details-actions">
            <button type="button" className="event-delete-button" onClick={handleDelete} disabled={deleting}><Trash2 size={16} /> {deleting ? 'Deleting…' : 'Delete event'}</button>
            <button type="button" className="event-edit-button" onClick={() => onEdit(event)} disabled={deleting}><Pencil size={15} /> Edit event</button>
          </div>
        </div>
      </section>
    </div>
  )
}

export function eventCover(type: WeddingEvent['event_type']): string {
  const covers: Record<WeddingEvent['event_type'], string> = {
    Wedding: 'photo-1519741497674-611481863552',
    Reception: 'photo-1519167758481-83f550bb49b3',
    Engagement: 'photo-1511285560929-80b456fea0bc',
    Sangeet: 'photo-1522673607200-164d1b6ce486',
    Mehendi: 'photo-1511795409834-ef04bbd61622',
    Haldi: 'photo-1464366400600-7168b8af9bc3',
    Other: 'photo-1520854221256-17451cc331bf',
  }
  return `https://images.unsplash.com/${covers[type]}?auto=format&fit=crop&w=1200&q=85`
}
