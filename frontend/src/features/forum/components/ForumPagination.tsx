import { Button } from '@/components/ui/Button'

export function ForumPagination({
  page,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
}: {
  page: number
  hasPrevious: boolean
  hasNext: boolean
  onPrevious: () => void
  onNext: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
      <Button variant="secondary" size="sm" disabled={!hasPrevious} onClick={onPrevious}>
        Previous
      </Button>
      <span className="text-xs text-ink-muted">Page {page}</span>
      <Button variant="secondary" size="sm" disabled={!hasNext} onClick={onNext}>
        Next
      </Button>
    </div>
  )
}
