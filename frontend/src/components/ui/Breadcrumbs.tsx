import { Fragment } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { NavigationBreadcrumb } from '@/routes/navigation'

export function Breadcrumbs({ items }: { items: NavigationBreadcrumb[] }) {
  if (items.length === 0) {
    return null
  }

  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
        {items.map((item, index) => {
          const isLast = index === items.length - 1

          return (
            <Fragment key={`${item.label}-${index}`}>
              {index > 0 ? (
                <ChevronRight aria-hidden="true" className="size-3 shrink-0 text-line-strong" />
              ) : null}
              <li className="min-w-0">
                {item.path && !isLast ? (
                  <Link className="truncate transition hover:text-ink" to={item.path}>
                    {item.label}
                  </Link>
                ) : (
                  <span
                    aria-current={isLast ? 'page' : undefined}
                    className={`block truncate ${isLast ? 'font-semibold text-ink-soft' : ''}`}
                  >
                    {item.label}
                  </span>
                )}
              </li>
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
