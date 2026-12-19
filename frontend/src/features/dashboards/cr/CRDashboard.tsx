import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useAuth } from '@/hooks/useAuth'
import { toApiError } from '@/lib/api/errors'
import { endpoints } from '@/lib/api/endpoints'
import {
  DashboardGrid,
  DashboardPage,
  DashboardPanel,
  DashboardRecordList,
  DashboardRow,
  MetricGrid,
  WorkflowNotice,
  dashboardApi,
  displayName,
  formatDateTime,
  formatNumber,
  humanize,
  priorityTone,
  statusLabel,
  statusTone,
  useDashboardQuery,
  useRequestWorkflowMutation,
} from '../shared'
import type {
  AppointmentRecord,
  ClassRepresentativeAssignment,
  NotificationRecord,
  Paginated,
  RequestCategory,
  ServiceRequest,
} from '../shared'

type ActionFeedback = { kind: 'success' | 'error'; message: string }

type RequestAction = 'crReview' | 'forward' | 'returnToStudent'

function RequestActions({
  request,
  pendingAction,
  isPending,
  feedback,
  onAction,
}: {
  request: ServiceRequest
  pendingAction: RequestAction | null
  isPending: boolean
  feedback?: ActionFeedback
  onAction: (
    requestId: number,
    action: RequestAction,
    payload: Record<string, unknown>,
  ) => Promise<void>
}) {
  const [note, setNote] = useState('')
  const [officerId, setOfficerId] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const canReview = request.status === 'SUBMITTED_TO_CR' || request.status === 'CR_REVIEW'
  const canReturn = request.status === 'RESPONDED'

  if (!canReview && !canReturn) {
    return feedback ? (
      <p className={feedback.kind === 'error' ? 'mt-3 text-xs text-danger' : 'mt-3 text-xs text-success'}>
        {feedback.message}
      </p>
    ) : null
  }

  const submit = async (action: RequestAction) => {
    setLocalError(null)
    const payload: Record<string, unknown> = {}
    const trimmedNote = note.trim()
    if (trimmedNote) payload.note = trimmedNote

    if (action === 'forward') {
      const parsed = Number(officerId)
      if (!Number.isInteger(parsed) || parsed <= 0) {
        setLocalError('Enter a positive responsible lecturer/officer user ID.')
        return
      }
      payload.responsible_officer_id = parsed
    }

    try {
      await onAction(request.id, action, payload)
      if (action === 'forward') setOfficerId('')
    } catch {
      return
    }
  }

  const busy = isPending
  const busyAction = busy ? pendingAction : null

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-line bg-surface-soft p-3">
      {canReview ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-ink-soft">Note (optional)</span>
              <textarea
                className="min-h-24 w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-sm text-ink shadow-sm transition placeholder:text-ink-muted hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
                disabled={busy}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Add a review note without changing the original request text"
                value={note}
              />
            </label>
            <Input
              disabled={busy}
              helperText="Use the verified responsible lecturer/officer user ID. No staff directory is loaded here."
              label="Responsible lecturer/officer user ID"
              min={1}
              onChange={(event) => setOfficerId(event.target.value)}
              placeholder="e.g. 12"
              type="number"
              value={officerId}
            />
          </div>
          {localError ? <p className="text-xs leading-5 text-danger">{localError}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              loading={busyAction === 'crReview'}
              onClick={() => void submit('crReview')}
              size="sm"
              variant="secondary"
            >
              Mark reviewed
            </Button>
            <Button
              disabled={busy}
              loading={busyAction === 'forward'}
              onClick={() => void submit('forward')}
              size="sm"
            >
              Forward
            </Button>
          </div>
        </>
      ) : null}
      {canReturn ? (
        <>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-ink-soft">Return note (optional)</span>
            <textarea
              className="min-h-20 w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-sm text-ink shadow-sm transition placeholder:text-ink-muted hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
              disabled={busy}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Add context before returning the response to the student"
              value={note}
            />
          </label>
          <Button
            disabled={busy}
            loading={busyAction === 'returnToStudent'}
            onClick={() => void submit('returnToStudent')}
            size="sm"
          >
            Return to student
          </Button>
        </>
      ) : null}
      {feedback ? (
        <p className={feedback.kind === 'error' ? 'text-xs leading-5 text-danger' : 'text-xs leading-5 text-success'}>
          {feedback.message}
        </p>
      ) : null}
    </div>
  )
}

export function CRDashboard() {
  const { user } = useAuth()
  const mutation = useRequestWorkflowMutation()
  const [feedbackById, setFeedbackById] = useState<Record<number, ActionFeedback>>({})

  const requestsQuery = useDashboardQuery<Paginated<ServiceRequest>>(['dashboards', 'requests', 'cr'], () =>
    dashboardApi.getList<ServiceRequest>(endpoints.requests.root),
  )
  const appointmentsQuery = useDashboardQuery<Paginated<AppointmentRecord>>(['dashboards', 'appointments', 'cr'], () =>
    dashboardApi.getList<AppointmentRecord>(endpoints.appointments.appointments),
  )
  const assignmentsQuery = useDashboardQuery<Paginated<ClassRepresentativeAssignment>>(['dashboards', 'class-representatives', 'cr'], () =>
    dashboardApi.getList<ClassRepresentativeAssignment>(endpoints.leadership.classRepresentatives),
  )
  const notificationsQuery = useDashboardQuery<Paginated<NotificationRecord>>(['dashboards', 'notifications', 'cr'], () =>
    dashboardApi.getList<NotificationRecord>(endpoints.notifications.root),
  )
  const categoriesQuery = useDashboardQuery<Paginated<RequestCategory>>(['dashboards', 'requests', 'categories', 'cr'], () =>
    dashboardApi.getList<RequestCategory>(endpoints.requests.categories),
  )

  const requests = useMemo(() => requestsQuery.data?.results ?? [], [requestsQuery.data])
  const appointments = useMemo(() => appointmentsQuery.data?.results ?? [], [appointmentsQuery.data])
  const assignments = useMemo(() => assignmentsQuery.data?.results ?? [], [assignmentsQuery.data])

  const awaitingAction = useMemo(
    () => requests.filter((request) => request.status === 'SUBMITTED_TO_CR' || request.status === 'CR_REVIEW'),
    [requests],
  )

  const myActiveAssignments = useMemo(
    () => assignments.filter((assignment) => assignment.is_active && assignment.user === user?.id),
    [assignments, user?.id],
  )

  const handleAction = async (
    requestId: number,
    action: RequestAction,
    payload: Record<string, unknown>,
  ) => {
    setFeedbackById((current) => {
      const next = { ...current }
      delete next[requestId]
      return next
    })
    try {
      await mutation.mutateAsync({ action, id: requestId, payload })
      const message =
        action === 'crReview'
          ? 'Request marked as reviewed.'
          : action === 'forward'
            ? 'Request forwarded to the responsible officer.'
            : 'Response returned to the student.'
      setFeedbackById((current) => ({ ...current, [requestId]: { kind: 'success', message } }))
    } catch (error) {
      const message = toApiError(error).message
      setFeedbackById((current) => ({ ...current, [requestId]: { kind: 'error', message } }))
      throw error
    }
  }

  return (
    <DashboardPage
      description={`Review and route student requests for ${displayName(user)}.`}
      eyebrow="CR workspace"
      roles={['CR']}
      title="Class representative dashboard"
    >
      <div className="space-y-5">
        <WorkflowNotice>
          Workflow: students submit requests to the class representative for review. CR can mark reviewed, forward to a responsible lecturer/officer, or return a response to the student. CR forwards without changing the original student text.
          {' '}<a className="font-medium text-accent hover:underline" href="/timetable">Open class timetable</a>.
        </WorkflowNotice>

        <MetricGrid
          items={[
            {
              label: 'Scoped requests',
              value: formatNumber(requestsQuery.data?.count ?? requests.length),
              hint: 'Requests visible to this CR account',
              tone: 'info',
            },
            {
              label: 'Scoped appointments',
              value: formatNumber(appointmentsQuery.data?.count ?? appointments.length),
              hint: 'Appointments routed through CR scope',
              tone: 'neutral',
            },
            {
              label: 'Awaiting CR action',
              value: formatNumber(awaitingAction.length),
              hint: 'Submitted to CR or in CR review',
              tone: awaitingAction.length > 0 ? 'warning' : 'success',
            },
            {
              label: 'My active assignments',
              value: formatNumber(myActiveAssignments.length),
              hint: 'Active CR assignments for your account',
              tone: myActiveAssignments.length > 0 ? 'success' : 'neutral',
            },
          ]}
        />

        <DashboardGrid>
          <DashboardPanel<Paginated<ClassRepresentativeAssignment>>
            description="Your class representative assignments (from verified leadership records)."
            emptyDescription="No CR assignment records were found."
            emptyTitle="No CR assignments"
            isEmpty={(data) => (data.results ?? []).filter((a) => a.user === user?.id).length === 0}
            query={assignmentsQuery}
            title="My CR assignment"
            render={(data) => (
              <DashboardRecordList
                emptyDescription="No CR assignment records were found for your account."
                emptyTitle="No CR assignments"
                getKey={(a) => a.id}
                items={(data.results ?? []).filter((a) => a.user === user?.id)}
                renderItem={(a) => (
                  <DashboardRow
                    meta={`Class group #${a.class_group} · Period #${a.academic_period} · ${a.start_date} → ${a.end_date || 'present'}`}
                    title={`Assignment #${a.id}`}
                    trailing={<StatusBadge dot size="sm" tone={a.is_active ? 'success' : 'neutral'}>{a.is_active ? 'Active' : 'Inactive'}</StatusBadge>}
                  />
                )}
              />
            )}
          />
          <DashboardPanel<Paginated<ServiceRequest>>
            description="Requests that need CR review or forwarding. Original student text is shown as submitted."
            emptyDescription="No requests currently need CR action."
            emptyTitle="No requests awaiting CR action"
            isEmpty={(data) => data.results.filter((request) => request.status === 'SUBMITTED_TO_CR' || request.status === 'CR_REVIEW' || request.status === 'RESPONDED').length === 0}
            query={requestsQuery}
            title="Requests requiring CR action"
            render={(data) => {
              const items = data.results.filter(
                (request) =>
                  request.status === 'SUBMITTED_TO_CR' ||
                  request.status === 'CR_REVIEW' ||
                  request.status === 'RESPONDED',
              )
              return (
                <DashboardRecordList
                  emptyDescription="No requests currently need CR action."
                  emptyTitle="No requests awaiting CR action"
                  getKey={(request) => request.id}
                  items={items}
                  renderItem={(request) => {
                    const pending = mutation.isPending && mutation.variables?.id === request.id
                    const pendingAction = pending ? (mutation.variables?.action as RequestAction) : null
                    return (
                      <div>
                        <DashboardRow
                          meta={
                            <div className="space-y-1">
                              <p>
                                Submitted {formatDateTime(request.submitted_at)} · Request #{request.id}
                              </p>
                              <p className="whitespace-pre-wrap break-words text-ink-soft">{request.description}</p>
                              <p>Original subject: {request.original_subject}</p>
                              <p className="whitespace-pre-wrap break-words">
                                Original description: {request.original_description}
                              </p>
                            </div>
                          }
                          title={request.subject}
                          trailing={
                            <div className="flex items-center gap-2">
                              <StatusBadge size="sm" tone={priorityTone(request.priority)}>
                                {humanize(request.priority)}
                              </StatusBadge>
                              <StatusBadge dot size="sm" tone={statusTone(request.status)}>
                                {statusLabel(request.status)}
                              </StatusBadge>
                            </div>
                          }
                        />
                        <RequestActions
                          feedback={feedbackById[request.id]}
                          isPending={pending}
                          onAction={handleAction}
                          pendingAction={pendingAction}
                          request={request}
                        />
                      </div>
                    )
                  }}
                />
              )
            }}
          />

          <DashboardPanel<Paginated<AppointmentRecord>>
            description="Appointments visible in the CR-scoped queue."
            emptyDescription="No appointments are available in the current CR scope."
            emptyTitle="No appointments in queue"
            isEmpty={(data) => data.results.length === 0}
            query={appointmentsQuery}
            title="Appointment queue"
            render={(data) => (
              <DashboardRecordList
                emptyDescription="No appointments are available in the current CR scope."
                emptyTitle="No appointments in queue"
                getKey={(appointment) => appointment.id}
                items={data.results}
                renderItem={(appointment) => (
                  <DashboardRow
                    meta={`${appointment.student_name} with ${appointment.staff_name} · ${formatDateTime(
                      appointment.requested_at,
                    )}${appointment.appointment_date ? ` · Appointment ${appointment.appointment_date}` : ''}${
                      appointment.start_time ? ` ${appointment.start_time.slice(0, 5)}` : ''
                    }${appointment.location ? ` · ${appointment.location}` : ''}`}
                    title={appointment.purpose || `Appointment #${appointment.id}`}
                    trailing={
                      <StatusBadge dot size="sm" tone={statusTone(appointment.status)}>
                        {statusLabel(appointment.status)}
                      </StatusBadge>
                    }
                  />
                )}
              />
            )}
          />
        </DashboardGrid>

        <DashboardGrid>
          <DashboardPanel<Paginated<ClassRepresentativeAssignment>>
            description="Class representative assignments returned by the backend for your account context."
            emptyDescription="No class representative assignments were found."
            emptyTitle="No assignments"
            isEmpty={(data) => data.results.length === 0}
            query={assignmentsQuery}
            title="My class representative assignments"
            render={(data) => (
              <DashboardRecordList
                emptyDescription="No class representative assignments were found."
                emptyTitle="No assignments"
                getKey={(assignment) => assignment.id}
                items={data.results}
                renderItem={(assignment) => {
                  const mine = assignment.user === user?.id
                  return (
                    <DashboardRow
                      meta={`User ${assignment.user} · Class group ${assignment.class_group} · Academic period ${assignment.academic_period} · Start ${formatDateTime(
                        assignment.start_date,
                      )}${assignment.end_date ? ` · End ${formatDateTime(assignment.end_date)}` : ''}`}
                      title={
                        <span className="flex items-center gap-2">
                          <span>{`Assignment #${assignment.id}`}</span>
                          {mine ? (
                            <StatusBadge size="sm" tone="info">
                              Current user
                            </StatusBadge>
                          ) : null}
                        </span>
                      }
                      trailing={
                        <StatusBadge dot size="sm" tone={assignment.is_active ? 'success' : 'neutral'}>
                          {assignment.is_active ? 'Active' : 'Inactive'}
                        </StatusBadge>
                      }
                    />
                  )
                }}
              />
            )}
          />

          <DashboardPanel<Paginated<NotificationRecord>>
            description="Recent notifications for this account."
            emptyDescription="No notifications were returned."
            emptyTitle="No notifications"
            isEmpty={(data) => data.results.length === 0}
            query={notificationsQuery}
            title="Notifications"
            render={(data) => (
              <div className="space-y-3">
                <DashboardRecordList
                  emptyDescription="No notifications were returned."
                  emptyTitle="No notifications"
                  getKey={(notification) => notification.id}
                  items={data.results}
                  renderItem={(notification) => (
                    <DashboardRow
                      meta={`${humanize(notification.category)} · ${formatDateTime(notification.created_at)}${notification.is_read ? '' : ' · Unread'}`}
                      title={notification.title}
                      trailing={
                        <StatusBadge size="sm" tone={notification.is_read ? 'neutral' : 'warning'}>
                          {notification.is_read ? 'Read' : 'Unread'}
                        </StatusBadge>
                      }
                    />
                  )}
                />
                <a className="inline-flex text-sm font-medium text-accent hover:underline" href="/notifications">Open all notifications</a>
              </div>
            )}
          />
        </DashboardGrid>

        <DashboardPanel<Paginated<RequestCategory>>
          description="Request categories available in the system."
          emptyDescription="No request categories were returned."
          emptyTitle="No categories"
          isEmpty={(data) => data.results.length === 0}
          query={categoriesQuery}
          title="Request categories"
          render={(data) => (
            <DashboardRecordList
              emptyDescription="No request categories were returned."
              emptyTitle="No categories"
              getKey={(category) => category.id}
              items={data.results}
              renderItem={(category) => (
                <DashboardRow
                  meta={category.description || 'No description provided.'}
                  title={category.name}
                  trailing={
                    <StatusBadge size="sm" tone={category.is_active ? 'success' : 'neutral'}>
                      {category.is_active ? 'Active' : 'Inactive'}
                    </StatusBadge>
                  }
                />
              )}
            />
          )}
        />
      </div>
    </DashboardPage>
  )
}
