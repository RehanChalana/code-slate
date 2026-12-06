import {
  FileText,
  FolderOpen,
  FolderPlus,
  HardDriveDownload,
  Search,
  Sparkles,
  Terminal
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useStore } from '@/store'
import { RestoreDialog } from './RestoreDialog'
import { Button } from './ui'

export function Welcome(): ReactNode {
  const openWorkspace = useStore((state) => state.openWorkspace)
  const createWorkspace = useStore((state) => state.createWorkspace)
  const openDemo = useStore((state) => state.openDemo)
  const openRecent = useStore((state) => state.openRecent)
  const recents = useStore((state) => state.recents)
  const loading = useStore((state) => state.loading)
  const [restoreOpen, setRestoreOpen] = useState(false)

  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-18%] h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-accent/10 blur-[120px]" />
        <div className="absolute bottom-[-20%] right-[5%] h-[320px] w-[520px] rounded-full bg-accent2/8 blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,var(--cs-bg)_78%)]" />
      </div>

      <div className="relative w-full max-w-xl px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-[#08101f] shadow-lg shadow-accent/20">
            <Terminal size={22} strokeWidth={2.4} />
          </div>
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.22em] text-muted">
              Offline-first workspace
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">Code Slate</h1>
          </div>
        </div>

        <p className="mt-5 max-w-md text-[15px] leading-relaxed text-fg/80">
          Notes, technical docs, snippets, projects, and tasks in one developer workspace. Every
          document is a Markdown file in a folder you choose — no database, no account.
        </p>

        <div className="mt-7 flex flex-wrap gap-2.5">
          <Button variant="primary" onClick={() => void openWorkspace()} disabled={loading}>
            <FolderOpen size={16} /> Open workspace
          </Button>
          <Button variant="subtle" onClick={() => void createWorkspace()} disabled={loading}>
            <FolderPlus size={16} /> Create workspace
          </Button>
          <Button variant="subtle" onClick={() => void openDemo()} disabled={loading}>
            <Sparkles size={16} /> Try the demo
          </Button>
          <Button variant="subtle" onClick={() => setRestoreOpen(true)} disabled={loading}>
            <HardDriveDownload size={16} /> Restore from GitHub
          </Button>
        </div>

        {recents.length > 0 ? (
          <div className="mt-9">
            <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.18em] text-muted">
              Recent workspaces
            </div>
            <div className="overflow-hidden rounded-lg border border-line bg-panel/60">
              {recents.slice(0, 4).map((root) => (
                <button
                  key={root}
                  onClick={() => void openRecent(root)}
                  className="flex w-full items-center gap-2.5 border-b border-line/60 px-3 py-2.5 text-left text-sm last:border-b-0 hover:bg-panel2"
                >
                  <FolderOpen size={14} className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg/80">{root}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <FileText size={12} /> Plain Markdown
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Search size={12} /> Full-text search
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Terminal size={12} /> Ctrl/Cmd + K
          </span>
        </div>
      </div>

      <RestoreDialog open={restoreOpen} onClose={() => setRestoreOpen(false)} />
    </div>
  )
}
