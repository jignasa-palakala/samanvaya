import {
  FileSpreadsheet,
  FileText,
  Printer,
  Table2,
  Users,
  X,
} from 'lucide-react'
import { guestsToCsv, tablesToCsv } from '../../services/seatingLambda'
import {
  downloadPdfBrief,
  downloadSeatingAssignmentsCsv,
  downloadTextBrief,
  triggerDownload,
  type ReportPayload,
} from '../../utils/exportReports'

interface ReportsExportsModalProps {
  payload: ReportPayload
  onClose: () => void
}

export function ReportsExportsModal({ payload, onClose }: ReportsExportsModalProps) {
  const { event, guests, tables, assignments, tasks, rsvpCounts } = payload
  const completedTasks = tasks.filter((t) => t.completed).length

  const exportOptions = [
    {
      id: 'pdf',
      title: 'PDF Celebration Brief',
      description: 'Styled, vendor-ready summary with live RSVP, seating & checklist stats.',
      badge: 'Recommended',
      icon: <FileText size={20} />,
      disabled: false,
      action: () => downloadPdfBrief(payload),
    },
    {
      id: 'print',
      title: 'Print View',
      description: 'Open your browser print dialog to print or save a custom PDF.',
      badge: 'Quick',
      icon: <Printer size={20} />,
      disabled: false,
      action: () => {
        onClose()
        setTimeout(() => window.print(), 120)
      },
    },
    {
      id: 'guests',
      title: 'Guests CSV (guests.csv)',
      description: `${guests.length} guest records with live RSVP statuses & requirements.`,
      badge: 'Spreadsheet',
      icon: <Users size={20} />,
      disabled: guests.length === 0,
      action: () => triggerDownload('guests.csv', guestsToCsv(guests), 'text/csv;charset=utf-8'),
    },
    {
      id: 'venue',
      title: 'Venue Tables CSV (venue.csv)',
      description: `${tables.length} tables with zone, capacity & floor coordinates.`,
      badge: 'Spreadsheet',
      icon: <Table2 size={20} />,
      disabled: tables.length === 0,
      action: () => triggerDownload('venue.csv', tablesToCsv(tables), 'text/csv;charset=utf-8'),
    },
    {
      id: 'seating',
      title: 'Seating Plan CSV',
      description:
        assignments.length > 0
          ? `${assignments.length} guest-to-table seat assignments.`
          : 'Generate a seating layout in 04 first to export.',
      badge: 'Assignments',
      icon: <FileSpreadsheet size={20} />,
      disabled: assignments.length === 0,
      action: () => downloadSeatingAssignmentsCsv(event.name, assignments, guests, tables),
    },
    {
      id: 'txt',
      title: 'Plain Text Brief (.txt)',
      description: 'Lightweight summary ideal for WhatsApp, email, or quick notes.',
      badge: 'Text',
      icon: <FileText size={20} />,
      disabled: false,
      action: () => downloadTextBrief(payload),
    },
  ]

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        overflowY: 'auto',
        padding: '40px 16px',
        background: 'rgba(45, 34, 22, 0.45)',
        backdropFilter: 'blur(3px)',
      }}
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="reports-modal-title"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '680px',
          background: '#fcf8f2',
          border: '1px solid #dfd3c3',
          borderRadius: '20px',
          padding: '28px 24px',
          boxShadow: '0 24px 60px rgba(45, 34, 22, 0.22)',
          margin: 'auto 0',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reports and exports"
          style={{
            position: 'absolute',
            top: '18px',
            right: '18px',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            border: '1px solid #dfd3c3',
            background: '#fff',
            color: '#5b4830',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={18} />
        </button>

        <span className="form-kicker">07 · REPORTS AND EXPORTS</span>
        <h2
          id="reports-modal-title"
          style={{ fontFamily: 'serif', color: '#3b2f22', margin: '4px 0 6px' }}
        >
          Export your celebration hub
        </h2>
        <p style={{ color: '#6f5a3e', fontSize: '0.92rem', margin: '0 0 18px' }}>
          Choose a format for <strong>{event.name}</strong>. Every export pulls your latest RSVP,
          table, and checklist data.
        </p>

        {/* Live Snapshot Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: '8px',
            marginBottom: '18px',
          }}
        >
          {[
            { label: 'Confirmed', value: rsvpCounts.confirmed, bg: '#ecfdf3', text: '#166534' },
            { label: 'Pending', value: rsvpCounts.pending, bg: '#fefce8', text: '#854d0e' },
            { label: 'Tables', value: tables.length, bg: '#f3ece0', text: '#5b4830' },
            { label: 'Tasks', value: `${completedTasks}/${tasks.length}`, bg: '#f3ece0', text: '#5b4830' },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                background: item.bg,
                borderRadius: '10px',
                padding: '10px 8px',
                textAlign: 'center',
                border: '1px solid #e6dccf',
              }}
            >
              <div style={{ fontSize: '1.15rem', fontWeight: 700, color: item.text }}>
                {item.value}
              </div>
              <div style={{ fontSize: '0.72rem', color: item.text, fontWeight: 600 }}>
                {item.label}
              </div>
            </div>
          ))}
        </div>

        {/* Export Cards Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '12px',
          }}
        >
          {exportOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={opt.disabled}
              onClick={opt.action}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: '8px',
                padding: '16px',
                borderRadius: '14px',
                border: opt.id === 'pdf' ? '1.5px solid #a68756' : '1px solid #e2d6c3',
                background: opt.disabled ? '#f4efe7' : opt.id === 'pdf' ? '#faf3e6' : '#fff',
                opacity: opt.disabled ? 0.6 : 1,
                cursor: opt.disabled ? 'not-allowed' : 'pointer',
                textAlign: 'left',
                transition: 'transform 0.12s ease, box-shadow 0.12s ease',
              }}
            >
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ color: '#8c6d46' }}>{opt.icon}</span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    padding: '3px 8px',
                    borderRadius: '999px',
                    background: opt.id === 'pdf' ? '#a68756' : '#f3ece0',
                    color: opt.id === 'pdf' ? '#fff' : '#6f5a3e',
                  }}
                >
                  {opt.badge}
                </span>
              </div>
              <strong style={{ color: '#3b2f22', fontSize: '0.95rem' }}>{opt.title}</strong>
              <span style={{ color: '#7b6851', fontSize: '0.8rem', lineHeight: 1.4 }}>
                {opt.description}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}