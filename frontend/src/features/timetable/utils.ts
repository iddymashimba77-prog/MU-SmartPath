import type { TimetableEntry } from './types'

export const DAY_NAMES = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
export function dayName(day: number) { return DAY_NAMES[day] ?? `Day ${day}` }
export function fmtTime(t?: string | null) { if (!t) return '-'; return t.slice(0,5) }
export function fmtRange(s?: string|null,e?: string|null){ return `${fmtTime(s)}-${fmtTime(e)}` }
export function minutes(t: string) { const [h,m] = t.split(':').map(Number); return (h||0)*60 + (m||0) }
export function sortEntries(entries: TimetableEntry[]) {
  return [...entries].sort((a,b)=> a.day_of_week-b.day_of_week || a.start_time.localeCompare(b.start_time) || a.end_time.localeCompare(b.end_time))
}
export function groupByDay(entries: TimetableEntry[]) {
  const map = new Map<number, TimetableEntry[]>()
  for (const e of sortEntries(entries)) { const arr = map.get(e.day_of_week) ?? []; arr.push(e); map.set(e.day_of_week, arr) }
  return map
}
export function statusTone(status: string): 'success'|'warning'|'danger'|'info'|'neutral' {
  if (status === 'PUBLISHED') return 'success'
  if (status === 'CANCELLED') return 'danger'
  if (status === 'RESCHEDULED') return 'warning'
  if (status === 'DRAFT') return 'neutral'
  return 'info'
}
export function conflictMessage(errors: unknown): string | null {
  if (!errors) return null
  const scan = (v: any): string | null => {
    if (!v) return null
    if (Array.isArray(v)) {
      // could be conflicts array
      if (v.length && typeof v[0] === 'object' && v[0]?.type) {
        return v.map((c: any) => {
          const type = c.type === 'CLASS_GROUP' ? 'Class group' : c.type === 'LECTURER' ? 'Lecturer' : c.type === 'VENUE' ? 'Venue' : c.type
          const ids = Array.isArray(c.ids) ? ` (conflicting entry IDs: ${c.ids.join(', ')})` : ''
          return `${type} scheduling conflict${ids}`
        }).join('. ')
      }
      for (const item of v) { const r = scan(item); if (r) return r }
      return null
    }
    if (typeof v === 'object') {
      if (Array.isArray((v as any).conflicts)) return scan((v as any).conflicts)
      for (const val of Object.values(v as any)) { const r = scan(val); if (r) return r }
    }
    return null
  }
  return scan(errors)
}
