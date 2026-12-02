import {
  Check,
  Columns2,
  Eye,
  FileWarning,
  Loader2,
  Pencil,
  Save,
  SquarePen,
  Trash2
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { DocMeta } from '@shared/types'
import { useStore } from '@/store'
import { Button, IconButton } from './ui'
import { CodeEditor } from './Editor'
import { Preview } from './Preview'

type Mode = 'edit' | 'split' | 'preview'

export function NoteView(): ReactNode {
  const currentPath = useStore((state) => state.currentPath)
  const content = useStore((state) => state.content)
  const savedContent = useStore((state) => state.savedContent)
  const saving = useStore((state) => state.saving)
  const conflict = useStore((state) => state.conflict)
  const docs = useStore((state) => state.docs)
  const updateContent = useStore((state) => state.updateContent)
  const saveCurrent = useStore((state) => state.saveCurrent)
  const reloadConflict = useStore((state) => state.reloadConflict)
  const overwriteConflict = useStore((state) => state.overwriteConflict)
  const openDoc = useStore((state) => state.openDoc)
  const openWikiLink = useStore((state) => state.openWikiLink)
  const deletePath = useStore((state) => state.deletePath)

  const [mode, setMode] = useState<Mode>('split')
  const [previewSource, setPreviewSource] = useState(content)
  const [backlinks, setBacklinks] = useState<DocMeta[]>([])
  const previewTimer = useRef<number | null>(null)

  const meta = currentPath ? docs[currentPath] : undefined
  const dirty = content !== savedContent

  useEffect(() => {
    if (previewTimer.current) window.clearTimeout(previewTimer.current)
    previewTimer.current = window.setTimeout(() => setPreviewSource(content), 180)
    return () => {
      if (previewTimer.current) window.clearTimeout(previewTimer.current)
    }
  }, [content])

  useEffect(() => {
    if (!currentPath) {
      setBacklinks([])
      return
    }
    let alive = true
    void window.api.backlinks(currentPath).then((links) => {
      if (alive) setBacklinks(links)
    })
    return () => {
      alive = false
    }
  }, [currentPath, meta?.mtimeMs])

  useEffect(() => {
    if (!currentPath || !dirty || conflict) return
    const timer = window.setTimeout(() => {
      void saveCurrent()
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [content, currentPath, dirty, conflict, saveCurrent])

  if (!currentPath) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted">
        Select a note from the explorer.
      </div>
    )
  }

  const parts = currentPath.split('/')

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3">
        <div className="flex min-w-0 flex-1 items-center gap-1 text-[11px] text-muted">
          {parts.slice(0, -1).map((part, index) => (
            <span key={`${part}-${index}`} className="flex items-center gap-1">
              <span className="truncate">{part}</span>
              <span className="text-line">/</span>
            </span>
          ))}
          <span className="truncate font-medium text-fg/80">{parts[parts.length - 1]}</span>
          {meta?.type === 'task' ? (
            <span className="ml-2 rounded bg-warn/15 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-warn">
              {meta.status}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          <div className="mr-1 flex items-center rounded-md border border-line p-0.5">
            <IconButton
              label="Edit only"
              className={mode === 'edit' ? 'h-6 w-6 bg-panel2 text-fg' : 'h-6 w-6'}
              onClick={() => setMode('edit')}
            >
              <Pencil size={12} />
            </IconButton>
            <IconButton
              label="Split view"
              className={mode === 'split' ? 'h-6 w-6 bg-panel2 text-fg' : 'h-6 w-6'}
              onClick={() => setMode('split')}
            >
              <Columns2 size={12} />
            </IconButton>
            <IconButton
              label="Preview only"
              className={mode === 'preview' ? 'h-6 w-6 bg-panel2 text-fg' : 'h-6 w-6'}
              onClick={() => setMode('preview')}
            >
              <Eye size={12} />
            </IconButton>
          </div>

          <Button
            variant={dirty ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => void saveCurrent()}
            disabled={saving}
            title="Save (Ctrl/Cmd+S)"
          >
            {saving ? (
              <Loader2 size={13} className="animate-spin" />
            ) : dirty ? (
              <Save size={13} />
            ) : (
              <Check size={13} />
            )}
            {saving ? 'Saving' : dirty ? 'Save' : 'Saved'}
          </Button>

          <IconButton label="Delete note" onClick={() => void deletePath(currentPath)}>
            <Trash2 size={14} />
          </IconButton>
        </div>
      </div>

      {conflict ? (
        <div className="flex shrink-0 items-center gap-3 border-b border-warn/30 bg-warn/10 px-4 py-2 text-xs">
          <FileWarning size={15} className="shrink-0 text-warn" />
          <span className="min-w-0 flex-1 text-fg/85">
            This file changed on disk while you had unsaved edits.
          </span>
          <Button size="sm" variant="subtle" onClick={() => void reloadConflict()}>
            Reload from disk
          </Button>
          <Button size="sm" variant="danger" onClick={() => void overwriteConflict()}>
            Keep mine
          </Button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {mode !== 'preview' ? (
          <div className="min-w-0 flex-1 overflow-hidden">
            <CodeEditor
              docKey={currentPath}
              value={content}
              onChange={updateContent}
              onSave={() => void saveCurrent()}
            />
          </div>
        ) : null}

        {mode !== 'edit' ? (
          <div
            className={
              mode === 'split'
                ? 'min-w-0 flex-1 overflow-y-auto border-l border-line bg-panel/30'
                : 'min-w-0 flex-1 overflow-y-auto bg-panel/30'
            }
          >
            <Preview
              content={previewSource}
              currentPath={currentPath}
              onOpenPath={(path) => void openDoc(path)}
              onWikiLink={(target) => void openWikiLink(target)}
            />
          </div>
        ) : null}
      </div>

      <div className="flex h-7 shrink-0 items-center gap-3 border-t border-line px-3 text-[10px] text-muted">
        <span className="inline-flex items-center gap-1">
          <SquarePen size={10} />
          {content.trim() ? content.trim().split(/\s+/).length : 0} words
        </span>
        <span className="text-line">|</span>
        <span className="truncate font-mono">{currentPath}</span>
        <span className="ml-auto inline-flex items-center gap-1">
          {meta?.type ?? 'note'}
          {meta?.project ? ` · ${meta.project}` : ''}
        </span>
      </div>

      {backlinks.length > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-line px-3 py-1.5">
          <span className="mr-1 text-[10px] uppercase tracking-wide text-muted">Linked from</span>
          {backlinks.slice(0, 6).map((link) => (
            <button
              key={link.path}
              onClick={() => void openDoc(link.path)}
              className="rounded border border-line bg-panel2 px-1.5 py-0.5 text-[10px] text-fg/75 hover:border-accent/40 hover:text-fg"
            >
              {link.title}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
