import {
  CalendarDays,
  CheckSquare,
  Cloud,
  CloudCheck,
  Code2,
  FilePlus2,
  FileText,
  FolderKanban,
  FolderOpen,
  FolderPlus,
  LayoutDashboard,
  LayoutTemplate,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Zap
} from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode
} from 'react'
import type { DocType, SearchHit } from '@shared/types'
import { useStore } from '@/store'
import { Kbd, Modal } from './ui'

interface Item {
  key: string
  label: string
  sub?: string
  section: 'Actions' | 'Recent' | 'Results'
  icon: typeof FileText
  run: () => void
}

function typeIcon(type: DocType): typeof FileText {
  if (type === 'task') return CheckSquare
  if (type === 'snippet') return Code2
  if (type === 'project') return FolderKanban
  return FileText
}

export function CommandPalette(): ReactNode {
  const open = useStore((state) => state.paletteOpen)
  const setOpen = useStore((state) => state.setPaletteOpen)
  const docs = useStore((state) => state.docs)
  const openDoc = useStore((state) => state.openDoc)
  const newNote = useStore((state) => state.newNote)
  const newTask = useStore((state) => state.newTask)
  const newSnippet = useStore((state) => state.newSnippet)
  const openWorkspace = useStore((state) => state.openWorkspace)
  const createWorkspace = useStore((state) => state.createWorkspace)
  const refresh = useStore((state) => state.refresh)
  const toggleTheme = useStore((state) => state.toggleTheme)
  const setView = useStore((state) => state.setView)
  const setQuickCaptureOpen = useStore((state) => state.setQuickCaptureOpen)
  const saveCurrent = useStore((state) => state.saveCurrent)
  const sync = useStore((state) => state.sync)
  const syncNow = useStore((state) => state.syncNow)
  const selectedFolder = useStore((state) => state.selectedFolder)
  const openPrompt = useStore((state) => state.openPrompt)
  const createFolder = useStore((state) => state.createFolder)
  const setTemplateDialogOpen = useStore((state) => state.setTemplateDialogOpen)
  const openDailyNote = useStore((state) => state.openDailyNote)

  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    setHits([])
    window.setTimeout(() => inputRef.current?.focus(), 20)
  }, [open])

  useEffect(() => {
    if (!open) return
    const trimmed = query.trim()
    if (!trimmed) {
      setHits([])
      return
    }
    const timer = window.setTimeout(() => {
      void window.api
        .search(trimmed)
        .then(setHits)
        .catch(() => setHits([]))
    }, 120)
    return () => window.clearTimeout(timer)
  }, [query, open])

  const newFolder = (): void => {
    const base = selectedFolder === null ? 'Notes' : selectedFolder
    openPrompt({
      title: 'New folder',
      label: 'Path relative to the workspace',
      value: base ? `${base}/New folder` : 'New folder',
      confirmLabel: 'Create',
      onSubmit: (value) => {
        const clean = value.replace(/\/+$/, '')
        const index = clean.lastIndexOf('/')
        return createFolder(
          index >= 0 ? clean.slice(0, index) : '',
          index >= 0 ? clean.slice(index + 1) : clean
        )
      }
    })
  }

  const actions = useMemo(
    () => [
      { key: 'new-note', label: 'New note', sub: 'Ctrl/Cmd + N', icon: FilePlus2, run: () => void newNote() },
      {
        key: 'new-folder',
        label: 'New folder',
        sub: selectedFolder ? `In ${selectedFolder}` : 'In Notes',
        icon: FolderPlus,
        run: newFolder
      },
      {
        key: 'new-from-template',
        label: 'New note from template',
        sub: selectedFolder ? `In ${selectedFolder}` : 'In Notes',
        icon: LayoutTemplate,
        run: () => setTemplateDialogOpen(true)
      },
      {
        key: 'daily-note',
        label: "Open today's daily note",
        sub: 'Create it if it does not exist',
        icon: CalendarDays,
        run: () => void openDailyNote()
      },
      { key: 'new-task', label: 'New task', sub: '', icon: CheckSquare, run: () => void newTask() },
      { key: 'new-snippet', label: 'New snippet', sub: '', icon: Code2, run: () => void newSnippet() },
      {
        key: 'capture',
        label: 'Quick capture',
        sub: 'Ctrl/Cmd + Shift + N',
        icon: Zap,
        run: () => setQuickCaptureOpen(true)
      },
      { key: 'save', label: 'Save current note', sub: 'Ctrl/Cmd + S', icon: FileText, run: () => void saveCurrent() },
      sync?.configured
        ? {
            key: 'sync-now',
            label: 'Back up workspace to GitHub',
            sub: sync.autoSync ? 'Sync now' : 'Manual backup',
            icon: CloudCheck,
            run: () => void syncNow()
          }
        : {
            key: 'sync-setup',
            label: 'Set up GitHub backup',
            sub: 'Connect a personal repository',
            icon: Cloud,
            run: () => setView('settings')
          },
      { key: 'home', label: 'Go to dashboard', sub: '', icon: LayoutDashboard, run: () => setView('dashboard') },
      { key: 'tasks', label: 'Go to tasks', sub: '', icon: CheckSquare, run: () => setView('tasks') },
      { key: 'snippets', label: 'Go to snippets', sub: '', icon: Code2, run: () => setView('snippets') },
      { key: 'settings', label: 'Open settings', sub: '', icon: Settings, run: () => setView('settings') },
      {
        key: 'theme',
        label: 'Toggle light / dark theme',
        sub: '',
        icon: Moon,
        run: () => toggleTheme()
      },
      { key: 'open', label: 'Open another workspace', sub: '', icon: FolderOpen, run: () => void openWorkspace() },
      {
        key: 'create-workspace',
        label: 'Create a new workspace',
        sub: 'Starter folders and welcome note',
        icon: FolderPlus,
        run: () => void createWorkspace()
      },
      { key: 'refresh', label: 'Rescan workspace files', sub: '', icon: RefreshCw, run: () => void refresh() }
    ],
    [
      newNote,
      newTask,
      newSnippet,
      setQuickCaptureOpen,
      saveCurrent,
      setView,
      toggleTheme,
      openWorkspace,
      createWorkspace,
      refresh,
      sync,
      syncNow,
      selectedFolder,
      openPrompt,
      createFolder,
      newFolder,
      setTemplateDialogOpen,
      openDailyNote
    ]
  )

  const items: Item[] = useMemo(() => {
    const trimmed = query.trim().toLowerCase()
    const matchedActions = actions.filter((action) =>
      trimmed ? action.label.toLowerCase().includes(trimmed) : true
    )
    const actionItems: Item[] = matchedActions.map((action) => ({
      key: action.key,
      label: action.label,
      sub: action.sub,
      section: 'Actions',
      icon: action.icon,
      run: action.run
    }))

    if (!trimmed) {
      const recent = Object.values(docs)
        .sort((a, b) => b.mtimeMs - a.mtimeMs)
        .slice(0, 6)
      const recentItems: Item[] = recent.map((doc) => ({
        key: `recent-${doc.path}`,
        label: doc.title,
        sub: doc.path,
        section: 'Recent',
        icon: typeIcon(doc.type),
        run: () => void openDoc(doc.path)
      }))
      return [...actionItems, ...recentItems]
    }

    const docItems: Item[] = hits.map((hit) => ({
      key: `hit-${hit.path}`,
      label: hit.title,
      sub: hit.snippet,
      section: 'Results',
      icon: typeIcon(hit.type),
      run: () => void openDoc(hit.path)
    }))
    return [...actionItems, ...docItems]
  }, [actions, docs, hits, openDoc, query])

  useEffect(() => {
    setActive((value) => Math.min(value, Math.max(0, items.length - 1)))
  }, [items.length])

  const choose = (item: Item | undefined): void => {
    if (!item) return
    setOpen(false)
    item.run()
  }

  const onKeyDown = (event: ReactKeyboardEvent): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((value) => (items.length ? (value + 1) % items.length : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((value) => (items.length ? (value - 1 + items.length) % items.length : 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(items[active])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  let lastSection = ''

  return (
    <Modal open={open} onClose={() => setOpen(false)} className="max-w-xl">
      <div className="flex items-center gap-2 border-b border-line px-3">
        <Search size={15} className="text-muted" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          placeholder="Search notes, tasks, snippets, or run a command…"
          className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-muted/70"
        />
        <Kbd>Esc</Kbd>
      </div>

      <div className="max-h-[52vh] overflow-y-auto py-1">
        {items.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-muted">
            No matches for “{query.trim()}”.
          </div>
        ) : (
          items.map((item, index) => {
            const Icon = item.icon
            const showSection = item.section !== lastSection
            lastSection = item.section
            return (
              <div key={item.key}>
                {showSection ? (
                  <div className="px-3 pb-1 pt-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-muted/80">
                    {item.section}
                  </div>
                ) : null}
                <button
                  onMouseEnter={() => setActive(index)}
                  onClick={() => choose(item)}
                  className={
                    index === active
                      ? 'flex w-full items-center gap-2.5 bg-accent/15 px-3 py-2 text-left'
                      : 'flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-panel2'
                  }
                >
                  <Icon size={14} className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px]">{item.label}</span>
                    {item.sub ? (
                      <span className="block truncate text-[10px] text-muted">{item.sub}</span>
                    ) : null}
                  </span>
                  {index === active ? <Kbd>↵</Kbd> : null}
                </button>
              </div>
            )
          })
        )}
      </div>

      <div className="flex items-center gap-3 border-t border-line px-3 py-1.5 text-[10px] text-muted">
        <span className="inline-flex items-center gap-1">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> navigate
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>↵</Kbd> open
        </span>
        <span className="ml-auto">Plain-text search across the workspace</span>
      </div>
    </Modal>
  )
}
