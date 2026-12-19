import type { StatusBadgeTone } from '@/components/ui/StatusBadge'
import { humanize } from './format'

const successStatuses = new Set([
  'ACTIVE',
  'APPROVED',
  'ASSIGNED',
  'COMPLETED',
  'CONFIRMED',
  'PUBLISHED',
  'RESOLVED',
  'RETURNED_TO_STUDENT',
  'SENT',
  'VERIFIED',
])

const warningStatuses = new Set([
  'CR_REVIEW',
  'DRAFT',
  'FORWARDED',
  'FORWARDED_TO_OFFICER',
  'FORWARDED_TO_STAFF',
  'IN_PROGRESS',
  'NO_SHOW',
  'PENDING',
  'PENDING_APPROVAL',
  'REQUESTED',
  'RESPONDED',
  'REVIEW',
  'SCHEDULED',
  'SKIPPED',
])

const dangerStatuses = new Set([
  'ARCHIVED',
  'CANCELLED',
  'FAILED',
  'INACTIVE',
  'MISSED',
  'REJECTED',
  'SUSPENDED',
])

export function statusTone(status: string | null | undefined): StatusBadgeTone {
  if (!status) {
    return 'neutral'
  }

  if (successStatuses.has(status)) {
    return 'success'
  }

  if (warningStatuses.has(status)) {
    return 'warning'
  }

  if (dangerStatuses.has(status)) {
    return 'danger'
  }

  return 'info'
}

export function statusLabel(status: string | null | undefined): string {
  return humanize(status)
}

export function priorityTone(priority: string | null | undefined): StatusBadgeTone {
  if (priority === 'URGENT' || priority === 'HIGH') {
    return 'danger'
  }

  if (priority === 'NORMAL') {
    return 'info'
  }

  if (priority === 'LOW') {
    return 'neutral'
  }

  return 'neutral'
}
