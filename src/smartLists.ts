import { addDays } from './time'
import type { Task } from './types'

export type SmartList = 'all' | 'today' | 'tomorrow' | 'overdue' | 'upcoming' | 'nodate'
export const SMART_LISTS: { id: SmartList; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'today', label: 'Today' }, { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'overdue', label: 'Overdue' }, { id: 'upcoming', label: 'Upcoming' }, { id: 'nodate', label: 'No date' },
]

// Due dates are calendar dates ('YYYY-MM-DD'), so these are plain string comparisons in the user's zone.
// Every list except 'all' hides finished tasks: they are done, so they are neither due nor overdue.
export function inSmartList(t: Task, list: SmartList, today: string): boolean {
  if (t.deleted) return false
  if (list === 'all') return true
  if (t.completed) return false
  const d = t.dueDate
  switch (list) {
    case 'today': return d === today
    case 'tomorrow': return d === addDays(today, 1)
    case 'overdue': return d != null && d < today
    case 'upcoming': return d != null && d > addDays(today, 1)
    case 'nodate': return d == null
  }
}
