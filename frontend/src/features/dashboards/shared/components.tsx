import type { ReactNode } from 'react'
import { AlertTriangle, Inbox } from 'lucide-react'
import type { UseQueryResult } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingState } from '@/components/ui/LoadingState'
import { PageContainer } from '@/components/ui/PageContainer'
import { StatusBadge, type StatusBadgeTone } from '@/components/ui/StatusBadge'
import { toApiError } from '@/lib/api/errors'

export function DashboardPage({
  eyebrow,
  title,
  description,
  roles,
  children,
}: {
  eyebrow: string
  title: string
  description: string
  roles: readonly string[]
  children: ReactNode
}) {
  return (
    <PageContainer
      eyebrow={eyebrow}
      title={title}
      description={description}
      actions={
        <StatusBadge dot tone="info">
          {roles.length > 0 ? roles.join(' · ') : 'No verified role'}
        </StatusBadge>
      }
    >
      {children}
    </PageContainer>
  )
}

export function DashboardErrorState({
  error,
  onRetry,
}: {
  error: unknown
  onRetry?: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-danger-soft text-danger">
        <AlertTriangle aria-hidden="true" className="size-5" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-ink">Could not load this section</h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-ink-muted">
        {toApiError(error).message}
      </p>
      {onRetry ? (
        <Button className="mt-5" onClick={onRetry} variant="secondary">
          Try again
        </Button>
      ) : null}
    </div>
  )
}

export function DashboardPanel<T>({
  title,
  description,
  query,
  render,
  isEmpty,
  emptyTitle = 'Nothing to show yet',
  emptyDescription = 'No records are available for this section.',
  actions,
  className = '',
}: {
  title: string
  description?: string
  query: UseQueryResult<T, Error>
  render: (data: T) => ReactNode
  isEmpty?: (data: T) => boolean
  emptyTitle?: string
  emptyDescription?: string
  actions?: ReactNode
  className?: string
}) {
  if (query.isPending) {
    return (
      <Card className={className} description={description} title={title}>
        <LoadingState label="Loading dashboard data" />
      </Card>
    )
  }

  if (query.isError) {
    return (
      <Card className={className} description={description} title={title}>
        <DashboardErrorState error={query.error} onRetry={() => void query.refetch()} />
      </Card>
    )
  }

  const data = query.data as T

  if (isEmpty?.(data)) {
    return (
      <Card className={className} description={description} title={title}>
        <EmptyState
          icon={<Inbox aria-hidden="true" className="size-5" />}
          title={emptyTitle}
          description={emptyDescription}
        />
      </Card>
    )
  }

  return (
    <Card actions={actions} className={className} description={description} title={title}>
      {render(data)}
    </Card>
  )
}

export function DashboardGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-5 lg:grid-cols-2">{children}</div>
}

export function MetricGrid({
  items,
}: {
  items: { label: string; value: string; hint?: string; tone?: StatusBadgeTone }[]
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <div className="rounded-xl border border-line bg-surface-soft p-4" key={item.label}>
          <StatusBadge size="sm" tone={item.tone ?? 'neutral'}>
            {item.label}
          </StatusBadge>
          <p className="mt-3 text-2xl font-semibold tracking-tight text-ink">{item.value}</p>
          {item.hint ? <p className="mt-1 text-xs leading-5 text-ink-muted">{item.hint}</p> : null}
        </div>
      ))}
    </div>
  )
}

export function DashboardRecordList<T>({
  items,
  getKey,
  renderItem,
  emptyTitle = 'No records available',
  emptyDescription = 'The backend returned an empty list for this section.',
}: {
  items: readonly T[]
  getKey: (item: T, index: number) => string | number
  renderItem: (item: T) => ReactNode
  emptyTitle?: string
  emptyDescription?: string
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Inbox aria-hidden="true" className="size-5" />}
        title={emptyTitle}
        description={emptyDescription}
      />
    )
  }

  return (
    <ul className="divide-y divide-line">
      {items.map((item, index) => (
        <li className="py-3 first:pt-0 last:pb-0" key={getKey(item, index)}>
          {renderItem(item)}
        </li>
      ))}
    </ul>
  )
}

export function DashboardRow({
  title,
  meta,
  trailing,
}: {
  title: ReactNode
  meta?: ReactNode
  trailing?: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold text-ink">{title}</div>
        {meta ? <div className="mt-1 text-xs leading-5 text-ink-muted">{meta}</div> : null}
      </div>
      {trailing ? <div className="flex shrink-0 items-center gap-2">{trailing}</div> : null}
    </div>
  )
}

export function WorkflowNotice({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-accent/20 bg-accent-soft px-4 py-3 text-sm leading-6 text-accent-dark">
      {children}
    </div>
  )
}
