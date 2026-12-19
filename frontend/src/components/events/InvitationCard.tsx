import { forwardRef } from 'react'
import { Flower2 } from 'lucide-react'
import type { EventType, VenueSetting } from '../../types/events'

export interface InvitationCardData {
  name: string
  event_type: EventType
  host_names: string
  description: string
  event_date: string
  start_time: string
  end_time: string
  timezone: string
  venue_name: string
  venue_address: string
  venue_setting: VenueSetting
  expected_guest_count: number
}

function formatInvitationDate(value: string): string {
  if (!value) return 'Your date, beautifully chosen'
  return new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export interface InvitationCardProps {
  data: InvitationCardData
  className?: string
}

export const InvitationCard = forwardRef<HTMLElement, InvitationCardProps>(
  function InvitationCard({ data, className = '' }, ref) {
    return (
      <article
        ref={ref}
        className={`invitation-preview${className ? ` ${className}` : ''}`}
      >
        <div className="invitation-flourish" aria-hidden="true">
          <Flower2 />
          <span>WITH JOY IN OUR HEARTS</span>
          <Flower2 />
        </div>
        <p className="invitation-intro">{data.event_type} celebration</p>
        <h3 className="wizard-script">{data.name || 'Your celebration'}</h3>
        <p className="invitation-hosts">
          Together with {data.host_names || 'our loved ones'}
        </p>
        {data.description && (
          <p className="invitation-description">{data.description}</p>
        )}
        <span className="invitation-rule" />
        <p className="invitation-date">{formatInvitationDate(data.event_date)}</p>
        <p className="invitation-time">
          {data.start_time.slice(0, 5)} — {data.end_time.slice(0, 5)} · {data.timezone}
        </p>
        <p className="invitation-venue">
          {data.venue_name || 'Your venue'}
          <br />
          <span>{data.venue_address || 'Your location'}</span>
        </p>
        <p className="invitation-guests">
          {data.expected_guest_count} loved ones · {data.venue_setting.toLowerCase()} celebration
        </p>
        <div
          className="invitation-flourish invitation-footer-flourish"
          aria-hidden="true"
        >
          <span>WE CAN’T WAIT TO CELEBRATE</span>
          <Flower2 />
        </div>
      </article>
    )
  },
)