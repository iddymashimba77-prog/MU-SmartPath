import type { StatusBadgeTone } from '@/components/ui/StatusBadge'
import { toApiError } from '@/lib/api/errors'
import type { ForumPost, ForumTopic } from './types'

export const FORUM_ATTACHMENT_EXTENSIONS = ['.pdf', '.txt', '.doc', '.docx', '.ppt', '.pptx', '.png', '.jpg', '.jpeg'] as const
export const FORUM_MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024

export interface ForumRoleFlags {
  admin: boolean
  officer: boolean
  lecturer: boolean
  student: boolean
  cr: boolean
}

export function forumError(error: unknown): string {
  return toApiError(error).message
}

export function formatForumDateTime(value?: string | null): string {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function formatForumDate(value?: string | null): string {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
}

export function formatForumBytes(value?: number | null): string {
  if (typeof value !== 'number') return '-'
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

export function forumLabel(value?: string | null): string {
  if (!value) return '-'
  return value.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function topicStatusTone(status: string): StatusBadgeTone {
  if (status === 'PUBLISHED') return 'success'
  if (status === 'PENDING_APPROVAL') return 'warning'
  if (status === 'CLOSED' || status === 'ARCHIVED') return 'neutral'
  if (status === 'DRAFT') return 'warning'
  return 'info'
}

export function postStatusTone(status: string): StatusBadgeTone {
  if (status === 'VISIBLE') return 'success'
  if (status === 'HIDDEN') return 'warning'
  if (status === 'REMOVED') return 'danger'
  return 'neutral'
}

export function reportStatusTone(status: string): StatusBadgeTone {
  if (status === 'PENDING') return 'warning'
  if (status === 'ACTION_TAKEN') return 'danger'
  if (status === 'REVIEWED') return 'info'
  if (status === 'DISMISSED') return 'neutral'
  return 'neutral'
}

export function canCreateForumTopic(flags: ForumRoleFlags): boolean {
  return flags.admin || flags.officer || flags.lecturer || flags.student
}

export function canManageUniversityWide(flags: ForumRoleFlags): boolean {
  return flags.admin || flags.officer
}

export function canModerateForumTopic(flags: ForumRoleFlags, topic: ForumTopic, courseIds: number[] = []): boolean {
  if (flags.admin || flags.officer) return true
  return flags.lecturer && topic.course !== null && courseIds.includes(topic.course)
}

export function canEditForumTopic(flags: ForumRoleFlags, topic: ForumTopic, userId?: number, courseIds: number[] = []): boolean {
  return canModerateForumTopic(flags, topic, courseIds) || topic.created_by === userId
}

export function canPostInForumTopic(flags: ForumRoleFlags, topic: ForumTopic, courseIds: number[] = []): boolean {
  if (topic.status === 'CLOSED' || topic.status === 'ARCHIVED') return flags.admin || flags.officer
  if (topic.is_locked) return flags.admin || flags.officer || canModerateForumTopic(flags, topic, courseIds)
  return true
}

export function canEditForumPost(flags: ForumRoleFlags, topic: ForumTopic, post: ForumPost, userId?: number, courseIds: number[] = []): boolean {
  const moderator = canModerateForumTopic(flags, topic, courseIds)
  if (moderator) return true
  return post.author === userId && !topic.is_locked
}

export function validateForumAttachment(file: File): string | null {
  const ext = file.name.includes('.') ? `.${file.name.split('.').pop()?.toLowerCase() ?? ''}` : ''
  if (!FORUM_ATTACHMENT_EXTENSIONS.includes(ext as (typeof FORUM_ATTACHMENT_EXTENSIONS)[number])) {
    return `Unsupported file type. Allowed: ${FORUM_ATTACHMENT_EXTENSIONS.join(', ')}`
  }
  if (file.size <= 0) return 'File is empty.'
  if (file.size > FORUM_MAX_ATTACHMENT_SIZE) return 'File exceeds the 10MB limit.'
  return null
}

export function filenameFromDisposition(value?: string | null, fallback = 'download'): string {
  if (!value) return fallback
  const match = /filename\*?=(?:UTF-8''|"?)([^";]+)/i.exec(value)
  if (!match?.[1]) return fallback
  try {
    return decodeURIComponent(match[1].replace(/"/g, '').trim()) || fallback
  } catch {
    return match[1].replace(/"/g, '').trim() || fallback
  }
}
