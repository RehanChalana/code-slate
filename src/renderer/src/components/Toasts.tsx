import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { useStore } from '@/store'

export function Toasts(): ReactNode {
  const toasts = useStore((state) => state.toasts)
  const dismiss = useStore((state) => state.dismissToast)

  if (toasts.length === 0) return null

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex w-80 flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="fade-in flex items-start gap-2.5 rounded-lg border border-line bg-panel px-3 py-2.5 text-sm shadow-xl shadow-black/30"
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-accent2" />
          ) : toast.kind === 'error' ? (
            <XCircle size={16} className="mt-0.5 shrink-0 text-danger" />
          ) : (
            <Info size={16} className="mt-0.5 shrink-0 text-accent" />
          )}
          <span className="min-w-0 flex-1 leading-snug">
            {toast.message}
            {toast.action ? (
              <button
                onClick={() => {
                  toast.action?.run()
                  dismiss(toast.id)
                }}
                className="ml-2 rounded border border-line px-1.5 py-0.5 text-[11px] font-medium text-accent hover:border-accent/50"
              >
                {toast.action.label}
              </button>
            ) : null}
          </span>
          <button
            onClick={() => dismiss(toast.id)}
            className="mt-0.5 text-muted hover:text-fg"
            aria-label="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
