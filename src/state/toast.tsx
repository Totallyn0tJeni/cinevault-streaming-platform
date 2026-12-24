import { AnimatePresence, m } from 'framer-motion'
import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { createContext, use, useCallback, useRef, useState, type ReactNode } from 'react'

interface Toast {
  id: number
  message: string
  kind: 'success' | 'error'
}
type ShowToast = (message: string, kind?: Toast['kind']) => void

const ToastContext = createContext<ShowToast>(() => {})
export const useToast = () => use(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(0)

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), [])
  const show = useCallback<ShowToast>(
    (message, kind = 'success') => {
      const id = nextId.current++
      setToasts((all) => [...all.filter((t) => t.message !== message), { id, message, kind }].slice(-3))
      setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 3500)
    },
    [dismiss],
  )

  return (
    <ToastContext value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:items-end"
      >
        <AnimatePresence>
          {toasts.map(({ id, message, kind }) => (
            <m.div
              key={id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="pointer-events-auto flex max-w-sm items-center gap-3 rounded-md bg-raised py-2 pr-2 pl-4 text-sm shadow-xl shadow-black/50"
            >
              {kind === 'error' ? (
                <CircleAlert className="size-5 shrink-0 text-accent-bright" aria-hidden />
              ) : (
                <CircleCheck className="size-5 shrink-0" aria-hidden />
              )}
              <span>{message}</span>
              <button
                type="button"
                onClick={() => dismiss(id)}
                aria-label="Dismiss notification"
                className="grid size-9 shrink-0 place-items-center rounded text-muted hover:text-text"
              >
                <X className="size-4" />
              </button>
            </m.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext>
  )
}
