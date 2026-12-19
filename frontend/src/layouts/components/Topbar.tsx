import { useState } from 'react'
import {
  ChevronDown,
  Home,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
} from 'lucide-react'
import { appConfig } from '@/app/config/appConfig'
import { Avatar } from '@/components/ui/Avatar'
import { Breadcrumbs } from '@/components/ui/Breadcrumbs'
import { DropdownMenu, type DropdownMenuAction } from '@/components/ui/DropdownMenu'
import { IconButton } from '@/components/ui/IconButton'
import { Tooltip } from '@/components/ui/Tooltip'
import { NotificationBell } from '@/features/notifications/components/NotificationBell'
import { useAuth } from '@/hooks/useAuth'
import { useCurrentNavigation } from '@/hooks/useCurrentNavigation'
import { toApiError } from '@/lib/api/errors'
import { appPaths } from '@/routes/paths'

export function Topbar({
  collapsed,
  onToggleSidebar,
  onOpenMobileNav,
}: {
  collapsed: boolean
  onToggleSidebar: () => void
  onOpenMobileNav: () => void
}) {
  const { status, user, logout, refreshSession } = useAuth()
  const { currentItem, breadcrumbs } = useCurrentNavigation()

  const [actionError, setActionError] = useState<string | null>(null)

  const roles = user?.roles ?? []
  const displayName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username
    : status === 'loading'
      ? 'Checking session'
      : 'Not signed in'

  const handleRefresh = () => {
    setActionError(null)
    void refreshSession().catch((error) => {
      setActionError(toApiError(error).message)
    })
  }

  const handleLogout = () => {
    setActionError(null)
    void logout().catch((error) => {
      setActionError(toApiError(error).message)
    })
  }

  const menuActions: DropdownMenuAction[] = [
    {
      id: 'home',
      label: 'Overview',
      description: 'Return to application overview',
      icon: Home,
      href: appPaths.home,
    },
    {
      id: 'refresh',
      label: 'Refresh session',
      description: 'Revalidate the current account',
      icon: RefreshCw,
      disabled: status !== 'authenticated',
      onSelect: handleRefresh,
    },
    {
      id: 'sign-out',
      label: 'Sign out',
      description: 'End the current session',
      icon: LogOut,
      disabled: status !== 'authenticated',
      onSelect: handleLogout,
      tone: 'danger',
    },
  ]

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
      <div className="flex h-16 min-w-0 items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <div className="flex shrink-0 items-center gap-1">
          <IconButton aria-label="Open navigation" label="Open navigation" className="lg:hidden" onClick={onOpenMobileNav}>
            <Menu aria-hidden="true" className="size-5" />
          </IconButton>
          <Tooltip label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <IconButton
              className="hidden lg:inline-flex"
              label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={onToggleSidebar}
            >
              {collapsed ? (
                <PanelLeftOpen aria-hidden="true" className="size-5" />
              ) : (
                <PanelLeftClose aria-hidden="true" className="size-5" />
              )}
            </IconButton>
          </Tooltip>
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink sm:hidden">
            {currentItem?.label ?? appConfig.appName}
          </p>
          <div className="hidden min-w-0 sm:block">
            <Breadcrumbs items={breadcrumbs} />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <NotificationBell />

          <span aria-hidden="true" className="hidden h-8 w-px bg-line sm:block" />

          <DropdownMenu
            items={menuActions}
            label="User menu"
            trigger={
              <span className="flex items-center gap-2 rounded-xl px-1.5 py-1 transition hover:bg-surface-muted">
                <Avatar name={displayName} size="sm" username={user?.username} />
                <span className="hidden min-w-0 text-left md:block">
                  <span className="block max-w-40 truncate text-xs font-semibold text-ink">
                    {displayName}
                  </span>
                  <span className="block max-w-40 truncate text-[11px] text-ink-muted">
                    {roles.length > 0 ? roles.join(' · ') : status}
                  </span>
                </span>
                <ChevronDown aria-hidden="true" className="hidden size-4 text-ink-muted md:block" />
              </span>
            }
          />
        </div>
      </div>

      {actionError ? (
        <div className="border-t border-danger/20 bg-danger-soft px-4 py-2 text-xs text-danger sm:px-6" role="alert">
          {actionError}
        </div>
      ) : null}
    </header>
  )
}
