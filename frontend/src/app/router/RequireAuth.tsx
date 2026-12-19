import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { useAuth } from '@/hooks/useAuth'
import { buildLoginPath } from './redirect'

export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return <LoadingScreen label="Checking session..." />
  }

  if (status === 'unauthenticated') {
    const currentPath = `${location.pathname}${location.search}${location.hash}`
    return <Navigate replace to={buildLoginPath(currentPath)} />
  }

  return <Outlet />
}
