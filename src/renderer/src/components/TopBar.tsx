import {
  CheckSquare,
  CircleAlert,
  Cloud,
  CloudCheck,
  CloudOff,
  Code2,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Zap
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { SyncState } from '@shared/types'
import { useStore, type View } from '@/store'
import { IconButton, Kbd } from './ui'

function syncIcon(state: SyncState | null): { icon: ReactNode; label: string } {
  if (!state?.configured) {
    return { icon: <Cloud size={16} />, label: 'Set up GitHub backup' }
  }
  if (state.status === 'syncing') {
    return {
      icon: <Loader2 size={16} className="animate-spin text-accent" />,
      label: state.phase ?? 'Syncing with GitHub'
    }
  }
  if (state.status === 'conflict') {
    return {
      icon: <CircleAlert size={16} className="text-warn" />,
      label: 'Backup conflict — open settings'
    }
  }
  if (state.status === 'error') {
    return {
      icon: <CircleAlert size={16} className="text-danger" />,
      label: state.error?.message ?? 'Backup failed — open settings'
    }
  }
  if (state.status === 'auth-required') {
    return {
      icon: <KeyRound size={16} className="text-warn" />,
      label: 'Reconnect GitHub backup'
    }
  }
  if (state.status === 'offline') {
    return { icon: <CloudOff size={16} className="text-muted" />, label: 'Offline — will sync later' }
  }
  return {
    icon: <CloudCheck size={16} className="text-accent2" />,
    label: state.lastSyncAt ? 'Backed up to GitHub — open settings' : 'GitHub backup ready'
  }
}

const tabs: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'snippets', label: 'Snippets', icon: Code2 }
]

export function TopBar(): ReactNode {
  const name = useStore((state) => state.name)
  const view = useStore((state) => state.view)
  const theme = useStore((state) => state.theme)
  const setView = useStore((state) => state.setView)
  const newNote = useStore((state) => state.newNote)
  const toggleTheme = useStore((state) => state.toggleTheme)
  const setPaletteOpen = useStore((state) => state.setPaletteOpen)
  const setQuickCaptureOpen = useStore((state) => state.setQuickCaptureOpen)
  const sync = useStore((state) => state.sync)
  const syncStatus = syncIcon(sync)

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
      <button
        onClick={() => setView('dashboard')}
        className="flex shrink-0 items-center gap-2 rounded-md px-1 py-1 hover:bg-panel2"
        title="Go to dashboard"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-accent text-[#08101f]">
          <Code2 size={14} strokeWidth={2.6} />
        </span>
        <span className="max-w-40 truncate text-sm font-semibold">{name || 'Code Slate'}</span>
      </button>

      <div className="mx-1 h-5 w-px bg-line" />

      <nav className="flex items-center gap-0.5">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = view === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setView(tab.id)}
              className={
                active
                  ? 'flex h-8 items-center gap-1.5 rounded-md bg-panel2 px-2.5 text-xs font-medium text-fg'
                  : 'flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted hover:bg-panel2 hover:text-fg'
              }
            >
              <Icon size={14} />
              {tab.label}
            </button>
          )
        })}
      </nav>

      <div className="flex flex-1 justify-center px-3">
        <button
          onClick={() => setPaletteOpen(true)}
          className="flex h-8 w-full max-w-md items-center gap-2 rounded-md border border-line bg-bg px-2.5 text-left text-xs text-muted hover:border-accent/40 hover:text-fg/80"
        >
          <Search size={13} />
          <span className="flex-1 truncate">Search notes, tasks, snippets…</span>
          <Kbd>Ctrl K</Kbd>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <IconButton label="Quick capture (Ctrl+Shift+N)" onClick={() => setQuickCaptureOpen(true)}>
          <Zap size={16} />
        </IconButton>
        <IconButton label="New note (Ctrl+N)" onClick={() => void newNote()}>
          <Plus size={17} />
        </IconButton>
        <IconButton label={syncStatus.label} onClick={() => setView('settings')}>
          {syncStatus.icon}
        </IconButton>
        <IconButton label="Toggle theme" onClick={toggleTheme}>
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </IconButton>
        <IconButton label="Settings" onClick={() => setView('settings')}>
          <Settings size={16} />
        </IconButton>
      </div>
    </header>
  )
}
