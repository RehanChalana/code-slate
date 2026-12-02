export function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

export function timeAgo(mtimeMs: number): string {
  const seconds = Math.max(0, Math.floor((Date.now() - mtimeMs) / 1000))
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(mtimeMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function dueInfo(due?: string): { label: string; tone: 'overdue' | 'soon' | 'later' } | null {
  if (!due) return null
  const today = todayISO()
  if (due < today) return { label: due, tone: 'overdue' }
  const date = new Date(`${due}T00:00:00`)
  const now = new Date(`${today}T00:00:00`)
  const diff = Math.round((date.getTime() - now.getTime()) / 86_400_000)
  if (diff === 0) return { label: 'Today', tone: 'soon' }
  if (diff === 1) return { label: 'Tomorrow', tone: 'soon' }
  if (diff <= 7) return { label: `In ${diff}d`, tone: 'soon' }
  return { label: due, tone: 'later' }
}

export function daysFromNow(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}
