import { Navigate, Outlet, useSearchParams } from 'react-router-dom'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { useAuth } from '@/hooks/useAuth'
import { sanitizeRedirect } from './redirect'

export function RequireGuest() {
  const { status } = useAuth()
  const [searchParams] = useSearchParams()

  if (status === 'loading') {
    return <LoadingScreen label="Preparing sign in..." />
  }

  if (status === 'authenticated') {
    return <Navigate replace to={sanitizeRedirect(searchParams.get('redirect'))} />
  }

  return <Outlet />
}
