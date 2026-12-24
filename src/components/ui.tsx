import { LoaderCircle, RotateCw } from 'lucide-react'
import { Component, type ReactNode } from 'react'

export const Skeleton = ({ className = '' }: { className?: string }) => (
  <div aria-hidden className={`animate-pulse rounded-md bg-raised ${className}`} />
)

export const Spinner = ({ label = 'Loading' }: { label?: string }) => (
  <div role="status" className="grid min-h-[60dvh] place-items-center">
    <LoaderCircle className="size-8 animate-spin text-muted" aria-hidden />
    <span className="sr-only">{label}</span>
  </div>
)

export function Message({ heading, children, action }: { heading: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex max-w-lg flex-col items-start gap-4 py-10">
      <h2 className="display text-2xl">{heading}</h2>
      {children && <p className="text-muted">{children}</p>}
      {action}
    </div>
  )
}

export const LoadError = ({ error, onRetry }: { error: Error; onRetry: () => void }) => (
  <div role="alert" className="flex flex-wrap items-center gap-4 py-6">
    <p className="max-w-prose text-muted">{error.message}</p>
    <button type="button" className="btn-quiet" onClick={onRetry}>
      <RotateCw className="size-4" aria-hidden /> Try again
    </button>
  </div>
)

/** Give it a key that changes per page, so moving elsewhere recovers from an error. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="gutter pt-28">
        <Message
          heading="This page stopped working"
          action={
            <button type="button" className="btn-light" onClick={() => location.reload()}>
              Reload the page
            </button>
          }
        >
          Something unexpected went wrong. Your list and viewing progress are safe.
        </Message>
      </main>
    )
  }
}
