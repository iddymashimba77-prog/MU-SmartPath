import { Link } from 'react-router-dom'
import { CalendarDays, Lock, MessageSquare, Pin } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appPaths } from '@/routes/paths'
import type { ForumTopic } from '../types'
import { forumLabel, formatForumDate, topicStatusTone } from '../utils'

export function ForumTopicCard({
  topic,
  canEdit = false,
  canArchive = false,
  onEdit,
  onArchive,
  archivePending = false,
}: {
  topic: ForumTopic
  canEdit?: boolean
  canArchive?: boolean
  onEdit?: (topic: ForumTopic) => void
  onArchive?: (topic: ForumTopic) => void
  archivePending?: boolean
}) {
  return (
    <article className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link className="text-base font-semibold text-ink hover:text-accent hover:underline" to={`${appPaths.forum}/${topic.id}`}>
              {topic.title}
            </Link>
            <StatusBadge size="sm" tone={topicStatusTone(topic.status)}>{forumLabel(topic.status)}</StatusBadge>
            <StatusBadge size="sm">{forumLabel(topic.topic_type)}</StatusBadge>
            {topic.is_pinned ? <StatusBadge size="sm" tone="info" dot>Pinned</StatusBadge> : null}
            {topic.is_locked ? <StatusBadge size="sm" tone="warning">Locked</StatusBadge> : null}
          </div>
          {topic.description ? <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink-muted">{topic.description}</p> : null}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            <span>{topic.category_name || `Category #${topic.category}`}</span>
            <span>{topic.is_university_wide || !topic.course ? 'University-wide' : `Course ${topic.course_code || `#${topic.course}`}`}</span>
            {topic.academic_period ? <span>Period #{topic.academic_period}</span> : null}
            <span>By {topic.created_by_username || `User #${topic.created_by}`}</span>
            <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" aria-hidden="true" />{formatForumDate(topic.created_at)}</span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <MessageSquare className="size-4" aria-hidden="true" />
            <span>{topic.posts_count} post{topic.posts_count === 1 ? '' : 's'}</span>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {topic.is_pinned ? <Pin className="size-4 text-accent" aria-label="Pinned" /> : null}
            {topic.is_locked ? <Lock className="size-4 text-warning" aria-label="Locked" /> : null}
            {canEdit && onEdit ? <Button size="sm" variant="secondary" onClick={() => onEdit(topic)}>Edit</Button> : null}
            {canArchive && onArchive ? (
              <Button size="sm" variant="danger" loading={archivePending} onClick={() => onArchive(topic)}>Archive</Button>
            ) : null}
            <Link className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-semibold text-accent hover:bg-accent-soft" to={`${appPaths.forum}/${topic.id}`}>
              Open
            </Link>
          </div>
        </div>
      </div>
    </article>
  )
}
