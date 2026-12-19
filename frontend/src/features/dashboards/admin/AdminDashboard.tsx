import { StatusBadge } from '@/components/ui/StatusBadge'
import { endpoints } from '@/lib/api/endpoints'
import {
  DashboardGrid,
  DashboardPage,
  DashboardPanel,
  DashboardRecordList,
  DashboardRow,
  MetricGrid,
  dashboardApi,
  dashboardKeys,
  displayName,
  formatDateTime,
  formatNumber,
  formatPercent,
  humanize,
  statusLabel,
  statusTone,
  useDashboardQuery,
} from '@/features/dashboards/shared'
import type {
  AdminActivityData,
  AdminUserSummary,
  AnalyticsOverview,
  HealthDetailsData,
  Paginated,
} from '@/features/dashboards/shared'

function booleanTone(value: boolean): 'success' | 'danger' {
  return value ? 'success' : 'danger'
}

function booleanLabel(value: boolean, trueLabel = 'Yes', falseLabel = 'No'): string {
  return value ? trueLabel : falseLabel
}

export function AdminDashboard() {
  const overviewQuery = useDashboardQuery<AnalyticsOverview>(dashboardKeys.admin.overview, () =>
    dashboardApi.get<AnalyticsOverview>(endpoints.analytics.overview),
  )

  const usersQuery = useDashboardQuery<Paginated<AdminUserSummary>>(dashboardKeys.admin.users, () =>
    dashboardApi.getList<AdminUserSummary>(endpoints.administration.users),
  )

  const activityQuery = useDashboardQuery<AdminActivityData>(dashboardKeys.admin.activity, () =>
    dashboardApi.get<AdminActivityData>(endpoints.administration.activity),
  )

  const healthQuery = useDashboardQuery<HealthDetailsData>(dashboardKeys.admin.health, () =>
    dashboardApi.get<HealthDetailsData>(endpoints.administration.healthDetails),
  )

  return (
    <DashboardPage
      description="Monitor platform operations, user administration, and system health from verified administrative data."
      eyebrow="Administration"
      roles={['ADMIN']}
      title="Admin dashboard"
    >
      <DashboardPanel<AnalyticsOverview>
        description="Current platform totals from the analytics overview."
        isEmpty={() => false}
        query={overviewQuery}
        title="Platform overview"
        render={(data) => (
          <div className="space-y-4">
            <MetricGrid
              items={[
                { label: 'Total users', value: formatNumber(data.users.total_users), tone: 'info' },
                {
                  label: 'Active users',
                  value: formatNumber(data.users.active_users),
                  hint: `${formatNumber(data.users.inactive_users)} inactive`,
                  tone: 'success',
                },
                {
                  label: 'Courses',
                  value: formatNumber(data.academics.totals.courses),
                  tone: 'neutral',
                },
                {
                  label: 'Attendance',
                  value: formatPercent(data.attendance.overall.attendance_percentage),
                  tone: 'info',
                },
                {
                  label: 'Pending appointments',
                  value: formatNumber(data.appointments.totals.pending),
                  tone: data.appointments.totals.pending > 0 ? 'warning' : 'success',
                },
                {
                  label: 'Pending library approvals',
                  value: formatNumber(data.library.totals.pending_approval),
                  tone: data.library.totals.pending_approval > 0 ? 'warning' : 'success',
                },
              ]}
            />
            <p className="text-xs leading-5 text-ink-muted">
              Generated {formatDateTime(data.generated_at)}
            </p>
          </div>
        )}
      />

      <div className="mt-5">
        <DashboardGrid>
          <DashboardPanel<Paginated<AdminUserSummary>>
            description="Recently available user accounts and their access status."
            emptyDescription="No users were returned by the administration endpoint."
            emptyTitle="No users found"
            isEmpty={(data) => data.results.length === 0}
            query={usersQuery}
            title="User administration"
            render={(data) => (
              <DashboardRecordList
                emptyDescription="No users were returned by the administration endpoint."
                emptyTitle="No users found"
                getKey={(user) => user.id}
                items={data.results.slice(0, 6)}
                renderItem={(user) => (
                  <DashboardRow
                    meta={
                      <span>
                        @{user.username} · {user.email || 'No email'} ·{' '}
                        {user.roles.length > 0 ? user.roles.map((role) => humanize(role)).join(', ') : 'No roles'} · Joined{' '}
                        {formatDateTime(user.date_joined)}
                        {user.last_login ? ` · Last login ${formatDateTime(user.last_login)}` : ''}
                      </span>
                    }
                    title={displayName(user)}
                    trailing={
                      <StatusBadge size="sm" tone={user.is_active ? 'success' : 'danger'}>
                        {user.is_active ? 'Active' : 'Inactive'}
                      </StatusBadge>
                    }
                  />
                )}
              />
            )}
          />

          <DashboardPanel<AdminActivityData>
            description="Pending operational items and recent administrative actions."
            isEmpty={(data) =>
              data.recent_admin_actions.length === 0 &&
              data.pending_items.pending_requests === 0 &&
              data.pending_items.pending_library_approvals === 0 &&
              data.pending_items.pending_regulation_reviews === 0 &&
              data.pending_items.failed_notifications === 0
            }
            query={activityQuery}
            title="Operational activity"
            render={(data) => (
              <div className="space-y-4">
                <MetricGrid
                  items={[
                    {
                      label: 'Pending requests',
                      value: formatNumber(data.pending_items.pending_requests),
                      tone: data.pending_items.pending_requests > 0 ? 'warning' : 'success',
                    },
                    {
                      label: 'Library approvals',
                      value: formatNumber(data.pending_items.pending_library_approvals),
                      tone: data.pending_items.pending_library_approvals > 0 ? 'warning' : 'success',
                    },
                    {
                      label: 'Regulation reviews',
                      value: formatNumber(data.pending_items.pending_regulation_reviews),
                      tone: data.pending_items.pending_regulation_reviews > 0 ? 'warning' : 'success',
                    },
                    {
                      label: 'Failed notifications',
                      value: formatNumber(data.pending_items.failed_notifications),
                      tone: data.pending_items.failed_notifications > 0 ? 'danger' : 'success',
                    },
                  ]}
                />
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-soft">
                    Recent admin actions
                  </p>
                  <DashboardRecordList
                    emptyDescription="No administrative actions have been recorded yet."
                    emptyTitle="No recent admin actions"
                    getKey={(action) => action.id}
                    items={data.recent_admin_actions.slice(0, 5)}
                    renderItem={(action) => (
                      <DashboardRow
                        meta={
                          <span>
                            {action.actor_username || 'System'} · {formatDateTime(action.created_at)}
                          </span>
                        }
                        title={action.summary || humanize(action.action_type)}
                        trailing={
                          <StatusBadge size="sm" tone="info">
                            {humanize(action.action_type)}
                          </StatusBadge>
                        }
                      />
                    )}
                  />
                </div>
              </div>
            )}
          />

          <DashboardPanel<HealthDetailsData>
            description="Application, database, migration, media, and notification health signals."
            isEmpty={() => false}
            query={healthQuery}
            title="System health"
            render={(data) => (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge dot tone={statusTone(data.status)}>
                    {statusLabel(data.status)}
                  </StatusBadge>
                  <StatusBadge size="sm" tone="neutral">
                    {data.application.timezone}
                  </StatusBadge>
                  <StatusBadge size="sm" tone={data.application.debug ? 'warning' : 'success'}>
                    Debug {booleanLabel(data.application.debug, 'on', 'off')}
                  </StatusBadge>
                </div>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-line bg-surface-soft p-4">
                    <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-soft">Database</dt>
                    <dd className="mt-2 flex items-center gap-2">
                      <StatusBadge size="sm" tone={booleanTone(data.database.ok)}>
                        {data.database.ok ? 'Healthy' : 'Issue'}
                      </StatusBadge>
                      <span className="text-sm text-ink-muted">{data.database.vendor || 'Unknown'}</span>
                    </dd>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-soft p-4">
                    <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-soft">Migrations</dt>
                    <dd className="mt-2 flex items-center gap-2">
                      <StatusBadge size="sm" tone={booleanTone(data.migrations.ok)}>
                        {data.migrations.ok ? 'Up to date' : 'Pending'}
                      </StatusBadge>
                      <span className="text-sm text-ink-muted">
                        {data.migrations.pending === null
                          ? 'Pending count unavailable'
                          : `${formatNumber(data.migrations.pending)} pending`}
                      </span>
                    </dd>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-soft p-4">
                    <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-soft">Media storage</dt>
                    <dd className="mt-2">
                      <StatusBadge size="sm" tone={booleanTone(data.media.media_root_exists)}>
                        {data.media.media_root_exists ? 'Available' : 'Missing'}
                      </StatusBadge>
                    </dd>
                  </div>
                  <div className="rounded-xl border border-line bg-surface-soft p-4">
                    <dt className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-soft">Notifications</dt>
                    <dd className="mt-2 flex flex-wrap gap-2">
                      <StatusBadge size="sm" tone={booleanTone(data.notifications.email_backend_configured)}>
                        Email {booleanLabel(data.notifications.email_backend_configured, 'configured', 'not configured')}
                      </StatusBadge>
                      <StatusBadge size="sm" tone={booleanTone(data.notifications.web_push_configured)}>
                        Web push {booleanLabel(data.notifications.web_push_configured, 'configured', 'not configured')}
                      </StatusBadge>
                      <StatusBadge size="sm" tone={booleanTone(data.notifications.sms_configured)}>
                        SMS {booleanLabel(data.notifications.sms_configured, 'configured', 'not configured')}
                      </StatusBadge>
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          />

          <DashboardPanel<AdminActivityData>
            description="Recent platform notifications and delivery outcomes."
            emptyDescription="No recent notifications were returned."
            emptyTitle="No notifications"
            isEmpty={(data) => data.recent_notifications.length === 0}
            query={activityQuery}
            title="Platform notifications"
            render={(data) => (
              <DashboardRecordList
                emptyDescription="No recent notifications were returned."
                emptyTitle="No notifications"
                getKey={(notification) => notification.id}
                items={data.recent_notifications.slice(0, 6)}
                renderItem={(notification) => (
                  <DashboardRow
                    meta={
                      <span>
                        {humanize(notification.category)} · {humanize(notification.delivery_channel)} ·{' '}
                        {formatDateTime(notification.created_at)}
                      </span>
                    }
                    title={`${humanize(notification.category)} notification`}
                    trailing={
                      <StatusBadge size="sm" tone={statusTone(notification.delivery_status)}>
                        {statusLabel(notification.delivery_status)}
                      </StatusBadge>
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
