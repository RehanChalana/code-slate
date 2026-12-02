import { useEffect, type ReactNode } from 'react'
import { useStore } from '@/store'
import { CommandPalette } from './components/CommandPalette'
import { Dashboard } from './components/Dashboard'
import { NoteView } from './components/NoteView'
import { PromptDialog } from './components/PromptDialog'
import { QuickCapture } from './components/QuickCapture'
import { SettingsView } from './components/SettingsView'
import { Sidebar } from './components/Sidebar'
import { SnippetDialog } from './components/SnippetDialog'
import { SnippetsView } from './components/SnippetsView'
import { TaskDialog } from './components/TaskDialog'
import { TasksView } from './components/TasksView'
import { Toasts } from './components/Toasts'
import { TopBar } from './components/TopBar'
import { Welcome } from './components/Welcome'

export default function App(): ReactNode {
  const root = useStore((state) => state.root)
  const view = useStore((state) => state.view)
  const sidebarOpen = useStore((state) => state.sidebarOpen)
  const loading = useStore((state) => state.loading)

  useEffect(() => {
    const store = useStore.getState()
    store.initTheme()
    void store.loadRecents()
    const unsubscribe = window.api.onFsEvent((event) => {
      void useStore.getState().handleFsEvent(event)
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented) return
      const store = useStore.getState()
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()

      if (mod && key === 'k') {
        event.preventDefault()
        store.setPaletteOpen(!store.paletteOpen)
      } else if (mod && event.shiftKey && key === 'n') {
        event.preventDefault()
        store.setQuickCaptureOpen(true)
      } else if (mod && key === 'n') {
        event.preventDefault()
        void store.newNote()
      } else if (mod && key === 's') {
        event.preventDefault()
        void store.saveCurrent()
      } else if (mod && key === 'b') {
        event.preventDefault()
        store.toggleSidebar()
      } else if (mod && event.shiftKey && key === 'f') {
        event.preventDefault()
        store.setPaletteOpen(true)
      } else if (event.key === 'Escape') {
        store.setPaletteOpen(false)
        store.setQuickCaptureOpen(false)
        store.closePrompt()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="flex h-full flex-col overflow-hidden bg-bg text-fg">
      {loading ? (
        <div className="fixed inset-x-0 top-0 z-[70] h-0.5 animate-pulse bg-accent" />
      ) : null}

      {root ? (
        <>
          <TopBar />
          <div className="flex min-h-0 flex-1">
            {sidebarOpen ? <Sidebar /> : null}
            <main className="min-w-0 flex-1 overflow-hidden">
              {view === 'dashboard' ? <Dashboard /> : null}
              {view === 'note' ? <NoteView /> : null}
              {view === 'tasks' ? <TasksView /> : null}
              {view === 'snippets' ? <SnippetsView /> : null}
              {view === 'settings' ? <SettingsView /> : null}
            </main>
          </div>
        </>
      ) : (
        <Welcome />
      )}

      <CommandPalette />
      <QuickCapture />
      <TaskDialog />
      <SnippetDialog />
      <PromptDialog />
      <Toasts />
    </div>
  )
}
