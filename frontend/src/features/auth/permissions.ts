import type { RoleCode } from './types'

export function hasRole(
  roles: readonly RoleCode[] | null | undefined,
  role: RoleCode,
): boolean {
  return roles?.includes(role) ?? false
}

export function hasAnyRole(
  roles: readonly RoleCode[] | null | undefined,
  allowedRoles: readonly RoleCode[],
): boolean {
  return allowedRoles.some((role) => hasRole(roles, role))
}
