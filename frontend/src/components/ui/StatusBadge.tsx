import type { ReactNode } from 'react'

export type StatusBadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

const toneClasses: Record<StatusBadgeTone, string> = {
  neutral: 'bg-surface-muted text-ink-soft ring-line',
  info: 'bg-accent-soft text-accent-dark ring-accent/20',
  success: 'bg-success-soft text-success ring-success/20',
  warning: 'bg-warning-soft text-warning ring-warning/20',
  danger: 'bg-danger-soft text-danger ring-danger/20',
}

const dotClasses: Record<StatusBadgeTone, string> = {
  neutral: 'bg-line-strong',
  info: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
}

export function StatusBadge({
  tone = 'neutral',
  dot = false,
  size = 'md',
  children,
}: {
  tone?: StatusBadgeTone
  dot?: boolean
  size?: 'sm' | 'md'
  children: ReactNode
}) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-2 rounded-full font-semibold ring-1 ring-inset ${toneClasses[tone]} ${
        size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
      }`}
    >
      {dot ? (
        <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${dotClasses[tone]}`} />
      ) : null}
      <span className="truncate">{children}</span>
    </span>
  )
}
