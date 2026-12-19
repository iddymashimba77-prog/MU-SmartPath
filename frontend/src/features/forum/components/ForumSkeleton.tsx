import { LoadingState } from '@/components/ui/LoadingState'

export function ForumSkeleton({ label = 'Loading discussions...' }: { label?: string }) {
  return (
    <div className="space-y-3" aria-busy="true">
      <LoadingState label={label} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-24 animate-pulse rounded-2xl bg-surface-muted" />
        <div className="h-24 animate-pulse rounded-2xl bg-surface-muted" />
      </div>
    </div>
  )
}
