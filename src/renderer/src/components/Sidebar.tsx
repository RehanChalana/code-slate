import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  RefreshCw,
  Settings,
  Trash2
} from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { DocMeta, TreeNode } from '@shared/types'
import { useStore } from '@/store'
import { IconButton } from './ui'

function ancestors(path: string): string[] {
  const parts = path.split('/')
  parts.pop()
  const result: string[] = []
  let current = ''
  for (const part of parts) {
    current = current ? `${current}/${part}` : part
    result.push(current)
  }
  return result
}

/**
 * Tasks and snippets have dedicated editors, so their Markdown files are not
 * exposed as directly editable documents in the explorer.
 */
function filterExplorer(nodes: TreeNode[], docs: Record<string, DocMeta>): TreeNode[] {
  const result: TreeNode[] = []
  for (const node of nodes) {
    if (node.kind === 'file') {
      const type = docs[node.path]?.type
      if (type === 'task' || type === 'snippet') continue
      result.push(node)
      continue
    }
    const children = filterExplorer(node.children ?? [], docs)
    const name = node.name.toLowerCase()
    if (children.length === 0 && (name === 'tasks' || name === 'snippets')) continue
    result.push({ ...node, children })
  }
  return result
}

export function FileTree({ nodes, depth = 0 }: { nodes: TreeNode[]; depth?: number }): ReactNode {
  const currentPath = useStore((state) => state.currentPath)
  const docs = useStore((state) => state.docs)
  const openDoc = useStore((state) => state.openDoc)
  const openPrompt = useStore((state) => state.openPrompt)
  const renamePath = useStore((state) => state.renamePath)
  const deletePath = useStore((state) => state.deletePath)
  const createFolder = useStore((state) => state.createFolder)
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(nodes.filter((node) => node.kind === 'dir').map((node) => node.path))
  )

  useEffect(() => {
    if (!currentPath) return
    const parents = ancestors(currentPath)
    setExpanded((previous) => {
      const next = new Set(previous)
      for (const parent of parents) next.add(parent)
      return next
    })
  }, [currentPath])

  const toggle = (path: string): void => {
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const rename = (path: string): void => {
    openPrompt({
      title: 'Rename',
      label: path,
      value: path,
      confirmLabel: 'Rename',
      onSubmit: (value) => renamePath(path, value)
    })
  }

  const newFolder = (parent: string): void => {
    const value = parent ? `${parent}/New folder` : 'New folder'
    openPrompt({
      title: 'New folder',
      label: 'Path relative to the workspace',
      value,
      confirmLabel: 'Create',
      onSubmit: (next) => {
        const clean = next.replace(/\/+$/, '')
        const index = clean.lastIndexOf('/')
        return createFolder(index >= 0 ? clean.slice(0, index) : '', index >= 0 ? clean.slice(index + 1) : clean)
      }
    })
  }

  return (
    <div>
      {nodes.map((node) => {
        if (node.kind === 'dir') {
          const isOpen = expanded.has(node.path)
          return (
            <div key={node.path}>
              <div
                className="group flex h-7 items-center rounded-sm pr-1 hover:bg-panel2"
                style={{ paddingLeft: 8 + depth * 12 }}
              >
                <button
                  onClick={() => toggle(node.path)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[13px] text-fg/80"
                >
                  {isOpen ? (
                    <ChevronDown size={12} className="shrink-0 text-muted" />
                  ) : (
                    <ChevronRight size={12} className="shrink-0 text-muted" />
                  )}
                  {isOpen ? (
                    <FolderOpen size={13} className="shrink-0 text-accent/80" />
                  ) : (
                    <Folder size={13} className="shrink-0 text-accent/70" />
                  )}
                  <span className="truncate">{node.name}</span>
                </button>
                <div className="hidden items-center gap-0.5 group-hover:flex">
                  <IconButton
                    label="New folder"
                    className="h-6 w-6"
                    onClick={() => newFolder(node.path)}
                  >
                    <FolderPlus size={12} />
                  </IconButton>
                  <IconButton label="Rename" className="h-6 w-6" onClick={() => rename(node.path)}>
                    <Pencil size={12} />
                  </IconButton>
                  <IconButton
                    label="Delete"
                    className="h-6 w-6 hover:text-danger"
                    onClick={() => void deletePath(node.path)}
                  >
                    <Trash2 size={12} />
                  </IconButton>
                </div>
              </div>
              {isOpen && node.children && node.children.length > 0 ? (
                <FileTree nodes={node.children} depth={depth + 1} />
              ) : null}
            </div>
          )
        }

        const meta = docs[node.path]
        const active = currentPath === node.path
        return (
          <div
            key={node.path}
            className={
              active
                ? 'group flex h-7 items-center rounded-sm bg-accent/15 pr-1'
                : 'group flex h-7 items-center rounded-sm pr-1 hover:bg-panel2'
            }
            style={{ paddingLeft: 20 + depth * 12 }}
          >
            <button
              onClick={() => void openDoc(node.path)}
              className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[13px]"
            >
              <FileText
                size={13}
                className={active ? 'shrink-0 text-accent' : 'shrink-0 text-muted'}
              />
              <span className={active ? 'truncate text-fg' : 'truncate text-fg/75'}>
                {meta?.title ?? node.name.replace(/\.md$/i, '')}
              </span>
              {meta?.type === 'task' ? (
                <span className="ml-auto shrink-0 rounded bg-warn/15 px-1 text-[9px] uppercase tracking-wide text-warn">
                  task
                </span>
              ) : null}
            </button>
            <div className="hidden items-center gap-0.5 group-hover:flex">
              <IconButton label="Rename" className="h-6 w-6" onClick={() => rename(node.path)}>
                <Pencil size={12} />
              </IconButton>
              <IconButton
                label="Delete"
                className="h-6 w-6 hover:text-danger"
                onClick={() => void deletePath(node.path)}
              >
                <Trash2 size={12} />
              </IconButton>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function Sidebar(): ReactNode {
  const tree = useStore((state) => state.tree)
  const root = useStore((state) => state.root)
  const name = useStore((state) => state.name)
  const docs = useStore((state) => state.docs)
  const newNote = useStore((state) => state.newNote)
  const refresh = useStore((state) => state.refresh)
  const openWorkspace = useStore((state) => state.openWorkspace)
  const setView = useStore((state) => state.setView)
  const openPrompt = useStore((state) => state.openPrompt)
  const createFolder = useStore((state) => state.createFolder)

  const noteCount = Object.values(docs).filter(
    (doc) => doc.type !== 'task' && doc.type !== 'snippet'
  ).length
  const visibleTree = useMemo(() => filterExplorer(tree, docs), [tree, docs])

  const newFolder = (): void => {
    openPrompt({
      title: 'New folder',
      label: 'Path relative to the workspace',
      value: 'Notes/New folder',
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

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex h-10 items-center justify-between px-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
          Explorer
        </span>
        <div className="flex items-center gap-0.5">
          <IconButton label="New note" className="h-7 w-7" onClick={() => void newNote()}>
            <FilePlus2 size={14} />
          </IconButton>
          <IconButton label="New folder" className="h-7 w-7" onClick={newFolder}>
            <FolderPlus size={14} />
          </IconButton>
          <IconButton label="Refresh workspace" className="h-7 w-7" onClick={() => void refresh()}>
            <RefreshCw size={13} />
          </IconButton>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
        {visibleTree.length === 0 ? (
          <div className="px-2 py-6 text-xs leading-relaxed text-muted">
            This workspace has no notes yet. Create a note to get started.
          </div>
        ) : (
          <FileTree nodes={visibleTree} key={root ?? 'workspace'} />
        )}
      </div>

      <div className="border-t border-line px-2 py-2">
        <div className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] text-muted">
          <Folder size={12} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate" title={root ?? ''}>
            {name}
          </span>
          <span className="shrink-0 tabular-nums">{noteCount}</span>
        </div>
        <div className="mt-1 flex items-center gap-1">
          <button
            onClick={() => void openWorkspace()}
            className="flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md text-[11px] text-muted hover:bg-panel2 hover:text-fg"
          >
            <FolderOpen size={12} /> Open folder
          </button>
          <IconButton label="Settings" className="h-7 w-7" onClick={() => setView('settings')}>
            <Settings size={13} />
          </IconButton>
        </div>
      </div>
    </aside>
  )
}
