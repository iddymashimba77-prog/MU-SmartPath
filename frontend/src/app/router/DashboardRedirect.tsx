import { Navigate } from 'react-router-dom'
import { LoadingScreen } from '@/components/ui/LoadingScreen'
import { useAuth } from '@/hooks/useAuth'
import { appPaths } from '@/routes/paths'

const dashboardByRole = {
  ADMIN: appPaths.adminDashboard,
  OFFICER: appPaths.officerDashboard,
  LECTURER: appPaths.lecturerDashboard,
  CR: appPaths.crDashboard,
  STUDENT: appPaths.studentDashboard,
} as const

export function DashboardRedirect() {
  const { status, user } = useAuth()

  if (status === 'loading') {
    return <LoadingScreen label="Loading your dashboard..." />
  }

  const role = (user?.roles ?? []).find((candidate) => candidate in dashboardByRole)
  if (role) {
    return <Navigate replace to={dashboardByRole[role]} />
  }

  return <Navigate replace to={appPaths.home} />
}
