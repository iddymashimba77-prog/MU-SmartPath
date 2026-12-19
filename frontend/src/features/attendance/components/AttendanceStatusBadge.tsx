import { statusTone } from '../utils'
export function AttendanceStatusBadge({ status }: { status: string }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(status)}`}>{status}</span>
}
