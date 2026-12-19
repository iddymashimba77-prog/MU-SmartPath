import { forwardRef, useId, type SelectHTMLAttributes } from 'react'

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  helperText?: string
  error?: string
  options?: { value: string | number; label: string }[]
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, helperText, error, options, className = '', id, children, ...props },
  ref,
) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const helperId = `${selectId}-helper`
  const errorId = `${selectId}-error`
  const describedBy = [helperText ? helperId : null, error ? errorId : null].filter(Boolean).join(' ')
  return (
    <div className="w-full">
      {label ? <label className="mb-2 block text-sm font-medium text-ink-soft" htmlFor={selectId}>{label}</label> : null}
      <select
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : undefined}
        className={[
          'h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-ink shadow-sm transition',
          'hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15',
          error ? 'border-danger focus:border-danger focus:ring-danger/15' : '',
          className,
        ].filter(Boolean).join(' ')}
        id={selectId}
        ref={ref}
        {...props}
      >
        {options ? options.map((o) => <option key={String(o.value)} value={o.value}>{o.label}</option>) : children}
      </select>
      {helperText ? <p className="mt-2 text-xs leading-5 text-ink-muted" id={helperId}>{helperText}</p> : null}
      {error ? <p className="mt-2 text-xs leading-5 text-danger" id={errorId} role="alert">{error}</p> : null}
    </div>
  )
})
