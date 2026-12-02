import { create } from 'zustand'
import type {
  DocMeta,
  FsEvent,
  SnippetInput,
  TaskInput,
  TaskStatus,
  TreeNode,
  WorkspaceSnapshot
} from '@shared/types'

export type View = 'dashboard' | 'note' | 'tasks' | 'snippets' | 'settings'

export interface Conflict {
  path: string
  diskContent: string
}

export interface Toast {
  id: number
  message: string
  kind: 'info' | 'success' | 'error'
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
  sidebarOpen: boolean
  theme: 'dark' | 'light'
  toasts: Toast[]
  prompt: PromptConfig | null
  taskEditorPath: string | null
  snippetEditorPath: string | null

  loadRecents: () => Promise<void>
  openWorkspace: () => Promise<void>
  createWorkspace: () => Promise<void>
  openRecent: (root: string) => Promise<void>
  openDemo: () => Promise<void>
  applySnapshot: (snapshot: WorkspaceSnapshot) => void
  refresh: () => Promise<void>
  openDoc: (path: string) => Promise<void>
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
  newNote: () => Promise<void>
  newTask: () => Promise<void>
  newSnippet: () => Promise<void>
  createFolder: (parent: string, name: string) => Promise<void>
  renamePath: (from: string, to: string) => Promise<void>
  deletePath: (path: string) => Promise<void>
  updateTaskStatus: (path: string, status: TaskStatus) => Promise<void>
  quickCapture: (text: string, kind: 'note' | 'task') => Promise<void>
  openWikiLink: (target: string) => Promise<void>
  setView: (view: View) => void
  toggleTheme: () => void
  initTheme: () => void
  setPaletteOpen: (open: boolean) => void
  setQuickCaptureOpen: (open: boolean) => void
  toggleSidebar: () => void
  openPrompt: (config: PromptConfig) => void
  closePrompt: () => void
  toast: (message: string, kind?: Toast['kind']) => void
  dismissToast: (id: number) => void
}

let toastSequence = 1

function docsToMap(docs: DocMeta[]): Record<string, DocMeta> {
  const map: Record<string, DocMeta> = {}
  for (const doc of docs) map[doc.path] = doc
  return map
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
  sidebarOpen: true,
  theme: 'dark',
  toasts: [],
  prompt: null,
  taskEditorPath: null,
  snippetEditorPath: null,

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
      const currentStillExists = state.currentPath ? Boolean(docs[state.currentPath]) : false
      return {
        root: snapshot.root,
        name: snapshot.name,
        tree: snapshot.tree,
        docs,
        loading: false,
        currentPath: currentStillExists ? state.currentPath : null,
        view: currentStillExists ? state.view : state.view === 'note' ? 'dashboard' : state.view,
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
    const state = get()
    if (state.currentPath === path && state.view === 'note') return
    if (state.currentPath && state.content !== state.savedContent) {
      const saved = await state.saveCurrent()
      if (!saved) return
    }
    try {
      set({ loading: true })
      const doc = await window.api.readDoc(path)
      if (doc.meta.type === 'task' || doc.meta.type === 'snippet') {
        set((current) => ({ loading: false, docs: { ...current.docs, [path]: doc.meta } }))
        if (doc.meta.type === 'task') get().openTask(path)
        else get().openSnippet(path)
        return
      }
      set((current) => ({
        currentPath: path,
        content: doc.content,
        savedContent: doc.content,
        contentHash: doc.meta.hash,
        view: 'note',
        loading: false,
        conflict: null,
        docs: { ...current.docs, [path]: doc.meta }
      }))
    } catch {
      set({ loading: false })
      get().toast(`Could not open ${path}`, 'error')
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

  newNote: async () => {
    const state = get()
    const dir = state.currentPath ? dirname(state.currentPath) : 'Notes'
    const path = uniquePath(state.docs, dir, 'Untitled')
    try {
      await window.api.createDoc(path, noteTemplate('Untitled'))
      await get().refresh()
      await get().openDoc(path)
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not create note', 'error')
    }
  },

  newTask: async () => {
    const state = get()
    const project = state.currentPath ? state.docs[state.currentPath]?.project : undefined
    const dir = project ? `Projects/${project}/Tasks` : 'Inbox'
    const path = uniquePath(state.docs, dir, 'task')
    try {
      await window.api.createDoc(path, taskTemplate('New task', project ?? 'Inbox'))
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
      get().toast(`Created folder ${path}`, 'success')
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not create folder', 'error')
    }
  },

  renamePath: async (from, to) => {
    const clean = to.trim()
    if (!clean || clean === from) return
    try {
      await window.api.renamePath(from, clean)
      await get().refresh()
      if (get().currentPath === from) {
        await get().openDoc(clean)
      }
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
    try {
      await window.api.deletePath(path)
      set((state) => ({
        taskEditorPath: state.taskEditorPath === path ? null : state.taskEditorPath,
        snippetEditorPath: state.snippetEditorPath === path ? null : state.snippetEditorPath
      }))
      if (get().currentPath === path) {
        set({
          currentPath: null,
          content: '',
          savedContent: '',
          contentHash: null,
          view: 'dashboard'
        })
      }
      await get().refresh()
      get().toast('Deleted', 'success')
    } catch (error) {
      get().toast(error instanceof Error ? error.message : 'Could not delete', 'error')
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

  setView: (view) => set({ view }),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  setQuickCaptureOpen: (quickCaptureOpen) => set({ quickCaptureOpen }),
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

  openPrompt: (prompt) => set({ prompt }),
  closePrompt: () => set({ prompt: null }),

  toast: (message, kind = 'info') => {
    const id = toastSequence++
    set((state) => ({ toasts: [...state.toasts, { id, message, kind }] }))
    window.setTimeout(() => get().dismissToast(id), 4000)
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }))
}))
