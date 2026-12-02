import { FolderOpen, FolderPlus, Info, Keyboard, Moon, RefreshCw, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { useStore } from '@/store'
import { Button, Kbd } from './ui'

const shortcuts: { keys: string; label: string }[] = [
  { keys: 'Ctrl/Cmd + K', label: 'Search and command palette' },
  { keys: 'Ctrl/Cmd + N', label: 'New note' },
  { keys: 'Ctrl/Cmd + Shift + N', label: 'Quick capture' },
  { keys: 'Ctrl/Cmd + S', label: 'Save the current note' },
  { keys: 'Ctrl/Cmd + B', label: 'Toggle the explorer' },
  { keys: 'Esc', label: 'Close the palette or dialog' }
]

export function SettingsView(): ReactNode {
  const root = useStore((state) => state.root)
  const name = useStore((state) => state.name)
  const docs = useStore((state) => state.docs)
  const theme = useStore((state) => state.theme)
  const toggleTheme = useStore((state) => state.toggleTheme)
  const openWorkspace = useStore((state) => state.openWorkspace)
  const createWorkspace = useStore((state) => state.createWorkspace)
  const refresh = useStore((state) => state.refresh)

  const counts = Object.values(docs).reduce<Record<string, number>>((accumulator, doc) => {
    accumulator[doc.type] = (accumulator[doc.type] ?? 0) + 1
    return accumulator
  }, {})

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-8 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted">Workspace, appearance, and keyboard shortcuts.</p>

        <section className="mt-6 rounded-lg border border-line bg-panel">
          <header className="border-b border-line px-4 py-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Workspace</h2>
          </header>
          <div className="space-y-4 px-4 py-4">
            <div>
              <div className="text-sm font-medium">{name}</div>
              <div className="mt-0.5 break-all font-mono text-[11px] text-muted">{root}</div>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] text-muted">
              <span className="rounded border border-line bg-panel2 px-2 py-0.5">
                {counts.note ?? 0} notes
              </span>
              <span className="rounded border border-line bg-panel2 px-2 py-0.5">
                {counts.task ?? 0} tasks
              </span>
              <span className="rounded border border-line bg-panel2 px-2 py-0.5">
                {counts.project ?? 0} projects
              </span>
              <span className="rounded border border-line bg-panel2 px-2 py-0.5">
                {counts.snippet ?? 0} snippets
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="subtle" size="sm" onClick={() => void openWorkspace()}>
                <FolderOpen size={14} /> Open another folder
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void createWorkspace()}>
                <FolderPlus size={14} /> Create workspace
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void refresh()}>
                <RefreshCw size={13} /> Rescan files
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void window.api.openInShell('.')}>
                <FolderOpen size={13} /> Show in file manager
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-muted">
              All content is stored as <code className="font-mono">.md</code> files in this folder.
              Delete the app and the workspace still opens in any text editor.
            </p>
          </div>
        </section>

        <section className="mt-4 rounded-lg border border-line bg-panel">
          <header className="border-b border-line px-4 py-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Appearance</h2>
          </header>
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              {theme === 'dark' ? <Moon size={16} className="text-accent" /> : <Sun size={16} className="text-warn" />}
              <div>
                <div className="text-sm">{theme === 'dark' ? 'Dark' : 'Light'} theme</div>
                <div className="text-[11px] text-muted">Follows your choice, not the OS.</div>
              </div>
            </div>
            <Button variant="subtle" size="sm" onClick={toggleTheme}>
              Switch to {theme === 'dark' ? 'light' : 'dark'}
            </Button>
          </div>
        </section>

        <section className="mt-4 rounded-lg border border-line bg-panel">
          <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
            <Keyboard size={13} className="text-muted" />
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Shortcuts</h2>
          </header>
          <div className="divide-y divide-line/60">
            {shortcuts.map((shortcut) => (
              <div key={shortcut.keys} className="flex items-center justify-between px-4 py-2">
                <span className="text-[13px] text-fg/85">{shortcut.label}</span>
                <Kbd>{shortcut.keys}</Kbd>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-4 rounded-lg border border-line bg-panel">
          <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
            <Info size={13} className="text-muted" />
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">About</h2>
          </header>
          <div className="space-y-2 px-4 py-4 text-[12px] leading-relaxed text-muted">
            <p>
              <span className="font-medium text-fg">Code Slate</span> 0.1.0 — an offline-first,
              Markdown-native workspace for developers.
            </p>
            <p>
              Built with Electron, React, CodeMirror 6, and Tailwind. No database, no account, no
              sync. Frontmatter is YAML; everything else is plain Markdown.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
