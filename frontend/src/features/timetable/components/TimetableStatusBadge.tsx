import { StatusPill } from '@/components/ui/StatusPill'
import { statusTone } from '../utils'

export function TimetableStatusBadge({ status }: { status: string }) {
  return <StatusPill tone={statusTone(status)}>{status.replaceAll('_', ' ')}</StatusPill>
}
