import { useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { getButtonClasses } from '@/components/ui/buttonStyles'
import { useUnreadNotificationsCount } from '../useUnreadCount'
import { useMarkRead, useUnreadNotifications } from '../hooks/useNotifications'
import { notificationDestination } from '../utils/navigation'
import { formatNotificationTime, categoryLabel } from '../utils/format'
import { appPaths } from '@/routes/paths'

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  const unreadCountQ = useUnreadNotificationsCount()
  const unreadList = useUnreadNotifications({ page: 1 }, open)
  const markRead = useMarkRead()
  const count = unreadCountQ.data ?? 0

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc); document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])

  const onOpen = async (id: number, dest: string, isRead: boolean) => {
    setOpen(false)
    if (!isRead) { try { await markRead.mutateAsync(id) } catch { /* keep navigation */ } }
    nav(dest)
  }

  return (
    <div className="relative" ref={ref}>
      <button aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'} className={getButtonClasses({ variant: 'ghost', size: 'md', className: 'relative px-0' })} onClick={() => setOpen((v) => !v)} type="button">
        <Bell aria-hidden="true" className="size-5" />
        {count > 0 ? <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">{count > 99 ? '99+' : count}</span> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-[22rem] rounded-xl border border-line bg-surface shadow-floating">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div><p className="text-sm font-semibold text-ink">Notifications</p><p className="text-xs text-ink-muted">{count} unread</p></div>
            <Link className="text-xs font-medium text-accent hover:underline" to={appPaths.notifications} onClick={() => setOpen(false)}>View all</Link>
          </div>
          <div className="max-h-96 overflow-y-auto p-2">
            {unreadList.isLoading ? <p className="p-3 text-sm text-ink-muted">Loading...</p> : unreadList.error ? <p className="p-3 text-sm text-danger">Could not load notifications.</p> : (unreadList.data?.results.length ?? 0) === 0 ? <p className="p-3 text-sm text-ink-muted">No unread notifications.</p> : (
              <ul className="space-y-1">
                {(unreadList.data?.results ?? []).slice(0, 8).map((n) => (
                  <li key={n.id}>
                    <button type="button" className="w-full rounded-lg px-3 py-2 text-left hover:bg-surface-muted" onClick={() => void onOpen(n.id, notificationDestination(n), n.is_read)}>
                      <div className="flex items-start justify-between gap-2"><p className="line-clamp-1 text-sm font-medium text-ink">{n.title}</p><span className="mt-1 size-2 shrink-0 rounded-full bg-accent" /></div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{n.message}</p>
                      <p className="mt-1 text-[11px] text-ink-muted">{categoryLabel(n.category)} · {formatNotificationTime(n.created_at)}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
