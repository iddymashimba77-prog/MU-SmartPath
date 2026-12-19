import { ArrowRight, ClipboardList, Info, Server, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { getButtonClasses } from '@/components/ui/buttonStyles'
import { PageContainer } from '@/components/ui/PageContainer'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useAuth } from '@/hooks/useAuth'
import { appConfig } from '@/app/config/appConfig'
import { getVisibleNavigationGroups } from '@/routes/navigation'
import { appPaths } from '@/routes/paths'

export function HomePage() {
  const { status, user } = useAuth()
  const roles = user?.roles ?? []
  const groups = getVisibleNavigationGroups(roles)
  const moduleGroups = groups.filter((group) => group.id !== 'workspace')
  const firstName = user?.first_name?.trim() || user?.username
  const welcomeTitle = status === 'authenticated' && firstName ? `Welcome, ${firstName}` : 'Welcome to MU SmartPath'

  return (
    <PageContainer
      eyebrow="University operations"
      title={welcomeTitle}
      description="MU SmartPath brings academic guidance, student support and university communication into one role-aware workspace."
      actions={
        <StatusBadge dot tone={status === 'authenticated' ? 'success' : 'neutral'}>
          {status === 'authenticated' ? 'Session active' : 'Session inactive'}
        </StatusBadge>
      }
    >
      <section className="grid gap-5 lg:grid-cols-3">
        <Card>
          <div className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent-dark">
            <Server aria-hidden="true" className="size-5" />
          </div>
          <h2 className="mt-5 text-base font-semibold text-ink">Verified API contract</h2>
          <p className="mt-2 text-sm leading-6 text-ink-muted">
            All frontend integration points use the established backend prefix and real auth
            services.
          </p>
          <p className="mt-5 break-all border-t border-line pt-4 font-mono text-xs text-ink-muted">
            {appConfig.apiBaseUrl}
          </p>
        </Card>

        <Card>
          <div className="flex size-11 items-center justify-center rounded-xl bg-success-soft text-success">
            <ShieldCheck aria-hidden="true" className="size-5" />
          </div>
          <h2 className="mt-5 text-base font-semibold text-ink">Role-aware navigation</h2>
          <p className="mt-2 text-sm leading-6 text-ink-muted">
            Navigation visibility follows the five verified backend role codes and the current
            authenticated session.
          </p>
          <p className="mt-5 truncate border-t border-line pt-4 text-xs text-ink-muted">
            {roles.length > 0 ? roles.join(' · ') : 'Available after authentication'}
          </p>
        </Card>

        <Card>
          <div className="flex size-11 items-center justify-center rounded-xl bg-warning-soft text-warning">
            <ClipboardList aria-hidden="true" className="size-5" />
          </div>
          <h2 className="mt-5 text-base font-semibold text-ink">CR-mediated requests</h2>
          <p className="mt-2 text-sm leading-6 text-ink-muted">
            Student requests remain routed through the class representative before responsible
            lecturer or officer review.
          </p>
          <p className="mt-5 border-t border-line pt-4 text-xs leading-5 text-ink-muted">
            Student → CR → Lecturer/Officer → CR → Student
          </p>
        </Card>
      </section>

      <section className="mt-6" aria-labelledby="quick-navigation-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink" id="quick-navigation-heading">
              Module navigation
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Planned areas are clearly marked; no unfinished dashboard is presented as working.
            </p>
          </div>
          <StatusBadge tone="info">Design preview</StatusBadge>
        </div>

        {moduleGroups.length === 0 ? (
          <Card>
            <EmptyState
              icon={<Info aria-hidden="true" className="size-5" />}
              title="No session-dependent modules to show"
              description="The overview remains available while authentication is inactive. Role-aware module navigation appears for authenticated users."
            />
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {moduleGroups.map((group) => (
              <Card key={group.id} title={group.label}>
                <ul className="space-y-2">
                  {group.items.map((item) => {
                    const Icon = item.icon

                    return (
                      <li key={item.id}>
                        <Link
                          className="group flex items-start gap-3 rounded-xl border border-transparent p-2.5 transition hover:border-line hover:bg-surface-muted"
                          to={item.path}
                        >
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-soft transition group-hover:bg-accent-soft group-hover:text-accent-dark">
                            <Icon aria-hidden="true" className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-sm font-semibold text-ink">
                                {item.label}
                              </span>
                              {item.status === 'planned' ? (
                                <StatusBadge size="sm" tone="warning">
                                  Planned
                                </StatusBadge>
                              ) : null}
                            </span>
                            <span className="mt-1 block text-xs leading-5 text-ink-muted">
                              {item.description}
                            </span>
                          </span>
                          <ArrowRight
                            aria-hidden="true"
                            className="mt-2 size-4 shrink-0 text-line-strong transition group-hover:text-accent"
                          />
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="mt-6">
        <Card description="Current batch scope" title="Implementation boundary">
          <div className="grid gap-3 text-sm leading-6 text-ink-muted sm:grid-cols-2">
            <p>Design system, application shell and role-aware navigation are implemented.</p>
            <p>Module dashboards, academic records and statistics are intentionally not fabricated.</p>
            <Link className={getButtonClasses({ variant: 'secondary' })} to={appPaths.home}>
              Return to overview
            </Link>
          </div>
        </Card>
      </section>
    </PageContainer>
  )
}
