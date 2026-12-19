import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { MobileNavDrawer } from './components/MobileNavDrawer'
import { Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'

export function AppLayout() {
  const { user } = useAuth()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    if (!mobileOpen) {
      return
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [mobileOpen])

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-canvas text-ink">
      <div
        className={`hidden shrink-0 transition-[width] duration-200 lg:block ${
          collapsed ? 'w-20' : 'w-72'
        }`}
      >
        <div className="fixed inset-y-0 left-0 z-20">
          <Sidebar
            collapsed={collapsed}
            onNavigate={() => setMobileOpen(false)}
            onToggle={() => setCollapsed((current) => !current)}
            roles={user?.roles}
          />
        </div>
      </div>

      <MobileNavDrawer
        onClose={() => setMobileOpen(false)}
        open={mobileOpen}
        roles={user?.roles}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          collapsed={collapsed}
          onOpenMobileNav={() => setMobileOpen(true)}
          onToggleSidebar={() => setCollapsed((current) => !current)}
        />
        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
