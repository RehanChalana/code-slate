import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '@/store'
import { Button, Modal } from './ui'

export function PromptDialog(): ReactNode {
  const prompt = useStore((state) => state.prompt)
  const closePrompt = useStore((state) => state.closePrompt)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (prompt) setValue(prompt.value)
  }, [prompt])

  const submit = async (): Promise<void> => {
    if (!prompt || busy) return
    setBusy(true)
    try {
      await prompt.onSubmit(value)
      closePrompt()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={Boolean(prompt)} onClose={closePrompt} className="max-w-md">
      {prompt ? (
        <div className="p-5">
          <h2 className="text-sm font-semibold">{prompt.title}</h2>
          <p className="mt-1 text-xs text-muted">{prompt.label}</p>
          <input
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submit()
              if (event.key === 'Escape') closePrompt()
            }}
            className="mt-3 w-full rounded-md border border-line bg-bg px-3 py-2 font-mono text-sm outline-none focus:border-accent"
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={closePrompt}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={() => void submit()} disabled={busy}>
              {prompt.confirmLabel ?? 'Save'}
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}
