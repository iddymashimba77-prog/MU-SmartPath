import type { RequestHistoryItem } from '../types'

export function RequestTimeline({ items }: { items: RequestHistoryItem[] }) {
  if (!items.length) return <p className="text-sm text-ink-muted">No history recorded.</p>
  return (
    <ol className="space-y-3">
      {items.map((h) => (
        <li key={h.id} className="rounded-xl border border-line bg-surface-alt p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-ink">{h.action.replaceAll('_', ' ')}</p>
            <p className="text-xs text-ink-muted">{new Date(h.created_at).toLocaleString()}</p>
          </div>
          <p className="mt-1 text-xs text-ink-muted">By {h.actor_name} ({h.actor}){h.previous_status || h.new_status ? ` · ${h.previous_status || '—'} → ${h.new_status || '—'}` : ''}</p>
          {h.note ? <p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{h.note}</p> : null}
        </li>
      ))}
    </ol>
  )
}
