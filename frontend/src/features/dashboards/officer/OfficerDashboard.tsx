import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useAuth } from '@/hooks/useAuth'
import { endpoints } from '@/lib/api/endpoints'
import { toApiError } from '@/lib/api/errors'
import {
  DashboardGrid,
  DashboardPage,
  DashboardPanel,
  DashboardRecordList,
  DashboardRow,
  MetricGrid,
  WorkflowNotice,
  dashboardApi,
  dashboardKeys,
  displayName,
  formatDateTime,
  formatNumber,
  formatPercent,
  humanize,
  priorityTone,
  statusLabel,
  statusTone,
  unwrapList,
  useDashboardQuery,
  useRequestWorkflowMutation,
} from '../shared'
import type {
  AnalyticsOverview,
  AppointmentRecord,
  CommunicationsAnalytics,
  NotificationRecord,
  OfficeHourBookingRecord,
  ServiceRequest,
} from '../shared'

export function OfficerDashboard() {
  const { user } = useAuth()
  const mutation = useRequestWorkflowMutation()
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [formErrors, setFormErrors] = useState<Record<number, string>>({})
  const [formSuccess, setFormSuccess] = useState<Record<number, string>>({})
  const [activeRequestId, setActiveRequestId] = useState<number | null>(null)

  const overviewQuery = useDashboardQuery<AnalyticsOverview>(dashboardKeys.admin.overview, () =>
    dashboardApi.get<AnalyticsOverview>(endpoints.analytics.overview),
  )

  const communicationsQuery = useDashboardQuery<CommunicationsAnalytics>(
    [...dashboardKeys.all, 'communications-analytics'],
    () => dashboardApi.get<CommunicationsAnalytics>(endpoints.analytics.communications),
  )

  const requestsQuery = useDashboardQuery<ServiceRequest[]>(
    dashboardKeys.requests.list,
    async () => unwrapList(await dashboardApi.getList<ServiceRequest>(endpoints.requests.root)),
  )

  const appointmentsQuery = useDashboardQuery<AppointmentRecord[]>(
    dashboardKeys.appointments,
    async () => unwrapList(await dashboardApi.getList<AppointmentRecord>(endpoints.appointments.appointments)),
  )

  const notificationsQuery = useDashboardQuery<NotificationRecord[]>(
    dashboardKeys.notifications,
    async () => unwrapList(await dashboardApi.getList<NotificationRecord>(endpoints.notifications.root)),
  )

  const officeHourBookingsQuery = useDashboardQuery<OfficeHourBookingRecord[]>(
    [...dashboardKeys.officeHours, 'my-bookings'],
    () => dashboardApi.get<OfficeHourBookingRecord[]>(endpoints.officeHours.myBookings),
  )

  const assignedRequests = (requestsQuery.data ?? []).filter((request) => request.responsible_officer === user?.id)
  const appointmentQueue = (appointmentsQuery.data ?? []).filter((appointment) => appointment.staff === user?.id)

  const handleRespond = (requestId: number) => {
    const responseText = (drafts[requestId] ?? '').trim()
    if (!responseText) {
      setFormErrors((current) => ({ ...current, [requestId]: 'Response text is required.' }))
      setFormSuccess((current) => ({ ...current, [requestId]: '' }))
      return
    }

    setActiveRequestId(requestId)
    setFormErrors((current) => ({ ...current, [requestId]: '' }))
    setFormSuccess((current) => ({ ...current, [requestId]: '' }))
    mutation.mutate(
      { action: 'respond', id: requestId, payload: { response_text: responseText } },
      {
        onSuccess: () => {
          setDrafts((current) => ({ ...current, [requestId]: '' }))
          setFormSuccess((current) => ({
            ...current,
            [requestId]: 'Response saved. The CR will return it to the student.',
          }))
          setActiveRequestId(null)
        },
        onError: (error) => {
          setFormErrors((current) => ({ ...current, [requestId]: toApiError(error).message }))
          setActiveRequestId(null)
        },
      },
    )
  }

  return (
    <DashboardPage
      description="Review assigned requests, appointments, and communication activity using verified officer data."
      eyebrow="Officer workspace"
      roles={['OFFICER']}
      title={`Welcome, ${displayName(user)}`}
    >
      <div className="space-y-5">
        <WorkflowNotice>
          Officer responses are not visible to students immediately. After you respond, the request returns to the CR for delivery to the student.
        </WorkflowNotice>

        <DashboardPanel<AnalyticsOverview>
          description="Current workload signals from analytics."
          isEmpty={() => false}
          query={overviewQuery}
          title="Overview"
          render={(data) => (
            <MetricGrid
              items={[
                { hint: 'Appointments awaiting action', label: 'Pending appointments', tone: 'warning', value: formatNumber(data.appointments.totals.pending) },
                { hint: 'Service requests in the system', label: 'Communications requests', tone: 'info', value: formatNumber(data.communications.requests.total) },
                { hint: 'Notifications with failed delivery', label: 'Failed notifications', tone: (data.communications.notifications.by_delivery_status.FAILED ?? 0) > 0 ? 'danger' : 'success', value: formatNumber(data.communications.notifications.by_delivery_status.FAILED ?? 0) },
                { hint: `Users: ${formatNumber(data.users.total_users)}`, label: 'Attendance percentage', tone: 'success', value: formatPercent(data.attendance.overall.attendance_percentage) },
              ]}
            />
          )}
        />

        <DashboardGrid>
          <DashboardPanel<ServiceRequest[]>
            description="Requests where you are the responsible officer."
            emptyDescription="No requests are currently assigned to you."
            emptyTitle="No assigned requests"
            isEmpty={(items) => items.length === 0}
            query={requestsQuery}
            title="Requests assigned to me"
            render={() => (
              <DashboardRecordList
                emptyDescription="No requests are currently assigned to you."
                emptyTitle="No assigned requests"
                getKey={(request) => request.id}
                items={assignedRequests}
                renderItem={(request) => {
                  const isPending = mutation.isPending && activeRequestId === request.id
                  const draft = drafts[request.id] ?? ''
                  const error = formErrors[request.id]
                  const success = formSuccess[request.id]
                  return (
                    <div className="space-y-3">
                      <DashboardRow
                        meta={
                          <div className="space-y-1">
                            <div>{request.description}</div>
                            <div>
                              Submitted {formatDateTime(request.submitted_at)} · Updated {formatDateTime(request.updated_at)}
                            </div>
                            <div>{request.responses.length} response{request.responses.length === 1 ? '' : 's'} recorded</div>
                          </div>
                        }
                        title={request.subject}
                        trailing={
                          <div className="flex items-center gap-2">
                            <StatusBadge size="sm" tone={priorityTone(request.priority)}>
                              {statusLabel(request.priority)}
                            </StatusBadge>
                            <StatusBadge dot size="sm" tone={statusTone(request.status)}>
                              {statusLabel(request.status)}
                            </StatusBadge>
                          </div>
                        }
                      />
                      <div className="space-y-2 rounded-xl border border-line bg-surface-soft p-3">
                        <label className="block text-sm font-medium text-ink-soft" htmlFor={`officer-response-${request.id}`}>
                          Response to CR
                        </label>
                        <textarea
                          className="min-h-24 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink shadow-sm transition placeholder:text-ink-muted hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15"
                          id={`officer-response-${request.id}`}
                          onChange={(event) => {
                            const value = event.target.value
                            setDrafts((current) => ({ ...current, [request.id]: value }))
                            if (formErrors[request.id]) {
                              setFormErrors((current) => ({ ...current, [request.id]: '' }))
                            }
                          }}
                          placeholder="Write the response for the CR to return to the student"
                          rows={3}
                          value={draft}
                        />
                        {error ? <p className="text-xs leading-5 text-danger" role="alert">{error}</p> : null}
                        {success ? <p className="text-xs leading-5 text-success">{success}</p> : null}
                        <div className="flex justify-end">
                          <Button
                            disabled={isPending || draft.trim().length === 0}
                            loading={isPending}
                            onClick={() => handleRespond(request.id)}
                            size="sm"
                          >
                            Send response
                          </Button>
                        </div>
                      </div>
                    </div>
                  )
                }}
              />
            )}
          />

          <DashboardPanel<AppointmentRecord[]>
            description="Appointments assigned to you."
            emptyDescription="No appointments are assigned to you."
            emptyTitle="No appointment queue"
            isEmpty={(items) => items.length === 0}
            query={appointmentsQuery}
            title="Appointment queue"
            render={() => (
              <DashboardRecordList
                emptyDescription="No appointments are assigned to you."
                emptyTitle="No appointment queue"
                getKey={(appointment) => appointment.id}
                items={appointmentQueue}
                renderItem={(appointment) => (
                  <DashboardRow
                    meta={`${appointment.student_name} · ${formatDateTime(appointment.requested_at)}${appointment.appointment_date ? ` · ${appointment.appointment_date}` : ''}${appointment.start_time ? ` ${appointment.start_time}` : ''}${appointment.location ? ` · ${appointment.location}` : ''}`}
                    title={appointment.purpose}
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

          <DashboardPanel<CommunicationsAnalytics>
            description="Request and notification delivery status."
            isEmpty={() => false}
            query={communicationsQuery}
            title="Communication status"
            render={(data) => (
              <div className="space-y-4">
                <MetricGrid
                  items={[
                    { label: 'Requests', tone: 'info', value: formatNumber(data.requests.total) },
                    { label: 'Notifications', tone: 'neutral', value: formatNumber(data.notifications.total) },
                    { label: 'Failed deliveries', tone: (data.notifications.by_delivery_status.FAILED ?? 0) > 0 ? 'danger' : 'success', value: formatNumber(data.notifications.by_delivery_status.FAILED ?? 0) },
                    { label: 'Failed logs', tone: data.notifications.failed_delivery_log_count > 0 ? 'warning' : 'success', value: formatNumber(data.notifications.failed_delivery_log_count) },
                  ]}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">Requests by status</p>
                    <div className="mt-2 space-y-2">
                      {Object.entries(data.requests.by_status).length === 0 ? (
                        <p className="text-sm text-ink-muted">No request status data.</p>
                      ) : (
                        Object.entries(data.requests.by_status).map(([key, value]) => (
                          <div className="flex items-center justify-between gap-3 text-sm" key={key}>
                            <span className="text-ink-muted">{statusLabel(key)}</span>
                            <StatusBadge size="sm" tone={statusTone(key)}>{formatNumber(Number(value))}</StatusBadge>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">Notifications by delivery</p>
                    <div className="mt-2 space-y-2">
                      {Object.entries(data.notifications.by_delivery_status).length === 0 ? (
                        <p className="text-sm text-ink-muted">No delivery status data.</p>
                      ) : (
                        Object.entries(data.notifications.by_delivery_status).map(([key, value]) => (
                          <div className="flex items-center justify-between gap-3 text-sm" key={key}>
                            <span className="text-ink-muted">{humanize(key)}</span>
                            <StatusBadge size="sm" tone={statusTone(key)}>{formatNumber(Number(value))}</StatusBadge>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
                {data.office_hours ? (
                  <div className="rounded-xl border border-line bg-surface-soft p-3 text-sm text-ink-muted">
                    Office hours: {formatNumber(data.office_hours.total_bookings)} bookings.
                  </div>
                ) : null}
                {data.announcements ? (
                  <div className="rounded-xl border border-line bg-surface-soft p-3 text-sm text-ink-muted">
                    Announcements: {formatNumber(data.announcements.total)} total.
                  </div>
                ) : null}
                {data.forum ? (
                  <div className="rounded-xl border border-line bg-surface-soft p-3 text-sm text-ink-muted">
                    Forum: {formatNumber(data.forum.topics)} topics, {formatNumber(data.forum.posts)} posts.
                  </div>
                ) : null}
              </div>
            )}
          />

          <DashboardPanel<OfficeHourBookingRecord[]>
            description="Your office-hour bookings."
            emptyDescription="No office-hour bookings were returned."
            emptyTitle="No office-hour bookings"
            isEmpty={(items) => items.length === 0}
            query={officeHourBookingsQuery}
            title="Office-hour bookings"
            render={(items) => (
              <DashboardRecordList
                getKey={(booking) => booking.id}
                items={items}
                renderItem={(booking) => (
                  <DashboardRow
                    meta={`${booking.student_username} · ${formatDateTime(booking.created_at)}${booking.student_question ? ` · ${booking.student_question}` : ''}`}
                    title={booking.course_code}
                    trailing={
                      <StatusBadge dot size="sm" tone={statusTone(booking.status)}>
                        {statusLabel(booking.status)}
                      </StatusBadge>
                    }
                  />
                )}
              />
            )}
          />

          <DashboardPanel<NotificationRecord[]>
            className="lg:col-span-2"
            description="Recent notifications delivered to your account."
            emptyDescription="No notifications were returned."
            emptyTitle="No notifications"
            isEmpty={(items) => items.length === 0}
            query={notificationsQuery}
            title="Notifications"
            render={(items) => (
              <DashboardRecordList
                getKey={(notification) => notification.id}
                items={items}
                renderItem={(notification) => (
                  <DashboardRow
                    meta={`${notification.message} · ${formatDateTime(notification.created_at)}`}
                    title={notification.title}
                    trailing={
                      <div className="flex items-center gap-2">
                        <StatusBadge size="sm" tone={notification.is_read ? 'neutral' : 'info'}>
                          {notification.is_read ? 'Read' : 'Unread'}
                        </StatusBadge>
                        <StatusBadge size="sm" tone={statusTone(notification.delivery_status)}>
                          {humanize(notification.delivery_status)}
                        </StatusBadge>
                      </div>
                    }
                  />
                )}
              />
            )}
          />
        </DashboardGrid>
      </div>
    </DashboardPage>
  )
}
