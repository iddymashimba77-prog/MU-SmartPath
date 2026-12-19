import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

interface AppErrorBoundaryProps {
  children: ReactNode
}

interface AppErrorBoundaryState {
  error: Error | null
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  override state: AppErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled UI error', error.message, info.componentStack)
  }

  override render(): ReactNode {
    if (!this.state.error) {
      return this.props.children
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div
          className="w-full max-w-xl rounded-3xl border border-red-200 bg-white p-8 shadow-sm"
          role="alert"
        >
          <div className="flex items-center gap-3 text-red-700">
            <AlertTriangle aria-hidden="true" className="size-6" />
            <h1 className="text-xl font-semibold">Something went wrong</h1>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            The application hit an unexpected error. Reload the page to continue.
          </p>
          <p className="mt-3 break-words rounded-xl bg-red-50 p-3 font-mono text-xs text-red-700">
            {this.state.error.message}
          </p>
          <button
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue"
            onClick={() => window.location.reload()}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            Reload application
          </button>
        </div>
      </div>
    )
  }
}
