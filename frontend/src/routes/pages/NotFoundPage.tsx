import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getButtonClasses } from '@/components/ui/buttonStyles'
import { PageContainer } from '@/components/ui/PageContainer'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { appPaths } from '@/routes/paths'

export function NotFoundPage() {
  return (
    <PageContainer
      eyebrow="Navigation"
      title="Page not found"
      description="The route you requested is not part of the current frontend foundation."
      actions={
        <StatusBadge tone="danger" dot>
          404
        </StatusBadge>
      }
    >
      <div className="rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <p className="text-5xl font-semibold tracking-tight text-ink">404</p>
        <Link
          className={getButtonClasses({ variant: 'primary', className: 'mt-6' })}
          to={appPaths.home}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to overview
        </Link>
      </div>
    </PageContainer>
  )
}
