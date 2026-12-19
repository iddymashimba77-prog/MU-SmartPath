const sizeClasses = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-12 text-base',
} as const

export function Avatar({
  name,
  username,
  size = 'md',
}: {
  name?: string
  username?: string
  size?: keyof typeof sizeClasses
}) {
  const fullName = name?.trim() || username?.trim() || 'Unknown user'
  const parts = fullName.split(/\s+/).filter(Boolean)
  const initials =
    parts.length > 1
      ? `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}`
      : fullName.slice(0, 2)

  return (
    <span
      aria-label={fullName}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-brand-navy font-semibold uppercase tracking-wide text-white ${sizeClasses[size]}`}
      role="img"
    >
      {initials}
    </span>
  )
}
