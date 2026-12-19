import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/ui/Card'
import { getButtonClasses } from '@/components/ui/buttonStyles'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageContainer } from '@/components/ui/PageContainer'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appPaths } from '@/routes/paths'

export function ForbiddenPage() {
  return (
    <PageContainer
      eyebrow="Access management"
      title="Access restricted"
      description="Your account does not have a role that grants access to this area."
      actions={
        <StatusBadge dot tone="danger">
          403
        </StatusBadge>
      }
    >
      <Card>
        <EmptyState
          icon={<ShieldAlert aria-hidden="true" className="size-5" />}
          title="This area is outside your assigned role"
          description="Role-based navigation is enforced before each protected module is shown. No restricted data is loaded for unauthorized accounts."
          action={
            <Link className={getButtonClasses({ variant: 'secondary' })} to={appPaths.home}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              Return to overview
            </Link>
          }
        />
      </Card>
    </PageContainer>
  )
}
