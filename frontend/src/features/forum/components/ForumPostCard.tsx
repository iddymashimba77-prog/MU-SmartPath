import { useState } from 'react'
import { EyeOff, Flag, HelpCircle, MessageCircle, Pencil, ThumbsUp } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Textarea } from '@/components/ui/Textarea'
import { fieldErrorsFromZod, postFormSchema, reportFormSchema } from '../schemas/forumSchemas'
import { useHideForumPost, useReactToForumPost, useReportForumPost, useUpdateForumPost } from '../hooks/useForum'
import type { ForumPost, ForumReactionType, ForumTopic } from '../types'
import { canEditForumPost, canModerateForumTopic, canPostInForumTopic, forumError, forumLabel, formatForumDateTime, postStatusTone } from '../utils'
import type { ForumRoleFlags } from '../utils'
import { ForumAttachmentList } from './ForumAttachmentList'

export function ForumPostCard({
  post,
  topic,
  flags,
  courseIds,
  userId,
  isReply = false,
  onReply,
}: {
  post: ForumPost
  topic: ForumTopic
  flags: ForumRoleFlags
  courseIds: number[]
  userId?: number
  isReply?: boolean
  onReply?: (postId: number, authorUsername: string) => void
}) {
  const react = useReactToForumPost()
  const report = useReportForumPost()
  const update = useUpdateForumPost()
  const hide = useHideForumPost()
  const [reactionState, setReactionState] = useState<Partial<Record<ForumReactionType, boolean>>>({})
  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState('')
  const [reportDescription, setReportDescription] = useState('')
  const [reportErrors, setReportErrors] = useState<Record<string, string[]>>({})
  const [editOpen, setEditOpen] = useState(false)
  const [editContent, setEditContent] = useState(post.content)
  const [editErrors, setEditErrors] = useState<Record<string, string[]>>({})
  const [actionError, setActionError] = useState<string | null>(null)

  const moderator = canModerateForumTopic(flags, topic, courseIds)
  const canEdit = canEditForumPost(flags, topic, post, userId, courseIds)
  const canUpload = post.author === userId || moderator
  const canReply = !isReply && Boolean(onReply) && canPostInForumTopic(flags, topic, courseIds)

  async function onReact(reactionType: ForumReactionType) {
    setActionError(null)
    try {
      const result = await react.mutateAsync({ id: post.id, reactionType })
      setReactionState((current) => ({ ...current, [reactionType]: result.status === 'added' }))
    } catch (error) {
      setActionError(forumError(error))
    }
  }

  async function submitReport() {
    const parsed = reportFormSchema.safeParse({ reason: reportReason, description: reportDescription })
    if (!parsed.success) {
      setReportErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    setReportErrors({})
    setActionError(null)
    try {
      await report.mutateAsync({ id: post.id, payload: parsed.data })
      setReportOpen(false)
      setReportReason('')
      setReportDescription('')
    } catch (error) {
      setActionError(forumError(error))
    }
  }

  async function submitEdit() {
    const parsed = postFormSchema.safeParse({ content: editContent })
    if (!parsed.success) {
      setEditErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    setEditErrors({})
    setActionError(null)
    try {
      await update.mutateAsync({ id: post.id, content: parsed.data.content })
      setEditOpen(false)
    } catch (error) {
      setActionError(forumError(error))
    }
  }

  async function hidePost() {
    if (!window.confirm('Hide this post? Moderators can restore it through the report workflow.')) return
    setActionError(null)
    try {
      await hide.mutateAsync({ id: post.id, reason: 'Hidden by moderator' })
    } catch (error) {
      setActionError(forumError(error))
    }
  }

  return (
    <article className={`rounded-2xl border border-line bg-surface p-4 ${isReply ? 'ml-4 border-l-4 border-l-accent/40 sm:ml-8' : ''}`} id={`post-${post.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <span className="font-semibold text-ink">{post.author_username || `User #${post.author}`}</span>
          <span>·</span>
          <span>{formatForumDateTime(post.created_at)}</span>
          {post.edited_at ? <span>· edited {formatForumDateTime(post.edited_at)}</span> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {post.is_answer ? <StatusBadge size="sm" tone="success">Answer</StatusBadge> : null}
          {post.status !== 'VISIBLE' ? <StatusBadge size="sm" tone={postStatusTone(post.status)}>{forumLabel(post.status)}</StatusBadge> : null}
        </div>
      </div>

      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-ink">{post.content}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" loading={react.isPending} onClick={() => void onReact('LIKE')} aria-label="Like post">
          <ThumbsUp className="size-3.5" aria-hidden="true" />
          {reactionState.LIKE ? 'Liked' : 'Like'} {post.reaction_counts?.LIKE ?? 0}
        </Button>
        <Button size="sm" variant="secondary" loading={react.isPending} onClick={() => void onReact('HELPFUL')} aria-label="Mark post helpful">
          <HelpCircle className="size-3.5" aria-hidden="true" />
          {reactionState.HELPFUL ? 'Marked helpful' : 'Helpful'} {post.reaction_counts?.HELPFUL ?? 0}
        </Button>
        {canReply ? (
          <Button size="sm" variant="secondary" onClick={() => onReply?.(post.id, post.author_username)}>
            <MessageCircle className="size-3.5" aria-hidden="true" /> Reply
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" onClick={() => { setReportOpen(true); setActionError(null) }}>
          <Flag className="size-3.5" aria-hidden="true" /> Report
        </Button>
        {canEdit ? (
          <Button size="sm" variant="ghost" onClick={() => { setEditContent(post.content); setEditErrors({}); setEditOpen(true); setActionError(null) }}>
            <Pencil className="size-3.5" aria-hidden="true" /> Edit
          </Button>
        ) : null}
        {moderator ? (
          <Button size="sm" variant="danger" loading={hide.isPending} onClick={() => void hidePost()}>
            <EyeOff className="size-3.5" aria-hidden="true" /> Hide
          </Button>
        ) : null}
      </div>

      <ForumAttachmentList attachments={post.attachments ?? []} postId={post.id} canUpload={canUpload} />

      {post.replies?.length ? (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Replies</p>
          {post.replies.map((reply) => (
            <ForumPostCard
              key={reply.id}
              post={reply}
              topic={topic}
              flags={flags}
              courseIds={courseIds}
              userId={userId}
              isReply
            />
          ))}
        </div>
      ) : null}

      {actionError ? <p className="mt-3 text-sm text-danger" role="alert">{actionError}</p> : null}

      <Dialog open={reportOpen} onClose={() => setReportOpen(false)} title="Report post" description="Send this report to backend moderation. No local moderation is performed." actions={<><Button variant="secondary" onClick={() => setReportOpen(false)}>Cancel</Button><Button loading={report.isPending} disabled={report.isPending} onClick={() => void submitReport()}>Submit report</Button></>}>
        <div className="space-y-4">
          <Input label="Reason" value={reportReason} maxLength={100} onChange={(event) => setReportReason(event.target.value)} error={reportErrors.reason?.[0]} />
          <Textarea label="Description (optional)" value={reportDescription} onChange={(event) => setReportDescription(event.target.value)} error={reportErrors.description?.[0]} />
          <p className="text-xs text-ink-muted">Use this for inappropriate forum content. Official complaints and service requests must use the Requests module.</p>
        </div>
      </Dialog>

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} title="Edit post" description="Only your own posts and moderator edits are accepted by the backend." actions={<><Button variant="secondary" onClick={() => setEditOpen(false)}>Cancel</Button><Button loading={update.isPending} disabled={update.isPending} onClick={() => void submitEdit()}>Save post</Button></>}>
        <Textarea label="Content" value={editContent} onChange={(event) => setEditContent(event.target.value)} error={editErrors.content?.[0]} />
      </Dialog>
    </article>
  )
}
