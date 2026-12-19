import { Info } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { getButtonClasses } from '@/components/ui/buttonStyles'
import { PageContainer } from '@/components/ui/PageContainer'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appPaths } from '@/routes/paths'
import { getNavigationItemById } from '@/routes/navigation'

export function PlannedModulePage() {
  const { moduleId } = useParams()
  const item = getNavigationItemById(moduleId)

  return (
    <PageContainer
      eyebrow={item ? 'Module roadmap' : 'Navigation'}
      title={item?.label ?? 'Planned module'}
      description={
        item?.description ??
        'This route is reserved for a future module interface and does not represent working functionality.'
      }
      actions={
        <StatusBadge dot tone="warning">
          Planned
        </StatusBadge>
      }
    >
      <Card>
        <EmptyState
          icon={<Info aria-hidden="true" className="size-5" />}
          title="Module interface not implemented in this batch"
          description="The backend contract is verified, but the dashboard for this module is intentionally outside the current frontend batch. No records, statistics or events are shown."
          action={
            <Link className={getButtonClasses({ variant: 'secondary' })} to={appPaths.home}>
              Return to overview
            </Link>
          }
        />
      </Card>

      {item?.workflowNote ? (
        <Card className="mt-5" description="Required communication path" title="Business rule">
          <p className="text-sm font-medium leading-6 text-ink">{item.workflowNote}</p>
        </Card>
      ) : null}
    </PageContainer>
  )
}
