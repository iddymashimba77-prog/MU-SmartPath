import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import type { TimetableEntry } from '../types'
import { DAY_NAMES, fmtRange } from '../utils'
import { TimetableStatusBadge } from './TimetableStatusBadge'

export function TimetableDayView({ entries, day, onDayChange, onSelect }: { entries: TimetableEntry[]; day: number; onDayChange: (d: number) => void; onSelect: (e: TimetableEntry) => void }) {
  const items = entries.filter((e) => e.day_of_week === day).sort((a,b)=>a.start_time.localeCompare(b.start_time))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {DAY_NAMES.map((name, i) => <Button key={name} size="sm" variant={i===day?'primary':'secondary'} onClick={() => onDayChange(i)}>{name.slice(0,3)}</Button>)}
      </div>
      {items.length === 0 ? <EmptyState description={`No timetable sessions scheduled for ${DAY_NAMES[day]}.`} title="No sessions" /> : (
        <div className="space-y-3">
          {items.map((e) => (
            <button key={e.id} type="button" onClick={() => onSelect(e)} className="flex w-full flex-col gap-3 rounded-xl border border-line bg-surface p-4 text-left shadow-sm transition hover:border-accent/30 hover:bg-surface-muted/30 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-accent">{fmtRange(e.start_time, e.end_time)}</div>
                <div className="mt-1 text-base font-semibold text-ink">{e.course_code} <span className="font-normal text-ink-muted">· {e.course_name}</span></div>
                <div className="mt-1 text-sm text-ink-muted">{e.class_group_code || `Class group #${e.class_group}`} · {e.lecturer_name || 'Lecturer not shown'} · {e.venue || 'No venue'} · {e.session_type}</div>
              </div>
              <div className="flex items-center gap-2"><TimetableStatusBadge status={e.status} /></div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
