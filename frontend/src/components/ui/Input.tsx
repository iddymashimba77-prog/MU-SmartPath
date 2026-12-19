import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  helperText?: string
  error?: string
  leadingIcon?: ReactNode
  trailing?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, helperText, error, leadingIcon, trailing, className = '', id, ...props },
  ref,
) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const helperId = `${inputId}-helper`
  const errorId = `${inputId}-error`
  const describedBy = [helperText ? helperId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="w-full">
      {label ? (
        <label className="mb-2 block text-sm font-medium text-ink-soft" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <div className="relative flex items-center">
        {leadingIcon ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 flex text-ink-muted"
          >
            {leadingIcon}
          </span>
        ) : null}
        <input
          aria-describedby={describedBy || undefined}
          aria-invalid={error ? true : undefined}
          className={[
            'h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-ink shadow-sm transition',
            'placeholder:text-ink-muted hover:border-line-strong',
            'focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15',
            leadingIcon ? 'pl-10' : '',
            trailing ? 'pr-11' : '',
            error ? 'border-danger focus:border-danger focus:ring-danger/15' : '',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          id={inputId}
          ref={ref}
          {...props}
        />
        {trailing ? (
          <span className="absolute right-1.5 flex items-center text-ink-muted">{trailing}</span>
        ) : null}
      </div>
      {helperText ? (
        <p className="mt-2 text-xs leading-5 text-ink-muted" id={helperId}>
          {helperText}
        </p>
      ) : null}
      {error ? (
        <p className="mt-2 text-xs leading-5 text-danger" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
})
