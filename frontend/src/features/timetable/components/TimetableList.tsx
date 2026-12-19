import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import type { TimetableEntry } from '../types'
import { dayName, fmtRange } from '../utils'
import { TimetableStatusBadge } from './TimetableStatusBadge'

export function TimetableList({ entries, onSelect, canManage, onEdit }: { entries: TimetableEntry[]; onSelect: (e: TimetableEntry) => void; canManage?: boolean; onEdit?: (e: TimetableEntry) => void }) {
  if (entries.length === 0) return <EmptyState description="No timetable sessions match the current filters." title="No timetable entries" />
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-left text-sm">
        <thead><tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted"><th className="px-3 py-2">Day/Time</th><th className="px-3 py-2">Course</th><th className="px-3 py-2">Class</th><th className="px-3 py-2">Lecturer</th><th className="px-3 py-2">Venue</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th></tr></thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id} className="border-b border-line/70 align-top">
              <td className="px-3 py-3 text-ink-muted"><div>{dayName(e.day_of_week)}</div><div className="text-xs">{fmtRange(e.start_time, e.end_time)}</div></td>
              <td className="px-3 py-3"><div className="font-medium text-ink">{e.course_code}</div><div className="text-xs text-ink-muted">{e.course_name}</div><div className="text-xs text-ink-muted">{e.session_type}</div></td>
              <td className="px-3 py-3 text-ink-muted">{e.class_group_code || `#${e.class_group}`}</td>
              <td className="px-3 py-3 text-ink-muted">{e.lecturer_name || (e.lecturer ? `#${e.lecturer}` : '-')}</td>
              <td className="px-3 py-3 text-ink-muted">{e.venue || '-'}</td>
              <td className="px-3 py-3"><TimetableStatusBadge status={e.status} /></td>
              <td className="px-3 py-3"><div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => onSelect(e)}>View</Button>{canManage && onEdit ? <Button size="sm" variant="ghost" onClick={() => onEdit(e)}>Edit</Button> : null}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
