import { NavLink } from 'react-router-dom'
import { Tooltip } from '@/components/ui/Tooltip'
import type { NavigationItem } from '@/routes/navigation'

export function SidebarNavItem({
  item,
  collapsed = false,
  onNavigate,
}: {
  item: NavigationItem
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const Icon = item.icon

  const linkContent = (
    <>
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      {collapsed ? null : (
        <>
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.status === 'planned' ? (
            <span
              aria-label="Planned module"
              className="size-1.5 shrink-0 rounded-full bg-line-strong"
              title="Planned module"
            />
          ) : null}
        </>
      )}
    </>
  )

  const link = (
    <NavLink
      className={({ isActive }) =>
        [
          'flex h-11 items-center rounded-xl border-l-2 text-sm font-medium transition',
          collapsed ? 'justify-center px-0' : 'gap-3 px-3',
          isActive
            ? 'border-accent bg-accent-soft text-accent-dark'
            : 'border-transparent text-ink-muted hover:bg-surface-muted hover:text-ink',
        ].join(' ')
      }
      end={item.path === '/'}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      to={item.path}
    >
      {linkContent}
    </NavLink>
  )

  if (collapsed) {
    return <Tooltip label={item.label}>{link}</Tooltip>
  }

  return link
}
