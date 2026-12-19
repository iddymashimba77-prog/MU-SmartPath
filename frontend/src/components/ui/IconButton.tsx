import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { getButtonClasses, type ButtonSize, type ButtonVariant } from './buttonStyles'

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string
  children: ReactNode
  variant?: ButtonVariant
  size?: ButtonSize
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, children, variant = 'ghost', size = 'md', className, type = 'button', ...props },
  ref,
) {
  return (
    <button
      aria-label={label}
      className={getButtonClasses({
        variant,
        size,
        className: ['px-0', size === 'sm' ? 'w-9' : size === 'lg' ? 'w-11' : 'w-10', className]
          .filter(Boolean)
          .join(' '),
      })}
      ref={ref}
      title={label}
      type={type}
      {...props}
    >
      {children}
    </button>
  )
})
