import type { TimetableEntry } from '../types'
import { DAY_NAMES, fmtRange, statusTone } from '../utils'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function TimetableWeekView({ entries, onSelect }: { entries: TimetableEntry[]; onSelect: (e: TimetableEntry) => void }) {
  const days = [0,1,2,3,4,5,6]
  return (
    <>
      <div className="space-y-3 md:hidden">
        {days.map((day) => {
          const items = entries.filter((e) => e.day_of_week === day).sort((a,b)=>a.start_time.localeCompare(b.start_time))
          return (
            <div key={day} className="rounded-xl border border-line bg-surface-muted/20 p-3">
              <div className="mb-2 text-sm font-semibold text-ink">{DAY_NAMES[day]}</div>
              {items.length === 0 ? <p className="text-xs text-ink-muted">No sessions</p> : <div className="space-y-2">{items.map((e) => (
                <button key={e.id} type="button" onClick={() => onSelect(e)} className="w-full rounded-lg border border-line bg-surface p-3 text-left shadow-sm">
                  <div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-accent">{fmtRange(e.start_time, e.end_time)}</span><StatusBadge size="sm" tone={statusTone(e.status)}>{e.status}</StatusBadge></div>
                  <div className="mt-1 text-sm font-semibold text-ink">{e.course_code} <span className="font-normal text-ink-muted">· {e.course_name}</span></div>
                  <div className="mt-1 text-xs text-ink-muted">{e.venue || 'No venue'} · {e.class_group_code || `Group ${e.class_group}`}</div>
                </button>
              ))}</div>}
            </div>
          )
        })}
      </div>
      <div className="hidden overflow-x-auto md:block">
        <div className="grid min-w-[980px] grid-cols-7 gap-3">
          {days.map((day) => {
            const items = entries.filter((e) => e.day_of_week === day).sort((a,b)=>a.start_time.localeCompare(b.start_time))
            return (
              <div key={day} className="rounded-xl border border-line bg-surface-muted/20 p-2">
                <div className="mb-2 border-b border-line pb-2 text-sm font-semibold text-ink">{DAY_NAMES[day]}</div>
                <div className="space-y-2">
                  {items.length === 0 ? <p className="px-1 py-4 text-center text-xs text-ink-muted">No sessions</p> : items.map((e) => (
                    <button key={e.id} type="button" onClick={() => onSelect(e)} className="w-full rounded-lg border border-line bg-surface p-2 text-left shadow-sm transition hover:border-accent/40 hover:bg-surface-muted">
                      <div className="text-[11px] font-medium text-accent">{fmtRange(e.start_time, e.end_time)}</div>
                      <div className="mt-1 text-xs font-semibold text-ink">{e.course_code}</div>
                      <div className="mt-1 line-clamp-2 text-[11px] text-ink-muted">{e.venue || 'No venue'} · {e.class_group_code || `Group ${e.class_group}`}</div>
                      <div className="mt-2"><StatusBadge size="sm" tone={statusTone(e.status)}>{e.status}</StatusBadge></div>
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
