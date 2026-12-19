import { GraduationCap, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { appConfig } from '@/app/config/appConfig'
import { SidebarNavItem } from '@/components/navigation/SidebarNavItem'
import { IconButton } from '@/components/ui/IconButton'
import { Tooltip } from '@/components/ui/Tooltip'
import type { RoleCode } from '@/features/auth/types'
import { getVisibleNavigationGroups } from '@/routes/navigation'

export function Sidebar({
  collapsed = false,
  roles,
  onToggle,
  onCloseMobile,
  onNavigate,
  mobile = false,
}: {
  collapsed?: boolean
  roles: readonly RoleCode[] | undefined
  onToggle?: () => void
  onCloseMobile?: () => void
  onNavigate?: () => void
  mobile?: boolean
}) {
  const groups = getVisibleNavigationGroups(roles)

  return (
    <aside
      className={`flex h-full min-h-0 flex-col border-r border-line bg-surface transition-[width] duration-200 ${
        collapsed ? 'w-20' : 'w-72'
      }`}
    >
      <div
        className={`flex h-16 shrink-0 items-center border-b border-line ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-navy text-white">
            <GraduationCap aria-hidden="true" className="size-5" />
          </span>
          {collapsed ? null : (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{appConfig.appName}</p>
              <p className="truncate text-xs text-ink-muted">University platform</p>
            </div>
          )}
        </div>

        {mobile && onCloseMobile ? (
          <IconButton label="Close navigation" onClick={onCloseMobile} size="sm">
            <X aria-hidden="true" className="size-4" />
          </IconButton>
        ) : onToggle ? (
          <IconButton
            label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={onToggle}
            size="sm"
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-4" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-4" />
            )}
          </IconButton>
        ) : null}
      </div>

      <nav
        aria-label="Primary navigation"
        className="scroll-area min-h-0 flex-1 overflow-y-auto px-3 py-4"
      >
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={group.id}>
              <p
                className={`mb-2 px-3 text-[11px] font-semibold uppercase tracking-widest text-ink-muted ${
                  collapsed ? 'sr-only' : 'truncate'
                }`}
              >
                {group.label}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <SidebarNavItem
                    collapsed={collapsed}
                    item={item}
                    key={item.id}
                    onNavigate={onNavigate}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </nav>

      <div className="shrink-0 border-t border-line p-3">
        {collapsed ? (
          <Tooltip label="Verified API prefix /api/v1/">
            <span className="flex size-11 items-center justify-center rounded-xl bg-surface-muted text-xs font-semibold text-ink-muted">
              /v1
            </span>
          </Tooltip>
        ) : (
          <p className="truncate text-xs text-ink-muted">
            API prefix <span className="font-mono font-semibold text-ink-soft">/api/v1/</span>
          </p>
        )}
      </div>
    </aside>
  )
}
