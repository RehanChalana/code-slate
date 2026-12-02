import { CheckSquare, FileText, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useStore } from '@/store'
import { Button, Kbd, Modal } from './ui'

export function QuickCapture(): ReactNode {
  const open = useStore((state) => state.quickCaptureOpen)
  const setOpen = useStore((state) => state.setQuickCaptureOpen)
  const quickCapture = useStore((state) => state.quickCapture)
  const [text, setText] = useState('')
  const [kind, setKind] = useState<'note' | 'task'>('note')
  const areaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    setText('')
    setKind('note')
    window.setTimeout(() => areaRef.current?.focus(), 30)
  }, [open])

  const submit = async (): Promise<void> => {
    if (!text.trim()) {
      setOpen(false)
      return
    }
    await quickCapture(text, kind)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      void submit()
    }
    if (event.key === 'Escape') setOpen(false)
  }

  return (
    <Modal open={open} onClose={() => setOpen(false)} className="max-w-lg">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Zap size={16} className="text-accent" />
        <h2 className="flex-1 text-sm font-semibold">Quick capture</h2>
        <div className="flex items-center rounded-md border border-line p-0.5">
          <button
            onClick={() => setKind('note')}
            className={
              kind === 'note'
                ? 'flex h-6 items-center gap-1 rounded bg-panel2 px-2 text-[11px] text-fg'
                : 'flex h-6 items-center gap-1 rounded px-2 text-[11px] text-muted'
            }
          >
            <FileText size={11} /> Note
          </button>
          <button
            onClick={() => setKind('task')}
            className={
              kind === 'task'
                ? 'flex h-6 items-center gap-1 rounded bg-panel2 px-2 text-[11px] text-fg'
                : 'flex h-6 items-center gap-1 rounded px-2 text-[11px] text-muted'
            }
          >
            <CheckSquare size={11} /> Task
          </button>
        </div>
      </div>

      <div className="px-4 py-3">
        <textarea
          ref={areaRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          rows={5}
          placeholder={
            kind === 'task'
              ? 'What needs to happen? The first line becomes the title.'
              : 'Paste an idea, a command, or a link. The first line becomes the title.'
          }
          className="w-full resize-none rounded-md border border-line bg-bg px-3 py-2.5 text-sm leading-relaxed outline-none placeholder:text-muted/70 focus:border-accent"
        />
      </div>

      <div className="flex items-center gap-2 border-t border-line px-4 py-2.5">
        <span className="text-[10px] text-muted">
          Saved to <code className="font-mono">Inbox/</code>
        </span>
        <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted">
          <Kbd>Ctrl</Kbd> + <Kbd>Enter</Kbd> to save
        </span>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button variant="primary" size="sm" onClick={() => void submit()}>
          Capture
        </Button>
      </div>
    </Modal>
  )
}
