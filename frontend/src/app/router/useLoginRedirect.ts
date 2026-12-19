import { useLocation, useSearchParams } from 'react-router-dom'
import { sanitizeRedirect } from './redirect'

export function useLoginRedirect(): string {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const fromCurrentVisit = searchParams.get('redirect')
  const fromPreviousVisit = (location.state as { from?: string } | null)?.from

  return sanitizeRedirect(fromCurrentVisit ?? fromPreviousVisit)
}
