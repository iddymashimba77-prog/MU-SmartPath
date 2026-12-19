import { useEffect, useState } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { EmptyState } from '@/components/ui/EmptyState'
import { Dialog } from '@/components/ui/Dialog'
import { useAuth } from '@/features/auth/useAuth'
import { useAcademicPeriods } from '@/features/academics/hooks/useAcademics'
import { DashboardErrorState } from '@/features/dashboards/shared/components'
import { toApiError } from '@/lib/api/errors'
import { ForumModerationQueue } from '../components/ForumModerationQueue'
import { ForumPagination } from '../components/ForumPagination'
import { ForumSkeleton } from '../components/ForumSkeleton'
import { ForumTopicCard } from '../components/ForumTopicCard'
import { ForumTopicForm } from '../components/ForumTopicForm'
import { useArchiveForumTopic, useCreateForumTopic, useForumAuthorizedCourses, useForumCategories, useForumReports, useForumTopics, useUpdateForumTopic } from '../hooks/useForum'
import type { ForumTopic, ForumTopicPayload, ListParams } from '../types'
import { canCreateForumTopic, canEditForumTopic, canManageUniversityWide, canModerateForumTopic, forumError, forumLabel } from '../utils'

export function ForumPage() {
  const { hasRole, user } = useAuth()
  const flags = {
    admin: hasRole('ADMIN'),
    officer: hasRole('OFFICER'),
    lecturer: hasRole('LECTURER'),
    student: hasRole('STUDENT'),
    cr: hasRole('CR'),
  }
  const canCreate = canCreateForumTopic(flags)
  const canUniversityWide = canManageUniversityWide(flags)
  const canManageStatus = flags.admin || flags.officer
  const showModeration = flags.admin || flags.officer || flags.lecturer

  const [page, setPage] = useState(1)
  const [reportPage, setReportPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [course, setCourse] = useState('')
  const [topicType, setTopicType] = useState('')
  const [academicPeriod, setAcademicPeriod] = useState('')
  const [status, setStatus] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<ForumTopic | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [actionError, setActionError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [archivePendingId, setArchivePendingId] = useState<number | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  const params: ListParams = { page }
  if (search) params.search = search
  if (category) params.category = category
  if (course) params.course = course
  if (topicType) params.topic_type = topicType
  if (academicPeriod) params.academic_period = academicPeriod
  if (canManageStatus && status) params.status = status

  const reportParams: ListParams = { page: reportPage }

  const categoriesQ = useForumCategories()
  const coursesQ = useForumAuthorizedCourses(canCreate)
  const periodsQ = useAcademicPeriods()
  const topicsQ = useForumTopics(params)
  const reportsQ = useForumReports(reportParams, showModeration)
  const createM = useCreateForumTopic()
  const updateM = useUpdateForumTopic()
  const archiveM = useArchiveForumTopic()

  const courseIds = (coursesQ.data ?? []).map((item) => item.id)
  const topics = topicsQ.data?.results ?? []
  const activeFilters = [search, category, course, topicType, academicPeriod, status].filter(Boolean).length

  function clearFilters() {
    setSearchInput('')
    setSearch('')
    setCategory('')
    setCourse('')
    setTopicType('')
    setAcademicPeriod('')
    setStatus('')
    setPage(1)
  }

  async function submitTopic(payload: ForumTopicPayload) {
    setActionError(null)
    setSuccessMessage(null)
    try {
      if (editing) {
        await updateM.mutateAsync({ id: editing.id, payload })
        setSuccessMessage('Discussion updated.')
      } else {
        await createM.mutateAsync(payload)
        setSuccessMessage('Discussion created.')
      }
      setCreateOpen(false)
      setEditing(null)
      setFieldErrors({})
    } catch (error) {
      const apiError = toApiError(error)
      setFieldErrors(apiError.fieldErrors)
      setActionError(apiError.message)
    }
  }

  async function archiveTopic(topic: ForumTopic) {
    if (!window.confirm(`Archive "${topic.title}"? This uses the backend archive workflow.`)) return
    setActionError(null)
    setSuccessMessage(null)
    setArchivePendingId(topic.id)
    try {
      await archiveM.mutateAsync({ id: topic.id, reason: 'Archived from forum management' })
      setSuccessMessage('Discussion archived.')
    } catch (error) {
      setActionError(forumError(error))
    } finally {
      setArchivePendingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Communication"
        title="Discussion Forum"
        description="Academic discussions, course questions, and peer replies. Backend permissions control visibility, posting, reactions, reports, and moderation."
        actions={canCreate ? <Button onClick={() => { setEditing(null); setFieldErrors({}); setActionError(null); setCreateOpen(true) }}>New discussion</Button> : undefined}
      />

      <Card title="Browse discussions" description="Search and filters are handled by the backend. General forum activity is not part of the official request or appointment workflow.">
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Input label="Search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Title, description, post content" />
          <Select
            label="Category"
            value={category}
            onChange={(event) => { setCategory(event.target.value); setPage(1) }}
            options={[{ value: '', label: 'All categories' }, ...(categoriesQ.data?.results ?? []).map((item) => ({ value: String(item.id), label: item.name }))]}
          />
          {coursesQ.data?.length ? (
            <Select
              label="Course"
              value={course}
              onChange={(event) => { setCourse(event.target.value); setPage(1) }}
              options={[{ value: '', label: 'All courses' }, ...(coursesQ.data ?? []).map((item) => ({ value: String(item.id), label: `${item.code} - ${item.name}` }))]}
            />
          ) : null}
          <Select
            label="Type"
            value={topicType}
            onChange={(event) => { setTopicType(event.target.value); setPage(1) }}
            options={[{ value: '', label: 'All types' }, ...['QUESTION', 'DISCUSSION', 'ANNOUNCEMENT'].map((value) => ({ value, label: forumLabel(value) }))]}
          />
          <Select
            label="Academic period"
            value={academicPeriod}
            onChange={(event) => { setAcademicPeriod(event.target.value); setPage(1) }}
            options={[{ value: '', label: 'All periods' }, ...(periodsQ.data?.results ?? []).map((item) => ({ value: String(item.id), label: item.name }))]}
          />
          {canManageStatus ? (
            <Select
              label="Status"
              value={status}
              onChange={(event) => { setStatus(event.target.value); setPage(1) }}
              options={[{ value: '', label: 'All statuses' }, ...['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED'].map((value) => ({ value, label: forumLabel(value) }))]}
            />
          ) : null}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" onClick={clearFilters}>Clear filters</Button>
          <span className="text-xs text-ink-muted">
            {activeFilters > 0 ? `${activeFilters} filter${activeFilters === 1 ? '' : 's'} active` : 'No active filters'}
          </span>
          {topicsQ.data ? <span className="ml-auto text-xs text-ink-muted">{topicsQ.data.count} discussion{topicsQ.data.count === 1 ? '' : 's'}</span> : null}
        </div>
      </Card>

      {actionError ? <p className="text-sm text-danger" role="alert">{actionError}</p> : null}
      {successMessage ? <p className="text-sm text-success" role="status">{successMessage}</p> : null}

      <Card title="Recent discussions" description="Pinned discussions appear first when returned by the backend.">
        {topicsQ.isLoading ? <ForumSkeleton /> : null}
        {topicsQ.error ? <DashboardErrorState error={topicsQ.error} onRetry={() => void topicsQ.refetch()} /> : null}
        {!topicsQ.isLoading && !topicsQ.error && topics.length === 0 ? (
          <EmptyState title="No discussions found" description="No discussions are available for your account and current filters." />
        ) : null}
        {!topicsQ.isLoading && !topicsQ.error && topics.length > 0 ? (
          <div className="space-y-3">
            {topics.map((topic) => (
              <ForumTopicCard
                key={topic.id}
                topic={topic}
                canEdit={canEditForumTopic(flags, topic, user?.id, courseIds)}
                canArchive={canModerateForumTopic(flags, topic, courseIds)}
                archivePending={archivePendingId === topic.id}
                onEdit={(value) => { setEditing(value); setFieldErrors({}); setActionError(null); setCreateOpen(true) }}
                onArchive={(value) => void archiveTopic(value)}
              />
            ))}
            <ForumPagination
              page={page}
              hasPrevious={Boolean(topicsQ.data?.previous)}
              hasNext={Boolean(topicsQ.data?.next)}
              onPrevious={() => setPage((current) => Math.max(1, current - 1))}
              onNext={() => setPage((current) => current + 1)}
            />
          </div>
        ) : null}
      </Card>

      {showModeration ? (
        <div className="space-y-3">
          <ForumModerationQueue
            reports={reportsQ.data?.results ?? []}
            isLoading={reportsQ.isLoading}
            error={reportsQ.error}
            onRetry={() => void reportsQ.refetch()}
          />
          <ForumPagination
            page={reportPage}
            hasPrevious={Boolean(reportsQ.data?.previous)}
            hasNext={Boolean(reportsQ.data?.next)}
            onPrevious={() => setReportPage((current) => Math.max(1, current - 1))}
            onNext={() => setReportPage((current) => current + 1)}
          />
        </div>
      ) : null}

      <Dialog
        open={createOpen || Boolean(editing)}
        onClose={() => { setCreateOpen(false); setEditing(null); setFieldErrors({}); setActionError(null) }}
        title={editing ? `Edit discussion #${editing.id}` : 'Create discussion'}
        description="Backend validates course access and topic permissions. Course-based discussions stay tied to your registered or assigned courses."
      >
        <ForumTopicForm
          key={editing ? `edit-${editing.id}` : 'create'}
          categories={categoriesQ.data?.results ?? []}
          courses={coursesQ.data ?? []}
          periods={(periodsQ.data?.results ?? []).map((item) => ({ id: item.id, name: item.name }))}
          initial={editing}
          flags={flags}
          canUniversityWide={canUniversityWide}
          backendErrors={fieldErrors}
          pending={createM.isPending || updateM.isPending}
          onSubmit={submitTopic}
          onCancel={() => { setCreateOpen(false); setEditing(null); setFieldErrors({}); setActionError(null) }}
        />
      </Dialog>
    </div>
  )
}
