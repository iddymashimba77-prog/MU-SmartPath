import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import type { TimetableEntry } from '../types'
import { dayName, fmtRange } from '../utils'
import { TimetableStatusBadge } from './TimetableStatusBadge'

export function TimetableDetails({ entry, onClose, canManage, onEdit, onPublish, onUnpublish, onCancel, onDelete, busy }: { entry: TimetableEntry; onClose: () => void; canManage?: boolean; onEdit?: () => void; onPublish?: () => void; onUnpublish?: () => void; onCancel?: () => void; onDelete?: () => void; busy?: boolean }) {
  return (
    <Dialog open title={`${entry.course_code} · ${entry.course_name}`} description={`${dayName(entry.day_of_week)} ${fmtRange(entry.start_time, entry.end_time)}`} onClose={onClose} actions={<div className="flex flex-wrap gap-2">{canManage && onEdit ? <Button size="sm" variant="secondary" onClick={onEdit} disabled={busy}>Edit</Button> : null}{canManage && onPublish && entry.status !== 'PUBLISHED' ? <Button size="sm" onClick={onPublish} disabled={busy}>Publish</Button> : null}{canManage && onUnpublish && entry.status === 'PUBLISHED' ? <Button size="sm" variant="secondary" onClick={onUnpublish} disabled={busy}>Unpublish</Button> : null}{canManage && onCancel && entry.status !== 'CANCELLED' ? <Button size="sm" variant="danger" onClick={onCancel} disabled={busy}>Cancel session</Button> : null}{canManage && onDelete ? <Button size="sm" variant="ghost" onClick={onDelete} disabled={busy}>Delete</Button> : null}<Button size="sm" variant="secondary" onClick={onClose}>Close</Button></div>}>
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap gap-2"><TimetableStatusBadge status={entry.status} />{entry.is_published ? <span className="text-xs text-success">Published flag true</span> : <span className="text-xs text-ink-muted">Not published</span>}</div>
        <div className="grid gap-3 md:grid-cols-2">
          <div><p className="text-xs text-ink-muted">Class group</p><p className="text-ink">{entry.class_group_code || `#${entry.class_group}`}</p></div>
          <div><p className="text-xs text-ink-muted">Lecturer</p><p className="text-ink">{entry.lecturer_name || (entry.lecturer ? `#${entry.lecturer}` : '-')}</p></div>
          <div><p className="text-xs text-ink-muted">Venue</p><p className="text-ink">{entry.venue || '-'}</p></div>
          <div><p className="text-xs text-ink-muted">Session type</p><p className="text-ink">{entry.session_type}</p></div>
          <div><p className="text-xs text-ink-muted">Academic period</p><p className="text-ink">#{entry.academic_period}</p></div>
          <div><p className="text-xs text-ink-muted">Source</p><p className="text-ink">{entry.source || '-'}</p></div>
        </div>
        {entry.notes ? <div><p className="text-xs text-ink-muted">Notes</p><p className="whitespace-pre-wrap text-ink">{entry.notes}</p></div> : null}
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-ink">History</h4>
          {entry.history?.length ? <div className="space-y-2">{entry.history.map((h) => <div key={h.id} className="rounded-md border border-line bg-surface-muted/40 p-3 text-xs"><div className="flex justify-between gap-2"><span className="font-medium text-ink">{h.action} ({h.previous_status || '—'} → {h.new_status})</span><span className="text-ink-muted">{new Date(h.created_at).toLocaleString()}</span></div><p className="text-ink-muted">By {h.actor_name || `#${h.actor ?? '-'}`}</p>{h.note ? <p className="mt-1 text-ink whitespace-pre-wrap">{h.note}</p> : null}</div>)}</div> : <p className="text-sm text-ink-muted">No history returned.</p>}
        </div>
      </div>
    </Dialog>
  )
}
