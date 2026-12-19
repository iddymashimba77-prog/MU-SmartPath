export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-navy text-white shadow-sm hover:bg-accent-dark disabled:bg-line-strong disabled:text-ink-muted',
  secondary:
    'border border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-surface-muted disabled:text-ink-muted',
  ghost: 'text-ink-soft hover:bg-surface-muted hover:text-ink disabled:text-ink-muted',
  danger:
    'bg-danger-soft text-danger hover:bg-danger hover:text-white disabled:bg-surface-muted disabled:text-ink-muted',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-5 text-sm',
}

export function getButtonClasses({
  variant = 'primary',
  size = 'md',
  className = '',
}: {
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
} = {}): string {
  return [
    'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition',
    'disabled:cursor-not-allowed disabled:opacity-60',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
    sizeClasses[size],
    variantClasses[variant],
    className,
  ]
    .filter(Boolean)
    .join(' ')
}
