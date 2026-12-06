import {
  Check,
  ChevronLeft,
  ChevronRight,
  Code,
  Columns2,
  Download,
  Eye,
  FileWarning,
  Heading2,
  Italic,
  Link,
  ListTodo,
  Loader2,
  Maximize2,
  Pencil,
  Printer,
  Save,
  SquarePen,
  Trash2,
  X
} from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from 'react'
import type { DocMeta } from '@shared/types'
import { useStore } from '@/store'
import { Button, IconButton, Kbd } from './ui'
import { CodeEditor, type CodeEditorHandle } from './Editor'
import { ExportDialog } from './ExportDialog'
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
  const renameNoteTitle = useStore((state) => state.renameNoteTitle)
  const tabs = useStore((state) => state.tabs)
  const history = useStore((state) => state.history)
  const historyIndex = useStore((state) => state.historyIndex)
  const closeTab = useStore((state) => state.closeTab)
  const goBack = useStore((state) => state.goBack)
  const goForward = useStore((state) => state.goForward)

  const [mode, setMode] = useState<Mode>('split')
  const [previewSource, setPreviewSource] = useState(content)
  const [backlinks, setBacklinks] = useState<DocMeta[]>([])
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [readerOpen, setReaderOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [splitPercent, setSplitPercent] = useState(() => {
    const stored = Number(localStorage.getItem('codeslate-split'))
    return Number.isFinite(stored) && stored >= 20 && stored <= 80 ? stored : 50
  })
  const previewTimer = useRef<number | null>(null)
  const editorRef = useRef<CodeEditorHandle>(null)
  const splitRef = useRef<HTMLDivElement>(null)
  const splitPercentRef = useRef(splitPercent)
  const draggingSplit = useRef(false)
  const skipTitleBlur = useRef(false)
  splitPercentRef.current = splitPercent

  const meta = currentPath ? docs[currentPath] : undefined
  const dirty = content !== savedContent
  const displayTitle =
    meta?.title ??
    (currentPath ? currentPath.split('/').pop()?.replace(/\.md$/i, '') ?? '' : '')
  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0
  const visibleTabs = tabs.filter((path) => docs[path])
  const canBack =
    historyIndex > 0 && history.slice(0, historyIndex).some((path) => docs[path])
  const canForward =
    historyIndex >= 0 &&
    history.slice(historyIndex + 1).some((path) => docs[path])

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

  useEffect(() => {
    setEditingTitle(false)
    if (!currentPath) setReaderOpen(false)
  }, [currentPath])

  useEffect(() => {
    if (!readerOpen) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) {
        setReaderOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [readerOpen])

  useEffect(() => {
    const onMove = (event: PointerEvent): void => {
      if (!draggingSplit.current) return
      const rect = splitRef.current?.getBoundingClientRect()
      if (!rect || rect.width === 0) return
      const percent = ((event.clientX - rect.left) / rect.width) * 100
      setSplitPercent(Math.min(80, Math.max(20, percent)))
    }
    const onUp = (): void => {
      if (!draggingSplit.current) return
      draggingSplit.current = false
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      localStorage.setItem('codeslate-split', String(Math.round(splitPercentRef.current)))
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [])

  const beginTitleEdit = (): void => {
    if (!currentPath) return
    skipTitleBlur.current = false
    setTitleDraft(meta?.title ?? displayTitle)
    setEditingTitle(true)
  }

  const commitTitle = async (): Promise<void> => {
    if (!currentPath || renaming) return
    const value = titleDraft.replace(/\s+/g, ' ').trim()
    setEditingTitle(false)
    if (!value || value === meta?.title) return
    setRenaming(true)
    await renameNoteTitle(currentPath, value)
    setRenaming(false)
  }

  const startSplitDrag = (event: ReactPointerEvent<HTMLDivElement>): void => {
    event.preventDefault()
    draggingSplit.current = true
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }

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
      {visibleTabs.length > 0 ? (
        <div className="flex h-8 shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-panel/60 px-2">
          {visibleTabs.map((path) => {
            const tab = docs[path]
            const title =
              tab?.title ?? path.split('/').pop()?.replace(/\.md$/i, '') ?? path
            const active = path === currentPath
            return (
              <div
                key={path}
                className={
                  active
                    ? 'group flex h-6 max-w-52 shrink-0 items-center gap-1 rounded border border-line bg-panel2 pl-2 pr-1'
                    : 'group flex h-6 max-w-52 shrink-0 items-center gap-1 rounded border border-transparent pl-2 pr-1 hover:bg-panel2'
                }
              >
                <button
                  onClick={() => void openDoc(path)}
                  className={
                    active
                      ? 'min-w-0 truncate text-left text-[11px] text-fg'
                      : 'min-w-0 truncate text-left text-[11px] text-muted hover:text-fg'
                  }
                  title={path}
                >
                  {title}
                </button>
                {active && dirty ? (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-warn"
                    title="Unsaved changes"
                  />
                ) : null}
                <button
                  onClick={() => void closeTab(path)}
                  aria-label={`Close ${title}`}
                  className={
                    active
                      ? 'rounded p-0.5 text-muted hover:bg-line hover:text-fg'
                      : 'rounded p-0.5 text-muted opacity-0 hover:bg-line hover:text-fg group-hover:opacity-100'
                  }
                >
                  <X size={10} />
                </button>
              </div>
            )
          })}
        </div>
      ) : null}

      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3">
        <div className="flex shrink-0 items-center">
          <IconButton
            label="Back (Alt+Left)"
            className="h-6 w-6"
            onClick={() => void goBack()}
            disabled={!canBack}
          >
            <ChevronLeft size={14} />
          </IconButton>
          <IconButton
            label="Forward (Alt+Right)"
            className="h-6 w-6"
            onClick={() => void goForward()}
            disabled={!canForward}
          >
            <ChevronRight size={14} />
          </IconButton>
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1 text-[11px] text-muted">
          {parts.slice(0, -1).map((part, index) => (
            <span key={`${part}-${index}`} className="flex items-center gap-1">
              <span className="truncate">{part}</span>
              <span className="text-line">/</span>
            </span>
          ))}
          {editingTitle ? (
            <input
              autoFocus
              value={titleDraft}
              onChange={(event) => setTitleDraft(event.target.value)}
              onFocus={(event) => event.currentTarget.select()}
              onBlur={() => {
                if (skipTitleBlur.current) {
                  skipTitleBlur.current = false
                  return
                }
                void commitTitle()
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  event.currentTarget.blur()
                } else if (event.key === 'Escape') {
                  event.preventDefault()
                  skipTitleBlur.current = true
                  setEditingTitle(false)
                }
              }}
              aria-label="Note title"
              className="min-w-0 max-w-[20rem] rounded border border-accent/50 bg-bg px-1.5 py-0.5 text-[12px] font-medium text-fg outline-none"
            />
          ) : (
            <button
              onClick={beginTitleEdit}
              className="group inline-flex min-w-0 items-center gap-1 rounded px-1 py-0.5 text-left font-medium text-fg/80 hover:bg-panel2 hover:text-fg"
              title="Rename note"
            >
              <span className="truncate">{displayTitle}</span>
              {renaming ? (
                <Loader2 size={10} className="shrink-0 animate-spin text-accent" />
              ) : (
                <Pencil size={10} className="shrink-0 opacity-40 group-hover:opacity-80" />
              )}
            </button>
          )}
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

          <IconButton
            label="Full-screen preview"
            onClick={() => setReaderOpen(true)}
            title="Read this note full screen"
          >
            <Maximize2 size={14} />
          </IconButton>

          <IconButton
            label="Export note"
            onClick={() => setExportOpen(true)}
            title="Export as Markdown, HTML, or PDF"
          >
            <Download size={14} />
          </IconButton>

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

      <div
        ref={splitRef}
        className="grid min-h-0 flex-1"
        style={{
          gridTemplateColumns:
            mode === 'split' ? `${splitPercent}% 6px minmax(0, 1fr)` : 'minmax(0, 1fr)'
        }}
      >
        {mode !== 'preview' ? (
          <div className="flex min-w-0 flex-col overflow-hidden">
            <div className="flex h-8 shrink-0 items-center gap-0.5 border-b border-line bg-panel/30 px-2">
              <IconButton
                label="Bold (Ctrl/Cmd+B)"
                className="h-6 w-6"
                onClick={() => editorRef.current?.format('bold')}
              >
                <span className="text-[12px] font-bold">B</span>
              </IconButton>
              <IconButton
                label="Italic (Ctrl/Cmd+I)"
                className="h-6 w-6"
                onClick={() => editorRef.current?.format('italic')}
              >
                <Italic size={12} />
              </IconButton>
              <IconButton
                label="Inline code (Ctrl/Cmd+E)"
                className="h-6 w-6"
                onClick={() => editorRef.current?.format('code')}
              >
                <Code size={12} />
              </IconButton>
              <IconButton
                label="Link (Ctrl/Cmd+Shift+K)"
                className="h-6 w-6"
                onClick={() => editorRef.current?.format('link')}
              >
                <Link size={12} />
              </IconButton>
              <span className="mx-1 h-4 w-px bg-line" />
              <IconButton
                label="Heading (Ctrl/Cmd+Shift+H)"
                className="h-6 w-6"
                onClick={() => editorRef.current?.format('heading')}
              >
                <Heading2 size={12} />
              </IconButton>
              <IconButton
                label="Checklist (Ctrl/Cmd+Shift+L)"
                className="h-6 w-6"
                onClick={() => editorRef.current?.format('checklist')}
              >
                <ListTodo size={12} />
              </IconButton>
            </div>
            <div className="min-h-0 flex-1">
              <CodeEditor
                ref={editorRef}
                docKey={currentPath}
                value={content}
                onChange={updateContent}
                onSave={() => void saveCurrent()}
              />
            </div>
          </div>
        ) : null}

        {mode === 'split' ? (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-valuemin={20}
            aria-valuemax={80}
            aria-valuenow={Math.round(splitPercent)}
            onPointerDown={startSplitDrag}
            onDoubleClick={() => {
              setSplitPercent(50)
              localStorage.setItem('codeslate-split', '50')
            }}
            className="group relative flex touch-none cursor-col-resize items-center justify-center bg-panel/40"
            title="Drag to resize (double-click to reset)"
          >
            <span className="h-full w-px bg-line transition-colors group-hover:bg-accent/70" />
          </div>
        ) : null}

        {mode !== 'edit' ? (
          <div className="min-w-0 overflow-y-auto bg-panel/30">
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
          {wordCount} words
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

      {readerOpen ? (
        <div className="print-note fixed inset-0 z-40 flex flex-col bg-bg">
          <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-4">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-accent/15 text-accent">
              <Eye size={14} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{displayTitle}</div>
              <div className="truncate font-mono text-[10px] text-muted">{currentPath}</div>
            </div>
            <span className="text-[10px] text-muted">{wordCount} words</span>
            <IconButton
              label="Print"
              onClick={() => window.print()}
              title="Print this note"
            >
              <Printer size={14} />
            </IconButton>
            <Button variant="subtle" size="sm" onClick={() => setReaderOpen(false)}>
              Exit <Kbd>Esc</Kbd>
            </Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-3xl">
              <Preview
                content={content}
                currentPath={currentPath}
                onOpenPath={(path) => void openDoc(path)}
                onWikiLink={(target) => void openWikiLink(target)}
              />
            </div>
          </div>
        </div>
      ) : null}

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        content={content}
        notePath={currentPath}
        title={displayTitle}
        onPrint={() => {
          setReaderOpen(true)
          window.setTimeout(() => window.print(), 300)
        }}
      />
    </div>
  )
}
