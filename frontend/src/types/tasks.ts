export type TaskPriority = 'high' | 'medium' | 'low'

export type TaskCategory =
  | 'Venue'
  | 'Guests'
  | 'Invitations'
  | 'Seating'
  | 'Catering'
  | 'General'

export interface TaskItem {
  id: string
  title: string
  category: TaskCategory
  priority: TaskPriority
  completed: boolean
  dueDate?: string
  isCustom?: boolean
}

export const DEFAULT_TASKS: TaskItem[] = [
  {
    id: 'task-venue',
    title: 'Confirm venue walkthrough & floor dimensions',
    category: 'Venue',
    priority: 'high',
    completed: false,
  },
  {
    id: 'task-guests',
    title: 'Finalise guest list & household groupings',
    category: 'Guests',
    priority: 'high',
    completed: false,
  },
  {
    id: 'task-rsvp',
    title: 'Send celebration invitations & collect RSVPs',
    category: 'Invitations',
    priority: 'medium',
    completed: false,
  },
  {
    id: 'task-notes',
    title: 'Review VIP, accessibility & dining notes',
    category: 'Catering',
    priority: 'medium',
    completed: false,
  },
  {
    id: 'task-seating',
    title: 'Generate optimised seating layout & export brief',
    category: 'Seating',
    priority: 'high',
    completed: false,
  },
]

export const TASK_CATEGORIES: TaskCategory[] = [
  'Venue',
  'Guests',
  'Invitations',
  'Seating',
  'Catering',
  'General',
]