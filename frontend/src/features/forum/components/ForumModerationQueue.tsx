import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DashboardErrorState } from '@/features/dashboards/shared/components'
import { Dialog } from '@/components/ui/Dialog'
import { Select } from '@/components/ui/Select'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Textarea } from '@/components/ui/Textarea'
import { appPaths } from '@/routes/paths'
import { useReviewForumReport } from '../hooks/useForum'
import type { ForumReport, ForumReportAction } from '../types'
import { forumError, forumLabel, formatForumDateTime, reportStatusTone } from '../utils'

const actions: ForumReportAction[] = ['DISMISS', 'HIDE', 'REMOVE', 'RESTORE']

export function ForumModerationQueue({
  reports,
  isLoading,
  error,
  onRetry,
}: {
  reports: ForumReport[]
  isLoading: boolean
  error: unknown
  onRetry: () => void
}) {
  const review = useReviewForumReport()
  const [selected, setSelected] = useState<ForumReport | null>(null)
  const [action, setAction] = useState<ForumReportAction>('DISMISS')
  const [notes, setNotes] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  async function submitReview() {
    if (!selected) return
    setActionError(null)
    try {
      await review.mutateAsync({ id: selected.id, payload: { action, resolution_notes: notes } })
      setSelected(null)
      setNotes('')
    } catch (submitError) {
      setActionError(forumError(submitError))
    }
  }

  return (
    <Card title="Report queue" description="Backend-scoped forum reports available to your account. Review actions are enforced by backend permissions.">
      {isLoading ? <p className="text-sm text-ink-muted">Loading reports...</p> : null}
      {error ? <DashboardErrorState error={error} onRetry={onRetry} /> : null}
      {!isLoading && !error && reports.length === 0 ? <p className="text-sm text-ink-muted">No reports are available for your account.</p> : null}
      {!isLoading && !error && reports.length > 0 ? (
        <div className="space-y-3">
          {reports.map((report) => (
            <div className="rounded-xl border border-line p-3" key={report.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-medium text-ink">Report #{report.id}</div>
                  <div className="text-xs text-ink-muted">
                    Post <Link className="text-accent hover:underline" to={`${appPaths.forumPost(report.post)}`}>#{report.post}</Link>
                    {' · '}by {report.reported_by_username || `User #${report.reported_by}`}
                    {' · '}{formatForumDateTime(report.created_at)}
                  </div>
                </div>
                <StatusBadge size="sm" tone={reportStatusTone(report.status)}>{forumLabel(report.status)}</StatusBadge>
              </div>
              <p className="mt-2 text-sm text-ink">{report.reason}</p>
              {report.description ? <p className="mt-1 whitespace-pre-wrap text-sm text-ink-muted">{report.description}</p> : null}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSelected(report)
                    setAction(report.status === 'ACTION_TAKEN' ? 'RESTORE' : 'DISMISS')
                    setNotes(report.resolution_notes ?? '')
                    setActionError(null)
                  }}
                >
                  Review
                </Button>
                {report.reviewed_at ? <span className="text-xs text-ink-muted">Reviewed {formatForumDateTime(report.reviewed_at)}</span> : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {actionError ? <p className="mt-3 text-sm text-danger" role="alert">{actionError}</p> : null}
      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Review report #${selected?.id ?? ''}`}
        description="HIDE and REMOVE change the reported post status. RESTORE returns it to visible. Backend moderation rules apply."
        actions={<><Button variant="secondary" onClick={() => setSelected(null)}>Cancel</Button><Button loading={review.isPending} disabled={review.isPending} onClick={() => void submitReview()}>Apply review</Button></>}
      >
        <div className="space-y-4">
          <Select
            label="Action"
            value={action}
            onChange={(event) => setAction(event.target.value as ForumReportAction)}
            options={actions.map((value) => ({ value, label: forumLabel(value) }))}
          />
          <Textarea label="Resolution notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
          {selected?.description ? <p className="rounded-xl bg-surface-muted p-3 text-sm text-ink-muted">{selected.description}</p> : null}
        </div>
      </Dialog>
    </Card>
  )
}
