import type { ReactNode } from 'react'
import { StatusBadge, type StatusBadgeTone } from './StatusBadge'

export type StatusTone = StatusBadgeTone

export function StatusPill({
  tone = 'neutral',
  children,
}: {
  tone?: StatusTone
  children: ReactNode
}) {
  return (
    <StatusBadge dot tone={tone} size="sm">
      {children}
    </StatusBadge>
  )
}
