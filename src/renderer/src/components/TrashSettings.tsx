import { FileText, Folder, RefreshCw, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { TrashItem } from '@shared/types'
import { timeAgo } from '@/lib/format'
import { useStore } from '@/store'
import { Badge, Button, IconButton } from './ui'

export function TrashSettings(): ReactNode {
  const trashVersion = useStore((state) => state.trashVersion)
  const restoreTrash = useStore((state) => state.restoreTrash)
  const emptyTrash = useStore((state) => state.emptyTrash)
  const [items, setItems] = useState<TrashItem[]>([])
  const [busy, setBusy] = useState(false)

  const load = async (): Promise<void> => {
    try {
      setItems(await window.api.listTrash())
    } catch {
      setItems([])
    }
  }

  useEffect(() => {
    void load()
    // Reload after deletes, restores, or emptying.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trashVersion])

  const restore = async (id: string): Promise<void> => {
    setBusy(true)
    await restoreTrash(id)
    setBusy(false)
  }

  const empty = async (): Promise<void> => {
    setBusy(true)
    await emptyTrash()
    setBusy(false)
  }

  return (
    <section className="mt-4 rounded-lg border border-line bg-panel">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <Trash2 size={13} className="text-muted" />
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Trash</h2>
        {items.length > 0 ? <Badge>{items.length}</Badge> : null}
        <IconButton
          label="Refresh trash"
          className="ml-auto h-6 w-6"
          onClick={() => void load()}
        >
          <RefreshCw size={12} />
        </IconButton>
      </header>

      <div className="px-4 py-3">
        {items.length === 0 ? (
          <p className="text-[11px] leading-relaxed text-muted">
            Deleted notes and folders appear here. Trash is stored locally and is never synced.
          </p>
        ) : (
          <div className="divide-y divide-line/60">
            {items.map((item) => (
              <div key={item.id} className="flex items-center gap-2 py-2">
                {item.kind === 'dir' ? (
                  <Folder size={14} className="shrink-0 text-accent/80" />
                ) : (
                  <FileText size={14} className="shrink-0 text-muted" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] text-fg/85">{item.name}</div>
                  <div className="truncate font-mono text-[10px] text-muted">
                    {item.originalPath}
                  </div>
                </div>
                <span className="shrink-0 text-[10px] text-muted">
                  {timeAgo(Date.parse(item.deletedAt))}
                </span>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => void restore(item.id)}
                  disabled={busy}
                >
                  <RotateCcw size={12} /> Restore
                </Button>
              </div>
            ))}
          </div>
        )}

        {items.length > 0 ? (
          <div className="mt-3 flex justify-end">
            <Button variant="danger" size="sm" onClick={() => void empty()} disabled={busy}>
              <Trash2 size={12} /> Empty trash
            </Button>
          </div>
        ) : null}

        <p className="mt-2 text-[10px] leading-relaxed text-muted">
          Trash is local to this device and is never synced.
        </p>
      </div>
    </section>
  )
}
