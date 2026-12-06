import { create } from 'zustand'
import type {
  DocMeta,
  FsEvent,
  SnippetInput,
  SyncConnectInput,
  SyncRepoInfo,
  SyncState,
  TaskInput,
  TaskStatus,
  TreeNode,
  WorkspaceSnapshot
} from '@shared/types'
import { DAILY_NOTE_FALLBACK, STARTER_TEMPLATES } from '@shared/templates'

export type View = 'dashboard' | 'note' | 'tasks' | 'snippets' | 'settings'

export const ZOOM_LEVELS = [0.8, 0.9, 1, 1.1, 1.25, 1.5]
export const EDITOR_FONT_SIZES = [11, 12, 13, 14, 15, 16, 18, 20]

export interface Conflict {
  path: string
  diskContent: string
}

export interface Toast {
  id: number
  message: string
  kind: 'info' | 'success' | 'error'
  action?: { label: string; run: () => void }
}

export interface PromptConfig {
  title: string
  label: string
  value: string
  confirmLabel?: string
  onSubmit: (value: string) => void | Promise<void>
}

interface AppStore {
  root: string | null
  name: string
  tree: TreeNode[]
  docs: Record<string, DocMeta>
  recents: string[]
  currentPath: string | null
  content: string
  savedContent: string
  contentHash: string | null
  view: View
  loading: boolean
  saving: boolean
  conflict: Conflict | null
  paletteOpen: boolean
  quickCaptureOpen: boolean
  templateDialogOpen: boolean
  sidebarOpen: boolean
  theme: 'dark' | 'light'
  zoom: number
  editorFontSize: number
  toasts: Toast[]
  prompt: PromptConfig | null
  taskEditorPath: string | null
  snippetEditorPath: string | null
  sync: SyncState | null
  /** null = nothing selected, '' = workspace root, otherwise a folder path. */
  selectedFolder: string | null
  tabs: string[]
  history: string[]
  historyIndex: number
  trashVersion: number

  loadRecents: () => Promise<void>
  openWorkspace: () => Promise<void>
  createWorkspace: () => Promise<void>
  openRecent: (root: string) => Promise<void>
  openDemo: () => Promise<void>
  applySnapshot: (snapshot: WorkspaceSnapshot) => void
  refresh: () => Promise<void>
  openDoc: (path: string) => Promise<void>
  closeTab: (path: string) => Promise<void>
  goBack: () => Promise<void>
  goForward: () => Promise<void>
  openTask: (path: string) => void
  openSnippet: (path: string) => void
  closeTaskEditor: () => void
  closeSnippetEditor: () => void
  saveTask: (path: string, input: TaskInput) => Promise<boolean>
  saveSnippet: (path: string, input: SnippetInput) => Promise<boolean>
  updateContent: (content: string) => void
  saveCurrent: (force?: boolean) => Promise<boolean>
  reloadConflict: () => Promise<void>
  overwriteConflict: () => Promise<void>
  handleFsEvent: (event: FsEvent) => Promise<void>
  newNote: (folder?: string) => Promise<void>
  newNoteFromTemplate: (templatePath: string) => Promise<void>
  openDailyNote: () => Promise<void>
  installStarterTemplates: () => Promise<void>
  setTemplateDialogOpen: (open: boolean) => void
  newTask: () => Promise<void>
  newSnippet: () => Promise<void>
  createFolder: (parent: string, name: string) => Promise<void>
  renamePath: (from: string, to: string) => Promise<void>
  renameNoteTitle: (path: string, title: string) => Promise<boolean>
  deletePath: (path: string) => Promise<void>
  restoreTrash: (id: string) => Promise<boolean>
  emptyTrash: () => Promise<boolean>
  updateTaskStatus: (path: string, status: TaskStatus) => Promise<void>
  quickCapture: (text: string, kind: 'note' | 'task') => Promise<void>
  openWikiLink: (target: string) => Promise<void>
  setView: (view: View) => void
  toggleTheme: () => void
  initTheme: () => void
  initDisplay: () => void
  setZoom: (factor: number) => void
  setEditorFontSize: (size: number) => void
  setPaletteOpen: (open: boolean) => void
  setQuickCaptureOpen: (open: boolean) => void
  selectFolder: (folder: string) => void
  toggleSidebar: () => void
  openPrompt: (config: PromptConfig) => void
  closePrompt: () => void
  toast: (message: string, kind?: Toast['kind'], action?: Toast['action']) => void
  dismissToast: (id: number) => void
  loadSync: () => Promise<void>
  clearSync: () => void
  handleSyncEvent: (state: SyncState) => void
  connectSync: (input: SyncConnectInput) => Promise<boolean>
  validateSyncRepo: (repoUrl: string, token: string) => Promise<SyncRepoInfo>
  disconnectSync: () => Promise<void>
  syncNow: () => Promise<void>
  rememberSyncToken: () => Promise<void>
  setSyncAuto: (enabled: boolean, intervalSeconds: number) => Promise<void>
  resolveSync: (strategy: 'local' | 'remote') => Promise<void>
  restoreFromGitHub: (
    repoUrl: string,
    token: string,
    rememberToken?: boolean
  ) => Promise<boolean>
}

let toastSequence = 1

function docsToMap(docs: DocMeta[]): Record<string, DocMeta> {
  const map: Record<string, DocMeta> = {}
  for (const doc of docs) map[doc.path] = doc
  return map
}

async function flushEditor(state: AppStore): Promise<boolean> {
  if (state.currentPath && state.content !== state.savedContent) {
    return state.saveCurrent()
  }
  return true
}

async function loadDoc(path: string): Promise<boolean> {
  const state = useStore.getState()
  if (state.currentPath === path && state.view === 'note') return true
  if (state.currentPath && state.content !== state.savedContent) {
    const saved = await state.saveCurrent()
    if (!saved) return false
  }

  useStore.setState({ loading: true })
  try {
    const doc = await window.api.readDoc(path)
    if (doc.meta.type === 'task' || doc.meta.type === 'snippet') {
      useStore.setState((current) => ({
        loading: false,
        docs: { ...current.docs, [path]: doc.meta }
      }))
      if (doc.meta.type === 'task') state.openTask(path)
      else state.openSnippet(path)
      return true
    }
    useStore.setState((current) => ({
      currentPath: path,
      content: doc.content,
      savedContent: doc.content,
      contentHash: doc.meta.hash,
      view: 'note',
      loading: false,
      conflict: null,
      selectedFolder: dirname(path),
      docs: { ...current.docs, [path]: doc.meta }
    }))
    return true
  } catch {
    useStore.setState({ loading: false })
    state.toast(`Could not open ${path}`, 'error')
    return false
  }
}

function dirname(path: string): string {
  const index = path.lastIndexOf('/')
  return index >= 0 ? path.slice(0, index) : ''
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled'
  )
}

function uniquePath(docs: Record<string, DocMeta>, dir: string, base: string): string {
  const folder = dir ? `${dir}/` : ''
  let index = 1
  let path = `${folder}${base}.md`
  while (docs[path]) {
    index += 1
    path = `${folder}${base}-${index}.md`
  }
  return path
}

function datePlus(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function localDateString(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`
}

function noteTemplate(title: string): string {
  return `---\ntype: note\ntitle: ${JSON.stringify(title)}\ntags: []\n---\n\n# ${title}\n\n`
}

function taskTemplate(title: string, project: string): string {
  return `---
id: task-${Date.now()}
type: task
title: ${JSON.stringify(title)}
status: todo
priority: medium
due: ${datePlus(3)}
project: ${JSON.stringify(project)}
tags: []
---

# ${title}

`
}

function snippetTemplate(): string {
  return `---
type: snippet
title: "New snippet"
language: typescript
tags: []
---

# New snippet

~~~typescript
// Paste a reusable snippet here
~~~
`
}

export const useStore = create<AppStore>((set, get) => ({
  root: null,
  name: '',
  tree: [],
  docs: {},
  recents: [],
  currentPath: null,
  content: '',
  savedContent: '',
  contentHash: null,
  view: 'dashboard',
  loading: false,
  saving: false,
  conflict: null,
  paletteOpen: false,
  quickCaptureOpen: false,
  templateDialogOpen: false,
  sidebarOpen: true,
  theme: 'dark',
  zoom: 1,
  editorFontSize: 13,
  toasts: [],
  prompt: null,
  taskEditorPath: null,
  snippetEditorPath: null,
  sync: null,
  selectedFolder: null,
  tabs: [],
  history: [],
  historyIndex: -1,
  trashVersion: 0,

  loadRecents: async () => {
    try {
      const recents = await window.api.getRecent()
      set({ recents })
    } catch {
      set({ recents: [] })
    }
  },

  openWorkspace: async () => {
    try {
      set({ loading: true })
      const snapshot = await window.api.pickWorkspace()
      if (!snapshot) {
        set({ loading: false })
        return
      }
      get().applySnapshot(snapshot)
      set({ view: 'dashboard' })
      await get().loadRecents()
    } catch (error) {
      set({ loading: false })
      get().toast(error instanceof Error ? error.message : 'Could not open workspace', 'error')
    }
  },

  createWorkspace: async () => {
    try {
      set({ loading: true })
      const snapshot = await window.api.createWorkspace()
      if (!snapshot) {
        set({ loading: false })
        return
      }
      get().applySnapshot(snapshot)
      set({ view: 'dashboard' })
      await get().loadRecents()
      get().toast('Workspace created', 'success')
    } catch (error) {
      set({ loading: false })
      get().toast(
        error instanceof Error ? error.message : 'Could not create workspace',
        'error'
      )
    }
  },

  openRecent: async (root) => {
    try {
      set({ loading: true })
      const snapshot = await window.api.openWorkspace(root)
      get().applySnapshot(snapshot)
      set({ view: 'dashboard' })
      await get().loadRecents()
    } catch (error) {
      set({ loading: false })
      get().toast(error instanceof Error ? error.message : 'Could not open workspace', 'error')
    }
  },

  openDemo: async () => {
    try {
      set({ loading: true })
      const snapshot = await window.api.openDemo()
      get().applySnapshot(snapshot)
      set({ view: 'dashboard' })
      await get().loadRecents()
      get().toast('Demo workspace created in your Documents folder', 'success')
    } catch (error) {
      set({ loading: false })
      get().toast(error instanceof Error ? error.message : 'Could not create demo', 'error')
    }
  },

  applySnapshot: (snapshot) => {
    const docs = docsToMap(snapshot.docs)
    set((state) => {
      const rootChanged = state.root !== snapshot.root
      const currentStillExists = state.currentPath ? Boolean(docs[state.currentPath]) : false
      const currentPath = currentStillExists ? state.currentPath : null

      const tabs = rootChanged
        ? currentPath
          ? [currentPath]
          : []
        : state.tabs.filter((path) => docs[path])
      if (currentPath && !tabs.includes(currentPath)) tabs.push(currentPath)

      let history: string[]
      let historyIndex: number
      if (rootChanged) {
        history = currentPath ? [currentPath] : []
        historyIndex = history.length - 1
      } else {
        history = state.history.filter((path) => docs[path])
        historyIndex = currentPath ? history.indexOf(currentPath) : -1
        if (currentPath && historyIndex < 0) {
          history.push(currentPath)
          historyIndex = history.length - 1
        } else if (!currentPath) {
          historyIndex = Math.min(state.historyIndex, history.length - 1)
        }
      }

      return {
        root: snapshot.root,
        name: snapshot.name,
        tree: snapshot.tree,
        docs,
        loading: false,
        currentPath,
        view: currentStillExists ? state.view : state.view === 'note' ? 'dashboard' : state.view,
        selectedFolder: rootChanged
          ? currentPath
            ? dirname(currentPath)
            : null
          : state.selectedFolder,
        tabs,
        history,
        historyIndex,
        taskEditorPath:
          state.taskEditorPath && docs[state.taskEditorPath] ? state.taskEditorPath : null,
        snippetEditorPath:
          state.snippetEditorPath && docs[state.snippetEditorPath]
            ? state.snippetEditorPath
            : null
      }
    })
  },

  refresh: async () => {
    try {
      const snapshot = await window.api.rescan()
      get().applySnapshot(snapshot)
    } catch {
      // A transient scan error should not interrupt editing.
    }
  },

  openDoc: async (path) => {
    const known = get().docs[path]
    if (known?.type === 'task') {
      get().openTask(path)
      return
    }
    if (known?.type === 'snippet') {
      get().openSnippet(path)
      return
    }

    const loaded = await loadDoc(path)
    if (!loaded || get().currentPath !== path) return

    set((state) => {
      const tabs = state.tabs.includes(path) ? state.tabs : [...state.tabs, path]
      if (state.history[state.historyIndex] === path) return { tabs }
      const history = [...state.history.slice(0, state.historyIndex + 1), path]
      return { tabs, history, historyIndex: history.length - 1 }
    })
  },

  closeTab: async (path) => {
    const state = get()
    const index = state.tabs.indexOf(path)
    const wasActive = state.currentPath === path
    if (wasActive && !(await state.saveCurrent())) return

    const tabs = state.tabs.filter((tab) => tab !== path)
    set({ tabs })
    if (!wasActive) return

    const next = tabs[Math.min(index, tabs.length - 1)] ?? null
    if (next) {
      await get().openDoc(next)
    } else {
      set({
        currentPath: null,
        content: '',
        savedContent: '',
        contentHash: null,
        view: 'dashboard'
      })
    }
  },

  goBack: async () => {
    const { history, historyIndex } = get()
    for (let index = historyIndex - 1; index >= 0; index -= 1) {
      const path = history[index]
      if (!get().docs[path]) continue
      const loaded = await loadDoc(path)
      if (!loaded || get().currentPath !== path) continue
      set((state) => ({
        historyIndex: index,
        tabs: state.tabs.includes(path) ? state.tabs : [...state.tabs, path]
      }))
      return
    }
  },

  goForward: async () => {
    const { history, historyIndex } = get()
    for (let index = historyIndex + 1; index < history.length; index += 1) {
      const path = history[index]
      if (!get().docs[path]) continue
      const loaded = await loadDoc(path)
      if (!loaded || get().currentPath !== path) continue
      set((state) => ({
        historyIndex: index,
        tabs: state.tabs.includes(path) ? state.tabs : [...state.tabs, path]
      }))
      return
    }
  },

  openTask: (path) => set({ taskEditorPath: path, snippetEditorPath: null }),
  openSnippet: (path) => set({ snippetEditorPath: path, taskEditorPath: null }),
  closeTaskEditor: () => set({ taskEditorPath: null }),
  closeSnippetEditor: () => set({ snippetEditorPath: null }),

  saveTask: async (path, input) => {
    try {
      const meta = await window.api.updateTask(path, input)
      set((state) => ({
        docs: { ...state.docs, [path]: meta },
        taskEditorPath: null
      }))
      get().toast('Task saved', 'success')
      return true
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not save task', 'error')
      return false
    }
  },

  saveSnippet: async (path, input) => {
    try {
      const meta = await window.api.updateSnippet(path, input)
      set((state) => ({
        docs: { ...state.docs, [path]: meta },
        snippetEditorPath: null
      }))
      get().toast('Snippet saved', 'success')
      return true
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not save snippet', 'error')
      return false
    }
  },

  updateContent: (content) => set({ content }),

  saveCurrent: async (force = false) => {
    const { currentPath, content, contentHash } = get()
    if (!currentPath) return true
    set({ saving: true })
    try {
      const result = await window.api.saveDoc(currentPath, content, contentHash, force)
      if (!result.ok) {
        set({
          saving: false,
          conflict: { path: currentPath, diskContent: result.diskContent ?? '' }
        })
        return false
      }
      if (result.meta) {
        const meta = result.meta
        set((state) => ({
          saving: false,
          conflict: null,
          savedContent: content,
          contentHash: meta.hash,
          docs: { ...state.docs, [currentPath]: meta }
        }))
      }
      return true
    } catch (error) {
      set({ saving: false })
      get().toast(error instanceof Error ? error.message : 'Could not save file', 'error')
      return false
    }
  },

  reloadConflict: async () => {
    const conflict = get().conflict
    if (!conflict) return
    try {
      const doc = await window.api.readDoc(conflict.path)
      set((state) => ({
        content: doc.content,
        savedContent: doc.content,
        contentHash: doc.meta.hash,
        conflict: null,
        docs: { ...state.docs, [conflict.path]: doc.meta }
      }))
    } catch {
      set({ conflict: null })
      get().toast('Could not reload the file from disk', 'error')
    }
  },

  overwriteConflict: async () => {
    await get().saveCurrent(true)
  },

  handleFsEvent: async (event) => {
    if (event.kind !== 'rescan') return
    await get().refresh()
    const state = get()
    const path = state.currentPath
    if (!path) return
    try {
      const disk = await window.api.readDoc(path)
      const current = get()
      if (disk.content === current.savedContent) {
        set((value) => ({ docs: { ...value.docs, [disk.meta.path]: disk.meta } }))
        return
      }
      if (current.content !== current.savedContent) {
        set({ conflict: { path, diskContent: disk.content } })
      } else {
        set((value) => ({
          content: disk.content,
          savedContent: disk.content,
          contentHash: disk.meta.hash,
          docs: { ...value.docs, [disk.meta.path]: disk.meta }
        }))
      }
    } catch {
      set({
        currentPath: null,
        content: '',
        savedContent: '',
        contentHash: null,
        view: 'dashboard'
      })
      get().toast('The open file was removed or renamed on disk', 'info')
    }
  },

  newNote: async (folder) => {
    const state = get()
    const dir =
      folder ??
      (state.selectedFolder !== null
        ? state.selectedFolder
        : state.view === 'note' && state.currentPath
          ? dirname(state.currentPath)
          : 'Notes')
    const path = uniquePath(state.docs, dir, 'Untitled')
    try {
      await window.api.createDoc(path, noteTemplate('Untitled'))
      await get().refresh()
      await get().openDoc(path)
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not create note', 'error')
    }
  },

  newNoteFromTemplate: async (templatePath) => {
    const state = get()
    const dir =
      state.selectedFolder !== null
        ? state.selectedFolder
        : state.view === 'note' && state.currentPath
          ? dirname(state.currentPath)
          : 'Notes'
    const title = state.docs[templatePath]?.title ?? 'Untitled'
    const path = uniquePath(state.docs, dir, slugify(title))
    try {
      const meta = await window.api.createFromTemplate(templatePath, path, title)
      set({ templateDialogOpen: false })
      await get().refresh()
      await get().openDoc(meta.path)
    } catch (error) {
      get().toast(
        error instanceof Error ? error.message : 'Could not create note from template',
        'error'
      )
    }
  },

  openDailyNote: async () => {
    const date = localDateString()
    const path = `Daily/${date}.md`
    try {
      if (get().docs[path]) {
        await get().openDoc(path)
        return
      }
      const dailyTemplate = get().docs['Templates/Daily note.md']
      if (dailyTemplate) {
        await window.api.createFromTemplate('Templates/Daily note.md', path, date)
      } else {
        await window.api.createDoc(
          path,
          DAILY_NOTE_FALLBACK.replace(/\{\{date\}\}/g, date)
        )
      }
      await get().refresh()
      await get().openDoc(path)
      get().toast("Opened today's daily note", 'success')
    } catch (error) {
      get().toast(
        error instanceof Error ? error.message : 'Could not open the daily note',
        'error'
      )
    }
  },

  installStarterTemplates: async () => {
    try {
      for (const template of STARTER_TEMPLATES) {
        if (get().docs[template.path]) continue
        await window.api.createDoc(template.path, template.content)
      }
      await get().refresh()
      get().toast('Starter templates added', 'success')
    } catch (error) {
      get().toast(
        error instanceof Error ? error.message : 'Could not add starter templates',
        'error'
      )
    }
  },

  setTemplateDialogOpen: (templateDialogOpen) => set({ templateDialogOpen }),

  newTask: async () => {
    const state = get()
    const project = state.currentPath ? state.docs[state.currentPath]?.project : undefined
    const dir = project ? `Projects/${project}/Tasks` : 'Inbox'
    const path = uniquePath(state.docs, dir, 'task')
    try {
      if (state.docs['Templates/Task.md']) {
        await window.api.createFromTemplate('Templates/Task.md', path, 'New task')
      } else {
        await window.api.createDoc(path, taskTemplate('New task', project ?? 'Inbox'))
      }
      await get().refresh()
      await get().openDoc(path)
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not create task', 'error')
    }
  },

  newSnippet: async () => {
    const state = get()
    const path = uniquePath(state.docs, 'Snippets', 'snippet')
    try {
      await window.api.createDoc(path, snippetTemplate())
      await get().refresh()
      await get().openDoc(path)
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not create snippet', 'error')
    }
  },

  createFolder: async (parent, name) => {
    const clean = name.trim().replace(/^\/+|\/+$/g, '')
    if (!clean) return
    const path = parent ? `${parent}/${clean}` : clean
    try {
      await window.api.createDir(path)
      await get().refresh()
      set({ selectedFolder: path })
      get().toast(`Created folder ${path}`, 'success')
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not create folder', 'error')
    }
  },

  renameNoteTitle: async (path, title) => {
    if (!(await flushEditor(get()))) return false
    try {
      const doc = await window.api.renameDocTitle(path, title)
      set((state) => {
        const docs = { ...state.docs, [doc.meta.path]: doc.meta }
        if (doc.meta.path !== path) delete docs[path]
        const remap = (value: string): string =>
          value === path ? doc.meta.path : value
        return {
          currentPath: doc.meta.path,
          content: doc.content,
          savedContent: doc.content,
          contentHash: doc.meta.hash,
          view: 'note',
          conflict: null,
          selectedFolder: dirname(doc.meta.path),
          docs,
          tabs: [...new Set(state.tabs.map(remap))],
          history: state.history.map(remap)
        }
      })
      await get().refresh()
      get().toast('Note renamed', 'success')
      return true
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not rename note', 'error')
      return false
    }
  },

  renamePath: async (from, to) => {
    const clean = to.trim()
    if (!clean || clean === from) return
    try {
      await window.api.renamePath(from, clean)
      set((state) => {
        const remap = (value: string): string =>
          value === from
            ? clean
            : value.startsWith(`${from}/`)
              ? `${clean}${value.slice(from.length)}`
              : value
        return {
          selectedFolder:
            state.selectedFolder === null ? null : remap(state.selectedFolder),
          currentPath: state.currentPath ? remap(state.currentPath) : null,
          taskEditorPath: state.taskEditorPath ? remap(state.taskEditorPath) : null,
          snippetEditorPath: state.snippetEditorPath
            ? remap(state.snippetEditorPath)
            : null,
          tabs: [...new Set(state.tabs.map(remap))],
          history: state.history.map(remap)
        }
      })
      await get().refresh()
      get().toast('Renamed', 'success')
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not rename', 'error')
    }
  },

  deletePath: async (path) => {
    const confirmed = await window.api.confirm(
      'Move to trash?',
      `${path} will be removed from this workspace.`
    )
    if (!confirmed) return
    const before = get()
    const currentDeleted =
      before.currentPath === path ||
      (before.currentPath?.startsWith(`${path}/`) ?? false)
    if (currentDeleted && before.content !== before.savedContent) {
      if (!(await before.saveCurrent())) return
    }

    try {
      const item = await window.api.deletePath(path)
      const deletedIndex = before.tabs.indexOf(path)
      const tabs = before.tabs.filter(
        (tab) => tab !== path && !tab.startsWith(`${path}/`)
      )
      const next = tabs[Math.min(deletedIndex, tabs.length - 1)] ?? null

      set((state) => ({
        taskEditorPath:
          state.taskEditorPath === path || state.taskEditorPath?.startsWith(`${path}/`)
            ? null
            : state.taskEditorPath,
        snippetEditorPath:
          state.snippetEditorPath === path ||
          state.snippetEditorPath?.startsWith(`${path}/`)
            ? null
            : state.snippetEditorPath,
        selectedFolder:
          state.selectedFolder !== null &&
          (state.selectedFolder === path || state.selectedFolder.startsWith(`${path}/`))
            ? null
            : state.selectedFolder,
        tabs,
        currentPath: currentDeleted ? null : state.currentPath,
        content: currentDeleted ? '' : state.content,
        savedContent: currentDeleted ? '' : state.savedContent,
        contentHash: currentDeleted ? null : state.contentHash,
        view: currentDeleted ? 'dashboard' : state.view,
        trashVersion: state.trashVersion + 1
      }))
      await get().refresh()
      if (currentDeleted && next) await get().openDoc(next)
      get().toast('Moved to trash', 'info', {
        label: 'Undo',
        run: () => void get().restoreTrash(item.id)
      })
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not delete', 'error')
    }
  },

  restoreTrash: async (id) => {
    try {
      const result = await window.api.restoreTrash(id)
      set((state) => ({ trashVersion: state.trashVersion + 1 }))
      await get().refresh()
      get().toast(`Restored ${result.path}`, 'success')
      return true
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not restore item', 'error')
      return false
    }
  },

  emptyTrash: async () => {
    try {
      const emptied = await window.api.emptyTrash()
      if (emptied) {
        set((state) => ({ trashVersion: state.trashVersion + 1 }))
        get().toast('Trash emptied', 'success')
      }
      return emptied
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not empty trash', 'error')
      return false
    }
  },

  updateTaskStatus: async (path, status) => {
    const previous = get().docs[path]
    if (!previous) return
    set((state) => ({ docs: { ...state.docs, [path]: { ...previous, status } } }))
    try {
      const meta = await window.api.updateTaskStatus(path, status)
      set((state) => ({ docs: { ...state.docs, [path]: meta } }))
    } catch (error) {
      set((state) => ({ docs: { ...state.docs, [path]: previous } }))
      get().toast(error instanceof Error ? error.message : 'Could not update task', 'error')
    }
  },

  quickCapture: async (text, kind) => {
    const firstLine = text.trim().split('\n')[0]?.trim() ?? ''
    const title = firstLine.slice(0, 70) || (kind === 'task' ? 'New task' : 'Quick capture')
    const path = uniquePath(get().docs, 'Inbox', slugify(title))
    const body = text.trim()
    const content =
      kind === 'task'
        ? taskTemplate(title, 'Inbox').replace(/\n$/, '') + (body ? `\n\n${body}\n` : '')
        : noteTemplate(title) + (body ? `${body}\n` : '')
    try {
      await window.api.createDoc(path, content)
      await get().refresh()
      await get().openDoc(path)
      set({ quickCaptureOpen: false })
      get().toast(kind === 'task' ? 'Task captured' : 'Note captured', 'success')
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not capture', 'error')
    }
  },

  openWikiLink: async (target) => {
    const normalized = target.replace(/\.md$/i, '').trim().toLowerCase()
    const short = normalized.split('/').pop() ?? normalized
    const docs = Object.values(get().docs)
    const match = docs.find((doc) => {
      const path = doc.path.replace(/\.md$/i, '').toLowerCase()
      const base = path.split('/').pop()
      return path === normalized || base === short || doc.title.toLowerCase() === normalized
    })
    if (match) {
      await get().openDoc(match.path)
      return
    }
    const path = uniquePath(get().docs, 'Notes', slugify(target))
    try {
      await window.api.createDoc(path, noteTemplate(target))
      await get().refresh()
      await get().openDoc(path)
      get().toast(`Created ${target}`, 'success')
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not follow link', 'error')
    }
  },

  setView: (view) =>
    set((state) => ({
      view,
      selectedFolder: view === 'dashboard' ? null : state.selectedFolder
    })),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  setQuickCaptureOpen: (quickCaptureOpen) => set({ quickCaptureOpen }),
  selectFolder: (selectedFolder) => set({ selectedFolder }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem('codeslate-theme', next)
    document.documentElement.classList.toggle('dark', next === 'dark')
    document.documentElement.classList.toggle('light', next === 'light')
    set({ theme: next })
  },

  initTheme: () => {
    const stored = localStorage.getItem('codeslate-theme')
    const theme: 'dark' | 'light' = stored === 'light' ? 'light' : 'dark'
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.documentElement.classList.toggle('light', theme === 'light')
    set({ theme })
  },

  initDisplay: () => {
    const storedZoom = Number(localStorage.getItem('codeslate-zoom'))
    const zoom = ZOOM_LEVELS.includes(storedZoom) ? storedZoom : 1
    const storedFont = Number(localStorage.getItem('codeslate-editor-font'))
    const editorFontSize = EDITOR_FONT_SIZES.includes(storedFont) ? storedFont : 13
    window.api.setZoom(zoom)
    document.documentElement.style.setProperty('--cs-editor-font-size', `${editorFontSize}px`)
    set({ zoom, editorFontSize })
  },

  setZoom: (factor) => {
    const zoom = Math.min(1.5, Math.max(0.8, Math.round(factor * 100) / 100))
    localStorage.setItem('codeslate-zoom', String(zoom))
    window.api.setZoom(zoom)
    set({ zoom })
  },

  setEditorFontSize: (size) => {
    const editorFontSize = Math.min(20, Math.max(11, Math.round(size)))
    localStorage.setItem('codeslate-editor-font', String(editorFontSize))
    document.documentElement.style.setProperty('--cs-editor-font-size', `${editorFontSize}px`)
    set({ editorFontSize })
  },

  openPrompt: (prompt) => set({ prompt }),
  closePrompt: () => set({ prompt: null }),

  toast: (message, kind = 'info', action) => {
    const id = toastSequence++
    set((state) => ({ toasts: [...state.toasts, { id, message, kind, action }] }))
    window.setTimeout(() => get().dismissToast(id), action ? 8000 : 4000)
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),

  loadSync: async () => {
    const root = get().root
    try {
      const sync = await window.api.getSyncState()
      if (get().root === root) set({ sync })
    } catch {
      if (get().root === root) set({ sync: null })
    }
  },

  clearSync: () => set({ sync: null }),

  handleSyncEvent: (sync) => {
    const root = get().root
    if (sync.root && root && sync.root !== root) return
    const previous = get().sync?.status
    set({ sync })
    if (sync.status === 'conflict' && previous !== 'conflict') {
      get().toast('GitHub conflict: choose which version to keep', 'error')
    } else if (
      (sync.status === 'error' || sync.status === 'auth-required') &&
      previous !== sync.status &&
      sync.error
    ) {
      get().toast(sync.error.message, 'error')
    }
  },

  connectSync: async (input) => {
    if (!(await flushEditor(get()))) return false
    try {
      const sync = await window.api.connectSync(input)
      set({ sync })
      if (sync.status === 'conflict') {
        get().toast('GitHub connected — choose which version to keep', 'error')
      } else {
        get().toast('Workspace backed up to GitHub', 'success')
      }
      return true
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not connect GitHub', 'error')
      return false
    }
  },

  validateSyncRepo: async (repoUrl, token) => window.api.validateSyncRepo(repoUrl, token),

  disconnectSync: async () => {
    try {
      const sync = await window.api.disconnectSync()
      set({ sync })
      get().toast('GitHub backup disconnected', 'success')
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not disconnect', 'error')
    }
  },

  syncNow: async () => {
    if (!(await flushEditor(get()))) return
    try {
      const sync = await window.api.syncNow()
      set({ sync })
      if (sync.status === 'idle') get().toast('Backed up to GitHub', 'success')
      else if (sync.status === 'offline') get().toast('Offline — will retry when connected', 'info')
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not sync', 'error')
    }
  },

  rememberSyncToken: async () => {
    try {
      const sync = await window.api.rememberSyncToken()
      set({ sync })
      if (sync.tokenPersistent) get().toast('Token remembered on this device', 'success')
      else get().toast('Could not remember the token on this device', 'error')
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not remember the token', 'error')
    }
  },

  setSyncAuto: async (enabled, intervalSeconds) => {
    try {
      const sync = await window.api.setSyncAuto(enabled, intervalSeconds)
      set({ sync })
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not update sync settings', 'error')
    }
  },

  resolveSync: async (strategy) => {
    if (!(await flushEditor(get()))) return
    try {
      const sync = await window.api.resolveSync(strategy)
      set({ sync })
      if (sync.status === 'idle') get().toast('Conflict resolved', 'success')
      else if (sync.error) get().toast(sync.error.message, 'error')
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not resolve conflict', 'error')
    }
  },

  restoreFromGitHub: async (repoUrl, token, rememberToken) => {
    if (!(await flushEditor(get()))) return false
    try {
      set({ loading: true })
      const snapshot = await window.api.restoreWorkspace(repoUrl, token, rememberToken)
      if (!snapshot) {
        set({ loading: false })
        return false
      }
      get().applySnapshot(snapshot)
      set({ view: 'dashboard', loading: false })
      await get().loadRecents()
      await get().loadSync()
      get().toast('Workspace restored from GitHub', 'success')
      return true
    } catch (error) {
      set({ loading: false })
      get().toast(error instanceof Error ? error.message : 'Could not restore workspace', 'error')
      return false
    }
  }
}))
