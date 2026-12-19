import { appPaths } from '@/routes/paths'

const loginPath = appPaths.login

export function sanitizeRedirect(value: string | null | undefined): string {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    value.startsWith(loginPath)
  ) {
    return appPaths.dashboard
  }

  return value
}

export function buildLoginPath(redirectTo: string): string {
  const target = sanitizeRedirect(redirectTo)

  if (target === appPaths.dashboard) {
    return loginPath
  }

  return `${loginPath}?redirect=${encodeURIComponent(target)}`
}
