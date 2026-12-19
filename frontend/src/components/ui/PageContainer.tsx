import type { ReactNode } from 'react'
import { PageHeader } from './PageHeader'

interface PageContainerProps {
  title: string
  description?: string
  eyebrow?: string
  actions?: ReactNode
  children: ReactNode
}

export function PageContainer({
  title,
  description,
  eyebrow,
  actions,
  children,
}: PageContainerProps) {
  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <PageHeader title={title} description={description} eyebrow={eyebrow} actions={actions} />
      <div className="mt-6 min-w-0">{children}</div>
    </main>
  )
}
