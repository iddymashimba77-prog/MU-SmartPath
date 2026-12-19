import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Lock, Pin } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { LoadingState } from '@/components/ui/LoadingState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Textarea } from '@/components/ui/Textarea'
import { useAuth } from '@/features/auth/useAuth'
import { useAcademicPeriods } from '@/features/academics/hooks/useAcademics'
import { DashboardErrorState } from '@/features/dashboards/shared/components'
import { EmptyState } from '@/components/ui/EmptyState'
import { NotFoundPage } from '@/routes/pages/NotFoundPage'
import { appPaths } from '@/routes/paths'
import { toApiError } from '@/lib/api/errors'
import { ForumPostCard } from '../components/ForumPostCard'
import { ForumTopicForm } from '../components/ForumTopicForm'
import {
  useArchiveForumTopic,
  useCloseForumTopic,
  useCreateForumPost,
  useForumAuthorizedCourses,
  useForumCategories,
  useForumTopic,
  useLockForumTopic,
  usePinForumTopic,
  useTopicPosts,
  useUpdateForumTopic,
} from '../hooks/useForum'
import { fieldErrorsFromZod, postFormSchema } from '../schemas/forumSchemas'
import type { ForumTopic, ForumTopicPayload } from '../types'
import {
  canCreateForumTopic,
  canEditForumTopic,
  canManageUniversityWide,
  canModerateForumTopic,
  canPostInForumTopic,
  forumError,
  forumLabel,
  formatForumDate,
  topicStatusTone,
} from '../utils'
import type { ForumRoleFlags } from '../utils'

function confirmWithReason(message: string): string | null {
  if (!window.confirm(message)) return null
  return window.prompt('Moderation reason (optional)', 'Moderated from forum') ?? ''
}

export function ForumDetailPage() {
  const params = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, hasRole } = useAuth()
  const rawId = Number(params.discussionId)
  const discussionId = Number.isInteger(rawId) && rawId > 0 ? rawId : null

  const flags: ForumRoleFlags = {
    admin: hasRole('ADMIN'),
    officer: hasRole('OFFICER'),
    lecturer: hasRole('LECTURER'),
    student: hasRole('STUDENT'),
    cr: hasRole('CR'),
  }

  const [content, setContent] = useState('')
  const [replyTo, setReplyTo] = useState<{ id: number; username: string } | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [actionError, setActionError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [backendErrors, setBackendErrors] = useState<Record<string, string[]>>({})

  const topicQ = useForumTopic(discussionId)
  const postsQ = useTopicPosts(discussionId, Boolean(topicQ.data))
  const coursesQ = useForumAuthorizedCourses(canCreateForumTopic(flags))
  const categoriesQ = useForumCategories()
  const periodsQ = useAcademicPeriods()
  const createPostM = useCreateForumPost()
  const updateTopicM = useUpdateForumTopic()
  const closeM = useCloseForumTopic()
  const lockM = useLockForumTopic()
  const pinM = usePinForumTopic()
  const archiveM = useArchiveForumTopic()

  const topic = topicQ.data
  const courseIds = (coursesQ.data ?? []).map((item) => item.id)
  const moderator = topic ? canModerateForumTopic(flags, topic, courseIds) : false
  const canEdit = topic ? canEditForumTopic(flags, topic, user?.id, courseIds) : false
  const canPost = topic ? canPostInForumTopic(flags, topic, courseIds) : false
  const posts = postsQ.data ?? []
  const actionPending = closeM.isPending || lockM.isPending || pinM.isPending || archiveM.isPending

  useEffect(() => {
    if (!location.hash || postsQ.isLoading) return
    const timer = setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView(), 100)
    return () => clearTimeout(timer)
  }, [location.hash, postsQ.isLoading, postsQ.data])

  if (!discussionId) {
    return <NotFoundPage />
  }

  async function submitReply(event: FormEvent) {
    event.preventDefault()
    const parsed = postFormSchema.safeParse({ content })
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    setFieldErrors({})
    setActionError(null)
    setSuccessMessage(null)
    try {
      await createPostM.mutateAsync({
        topicId: discussionId as number,
        payload: { content: parsed.data.content, parent_post: replyTo?.id },
      })
      setContent('')
      setReplyTo(null)
      setSuccessMessage(replyTo ? `Reply sent to ${replyTo.username}.` : 'Post added.')
    } catch (error) {
      const apiError = toApiError(error)
      setFieldErrors(apiError.fieldErrors)
      setActionError(apiError.message)
    }
  }

  async function saveTopic(payload: ForumTopicPayload) {
    if (!topic) return
    setBackendErrors({})
    setActionError(null)
    try {
      await updateTopicM.mutateAsync({ id: topic.id, payload })
      setEditing(false)
      setSuccessMessage('Discussion updated.')
    } catch (error) {
      const apiError = toApiError(error)
      setBackendErrors(apiError.fieldErrors)
      setActionError(apiError.message)
    }
  }

  async function runModeration(
    run: (id: number, reason: string) => Promise<unknown>,
    message: string,
    success: string,
  ) {
    const reason = confirmWithReason(message)
    if (reason === null || !topic) return
    setActionError(null)
    setSuccessMessage(null)
    try {
      await run(topic.id, reason)
      setSuccessMessage(success)
    } catch (error) {
      setActionError(forumError(error))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Discussion Forum"
        title={topic?.title ?? 'Discussion'}
        description={topic?.description || 'Topic details, posts, replies, attachments, and backend-enforced moderation.'}
        actions={<Button variant="secondary" onClick={() => navigate(appPaths.forum)}><ArrowLeft className="size-4" aria-hidden="true" /> Back to forum</Button>}
      />

      {topicQ.isLoading ? <LoadingState label="Loading discussion" /> : null}
      {topicQ.error ? <DashboardErrorState error={topicQ.error} onRetry={() => void topicQ.refetch()} /> : null}
      {topic ? (
        <Card
          title="Topic overview"
          description={`Created by ${topic.created_by_username || `User #${topic.created_by}`} on ${formatForumDate(topic.created_at)}.`}
          actions={
            <div className="flex flex-wrap justify-end gap-2">
              <StatusBadge tone={topicStatusTone(topic.status)}>{forumLabel(topic.status)}</StatusBadge>
              <StatusBadge>{forumLabel(topic.topic_type)}</StatusBadge>
              {topic.is_pinned ? <StatusBadge tone="info">Pinned</StatusBadge> : null}
              {topic.is_locked ? <StatusBadge tone="warning">Locked</StatusBadge> : null}
            </div>
          }
        >
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-muted">
            <span>{topic.category_name || `Category #${topic.category}`}</span>
            <span>{topic.is_university_wide || !topic.course ? 'University-wide' : `Course ${topic.course_code || `#${topic.course}`}`}</span>
            {topic.academic_period ? <span>Period #{topic.academic_period}</span> : null}
            <span>{topic.posts_count} post{topic.posts_count === 1 ? '' : 's'}</span>
          </div>
          {moderator || canEdit ? (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
              {canEdit ? <Button size="sm" variant="secondary" onClick={() => { setBackendErrors({}); setEditing(true) }}>Edit topic</Button> : null}
              {moderator && topic.status !== 'CLOSED' && topic.status !== 'ARCHIVED' ? (
                <Button size="sm" variant="secondary" loading={closeM.isPending} disabled={actionPending} onClick={() => void runModeration((id, reason) => closeM.mutateAsync({ id, reason }), 'Close this topic? New posts and replies will be blocked.', 'Topic closed.')}>Close topic</Button>
              ) : null}
              {moderator && !topic.is_locked ? (
                <Button size="sm" variant="secondary" loading={lockM.isPending} disabled={actionPending} onClick={() => void runModeration((id, reason) => lockM.mutateAsync({ id, reason }), 'Lock this topic? Assigned lecturers and admins/officers can still post.', 'Topic locked.')}><Lock className="size-3.5" aria-hidden="true" /> Lock topic</Button>
              ) : null}
              {moderator ? (
                <Button size="sm" variant="secondary" loading={pinM.isPending} disabled={actionPending} onClick={() => void runModeration((id, reason) => pinM.mutateAsync({ id, isPinned: !topic.is_pinned, reason }), topic.is_pinned ? 'Unpin this topic?' : 'Pin this topic?', topic.is_pinned ? 'Topic unpinned.' : 'Topic pinned.')}><Pin className="size-3.5" aria-hidden="true" /> {topic.is_pinned ? 'Unpin' : 'Pin'}</Button>
              ) : null}
              {moderator && topic.status !== 'ARCHIVED' ? (
                <Button size="sm" variant="danger" loading={archiveM.isPending} disabled={actionPending} onClick={() => void runModeration((id, reason) => archiveM.mutateAsync({ id, reason }), 'Archive this topic? Backend moderation rules apply.', 'Topic archived.')}>Archive topic</Button>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}

      {actionError ? <p className="text-sm text-danger" role="alert">{actionError}</p> : null}
      {successMessage ? <p className="text-sm text-success" role="status">{successMessage}</p> : null}

      {topic && canPost ? (
        <Card title={replyTo ? `Reply to ${replyTo.username}` : 'Add a post'} description={replyTo ? 'Replies are limited to one level by backend thread rules.' : 'Posting is allowed only when backend topic visibility and status rules permit it.'}>
          <form className="space-y-3" onSubmit={(event) => void submitReply(event)} id="forum-reply-composer">
            {replyTo ? (
              <div className="flex items-center justify-between rounded-xl bg-surface-muted px-3 py-2 text-xs text-ink-muted">
                <span>Replying to {replyTo.username}</span>
                <Button size="sm" variant="ghost" onClick={() => setReplyTo(null)}>Cancel reply</Button>
              </div>
            ) : null}
            <Textarea label="Content" value={content} onChange={(event) => setContent(event.target.value)} error={fieldErrors.content?.[0] ?? fieldErrors.form?.[0]} />
            <div className="flex justify-end">
              <Button type="submit" loading={createPostM.isPending} disabled={createPostM.isPending}>{replyTo ? 'Send reply' : 'Post'}</Button>
            </div>
          </form>
        </Card>
      ) : null}
      {topic && !canPost ? (
        <Card title="Posting unavailable" description="This topic is closed, archived, or locked, or your account does not have posting permission under backend rules.">
          <p className="text-sm text-ink-muted">Existing posts remain visible according to backend visibility rules.</p>
        </Card>
      ) : null}

      <Card title="Posts" description="Reports, reactions, attachments, editing, and hiding use backend endpoints and permissions.">
        {postsQ.isLoading ? <LoadingState label="Loading posts" /> : null}
        {postsQ.error ? <DashboardErrorState error={postsQ.error} onRetry={() => void postsQ.refetch()} /> : null}
        {!postsQ.isLoading && !postsQ.error && posts.length === 0 ? (
          <EmptyState title="No posts yet" description="No posts are available for this topic under your account's visibility rules." />
        ) : null}
        {!postsQ.isLoading && !postsQ.error && posts.length > 0 && topic ? (
          <div className="space-y-4">
            {posts.map((post) => (
              <ForumPostCard
                key={post.id}
                post={post}
                topic={topic}
                flags={flags}
                courseIds={courseIds}
                userId={user?.id}
                onReply={canPost ? (postId, username) => { setReplyTo({ id: postId, username }); setTimeout(() => document.getElementById('forum-reply-composer')?.scrollIntoView({ behavior: 'smooth' }), 0) } : undefined}
              />
            ))}
          </div>
        ) : null}
      </Card>

      <Dialog
        open={editing && Boolean(topic)}
        onClose={() => { setEditing(false); setBackendErrors({}); setActionError(null) }}
        title="Edit discussion"
        description="Backend validates ownership, course access, and topic permissions."
      >
        {topic ? (
          <ForumTopicForm
            key={`edit-${topic.id}`}
            categories={categoriesQ.data?.results ?? []}
            courses={coursesQ.data ?? []}
            periods={(periodsQ.data?.results ?? []).map((item) => ({ id: item.id, name: item.name }))}
            initial={topic as ForumTopic}
            flags={flags}
            canUniversityWide={canManageUniversityWide(flags)}
            backendErrors={backendErrors}
            pending={updateTopicM.isPending}
            onSubmit={saveTopic}
            onCancel={() => { setEditing(false); setBackendErrors({}); setActionError(null) }}
          />
        ) : null}
      </Dialog>
    </div>
  )
}
