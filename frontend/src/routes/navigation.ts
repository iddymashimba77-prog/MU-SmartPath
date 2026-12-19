import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Clock3,
  GraduationCap,
  Home,
  LibraryBig,
  MessageSquare,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { hasAnyRole } from '@/features/auth/permissions'
import type { RoleCode } from '@/features/auth/types'
import { appPaths } from './paths'

export type NavigationStatus = 'available' | 'planned'

export interface NavigationItem {
  id: string
  label: string
  description: string
  icon: LucideIcon
  path: string
  allowedRoles: readonly RoleCode[]
  status: NavigationStatus
  workflowNote?: string
}

export interface NavigationGroup {
  id: string
  label: string
  items: NavigationItem[]
}

export interface NavigationBreadcrumb {
  label: string
  path?: string
}

const allRoles: readonly RoleCode[] = ['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT']
const staffRoles: readonly RoleCode[] = ['ADMIN', 'LECTURER', 'OFFICER']
const adminRoles: readonly RoleCode[] = ['ADMIN']
const analyticsRoles: readonly RoleCode[] = ['ADMIN', 'OFFICER']

function plannedPath(id: string): string {
  return appPaths.planned(id)
}

export const navigationGroups: NavigationGroup[] = [
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      {
        id: 'home',
        label: 'Overview',
        description: 'Current application overview and platform guidance.',
        icon: Home,
        path: appPaths.home,
        allowedRoles: allRoles,
        status: 'available',
      },
      {
        id: 'dashboard',
        label: 'Dashboard',
        description: 'Role-based dashboard backed by verified API data.',
        icon: BarChart3,
        path: appPaths.dashboard,
        allowedRoles: allRoles,
        status: 'available',
      },
      {
        id: 'notifications',
        label: 'Notifications',
        description: 'Personal notification inbox and delivery status.',
        icon: Bell,
        path: appPaths.notifications,
        allowedRoles: allRoles,
        status: 'available',
      },
    ],
  },
  {
    id: 'academic',
    label: 'Academic',
    items: [
      {
        id: 'academics',
        label: 'Academics',
        description: 'Academic structure, periods, courses, classes, enrolments and assignments.',
        icon: GraduationCap,
        path: appPaths.academics,
        allowedRoles: allRoles,
        status: 'available',
      },
      {
        id: 'students',
        label: 'Students',
        description: 'Student profile records (admin visibility).',
        icon: Users,
        path: appPaths.students,
        allowedRoles: adminRoles,
        status: 'available',
      },
      {
        id: 'profile',
        label: 'My Profile',
        description: 'Your account and profile details.',
        icon: ShieldCheck,
        path: appPaths.profile,
        allowedRoles: allRoles,
        status: 'available',
      },
      {
        id: 'timetable',
        label: 'Timetable',
        description: 'Weekly schedule and timetable entries.',
        icon: CalendarDays,
        path: appPaths.timetable,
        allowedRoles: allRoles,
        status: 'available',
      },
      {
        id: 'attendance',
        label: 'Attendance',
        description: 'Attendance sessions, records and reports.',
        icon: ClipboardList,
        path: appPaths.attendance,
        allowedRoles: allRoles,
        status: 'available',
      },
      {
        id: 'library',
        label: 'Library',
        description: 'Course learning materials and protected downloads.',
        icon: LibraryBig,
        path: appPaths.library,
        allowedRoles: allRoles,
        status: 'available',
      },
      {
        id: 'study-planner',
        label: 'Study Planner',
        description: 'Personal study plans, tasks and reminders.',
        icon: BookOpen,
        path: plannedPath('study-planner'),
        allowedRoles: ['STUDENT'],
        status: 'planned',
      },
    ],
  },
  {
    id: 'student-support',
    label: 'Student Support',
    items: [
      {
        id: 'requests',
        label: 'Requests',
        description: 'CR-mediated student request workflow.',
        icon: ClipboardList,
        path: appPaths.requests,
        allowedRoles: allRoles,
        status: 'available',
        workflowNote:
          'Student → Class Representative (CR) → Responsible Lecturer/Officer → CR → Student.',
      },
      {
        id: 'appointments',
        label: 'Appointments',
        description: 'Availability, appointment slots and queues.',
        icon: Clock3,
        path: appPaths.appointments,
        allowedRoles: allRoles,
        status: 'available',
      },
      {
        id: 'office-hours',
        label: 'Office Hours',
        description: 'Staff office-hour schedules and bookings.',
        icon: CalendarDays,
        path: plannedPath('office-hours'),
        allowedRoles: allRoles,
        status: 'planned',
      },
    ],
  },
  {
    id: 'communication',
    label: 'Communication',
    items: [
      {
        id: 'announcements',
        label: 'Announcements',
        description: 'University announcements and attachments.',
        icon: Bell,
        path: plannedPath('announcements'),
        allowedRoles: allRoles,
        status: 'planned',
      },
      {
        id: 'forum',
        label: 'Forum',
        description: 'Discussion topics, posts, attachments and reports.',
        icon: MessageSquare,
        path: appPaths.forum,
        allowedRoles: allRoles,
        status: 'available',
        workflowNote:
          'Forum discussion is separate from the CR-mediated request and appointment workflows.',
      },
      {
        id: 'events',
        label: 'Events',
        description: 'University events and event categories.',
        icon: CalendarDays,
        path: plannedPath('events'),
        allowedRoles: allRoles,
        status: 'planned',
      },
      {
        id: 'regulations',
        label: 'Regulations',
        description: 'Regulation documents, clauses and bookmarks.',
        icon: ScrollText,
        path: plannedPath('regulations'),
        allowedRoles: allRoles,
        status: 'planned',
      },
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    items: [
      {
        id: 'leadership',
        label: 'Leadership',
        description: 'Leadership positions, assignments and class representatives.',
        icon: Users,
        path: appPaths.leadership,
        allowedRoles: allRoles,
        status: 'available',
      },
      {
        id: 'analytics',
        label: 'Analytics',
        description: 'Read-only analytics views for authorized roles.',
        icon: BarChart3,
        path: plannedPath('analytics'),
        allowedRoles: analyticsRoles,
        status: 'planned',
      },
      {
        id: 'administration',
        label: 'User Administration',
        description: 'User records, roles, activity and system health.',
        icon: ShieldCheck,
        path: plannedPath('administration'),
        allowedRoles: adminRoles,
        status: 'planned',
      },
      {
        id: 'settings',
        label: 'Platform Settings',
        description: 'Configuration area reserved for future implementation.',
        icon: Settings,
        path: plannedPath('settings'),
        allowedRoles: staffRoles,
        status: 'planned',
      },
    ],
  },
]

export const navigationItems: NavigationItem[] = navigationGroups.flatMap(
  (group) => group.items,
)

export function getNavigationItemById(id: string | undefined): NavigationItem | undefined {
  if (!id) {
    return undefined
  }

  return navigationItems.find((item) => item.id === id)
}

export function getNavigationItemByPath(pathname: string): NavigationItem | undefined {
  return navigationItems.find(
    (item) => pathname === item.path || pathname.startsWith(`${item.path}/`),
  )
}

export function getBreadcrumbsForPath(pathname: string): NavigationBreadcrumb[] {
  if (pathname === appPaths.home) {
    return [{ label: 'Overview' }]
  }

  const item = getNavigationItemByPath(pathname)

  if (!item) {
    return [{ label: 'MU SmartPath', path: appPaths.home }, { label: 'Page not found' }]
  }

  const group = navigationGroups.find((candidate) => candidate.items.includes(item))

  return [
    { label: 'Overview', path: appPaths.home },
    ...(group ? [{ label: group.label }] : []),
    { label: item.label },
  ]
}

export function getVisibleNavigationGroups(
  roles: readonly RoleCode[] | null | undefined,
): NavigationGroup[] {
  const activeRoles = roles ?? []

  return navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.id === 'home' ||
          (activeRoles.length > 0 && hasAnyRole(activeRoles, item.allowedRoles)),
      ),
    }))
    .filter((group) => group.items.length > 0)
}
