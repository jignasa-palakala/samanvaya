import {
  CheckCircle2,
  Circle,
  Download,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { type FormEvent, useMemo, useState } from 'react'
import {
  DEFAULT_TASKS,
  TASK_CATEGORIES,
  type TaskCategory,
  type TaskItem,
  type TaskPriority,
} from '../../types/tasks'

const PRIORITY_STYLES: Record<
  TaskPriority,
  { bg: string; border: string; text: string; dot: string }
> = {
  high: { bg: '#fef2f2', border: '#fecaca', text: '#991b1b', dot: '#ef4444' },
  medium: { bg: '#fefce8', border: '#fde68a', text: '#854d0e', dot: '#eab308' },
  low: { bg: '#ecfdf3', border: '#bbf7d0', text: '#166534', dot: '#22c55e' },
}

interface TasksChecklistModalProps {
  eventName: string
  countdownLabel: string
  tasks: TaskItem[]
  onChangeTasks: (next: TaskItem[]) => void
  onExportBrief: () => void
  onClose: () => void
  /** Optional live hints from EventDetailPage */
  hints?: Partial<Record<string, string>>
}

export function TasksChecklistModal({
  eventName,
  countdownLabel,
  tasks,
  onChangeTasks,
  onExportBrief,
  onClose,
  hints = {},
}: TasksChecklistModalProps) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all')
  const [newTitle, setNewTitle] = useState('')
  const [newCategory, setNewCategory] = useState<TaskCategory>('General')
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium')
  const [newDueDate, setNewDueDate] = useState('')

  const completedCount = useMemo(
    () => tasks.filter((t) => t.completed).length,
    [tasks],
  )
  const progressPct = tasks.length
    ? Math.round((completedCount / tasks.length) * 100)
    : 0

  const filteredTasks = useMemo(() => {
    if (filter === 'pending') return tasks.filter((t) => !t.completed)
    if (filter === 'completed') return tasks.filter((t) => t.completed)
    return tasks
  }, [tasks, filter])

  function handleToggle(id: string) {
    onChangeTasks(
      tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
    )
  }

  function handleDelete(id: string) {
    onChangeTasks(tasks.filter((t) => t.id !== id))
  }

  function handleAdd(e: FormEvent) {
    e.preventDefault()
    const title = newTitle.trim()
    if (!title) return
    const next: TaskItem = {
      id: `custom-${Date.now()}`,
      title,
      category: newCategory,
      priority: newPriority,
      completed: false,
      dueDate: newDueDate || undefined,
      isCustom: true,
    }
    onChangeTasks([...tasks, next])
    setNewTitle('')
    setNewDueDate('')
  }

  function handleResetDefaults() {
    onChangeTasks(DEFAULT_TASKS.map((t) => ({ ...t })))
  }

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
        aria-labelledby="tool-modal-title"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '640px',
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
          aria-label="Close checklist"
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

        <span className="form-kicker">06 · TASKS AND CHECKLIST</span>
        <h2 id="tool-modal-title">Celebration milestones</h2>
        <p className="workspace-modal-copy">
          Keep track of key steps for {eventName} ({countdownLabel}).
        </p>

        {/* Progress Bar */}
        <div style={{ marginBottom: '16px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.82rem',
              color: '#6f5a3e',
              marginBottom: '6px',
            }}
          >
            <span>
              <strong style={{ color: '#3b2f22' }}>{completedCount}</strong> of{' '}
              {tasks.length} completed
            </span>
            <strong style={{ color: '#8c6d46' }}>{progressPct}%</strong>
          </div>
          <div
            style={{
              height: '8px',
              borderRadius: '999px',
              background: '#efe6d8',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                borderRadius: '999px',
                background: '#a68756',
                transition: 'width 0.25s ease',
              }}
            />
          </div>
        </div>

        {/* Add Task Form */}
        <form
          onSubmit={handleAdd}
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr auto',
            gap: '8px',
            padding: '12px',
            borderRadius: '12px',
            background: '#f7f1e7',
            border: '1px solid #e5dac8',
            marginBottom: '14px',
          }}
        >
          <input
            type="text"
            placeholder="Add a milestone or to-do (e.g., Confirm florist)…"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            style={{
              gridColumn: '1 / -1',
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid #d7cab8',
              background: '#fff',
              fontSize: '0.9rem',
            }}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #d7cab8',
                background: '#fff',
                fontSize: '0.82rem',
              }}
            >
              {TASK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #d7cab8',
                background: '#fff',
                fontSize: '0.82rem',
              }}
            >
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
            <input
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #d7cab8',
                background: '#fff',
                fontSize: '0.82rem',
              }}
            />
          </div>
          <button
            type="submit"
            className="event-edit-button"
            disabled={!newTitle.trim()}
            style={{ alignSelf: 'center' }}
          >
            <Plus size={15} /> Add
          </button>
        </form>

        {/* Filter Pills */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            marginBottom: '12px',
          }}
        >
          <div style={{ display: 'flex', gap: '6px' }}>
            {(['all', 'pending', 'completed'] as const).map((tab) => {
              const active = filter === tab
              const count =
                tab === 'all'
                  ? tasks.length
                  : tab === 'completed'
                    ? completedCount
                    : tasks.length - completedCount
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: '999px',
                    border: active ? '1.5px solid #8c6d46' : '1px solid #ddd1bf',
                    background: active ? '#efe5d4' : '#fff',
                    color: '#3b2f22',
                    fontSize: '0.8rem',
                    fontWeight: active ? 600 : 500,
                    textTransform: 'capitalize',
                    cursor: 'pointer',
                  }}
                >
                  {tab} ({count})
                </button>
              )
            })}
          </div>
          <button
            type="button"
            onClick={handleResetDefaults}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              background: 'none',
              border: 'none',
              color: '#8c7a64',
              fontSize: '0.78rem',
              cursor: 'pointer',
            }}
            title="Restore the 5 default milestones"
          >
            <RotateCcw size={13} /> Reset defaults
          </button>
        </div>

        {/* Task List */}
        {filteredTasks.length === 0 ? (
          <p
            style={{
              textAlign: 'center',
              color: '#7b6851',
              fontSize: '0.9rem',
              padding: '18px 0',
            }}
          >
            No {filter === 'all' ? '' : `${filter} `}tasks to show.
          </p>
        ) : (
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: '0 0 18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            {filteredTasks.map((task) => {
              const pStyle = PRIORITY_STYLES[task.priority]
              const hint = hints[task.id]
              return (
                <li
                  key={task.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '11px 12px',
                    borderRadius: '12px',
                    border: `1px solid ${task.completed ? '#d9e8dc' : '#e4d8c5'}`,
                    background: task.completed ? '#f6fcf8' : '#fff',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => handleToggle(task.id)}
                    aria-label={task.completed ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      cursor: 'pointer',
                      color: task.completed ? '#22c55e' : '#b7a68e',
                      flexShrink: 0,
                    }}
                  >
                    {task.completed ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                  </button>

                  <div
                    onClick={() => handleToggle(task.id)}
                    style={{ flex: 1, cursor: 'pointer', minWidth: 0 }}
                  >
                    <div
                      style={{
                        color: task.completed ? '#6e7b70' : '#3b2f22',
                        textDecoration: task.completed ? 'line-through' : 'none',
                        fontSize: '0.92rem',
                        fontWeight: 500,
                      }}
                    >
                      {task.title}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '6px',
                        marginTop: '4px',
                        fontSize: '0.73rem',
                      }}
                    >
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: '999px',
                          background: '#f3ece0',
                          color: '#6f5a3e',
                          fontWeight: 600,
                        }}
                      >
                        {task.category}
                      </span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '2px 7px',
                          borderRadius: '999px',
                          background: pStyle.bg,
                          border: `1px solid ${pStyle.border}`,
                          color: pStyle.text,
                          fontWeight: 600,
                          textTransform: 'capitalize',
                        }}
                      >
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            background: pStyle.dot,
                          }}
                        />
                        {task.priority}
                      </span>
                      {task.dueDate && (
                        <span style={{ color: '#7b6851' }}>Due {task.dueDate}</span>
                      )}
                      {hint && (
                        <span style={{ color: '#8c6d46', fontStyle: 'italic' }}>
                          · {hint}
                        </span>
                      )}
                    </div>
                  </div>

                  {task.isCustom && (
                    <button
                      type="button"
                      onClick={() => handleDelete(task.id)}
                      aria-label={`Delete "${task.title}"`}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#b45353',
                        cursor: 'pointer',
                        padding: '4px',
                        flexShrink: 0,
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        <div className="workspace-modal-actions" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="event-edit-button" onClick={onExportBrief}>
            <Download size={14} /> Export celebration brief
          </button>
        </div>
      </section>
    </div>
  )
}