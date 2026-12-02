export type DocType = 'note' | 'task' | 'project' | 'snippet' | 'doc'
export type TaskStatus = 'backlog' | 'todo' | 'in-progress' | 'done'
export type Priority = 'low' | 'medium' | 'high' | 'urgent'

export interface DocMeta {
  path: string
  title: string
  type: DocType
  tags: string[]
  status?: TaskStatus
  priority?: Priority
  due?: string
  project?: string
  language?: string
  mtimeMs: number
  hash: string
}

export interface TreeNode {
  name: string
  path: string
  kind: 'dir' | 'file'
  children?: TreeNode[]
}

export interface WorkspaceSnapshot {
  root: string
  name: string
  tree: TreeNode[]
  docs: DocMeta[]
}

export interface DocContent {
  meta: DocMeta
  content: string
}

export interface SaveResult {
  ok: boolean
  conflict?: boolean
  diskContent?: string
  meta?: DocMeta
}

export interface SearchHit {
  path: string
  title: string
  type: DocType
  snippet: string
  score: number
}

export type FsEventKind = 'change' | 'add' | 'unlink' | 'rescan'

export interface FsEvent {
  kind: FsEventKind
  path?: string
}

export interface CodeSlateAPI {
  pickWorkspace(): Promise<WorkspaceSnapshot | null>
  openWorkspace(root: string): Promise<WorkspaceSnapshot>
  openDemo(): Promise<WorkspaceSnapshot>
  getRecent(): Promise<string[]>
  rescan(): Promise<WorkspaceSnapshot>
  readDoc(path: string): Promise<DocContent>
  saveDoc(
    path: string,
    content: string,
    baseHash: string | null,
    force?: boolean
  ): Promise<SaveResult>
  createDoc(path: string, content: string): Promise<DocMeta>
  createDir(path: string): Promise<void>
  renamePath(from: string, to: string): Promise<void>
  deletePath(path: string): Promise<void>
  updateTaskStatus(path: string, status: TaskStatus): Promise<DocMeta>
  search(query: string): Promise<SearchHit[]>
  backlinks(path: string): Promise<DocMeta[]>
  openInShell(path: string): Promise<void>
  confirm(message: string, detail?: string): Promise<boolean>
  onFsEvent(cb: (event: FsEvent) => void): () => void
  platform: string
}
