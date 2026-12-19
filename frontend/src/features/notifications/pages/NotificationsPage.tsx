import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageContainer } from '@/components/ui/PageContainer'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { Input } from '@/components/ui/Input'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingState } from '@/components/ui/LoadingState'
import { StatusPill } from '@/components/ui/StatusPill'
import { toApiError } from '@/lib/api/errors'
import { useMarkAllRead, useMarkRead, useNotifications } from '../hooks/useNotifications'
import { notificationDestination } from '../utils/navigation'
import { categoryLabel, formatNotificationTime } from '../utils/format'

export function NotificationsPage() {
  const nav = useNavigate()
  const [page, setPage] = useState(1)
  const [category, setCategory] = useState('')
  const [readFilter, setReadFilter] = useState('')
  const [q, setQ] = useState('')
  const params = useMemo(() => ({ page, category: category || undefined, is_read: readFilter === '' ? undefined : readFilter === 'read' }), [page, category, readFilter])
  const list = useNotifications(params)
  const markRead = useMarkRead()
  const markAll = useMarkAllRead()
  const items = useMemo(() => {
    const rows = list.data?.results ?? []
    const needle = q.trim().toLowerCase()
    if (!needle) return rows
    return rows.filter((n) => [n.title, n.message, n.category, n.notification_type].some((v) => String(v).toLowerCase().includes(needle)))
  }, [list.data, q])

  const [actionError, setActionError] = useState<string | null>(null)
  const open = async (id: number, dest: string, isRead: boolean) => {
    setActionError(null)
    if (!isRead) { try { await markRead.mutateAsync(id) } catch (e) { setActionError(toApiError(e).message) } }
    nav(dest)
  }
  const markOne = async (id: number) => {
    setActionError(null)
    try { await markRead.mutateAsync(id) } catch (e) { setActionError(toApiError(e).message) }
  }

  return (
    <PageContainer title="Notifications" description="In-app notifications for your authenticated account. Delivery is backend-driven; this page uses verified notification endpoints only.">
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <Select label="Category" value={category} onChange={(e)=>{ setCategory(e.target.value); setPage(1) }}><option value="">All categories</option>{['APPOINTMENT','QUEUE','TIMETABLE','REQUEST','ANNOUNCEMENT','SYSTEM'].map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}</Select>
            <Select label="Read state" value={readFilter} onChange={(e)=>{ setReadFilter(e.target.value); setPage(1) }}><option value="">All</option><option value="unread">Unread</option><option value="read">Read</option></Select>
            <Input label="Search (current page)" value={q} onChange={(e)=>setQ(e.target.value)} placeholder="Title or message" />
            <div className="flex items-end justify-end"><Button variant="secondary" disabled={markAll.isPending} onClick={()=>markAll.mutate()}>{markAll.isPending ? 'Marking...' : 'Mark all as read'}</Button></div>
          </div>
          {(markAll.error || actionError) ? <p className="text-sm text-danger" role="alert">{toApiError(markAll.error ?? actionError).message}</p> : null}
          {markAll.data ? <p className="text-sm text-success">Updated {markAll.data.updated} notification(s).</p> : null}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-ink">Inbox</h3>
            <div className="text-xs text-ink-muted">{list.data ? `${list.data.count} total` : ''}</div>
          </div>
          {list.error ? <p className="text-sm text-danger" role="alert">{toApiError(list.error).message} <button className="underline" onClick={()=>void list.refetch()} type="button">Retry</button></p>
            : list.isLoading ? <LoadingState label="Loading notifications..." />
            : items.length === 0 ? <EmptyState description="No notifications match the current filters." title="No notifications" />
            : <div className="space-y-3">{items.map((n) => (
                <div key={n.id} className={`rounded-xl border p-4 ${n.is_read ? 'border-line bg-surface' : 'border-accent/30 bg-accent/5'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <button type="button" onClick={() => void open(n.id, notificationDestination(n), n.is_read)} className="min-w-0 flex-1 text-left">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink">{n.title}</p>
                        {!n.is_read ? <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent">Unread</span> : null}
                      </div>
                      <p className="mt-1 text-sm text-ink-muted whitespace-pre-wrap">{n.message}</p>
                      <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-ink-muted">
                        <span>{categoryLabel(n.category)}</span><span>·</span><span>{n.notification_type}</span><span>·</span><span>{formatNotificationTime(n.created_at)}</span>
                        {n.related_object_type ? <><span>·</span><span>{n.related_object_type}{n.related_object_id ? ` #${n.related_object_id}` : ''}</span></> : null}
                      </div>
                    </button>
                    <div className="flex items-center gap-2">
                      <StatusPill tone={n.delivery_status === 'FAILED' ? 'danger' : n.delivery_status === 'SENT' ? 'success' : 'neutral'}>{n.delivery_status}</StatusPill>
                      {!n.is_read ? <Button size="sm" variant="ghost" disabled={markRead.isPending} onClick={() => void markOne(n.id)}>Mark read</Button> : null}
                    </div>
                  </div>
                </div>
              ))}</div>}
          <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
            <Button size="sm" variant="secondary" disabled={!list.data?.previous || list.isFetching} onClick={()=>setPage((p)=>Math.max(1,p-1))}>Previous</Button>
            <p className="text-xs text-ink-muted">Page {page}</p>
            <Button size="sm" variant="secondary" disabled={!list.data?.next || list.isFetching} onClick={()=>setPage((p)=>p+1)}>Next</Button>
          </div>
        </Card>
      </div>
    </PageContainer>
  )
}
