import { forwardRef, useId, type TextareaHTMLAttributes } from 'react'

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  helperText?: string
  error?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, helperText, error, className = '', id, ...props },
  ref,
) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const helperId = `${inputId}-helper`
  const errorId = `${inputId}-error`
  const describedBy = [helperText ? helperId : null, error ? errorId : null].filter(Boolean).join(' ')
  return (
    <div className="w-full">
      {label ? <label className="mb-2 block text-sm font-medium text-ink-soft" htmlFor={inputId}>{label}</label> : null}
      <textarea
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : undefined}
        className={[
          'min-h-[96px] w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-sm text-ink shadow-sm transition',
          'placeholder:text-ink-muted hover:border-line-strong focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15',
          error ? 'border-danger focus:border-danger focus:ring-danger/15' : '',
          className,
        ].filter(Boolean).join(' ')}
        id={inputId}
        ref={ref}
        {...props}
      />
      {helperText ? <p className="mt-2 text-xs leading-5 text-ink-muted" id={helperId}>{helperText}</p> : null}
      {error ? <p className="mt-2 text-xs leading-5 text-danger" id={errorId} role="alert">{error}</p> : null}
    </div>
  )
})
