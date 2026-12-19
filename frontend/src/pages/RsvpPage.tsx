import { type FormEvent, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CheckCircle2, HeartHandshake, XCircle } from 'lucide-react'
import { InvitationCard } from '../components/events/InvitationCard'
import { getApiError } from '../services/api'
import { eventsService } from '../services/events'
import { invokeSeatingLambda } from '../services/seatingLambda'
import type { WeddingEvent } from '../types/events'
import type { GuestRecord } from '../types/seating'

type RsvpChoice = 'confirmed' | 'declined'

export function RsvpPage() {
  const { eventId, guestId: urlGuestId } = useParams<{ eventId: string; guestId?: string }>()

  const [event, setEvent] = useState<WeddingEvent | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [guestName, setGuestName] = useState('')
  const [guestId, setGuestId] = useState(urlGuestId ?? '')
  const [rsvpStatus, setRsvpStatus] = useState<RsvpChoice>('confirmed')
  const [specialRequirements, setSpecialRequirements] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!eventId) {
      setLoadError('Invalid RSVP link.')
      setLoading(false)
      return
    }

    let cancelled = false
    async function load() {
      try {
        const data = await eventsService.get(eventId!)
        if (!cancelled) {
          setEvent(data)
          // Pre-fill guest details if stored locally (for quick same-device testing)
          if (urlGuestId) {
            try {
              const raw = window.localStorage.getItem(`samanvaya:guests:${eventId}`)
              if (raw) {
                const list = JSON.parse(raw) as GuestRecord[]
                const found = list.find((g) => g.guest_id === urlGuestId)
                if (found) {
                  setGuestName(found.name)
                  setSpecialRequirements(found.special_requirements || '')
                  if (found.rsvp_status === 'confirmed' || found.rsvp_status === 'declined') {
                    setRsvpStatus(found.rsvp_status)
                  }
                }
              }
            } catch {
              // Ignore localStorage errors
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(getApiError(err, 'We could not load this celebration invitation.'))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [eventId, urlGuestId])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!eventId || !event) return
    if (!guestName.trim() && !guestId.trim()) {
      setSubmitError('Please enter your name so the hosts can recognize your response.')
      return
    }

    setSubmitting(true)
    setSubmitError('')

    const resolvedId = guestId.trim() || `GUEST-${guestName.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-')}`

    try {
      // Load existing cached guests if present, update matching guest, or append note
      let cachedGuests: GuestRecord[] = []
      try {
        const raw = window.localStorage.getItem(`samanvaya:guests:${eventId}`)
        if (raw) cachedGuests = JSON.parse(raw) as GuestRecord[]
      } catch {
        // Ignore
      }

      const existingIdx = cachedGuests.findIndex(
        (g) =>
          g.guest_id.toLowerCase() === resolvedId.toLowerCase() ||
          (guestName.trim() && g.name.toLowerCase() === guestName.trim().toLowerCase()),
      )

      const updatedGuests =
        existingIdx >= 0
          ? cachedGuests.map((g, i) =>
              i === existingIdx
                ? {
                    ...g,
                    rsvp_status: rsvpStatus,
                    special_requirements: specialRequirements.trim() || g.special_requirements,
                  }
                : g,
            )
          : cachedGuests

      const targetGuestId = existingIdx >= 0 ? cachedGuests[existingIdx].guest_id : resolvedId

      const res = await invokeSeatingLambda({
        action: 'update_rsvp',
        event_id: eventId,
        guests: updatedGuests,
        rsvp_update: {
          guest_id: targetGuestId,
          rsvp_status: rsvpStatus,
        },
      })

      if (res.guests) {
        try {
          window.localStorage.setItem(`samanvaya:guests:${eventId}`, JSON.stringify(res.guests))
        } catch {
          // Ignore
        }
      } else if (existingIdx >= 0) {
        try {
          window.localStorage.setItem(`samanvaya:guests:${eventId}`, JSON.stringify(updatedGuests))
        } catch {
          // Ignore
        }
      }

      setSubmitted(true)
    } catch (err) {
      setSubmitError(getApiError(err, 'Could not save your RSVP. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <main className="event-detail-status" role="status" style={{ minHeight: '100vh', background: '#f8f3eb' }}>
        <span className="callback-spinner" aria-hidden="true" />
        <p>Opening your invitation…</p>
      </main>
    )
  }

  if (loadError || !event) {
    return (
      <main className="event-detail-status" role="alert" style={{ minHeight: '100vh', background: '#f8f3eb' }}>
        <h1>Invitation unavailable</h1>
        <p>{loadError || 'This RSVP link may be invalid or expired.'}</p>
      </main>
    )
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        background: '#f5efe6',
        padding: '32px 16px 64px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '24px',
      }}
    >
      <div style={{ width: '100%', maxWidth: '640px' }}>
        <InvitationCard data={event} className="invitation-expanded-card" />
      </div>

      <section
        style={{
          width: '100%',
          maxWidth: '520px',
          background: '#fcf8f2',
          border: '1px solid #dfd3c3',
          borderRadius: '18px',
          padding: '28px 24px',
          boxShadow: '0 10px 30px rgba(72, 54, 34, 0.06)',
        }}
      >
        {submitted ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            {rsvpStatus === 'confirmed' ? (
              <HeartHandshake size={40} color="#8c6d46" style={{ margin: '0 auto 12px' }} />
            ) : (
              <CheckCircle2 size={40} color="#8c6d46" style={{ margin: '0 auto 12px' }} />
            )}
            <h2 style={{ fontFamily: 'serif', color: '#3b2f22', marginBottom: '8px' }}>
              {rsvpStatus === 'confirmed' ? 'We can’t wait to celebrate with you!' : 'Thank you for letting us know'}
            </h2>
            <p style={{ color: '#6f5a3e', fontSize: '0.95rem', marginBottom: '18px' }}>
              Your response for <strong>{event.name}</strong> has been recorded as{' '}
              <strong style={{ textTransform: 'capitalize' }}>{rsvpStatus}</strong>.
            </p>
            <button
              type="button"
              className="event-bottom-back"
              onClick={() => setSubmitted(false)}
            >
              Update my response
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ textAlign: 'center' }}>
              <span className="form-kicker">RSVP · PLEASE RESPOND</span>
              <h2 style={{ fontFamily: 'serif', color: '#3b2f22', marginTop: '4px' }}>
                Will you be joining us?
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label htmlFor="rsvp-name" style={{ fontSize: '0.85rem', color: '#5b4830', fontWeight: 600 }}>
                Your full name *
              </label>
              <input
                id="rsvp-name"
                type="text"
                required
                placeholder="e.g. Aarav Patel"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid #d7cab8',
                  background: '#fff',
                  fontSize: '0.95rem',
                }}
              />
            </div>

            {!urlGuestId && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label htmlFor="rsvp-id" style={{ fontSize: '0.85rem', color: '#5b4830', fontWeight: 600 }}>
                  Guest ID <span style={{ fontWeight: 400, color: '#8c7a64' }}>(optional, if shared on your invite)</span>
                </label>
                <input
                  id="rsvp-id"
                  type="text"
                  placeholder="e.g. G001"
                  value={guestId}
                  onChange={(e) => setGuestId(e.target.value)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #d7cab8',
                    background: '#fff',
                    fontSize: '0.95rem',
                  }}
                />
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setRsvpStatus('confirmed')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '12px',
                  borderRadius: '10px',
                  border: rsvpStatus === 'confirmed' ? '2px solid #8c6d46' : '1px solid #d7cab8',
                  background: rsvpStatus === 'confirmed' ? '#efe5d4' : '#fff',
                  color: '#3b2f22',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <CheckCircle2 size={17} /> Attending
              </button>

              <button
                type="button"
                onClick={() => setRsvpStatus('declined')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '12px',
                  borderRadius: '10px',
                  border: rsvpStatus === 'declined' ? '2px solid #8c6d46' : '1px solid #d7cab8',
                  background: rsvpStatus === 'declined' ? '#efe5d4' : '#fff',
                  color: '#3b2f22',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <XCircle size={17} /> Can’t make it
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label htmlFor="rsvp-notes" style={{ fontSize: '0.85rem', color: '#5b4830', fontWeight: 600 }}>
                Dietary or accessibility notes <span style={{ fontWeight: 400, color: '#8c7a64' }}>(optional)</span>
              </label>
              <textarea
                id="rsvp-notes"
                rows={2}
                placeholder="e.g. Vegetarian meal, wheelchair access"
                value={specialRequirements}
                onChange={(e) => setSpecialRequirements(e.target.value)}
                style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid #d7cab8',
                  background: '#fff',
                  fontSize: '0.92rem',
                  resize: 'vertical',
                }}
              />
            </div>

            {submitError && (
              <p className="form-error" role="alert" style={{ margin: 0 }}>
                {submitError}
              </p>
            )}

            <button
              type="submit"
              className="event-edit-button"
              disabled={submitting}
              style={{ width: '100%', justifyContent: 'center', padding: '12px' }}
            >
              {submitting ? 'Sending response…' : 'Send RSVP'}
            </button>
          </form>
        )}
      </section>
    </main>
  )
}

export default RsvpPage