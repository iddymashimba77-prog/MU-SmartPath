import { LoaderCircle } from 'lucide-react'

export function LoadingScreen({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm font-medium text-slate-600 shadow-sm">
        <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-brand-blue" />
        {label}
      </div>
    </div>
  )
}
