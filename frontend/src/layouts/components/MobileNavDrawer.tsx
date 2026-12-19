import { useEffect } from 'react'
import type { RoleCode } from '@/features/auth/types'
import { Sidebar } from './Sidebar'

export function MobileNavDrawer({
  open,
  onClose,
  roles,
}: {
  open: boolean
  onClose: () => void
  roles: readonly RoleCode[] | undefined
}) {
  useEffect(() => {
    if (!open) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose, open])

  if (!open) {
    return null
  }

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <button
        aria-label="Close navigation"
        className="absolute inset-0 cursor-default bg-ink/40 backdrop-blur-sm"
        onClick={onClose}
        tabIndex={-1}
        type="button"
      />
      <div className="absolute inset-y-0 left-0 flex w-[min(18rem,85vw)] max-w-full shadow-floating">
        <Sidebar mobile onCloseMobile={onClose} onNavigate={onClose} roles={roles} />
      </div>
    </div>
  )
}
