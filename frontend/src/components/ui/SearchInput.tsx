import { forwardRef, type InputHTMLAttributes } from 'react'
import { Search, X } from 'lucide-react'
import { IconButton } from './IconButton'
import { Input } from './Input'

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string
  onClear?: () => void
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(
  function SearchInput({ label, onClear, value, ...props }, ref) {
    const hasValue = String(value ?? '').length > 0

    return (
      <Input
        label={label}
        leadingIcon={<Search aria-hidden="true" className="size-4" />}
        ref={ref}
        trailing={
          hasValue && onClear ? (
            <IconButton
              aria-label="Clear search"
              label="Clear search"
              onClick={onClear}
              size="sm"
              type="button"
            >
              <X aria-hidden="true" className="size-4" />
            </IconButton>
          ) : null
        }
        type="search"
        value={value}
        {...props}
      />
    )
  },
)
