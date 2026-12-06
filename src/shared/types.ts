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
  body: string
}

export interface TaskInput {
  title: string
  status: TaskStatus
  priority: Priority
  due?: string
  project?: string
  tags: string[]
  body: string
}

export interface SnippetInput {
  title: string
  language: string
  tags: string[]
  description: string
  code: string
}

export interface SaveResult {
  ok: boolean
  conflict?: boolean
  diskContent?: string
  meta?: DocMeta
}

export interface TrashItem {
  id: string
  originalPath: string
  name: string
  kind: 'file' | 'dir'
  deletedAt: string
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

export type SyncStatus =
  | 'off'
  | 'idle'
  | 'syncing'
  | 'offline'
  | 'conflict'
  | 'error'
  | 'auth-required'

export type SyncRelation = 'equal' | 'ahead' | 'behind' | 'diverged'
export type TokenStorageMode = 'keychain' | 'local' | 'session'

export interface SyncError {
  code: string
  message: string
}

export interface SyncState {
  configured: boolean
  root?: string
  status: SyncStatus
  phase?: string
  repoUrl?: string
  repoName?: string
  branch?: string
  lastSyncAt?: string
  lastCommit?: string
  relation?: SyncRelation
  autoSync: boolean
  intervalSeconds: number
  error?: SyncError
  conflicts?: string[]
  tokenStored: boolean
  tokenPersistent: boolean
  tokenStorage: TokenStorageMode | null
  keychainAvailable: boolean
  rememberToken: boolean
}

export interface SyncConnectInput {
  repoUrl: string
  token: string
  autoSync?: boolean
  intervalSeconds?: number
  rememberToken?: boolean
}

export interface SyncRepoInfo {
  owner: string
  repo: string
  fullName: string
  url: string
  private: boolean
  defaultBranch: string
  canPush: boolean
}

export interface CodeSlateAPI {
  pickWorkspace(): Promise<WorkspaceSnapshot | null>
  createWorkspace(): Promise<WorkspaceSnapshot | null>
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
  renameDocTitle(path: string, title: string): Promise<DocContent>
  createFromTemplate(
    templatePath: string,
    targetPath: string,
    title: string
  ): Promise<DocMeta>
  importAttachment(sourcePath: string): Promise<{ path: string; name: string }>
  importAttachmentBytes(
    name: string,
    data: ArrayBuffer
  ): Promise<{ path: string; name: string }>
  getPathForFile(file: unknown): string
  readAssetDataUrl(path: string): Promise<string>
  createDir(path: string): Promise<void>
  renamePath(from: string, to: string): Promise<void>
  deletePath(path: string): Promise<TrashItem>
  listTrash(): Promise<TrashItem[]>
  restoreTrash(id: string): Promise<{ path: string }>
  emptyTrash(): Promise<boolean>
  updateTaskStatus(path: string, status: TaskStatus): Promise<DocMeta>
  updateTask(path: string, input: TaskInput): Promise<DocMeta>
  updateSnippet(path: string, input: SnippetInput): Promise<DocMeta>
  search(query: string): Promise<SearchHit[]>
  backlinks(path: string): Promise<DocMeta[]>
  openInShell(path: string): Promise<void>
  openExternal(url: string): Promise<void>
  setZoom(factor: number): void
  exportMarkdown(content: string, suggestedName: string): Promise<string | null>
  exportHtml(html: string, suggestedName: string): Promise<string | null>
  exportPdf(html: string, suggestedName: string): Promise<string | null>
  confirm(message: string, detail?: string): Promise<boolean>
  onFsEvent(cb: (event: FsEvent) => void): () => void
  getSyncState(): Promise<SyncState>
  validateSyncRepo(repoUrl: string, token: string): Promise<SyncRepoInfo>
  connectSync(input: SyncConnectInput): Promise<SyncState>
  disconnectSync(): Promise<SyncState>
  syncNow(): Promise<SyncState>
  rememberSyncToken(): Promise<SyncState>
  setSyncAuto(enabled: boolean, intervalSeconds: number): Promise<SyncState>
  resolveSync(strategy: 'local' | 'remote'): Promise<SyncState>
  restoreWorkspace(
    repoUrl: string,
    token: string,
    rememberToken?: boolean
  ): Promise<WorkspaceSnapshot | null>
  onSyncEvent(cb: (state: SyncState) => void): () => void
  platform: string
}
