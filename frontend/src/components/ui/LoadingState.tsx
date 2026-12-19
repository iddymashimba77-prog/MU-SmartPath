import { LoaderCircle } from 'lucide-react'

export function LoadingState({
  label = 'Loading content',
  description,
}: {
  label?: string
  description?: string
}) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center rounded-2xl border border-line bg-surface px-6 py-10 text-center shadow-card">
      <LoaderCircle aria-hidden="true" className="size-6 animate-spin text-accent" />
      <p className="mt-4 text-sm font-semibold text-ink">{label}</p>
      {description ? <p className="mt-1 text-sm text-ink-muted">{description}</p> : null}
    </div>
  )
}
