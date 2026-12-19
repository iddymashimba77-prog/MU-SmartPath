import { useMemo } from 'react'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useAuth } from '@/hooks/useAuth'
import { endpoints } from '@/lib/api/endpoints'
import { appPaths } from '@/routes/paths'
import {
  DashboardGrid,
  DashboardPage,
  DashboardPanel,
  DashboardRecordList,
  DashboardRow,
  MetricGrid,
  WorkflowNotice,
  dayName,
  dashboardKeys,
  displayName,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatTime,
  humanize,
  statusLabel,
  statusTone,
  unwrapList,
  useDashboardQuery,
  dashboardApi,
} from '@/features/dashboards/shared'
import type {
  AttendanceRecord,
  AttendanceSummary,
  CourseSummary,
  EventRegistrationRecord,
  NotificationRecord,
  Paginated,
  ServiceRequest,
  StudyPlannerDashboardData,
  TimetableEntry,
} from '@/features/dashboards/shared'

export function StudentDashboard() {
  const { user } = useAuth()

  const myCoursesQuery = useDashboardQuery<CourseSummary[]>(
    [...dashboardKeys.library, 'my-courses'],
    () => dashboardApi.get<CourseSummary[]>(endpoints.library.myCourses),
  )

  const timetableQuery = useDashboardQuery<TimetableEntry[]>(
    [...dashboardKeys.timetable, 'my'],
    () => dashboardApi.get<TimetableEntry[]>(endpoints.timetable.my),
  )

  const myLibraryQuery = useDashboardQuery<any[]>(
    [...dashboardKeys.library, 'my-library'],
    () => dashboardApi.get<any[]>(endpoints.library.myLibrary),
  )

  const firstCourseId = myCoursesQuery.data?.[0]?.id

  const attendanceSummaryQuery = useDashboardQuery<AttendanceSummary>(
    [...dashboardKeys.attendance, 'summary', firstCourseId ?? 'none'],
    () => dashboardApi.get<AttendanceSummary>(endpoints.attendance.summary, { course: firstCourseId as number }),
    { enabled: typeof firstCourseId === 'number' },
  )

  const attendanceMineQuery = useDashboardQuery<AttendanceRecord[]>(
    [...dashboardKeys.attendance, 'mine'],
    () => dashboardApi.get<AttendanceRecord[]>(endpoints.attendance.mine),
  )

  const studyPlannerQuery = useDashboardQuery<StudyPlannerDashboardData>(
    [...dashboardKeys.studyPlanner, 'dashboard'],
    () => dashboardApi.get<StudyPlannerDashboardData>(endpoints.studyPlanner.dashboard),
  )

  const requestsQuery = useDashboardQuery<Paginated<ServiceRequest>>(
    dashboardKeys.requests.list,
    () => dashboardApi.getList<ServiceRequest>(endpoints.requests.root),
  )

  const notificationsQuery = useDashboardQuery<Paginated<NotificationRecord>>(
    dashboardKeys.notifications,
    () => dashboardApi.getList<NotificationRecord>(endpoints.notifications.root),
  )

  const eventRegistrationsQuery = useDashboardQuery<EventRegistrationRecord[]>(
    [...dashboardKeys.events, 'my-registrations'],
    () => dashboardApi.get<EventRegistrationRecord[]>(endpoints.events.myRegistrations),
  )

  const myCrQuery = useDashboardQuery<Paginated<{id:number; user:number; class_group:number; academic_period:number; start_date:string; end_date:string|null; is_active:boolean; assigned_at:string}>>(
    ['dashboards', 'leadership', 'my-cr', user?.student_profile?.class_group ?? 'none'],
    () => dashboardApi.getList<{id:number; user:number; class_group:number; academic_period:number; start_date:string; end_date:string|null; is_active:boolean; assigned_at:string}>(endpoints.leadership.classRepresentatives, { class_group: user?.student_profile?.class_group as number, is_active: true }),
    { enabled: typeof user?.student_profile?.class_group === 'number' },
  )

  const weeklyTimetable = useMemo(() => {
    const entries = unwrapList(timetableQuery.data ?? [])
    return [...entries]
      .sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time))
      .slice(0, 5)
  }, [timetableQuery.data])

  const attendanceRecords = useMemo(() => unwrapList(attendanceMineQuery.data ?? []).slice(0, 5), [attendanceMineQuery.data])
  const requestItems = useMemo(() => unwrapList(requestsQuery.data ?? []).slice(0, 5), [requestsQuery.data])
  const notificationItems = useMemo(() => unwrapList(notificationsQuery.data ?? []).slice(0, 5), [notificationsQuery.data])
  const eventItems = useMemo(() => unwrapList(eventRegistrationsQuery.data ?? []).slice(0, 5), [eventRegistrationsQuery.data])

  return (
    <DashboardPage
      description={`Welcome back, ${displayName(user)}. This dashboard shows only verified student records from the backend.`}
      eyebrow="Student workspace"
      roles={['STUDENT']}
      title="Student dashboard"
    >
      {myCoursesQuery.isPending ? (
        <Card description="Attendance percentage is loaded from the first enrolled course returned by the backend." title="Attendance summary" actions={<a className="text-sm font-medium text-slate-700 underline" href="/attendance">Open attendance</a>}>
          <div className="text-sm text-ink-muted">Loading attendance summary...</div>
        </Card>
      ) : myCoursesQuery.isError ? (
        <DashboardPanel
          description="Attendance percentage is loaded from the first enrolled course returned by the backend."
          isEmpty={() => false}
          query={myCoursesQuery}
          render={() => null}
          title="Attendance summary"
          actions={<a className="text-sm font-medium text-slate-700 underline" href="/attendance">Open attendance</a>}
        />
      ) : !firstCourseId ? (
        <Card description="Attendance percentage is loaded from the first enrolled course returned by the backend." title="Attendance summary" actions={<a className="text-sm font-medium text-slate-700 underline" href="/attendance">Open attendance</a>}>
          <EmptyState
            description="No enrolled course was returned by the backend, so attendance summary cannot be requested."
            title="No enrolled course found"
          />
        </Card>
      ) : (
        <DashboardPanel
          description="Attendance percentage is loaded from the first enrolled course returned by the backend."
          isEmpty={() => false}
          query={attendanceSummaryQuery}
          actions={<a className="text-sm font-medium text-slate-700 underline" href="/attendance">Open attendance</a>}
          render={(summary) => (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={summary.warning ? 'warning' : 'success'}>
                  {summary.warning ? 'Below threshold' : 'On track'}
                </StatusBadge>
                <span className="text-sm text-ink-muted">
                  {summary.course_code} · {summary.course_name}
                </span>
              </div>
              <MetricGrid
                items={[
                  { label: 'Attendance', value: formatPercent(summary.attendance_percentage), hint: `Warning threshold ${formatPercent(summary.warning_threshold_percent)}`, tone: summary.warning ? 'warning' : 'success' },
                  { label: 'Present', value: formatNumber(summary.present), hint: `Out of ${formatNumber(summary.total_eligible_sessions)} eligible sessions`, tone: 'success' },
                  { label: 'Absent', value: formatNumber(summary.absent), hint: `Late ${formatNumber(summary.late)} · Excused ${formatNumber(summary.excused)}`, tone: summary.absent > 0 ? 'danger' : 'neutral' },
                  { label: 'Sessions', value: formatNumber(summary.total_eligible_sessions), hint: 'Eligible attendance sessions', tone: 'info' },
                ]}
              />
            </div>
          )}
          title="Attendance summary"
        />
      )}

      <div className="mt-5">
        <DashboardPanel<Paginated<{id:number; user:number; class_group:number; academic_period:number; start_date:string; end_date:string|null; is_active:boolean; assigned_at:string}>>
          description="Active class representative assignment for your class group (verified leadership record). Contact details are not exposed by backend."
          emptyDescription={user?.student_profile?.class_group ? 'No active CR assignment was found for your class group.' : 'Your student profile has no class group, so no CR assignment can be resolved.'}
          emptyTitle="No assigned CR found"
          isEmpty={(data) => (data.results ?? []).length === 0}
          query={myCrQuery}
          title="My class representative"
          render={(data) => (
            <DashboardRecordList
              emptyDescription="No active CR assignment found."
              emptyTitle="No assigned CR found"
              getKey={(a) => a.id}
              items={(data.results ?? []).slice(0, 2)}
              renderItem={(a) => (
                <DashboardRow
                  meta={`Class group #${a.class_group} · Period #${a.academic_period} · ${a.start_date} → ${a.end_date || 'present'}`}
                  title={`CR user #${a.user}`}
                  trailing={<StatusBadge dot size="sm" tone={a.is_active ? 'success' : 'neutral'}>{a.is_active ? 'Active' : 'Inactive'}</StatusBadge>}
                />
              )}
            />
          )}
        />
        <DashboardGrid>
          <DashboardPanel
            description="Your next published timetable entries."
            emptyDescription="No timetable entries were returned for your account."
            emptyTitle="No timetable entries"
            isEmpty={(items) => unwrapList(items).length === 0}
            query={timetableQuery}
            render={() => (
              <div className="space-y-3">
                <DashboardRecordList
                  emptyDescription="No timetable entries were returned for your account."
                  emptyTitle="No timetable entries"
                  getKey={(item) => item.id}
                  items={weeklyTimetable}
                  renderItem={(item) => (
                    <DashboardRow
                      meta={`${dayName(item.day_of_week)} · ${formatTime(item.start_time)}-${formatTime(item.end_time)} · ${item.venue} · ${humanize(item.session_type)}`}
                      title={`${item.course_code} ${item.course_name}`}
                      trailing={<StatusBadge size="sm" tone={statusTone(item.status)}>{statusLabel(item.status)}</StatusBadge>}
                    />
                  )}
                />
                <a className="inline-flex text-sm font-medium text-accent hover:underline" href="/timetable">Open full timetable</a>
              </div>
            )}
            title="Weekly timetable"
          />

          <DashboardPanel
            description="Published learning materials available to your enrolled courses."
            emptyDescription="No published materials were returned for your entitled courses."
            emptyTitle="No library materials"
            isEmpty={(items) => (Array.isArray(items) ? items.length === 0 : true)}
            query={myLibraryQuery}
            render={(items) => (
              <div className="space-y-3">
                <DashboardRecordList
                  emptyDescription="No published materials were returned for your entitled courses."
                  emptyTitle="No library materials"
                  getKey={(item) => item.id}
                  items={(Array.isArray(items) ? items : []).slice(0, 5)}
                  renderItem={(item) => (
                    <DashboardRow
                      meta={`${item.category_name} · ${(item.courses_detail || []).map((c: { code: string }) => c.code).join(', ') || 'No course'} · ${formatDateTime(item.published_at || item.updated_at)}`}
                      title={item.title}
                      trailing={<StatusBadge size="sm" tone={statusTone(item.status)}>{statusLabel(item.status)}</StatusBadge>}
                    />
                  )}
                />
                <a className="inline-flex text-sm font-medium text-accent hover:underline" href="/library">Open library</a>
              </div>
            )}
            title="My library"
          />

          <Card
            title="Discussion forum"
            description="Course discussions and academic questions backed by verified forum endpoints."
          >
            <p className="text-sm leading-6 text-ink-muted">
              Browse discussions in your courses, reply to posts, report inappropriate content, and review moderation actions returned by the backend.
            </p>
            <a className="mt-4 inline-flex text-sm font-medium text-accent hover:underline" href={appPaths.forum}>Open forum</a>
          </Card>

          <DashboardPanel
            description="Recent attendance records for your account."
            emptyDescription="No attendance records were returned."
            emptyTitle="No attendance records"
            isEmpty={(items) => unwrapList(items).length === 0}
            query={attendanceMineQuery}
            render={() => (
              <DashboardRecordList
                emptyDescription="No attendance records were returned."
                emptyTitle="No attendance records"
                getKey={(item) => item.id}
                items={attendanceRecords}
                renderItem={(item) => (
                  <DashboardRow
                    meta={`Session #${item.attendance_session}${item.check_in_time ? ` · Checked in ${formatDateTime(item.check_in_time)}` : ''}${item.remarks ? ` · ${item.remarks}` : ''}`}
                    title={`Attendance record #${item.id}`}
                    trailing={<StatusBadge size="sm" tone={statusTone(item.status)}>{statusLabel(item.status)}</StatusBadge>}
                  />
                )}
              />
            )}
            title="Attendance records"
            actions={<a className="text-sm font-medium text-slate-700 underline" href="/attendance">Open attendance</a>}
          />

          <DashboardPanel
            description="Study planner progress from your dashboard endpoint."
            isEmpty={() => false}
            query={studyPlannerQuery}
            render={(data) => (
              <MetricGrid
                items={[
                  { label: 'Plans', value: formatNumber(data.plans_total), hint: `${formatNumber(data.reminders_sent)} reminders sent`, tone: 'info' },
                  { label: 'Completed', value: formatNumber(data.tasks_completed), hint: `Out of ${formatNumber(data.tasks_total)} tasks`, tone: 'success' },
                  { label: 'Pending', value: formatNumber(data.tasks_pending), hint: `In progress ${formatNumber(data.tasks_in_progress)}`, tone: 'warning' },
                  { label: 'Due today', value: formatNumber(data.due_today), hint: `Missed ${formatNumber(data.tasks_missed)}`, tone: data.due_today > 0 ? 'warning' : 'neutral' },
                ]}
              />
            )}
            title="Study planner"
          />

          <DashboardPanel
            description="Requests you submitted through the CR-mediated workflow."
            emptyDescription="No service requests were returned."
            emptyTitle="No requests"
            isEmpty={(items) => unwrapList(items).length === 0}
            query={requestsQuery}
            render={() => (
              <div className="space-y-4">
                <WorkflowNotice>
                  Student → CR → Lecturer/Officer → CR → Student. Request status updates are mediated through your class representative.
                </WorkflowNotice>
                <DashboardRecordList
                  emptyDescription="No service requests were returned."
                  emptyTitle="No requests"
                  getKey={(item) => item.id}
                  items={requestItems}
                  renderItem={(item) => (
                    <DashboardRow
                      meta={`${formatDateTime(item.submitted_at)}${item.category ? ` · Category #${item.category}` : ''}`}
                      title={item.subject}
                      trailing={<StatusBadge size="sm" tone={statusTone(item.status)}>{statusLabel(item.status)}</StatusBadge>}
                    />
                  )}
                />
              </div>
            )}
            title="My requests"
          />

          <DashboardPanel
            description="Recent notifications delivered to your account."
            emptyDescription="No notifications were returned."
            emptyTitle="No notifications"
            isEmpty={(items) => unwrapList(items).length === 0}
            query={notificationsQuery}
            render={() => (
              <div className="space-y-3">
              <DashboardRecordList
                emptyDescription="No notifications were returned."
                emptyTitle="No notifications"
                getKey={(item) => item.id}
                items={notificationItems}
                renderItem={(item) => (
                  <DashboardRow
                    meta={`${formatDateTime(item.created_at)} · ${humanize(item.category)}`}
                    title={item.title}
                    trailing={
                      <StatusBadge size="sm" tone={item.is_read ? 'neutral' : 'info'}>
                        {item.is_read ? 'Read' : 'Unread'}
                      </StatusBadge>
                    }
                  />
                )}
              />
              <a className="inline-flex text-sm font-medium text-accent hover:underline" href="/notifications">Open all notifications</a>
              </div>
            )}
            title="Notifications"
          />

          <DashboardPanel
            description="Your event registrations and their current status."
            emptyDescription="No event registrations were returned."
            emptyTitle="No event registrations"
            isEmpty={(items) => unwrapList(items).length === 0}
            query={eventRegistrationsQuery}
            render={() => (
              <DashboardRecordList
                emptyDescription="No event registrations were returned."
                emptyTitle="No event registrations"
                getKey={(item) => item.id}
                items={eventItems}
                renderItem={(item) => (
                  <DashboardRow
                    meta={`Registered ${formatDateTime(item.registered_at)}${item.cancelled_at ? ` · Cancelled ${formatDateTime(item.cancelled_at)}` : ''}`}
                    title={`Event #${item.event}`}
                    trailing={<StatusBadge size="sm" tone={statusTone(item.registration_status)}>{statusLabel(item.registration_status)}</StatusBadge>}
                  />
                )}
              />
            )}
            title="Event registrations"
          />
        </DashboardGrid>
      </div>
    </DashboardPage>
  )
}
