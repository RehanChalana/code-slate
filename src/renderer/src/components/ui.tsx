import clsx from 'clsx'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type ButtonVariant = 'primary' | 'ghost' | 'subtle' | 'danger'
type ButtonSize = 'sm' | 'md' | 'icon'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-[#08101f] hover:brightness-110 shadow-sm',
  ghost: 'text-fg/75 hover:bg-panel2 hover:text-fg',
  subtle: 'bg-panel2 text-fg hover:bg-line',
  danger: 'bg-danger/15 text-danger hover:bg-danger/25'
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-7 px-2.5 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  icon: 'h-8 w-8'
}

export function Button({
  variant = 'ghost',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps): ReactNode {
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex items-center justify-center rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  )
}

export function IconButton({
  label,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }): ReactNode {
  return (
    <Button
      variant="ghost"
      size="icon"
      title={label}
      aria-label={label}
      className={className}
      {...props}
    />
  )
}

export function Kbd({ children }: { children: ReactNode }): ReactNode {
  return (
    <kbd className="rounded border border-line bg-panel2 px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted">
      {children}
    </kbd>
  )
}

export function Modal({
  open,
  onClose,
  children,
  className
}: {
  open: boolean
  onClose: () => void
  children: ReactNode
  className?: string
}): ReactNode {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[10vh] backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={clsx(
          'rise-in w-full overflow-hidden rounded-xl border border-line bg-panel shadow-2xl shadow-black/40',
          className
        )}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

export function Badge({
  children,
  className
}: {
  children: ReactNode
  className?: string
}): ReactNode {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full border border-line bg-panel2 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted',
        className
      )}
    >
      {children}
    </span>
  )
}

const priorityColor: Record<string, string> = {
  urgent: 'bg-danger',
  high: 'bg-warn',
  medium: 'bg-accent',
  low: 'bg-muted'
}

export function PriorityDot({ priority }: { priority?: string }): ReactNode {
  return (
    <span
      title={priority ?? 'medium'}
      className={clsx('h-1.5 w-1.5 shrink-0 rounded-full', priorityColor[priority ?? 'medium'])}
    />
  )
}
