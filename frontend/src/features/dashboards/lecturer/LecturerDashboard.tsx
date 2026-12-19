import { useMemo } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { endpoints } from '@/lib/api/endpoints'
import type { AuthUser } from '@/features/auth/types'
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
  dayName,
  displayName,
  formatDate,
  formatDateTime,
  formatNumber,
  formatTime,
  humanize,
  statusLabel,
  statusTone,
  unwrapList,
  useDashboardQuery,
} from '../shared'
import type {
  AppointmentRecord,
  LecturerAssignmentRecord,
  NotificationRecord,
  OfficeHourBookingRecord,
  Paginated,
  ServiceRequest,
  TimetableEntry,
} from '../shared'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function LecturerDashboard() {
  const { user } = useAuth()
  const lecturer = user as AuthUser | null
  const userId = lecturer?.id

  const timetableQuery = useDashboardQuery<TimetableEntry[]>(
    [...dashboardKeys.timetable, 'lecturer'],
    () => dashboardApi.get<TimetableEntry[]>(endpoints.timetable.lecturer),
  )

  const assignmentsQuery = useDashboardQuery<Paginated<LecturerAssignmentRecord>>(
    [...dashboardKeys.lecturerAssignments, 'mine', userId ?? 'none'],
    () =>
      dashboardApi.getList<LecturerAssignmentRecord>(endpoints.academics.lecturerAssignments, {
        lecturer: userId ?? 0,
        is_active: true,
      }),
    { enabled: Boolean(userId) },
  )

  const appointmentsQuery = useDashboardQuery<Paginated<AppointmentRecord>>(
    [...dashboardKeys.appointments, 'mine', userId ?? 'none'],
    () => dashboardApi.getList<AppointmentRecord>(endpoints.appointments.appointments),
    { enabled: Boolean(userId) },
  )

  const requestsQuery = useDashboardQuery<Paginated<ServiceRequest>>(
    [...dashboardKeys.requests.list, 'assigned', userId ?? 'none'],
    () => dashboardApi.getList<ServiceRequest>(endpoints.requests.root),
    { enabled: Boolean(userId) },
  )

  const officeHourBookingsQuery = useDashboardQuery<OfficeHourBookingRecord[]>(
    [...dashboardKeys.officeHours, 'my-bookings'],
    () => dashboardApi.get<OfficeHourBookingRecord[]>(endpoints.officeHours.myBookings),
  )

  const notificationsQuery = useDashboardQuery<Paginated<NotificationRecord>>(
    [...dashboardKeys.notifications, 'list'],
    () => dashboardApi.getList<NotificationRecord>(endpoints.notifications.root),
  )

  const timetableEntries = useMemo(() => {
    const items = unwrapList(timetableQuery.data ?? [])
    return [...items].sort((a, b) => {
      if (a.day_of_week !== b.day_of_week) return a.day_of_week - b.day_of_week
      return a.start_time.localeCompare(b.start_time)
    })
  }, [timetableQuery.data])

  const assignments = useMemo(() => unwrapList(assignmentsQuery.data ?? []), [assignmentsQuery.data])
  const myAppointments = useMemo(
    () => unwrapList(appointmentsQuery.data ?? []).filter((item) => item.staff === userId),
    [appointmentsQuery.data, userId],
  )
  const myRequests = useMemo(
    () => unwrapList(requestsQuery.data ?? []).filter((item) => item.responsible_officer === userId),
    [requestsQuery.data, userId],
  )
  const officeHourBookings = useMemo(() => unwrapList(officeHourBookingsQuery.data ?? []), [officeHourBookingsQuery.data])
  const notifications = useMemo(() => unwrapList(notificationsQuery.data ?? []), [notificationsQuery.data])

  return (
    <DashboardPage
      description={`Welcome back, ${displayName(lecturer)}. Review your teaching schedule, assigned work, and student-facing follow-ups.`}
      eyebrow="Lecturer workspace"
      roles={['LECTURER']}
      title="Lecturer dashboard"
    >
      <MetricGrid
        items={[
          { label: 'Teaching entries', value: formatNumber(timetableEntries.length), hint: 'Published and draft timetable slots assigned to you.', tone: 'info' },
          { label: 'Active assignments', value: formatNumber(assignments.length), hint: 'Current course assignments for your lecturer account.', tone: 'success' },
          { label: 'Assigned appointments', value: formatNumber(myAppointments.length), hint: 'Appointments where you are the assigned staff member.', tone: 'warning' },
          { label: 'Assigned requests', value: formatNumber(myRequests.length), hint: 'Service requests routed to you as responsible officer.', tone: 'neutral' },
        ]}
      />

      <WorkflowNotice>
        Forwarded request responses remain visible to the class representative and student only after the class representative returns them.
      </WorkflowNotice>

      <DashboardGrid>
        <DashboardPanel<TimetableEntry[]>
          description="Your timetable entries sorted by day and start time."
          isEmpty={(data) => data.length === 0}
          query={timetableQuery}
          title="Teaching timetable"
          render={() => (
            <div className="space-y-3">
            <DashboardRecordList
              emptyDescription="No timetable entries are assigned to you."
              emptyTitle="No timetable entries"
              getKey={(item) => item.id}
              items={timetableEntries.slice(0, 6)}
              renderItem={(item) => (
                <DashboardRow
                  meta={`${dayName(item.day_of_week)} · ${formatTime(item.start_time)}-${formatTime(item.end_time)} · ${item.venue} · ${humanize(item.session_type)}`}
                  title={`${item.course_code} · ${item.course_name}`}
                  trailing={
                    <div className="flex items-center gap-2">
                      {item.is_published ? <StatusBadge tone="success">Published</StatusBadge> : <StatusBadge tone="warning">Unpublished</StatusBadge>}
                      <StatusBadge tone={statusTone(item.status)}>{statusLabel(item.status)}</StatusBadge>
                    </div>
                  }
                />
              )}
            />
            <a className="inline-flex text-sm font-medium text-accent hover:underline" href="/timetable">Open full timetable</a>
            </div>
          )}
        />

        <DashboardPanel<Paginated<LecturerAssignmentRecord>>
          description="Active course assignments linked to your account."
          isEmpty={(data) => unwrapList(data).length === 0}
          query={assignmentsQuery}
          title="My course assignments"
          render={() => (
            <DashboardRecordList
              emptyDescription="No active lecturer assignments were found."
              emptyTitle="No assignments"
              getKey={(item) => item.id}
              items={assignments}
              renderItem={(item) => (
                <DashboardRow
                  meta={`Course #${item.course} · Period #${item.academic_period}${item.class_group ? ` · Class group #${item.class_group}` : ''} · Assigned ${formatDate(item.assigned_at)}`}
                  title={`Assignment #${item.id}`}
                  trailing={<StatusBadge tone={item.is_active ? 'success' : 'neutral'}>{item.is_active ? 'Active' : 'Inactive'}</StatusBadge>}
                />
              )}
            />
          )}
        />

        <DashboardPanel<Paginated<AppointmentRecord>>
          description="Appointments assigned to you that need attention or tracking."
          isEmpty={(data) => unwrapList(data).filter((item) => item.staff === userId).length === 0}
          query={appointmentsQuery}
          title="Appointment queue"
          render={() => (
            <DashboardRecordList
              emptyDescription="No appointments are currently assigned to you."
              emptyTitle="No assigned appointments"
              getKey={(item) => item.id}
              items={myAppointments}
              renderItem={(item) => (
                <DashboardRow
                  meta={`${item.student_name} · ${item.appointment_date ? formatDate(item.appointment_date) : 'Date not set'}${item.start_time ? ` ${formatTime(item.start_time)}` : ''}${item.end_time ? `-${formatTime(item.end_time)}` : ''} · ${item.location || 'Location not set'} · ${humanize(item.meeting_method)}`}
                  title={item.purpose}
                  trailing={<StatusBadge tone={statusTone(item.status)}>{statusLabel(item.status)}</StatusBadge>}
                />
              )}
            />
          )}
        />

        <DashboardPanel<Paginated<ServiceRequest>>
          description="Service requests where you are the responsible officer."
          isEmpty={(data) => unwrapList(data).filter((item) => item.responsible_officer === userId).length === 0}
          query={requestsQuery}
          title="Requests assigned to me"
          render={() => (
            <DashboardRecordList
              emptyDescription="No service requests are assigned to you."
              emptyTitle="No assigned requests"
              getKey={(item) => item.id}
              items={myRequests}
              renderItem={(item) => (
                <DashboardRow
                  meta={`Submitted ${formatDateTime(item.submitted_at)} · Updated ${formatDateTime(item.updated_at)} · ${humanize(item.priority)} priority`}
                  title={item.subject}
                  trailing={<StatusBadge tone={statusTone(item.status)}>{statusLabel(item.status)}</StatusBadge>}
                />
              )}
            />
          )}
        />

        <DashboardPanel<OfficeHourBookingRecord[]>
          description="Student office-hour bookings from your schedules."
          isEmpty={(data) => unwrapList(data).length === 0}
          query={officeHourBookingsQuery}
          title="Office-hour bookings"
          render={() => (
            <DashboardRecordList
              emptyDescription="No office-hour bookings were found."
              emptyTitle="No office-hour bookings"
              getKey={(item) => item.id}
              items={officeHourBookings}
              renderItem={(item) => (
                <DashboardRow
                  meta={`${item.student_username} · ${item.course_code}${item.slot_detail ? ` · ${formatDate(item.slot_detail.date)} ${formatTime(item.slot_detail.start_time)}-${formatTime(item.slot_detail.end_time)}` : ' · Slot not set'}${item.student_question ? ` · ${item.student_question}` : ''}`}
                  title={`Booking #${item.id}`}
                  trailing={<StatusBadge tone={statusTone(item.status)}>{statusLabel(item.status)}</StatusBadge>}
                />
              )}
            />
          )}
        />

        <DashboardPanel<Paginated<NotificationRecord>>
          description="Recent notifications relevant to your account."
          isEmpty={(data) => unwrapList(data).length === 0}
          query={notificationsQuery}
          title="Notifications"
          render={() => (
            <DashboardRecordList
              emptyDescription="You have no notifications right now."
              emptyTitle="No notifications"
              getKey={(item) => item.id}
              items={notifications}
              renderItem={(item) => (
                <DashboardRow
                  meta={`${humanize(item.category)} · ${formatDateTime(item.created_at)}${item.delivery_status ? ` · ${humanize(item.delivery_status)}` : ''}`}
                  title={item.title}
                  trailing={<StatusBadge tone={item.is_read ? 'neutral' : 'info'}>{item.is_read ? 'Read' : 'Unread'}</StatusBadge>}
                />
              )}
            />
          )}
        />
      </DashboardGrid>
    </DashboardPage>
  )
}
