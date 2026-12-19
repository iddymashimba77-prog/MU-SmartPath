import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { hasAnyRole } from '@/features/auth/permissions'
import type { RoleCode } from '@/features/auth/types'
import { useAuth } from '@/hooks/useAuth'
import { appPaths } from '@/routes/paths'
import { buildLoginPath } from './redirect'

export function RequireRoles({
  allowedRoles,
  children,
}: {
  allowedRoles: readonly RoleCode[]
  children: ReactNode
}) {
  const { status, user } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <LoadingScreen label="Checking access..." />
  }

  if (status === 'unauthenticated') {
    const currentPath = `${location.pathname}${location.search}${location.hash}`
    return <Navigate replace to={buildLoginPath(currentPath)} />
  }

  if (!hasAnyRole(user?.roles, allowedRoles)) {
    return <Navigate replace to={appPaths.forbidden} />
  }

  return <>{children}</>
}
