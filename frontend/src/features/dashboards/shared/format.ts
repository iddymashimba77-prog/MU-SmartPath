export function formatDate(value: string | null | undefined): string {
  if (!value) {
    return 'Not set'
  }

  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) {
    return value
  }

  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return 'Not set'
  }

  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) {
    return value
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatTime(value: string | null | undefined): string {
  if (!value) {
    return 'Not set'
  }

  return value.length >= 5 ? value.slice(0, 5) : value
}

export function formatNumber(value: number | null | undefined): string {
  return new Intl.NumberFormat().format(value ?? 0)
}

export function formatPercent(value: number | null | undefined): string {
  return `${(value ?? 0).toFixed(1)}%`
}

export function humanize(value: string | null | undefined): string {
  if (!value) {
    return 'Not set'
  }

  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/^./, (character) => character.toUpperCase())
}

export function displayName(
  user: { first_name?: string; last_name?: string; username?: string } | null | undefined,
): string {
  if (!user) {
    return 'there'
  }

  const fullName = [user.first_name?.trim(), user.last_name?.trim()].filter(Boolean).join(' ')
  return fullName || user.username || 'there'
}

export function dayName(dayOfWeek: number): string {
  return new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(
    new Date(Date.UTC(2024, 0, 1 + dayOfWeek)),
  )
}
