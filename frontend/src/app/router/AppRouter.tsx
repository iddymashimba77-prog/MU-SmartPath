import { BrowserRouter, Route, Routes, useParams } from 'react-router-dom'
import { AppLayout } from '@/layouts/AppLayout'
import { AdminDashboard } from '@/features/dashboards/admin/AdminDashboard'
import { CRDashboard } from '@/features/dashboards/cr/CRDashboard'
import { LecturerDashboard } from '@/features/dashboards/lecturer/LecturerDashboard'
import { OfficerDashboard } from '@/features/dashboards/officer/OfficerDashboard'
import { StudentDashboard } from '@/features/dashboards/student/StudentDashboard'
import { AcademicsPage } from '@/features/academics/pages/AcademicsPage'
import { StudentsPage } from '@/features/students/pages/StudentsPage'
import { MyProfilePage } from '@/features/students/pages/MyProfilePage'
import { LeadershipPage } from '@/features/leadership/pages/LeadershipPage'
import { RequestsPage } from '@/features/requests/pages/RequestsPage'
import { AppointmentsPage } from '@/features/appointments/pages/AppointmentsPage'
import { TimetablePage } from '@/features/timetable/pages/TimetablePage'
import { NotificationsPage } from '@/features/notifications/pages/NotificationsPage'
import { AttendancePage } from '@/features/attendance/pages/AttendancePage'
import { LibraryPage } from '@/features/library/pages/LibraryPage'
import { ForumDetailPage } from '@/features/forum/pages/ForumDetailPage'
import { ForumPage } from '@/features/forum/pages/ForumPage'
import { ForumPostRedirectPage } from '@/features/forum/pages/ForumPostRedirectPage'
import { getNavigationItemById } from '@/routes/navigation'
import { appPaths } from '@/routes/paths'
import { ForbiddenPage } from '@/routes/pages/ForbiddenPage'
import { HomePage } from '@/routes/pages/HomePage'
import { LoginPage } from '@/routes/pages/LoginPage'
import { NotFoundPage } from '@/routes/pages/NotFoundPage'
import { PlannedModulePage } from '@/routes/pages/PlannedModulePage'
import { DashboardRedirect } from './DashboardRedirect'
import { RequireAuth } from './RequireAuth'
import { RequireGuest } from './RequireGuest'
import { RequireRoles } from './RequireRoles'

function PlannedModuleRoute() {
  const { moduleId } = useParams()
  const item = getNavigationItemById(moduleId)

  if (!item) {
    return <NotFoundPage />
  }

  return (
    <RequireRoles allowedRoles={item.allowedRoles}>
      <PlannedModulePage />
    </RequireRoles>
  )
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<RequireGuest />}>
          <Route path={appPaths.login} element={<LoginPage />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<AppLayout />}>
            <Route path={appPaths.home} element={<HomePage />} />
            <Route path={appPaths.dashboard} element={<DashboardRedirect />} />
            <Route
              path={appPaths.adminDashboard}
              element={
                <RequireRoles allowedRoles={['ADMIN']}>
                  <AdminDashboard />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.studentDashboard}
              element={
                <RequireRoles allowedRoles={['STUDENT']}>
                  <StudentDashboard />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.crDashboard}
              element={
                <RequireRoles allowedRoles={['CR']}>
                  <CRDashboard />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.lecturerDashboard}
              element={
                <RequireRoles allowedRoles={['LECTURER']}>
                  <LecturerDashboard />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.officerDashboard}
              element={
                <RequireRoles allowedRoles={['OFFICER']}>
                  <OfficerDashboard />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.academics}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <AcademicsPage />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.leadership}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <LeadershipPage />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.requests}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <RequestsPage />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.appointments}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <AppointmentsPage />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.timetable}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <TimetablePage />
                </RequireRoles>
              }
            />

            <Route
              path={appPaths.attendance}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <AttendancePage />
                </RequireRoles>
              }
            />

            <Route
              path={appPaths.library}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <LibraryPage />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.forum}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <ForumPage />
                </RequireRoles>
              }
            />
            <Route
              path={`${appPaths.forum}/:discussionId`}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <ForumDetailPage />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.forumPost(':postId')}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <ForumPostRedirectPage />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.notifications}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <NotificationsPage />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.students}
              element={
                <RequireRoles allowedRoles={['ADMIN']}>
                  <StudentsPage />
                </RequireRoles>
              }
            />
            <Route
              path={appPaths.profile}
              element={
                <RequireRoles allowedRoles={['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']}>
                  <MyProfilePage />
                </RequireRoles>
              }
            />
            <Route path={`${appPaths.plannedRoot}/:moduleId`} element={<PlannedModuleRoute />} />
            <Route path={appPaths.forbidden} element={<ForbiddenPage />} />
            <Route path={appPaths.notFound} element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
