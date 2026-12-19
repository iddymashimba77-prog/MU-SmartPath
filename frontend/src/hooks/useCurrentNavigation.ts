import { useLocation } from 'react-router-dom'
import { getBreadcrumbsForPath, getNavigationItemByPath } from '@/routes/navigation'

export function useCurrentNavigation() {
  const { pathname } = useLocation()

  return {
    currentItem: getNavigationItemByPath(pathname),
    breadcrumbs: getBreadcrumbsForPath(pathname),
  }
}
