import { StatusPill } from '@/components/ui/StatusPill'
import type { RequestStatus } from '../types'

const tone: Record<string, 'neutral'|'info'|'warning'|'success'|'danger'> = {
  SUBMITTED_TO_CR: 'warning', CR_REVIEW: 'info', FORWARDED_TO_OFFICER: 'info', IN_PROGRESS: 'info',
  RESPONDED: 'warning', RETURNED_TO_STUDENT: 'success', RESOLVED: 'success', REJECTED: 'danger',
  SUBMITTED: 'warning', UNDER_REVIEW: 'info', FORWARDED: 'info',
}
export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return <StatusPill tone={tone[status] ?? 'neutral'}>{status.replaceAll('_', ' ')}</StatusPill>
}
