import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'

export interface DropdownMenuAction {
  id: string
  label: string
  description?: string
  icon?: LucideIcon
  href?: string
  onSelect?: () => void
  disabled?: boolean
  tone?: 'default' | 'danger'
}

export function DropdownMenu({
  label,
  trigger,
  items,
  align = 'end',
}: {
  label: string
  trigger: ReactNode
  items: DropdownMenuAction[]
  align?: 'start' | 'end'
}) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      return
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    menuRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')
      ?.focus()

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div className="relative" ref={containerRef}>
      <button
        aria-controls={menuId}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
          }
        }}
        ref={triggerRef}
        type="button"
      >
        {trigger}
      </button>

      {open ? (
        <div
          className={`absolute top-full z-50 mt-2 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-floating ${
            align === 'end' ? 'right-0' : 'left-0'
          }`}
          id={menuId}
          ref={menuRef}
          role="menu"
          aria-label={label}
        >
          {items.map((item) => {
            const Icon = item.icon
            const className = [
              'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition',
              item.disabled
                ? 'cursor-not-allowed text-ink-muted'
                : item.tone === 'danger'
                  ? 'text-danger hover:bg-danger-soft'
                  : 'text-ink-soft hover:bg-surface-muted hover:text-ink',
            ].join(' ')

            const content = (
              <>
                {Icon ? <Icon aria-hidden="true" className="size-4 shrink-0" /> : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.label}</span>
                  {item.description ? (
                    <span className="mt-0.5 block truncate text-xs text-ink-muted">
                      {item.description}
                    </span>
                  ) : null}
                </span>
              </>
            )

            if (item.href) {
              return (
                <Link
                  aria-disabled={item.disabled || undefined}
                  className={className}
                  key={item.id}
                  onClick={() => {
                    item.onSelect?.()
                    setOpen(false)
                  }}
                  role="menuitem"
                  to={item.href}
                >
                  {content}
                </Link>
              )
            }

            return (
              <button
                aria-disabled={item.disabled || undefined}
                className={className}
                disabled={item.disabled}
                key={item.id}
                onClick={() => {
                  item.onSelect?.()
                  setOpen(false)
                }}
                role="menuitem"
                type="button"
              >
                {content}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
