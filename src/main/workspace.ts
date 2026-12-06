import { promises as fs, type FSWatcher, watch } from 'node:fs'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import matter from 'gray-matter'
import type {
  DocMeta,
  DocContent,
  DocType,
  FsEvent,
  Priority,
  SaveResult,
  SearchHit,
  SnippetInput,
  TaskInput,
  TaskStatus,
  TrashItem,
  TreeNode,
  WorkspaceSnapshot
} from '../shared/types'

const MD_EXT = new Set(['.md', '.markdown'])
const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  '.codeslate',
  'out',
  'release',
  'dist',
  '.cache',
  '.vite',
  '.next'
])

function toPosix(p: string): string {
  return p.split(sep).join('/')
}

function isMarkdown(name: string): boolean {
  return MD_EXT.has(extname(name).toLowerCase())
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

function firstHeading(body: string): string | undefined {
  const match = /^#\s+(.+?)\s*$/m.exec(body)
  return match?.[1]?.trim()
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function normalizeTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((tag) => String(tag).trim())
      .filter(Boolean)
  }
  if (typeof value === 'string') {
    return value
      .split(/[,\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
  }
  return []
}

function normalizeStatus(value: unknown): TaskStatus {
  const raw = String(value ?? '')
    .toLowerCase()
    .trim()
  if (raw === 'in-progress' || raw === 'in_progress' || raw === 'doing') return 'in-progress'
  if (raw === 'done' || raw === 'complete' || raw === 'completed') return 'done'
  if (raw === 'backlog' || raw === 'later') return 'backlog'
  return 'todo'
}

function normalizePriority(value: unknown): Priority {
  const raw = String(value ?? '')
    .toLowerCase()
    .trim()
  if (raw === 'urgent' || raw === 'critical') return 'urgent'
  if (raw === 'high') return 'high'
  if (raw === 'low') return 'low'
  return 'medium'
}

function normalizeType(value: unknown, rel: string, base: string): DocType {
  const raw = String(value ?? '')
    .toLowerCase()
    .trim()
  if (raw === 'task' || raw === 'note' || raw === 'project' || raw === 'snippet' || raw === 'doc') {
    return raw
  }
  const segments = rel.toLowerCase().split('/')
  if (base.toLowerCase() === 'project') return 'project'
  if (segments.includes('tasks')) return 'task'
  if (segments.includes('snippets')) return 'snippet'
  if (segments.includes('docs') || segments.includes('documentation')) return 'doc'
  return 'note'
}

function inferProject(rel: string): string | undefined {
  const parts = rel.split('/')
  const projectIndex = parts.findIndex((part) => part.toLowerCase() === 'projects')
  if (projectIndex >= 0 && parts[projectIndex + 1]) return parts[projectIndex + 1]
  const tasksIndex = parts.findIndex((part) => part.toLowerCase() === 'tasks')
  if (tasksIndex > 0) return parts[tasksIndex - 1]
  return undefined
}

function toDateString(value: unknown): string | undefined {
  if (!value) return undefined
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10)
  }
  const raw = String(value).trim()
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw)
  return match?.[1]
}

function parseDoc(rel: string, raw: string, mtimeMs: number): DocMeta {
  let data: Record<string, unknown> = {}
  let body = raw
  try {
    const parsed = matter(raw)
    data = parsed.data as Record<string, unknown>
    body = parsed.content
  } catch {
    // Malformed frontmatter is treated as a plain note; the raw file is untouched.
  }

  const base = basename(rel, extname(rel))
  const type = normalizeType(data.type, rel, base)
  const title = asString(data.title) ?? firstHeading(body) ?? base
  const meta: DocMeta = {
    path: rel,
    title,
    type,
    tags: normalizeTags(data.tags ?? data.labels),
    mtimeMs,
    hash: sha256(raw)
  }

  if (type === 'task') {
    meta.status = normalizeStatus(data.status)
    meta.priority = normalizePriority(data.priority)
    const due = toDateString(data.due)
    if (due) meta.due = due
  }
  const project = asString(data.project) ?? inferProject(rel)
  if (project) meta.project = project
  if (type === 'snippet') meta.language = asString(data.language) ?? 'text'
  return meta
}

async function writeAtomic(absPath: string, content: string): Promise<void> {
  await fs.mkdir(dirname(absPath), { recursive: true })
  const temp = `${absPath}.tmp-${process.pid}-${Date.now()}`
  await fs.writeFile(temp, content, 'utf8')
  await fs.rename(temp, absPath)
}

function docBody(raw: string): string {
  try {
    return matter(raw).content
  } catch {
    return raw
  }
}

function mimeForPath(path: string): string {
  switch (extname(path).toLowerCase()) {
    case '.png':
      return 'image/png'
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg'
    case '.gif':
      return 'image/gif'
    case '.webp':
      return 'image/webp'
    case '.svg':
      return 'image/svg+xml'
    case '.avif':
      return 'image/avif'
    case '.bmp':
      return 'image/bmp'
    case '.pdf':
      return 'application/pdf'
    default:
      return 'application/octet-stream'
  }
}

function filenameFromTitle(value: string): string {
  const base = value
    .replace(/\.(md|markdown)$/i, '')
    .replace(/[\\/:*?"<>|()\u0000-\u001f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
    .toLowerCase()
    .slice(0, 80)
    .replace(/[.\-]+$/g, '')
  return base || 'untitled'
}

function snippetAround(raw: string, term: string): string {
  const flat = raw.replace(/\s+/g, ' ').trim()
  const index = flat.toLowerCase().indexOf(term.toLowerCase())
  if (index < 0) return flat.slice(0, 120)
  const start = Math.max(0, index - 45)
  return `${start > 0 ? '…' : ''}${flat.slice(start, start + 140)}${start + 140 < flat.length ? '…' : ''}`
}

export class Workspace {
  root = ''
  name = ''
  private docs = new Map<string, DocMeta>()
  private raw = new Map<string, string>()
  private cache = new Map<string, { mtimeMs: number; size: number; meta: DocMeta }>()
  private tree: TreeNode[] = []
  private watcher: FSWatcher | null = null
  private watchTimer: NodeJS.Timeout | null = null
  private suppressUntil = 0
  private onChange: ((event: FsEvent) => void) | null = null

  setChangeHandler(handler: (event: FsEvent) => void): void {
    this.onChange = handler
  }

  absolutePath(rel: string): string {
    return this.abs(rel)
  }

  private abs(rel: string): string {
    const absPath = resolve(this.root, rel)
    const prefix = this.root.endsWith(sep) ? this.root : `${this.root}${sep}`
    if (absPath !== this.root && !absPath.startsWith(prefix)) {
      throw new Error('Path escapes the workspace')
    }
    return absPath
  }

  private emit(event: FsEvent): void {
    this.onChange?.(event)
  }

  private suppressWrites(): void {
    this.suppressUntil = Date.now() + 900
  }

  async open(root: string): Promise<WorkspaceSnapshot> {
    const stat = await fs.stat(root)
    if (!stat.isDirectory()) throw new Error('Workspace must be a folder')
    this.close()
    this.root = resolve(root)
    this.name = basename(this.root)
    this.docs.clear()
    this.raw.clear()
    this.cache.clear()
    this.tree = []
    const snapshot = await this.scan()
    this.startWatcher()
    return snapshot
  }

  close(): void {
    if (this.watchTimer) clearTimeout(this.watchTimer)
    this.watchTimer = null
    this.watcher?.close()
    this.watcher = null
  }

  private startWatcher(): void {
    try {
      this.watcher = watch(this.root, { recursive: true }, (_event, filename) => {
        if (!filename) return
        const rel = toPosix(filename.toString())
        if (this.isIgnored(rel)) return
        if (Date.now() < this.suppressUntil) return
        if (this.watchTimer) clearTimeout(this.watchTimer)
        this.watchTimer = setTimeout(() => {
          void this.scan()
            .then(() => this.emit({ kind: 'rescan' }))
            .catch(() => undefined)
        }, 250)
      })
      this.watcher.on('error', () => undefined)
    } catch {
      // Recursive watching is unavailable on some platforms; the app still works.
      this.watcher = null
    }
  }

  private isIgnored(rel: string): boolean {
    const parts = rel.split('/')
    if (parts.some((part) => IGNORED_DIRS.has(part))) return true
    return parts.some((part) => part.startsWith('.') && part !== '.codeslate')
  }

  private async walk(absDir: string, relDir: string, out: TreeNode[], seen: Set<string>): Promise<void> {
    const entries = await fs.readdir(absDir, { withFileTypes: true })
    entries.sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1
      return a.name.localeCompare(b.name)
    })

    for (const entry of entries) {
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name
      if (this.isIgnored(rel)) continue
      if (entry.isDirectory()) {
        const children: TreeNode[] = []
        await this.walk(join(absDir, entry.name), rel, children, seen)
        out.push({ name: entry.name, path: rel, kind: 'dir', children })
      } else if (entry.isFile() && isMarkdown(entry.name)) {
        const absPath = join(absDir, entry.name)
        const stat = await fs.stat(absPath)
        seen.add(rel)
        const cached = this.cache.get(rel)
        let meta: DocMeta
        let raw: string
        if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
          meta = cached.meta
          raw = this.raw.get(rel) ?? ''
        } else {
          raw = await fs.readFile(absPath, 'utf8')
          meta = parseDoc(rel, raw, stat.mtimeMs)
          this.cache.set(rel, { mtimeMs: stat.mtimeMs, size: stat.size, meta })
          this.raw.set(rel, raw)
        }
        this.docs.set(rel, meta)
        out.push({ name: entry.name, path: rel, kind: 'file' })
      }
    }
  }

  /**
   * Refresh the in-memory index after a tool such as Git has changed files
   * outside the normal save path. Suppresses the watcher echo and tells the
   * renderer to reload the open document if necessary.
   */
  async refreshAfterExternalWrite(): Promise<void> {
    if (!this.root) return
    this.suppressWrites()
    await this.scan()
    this.emit({ kind: 'rescan' })
  }

  async scan(): Promise<WorkspaceSnapshot> {
    if (!this.root) throw new Error('No workspace is open')
    const tree: TreeNode[] = []
    const seen = new Set<string>()
    await this.walk(this.root, '', tree, seen)

    for (const path of this.docs.keys()) {
      if (!seen.has(path)) this.docs.delete(path)
    }
    for (const path of this.raw.keys()) {
      if (!seen.has(path)) this.raw.delete(path)
    }
    for (const path of this.cache.keys()) {
      if (!seen.has(path)) this.cache.delete(path)
    }

    this.tree = tree
    return this.snapshot()
  }

  snapshot(): WorkspaceSnapshot {
    return {
      root: this.root,
      name: this.name,
      tree: this.tree,
      docs: [...this.docs.values()]
    }
  }

  async readDoc(rel: string): Promise<DocContent> {
    const absPath = this.abs(rel)
    const raw = await fs.readFile(absPath, 'utf8')
    const stat = await fs.stat(absPath)
    const meta = parseDoc(rel, raw, stat.mtimeMs)
    this.docs.set(rel, meta)
    this.raw.set(rel, raw)
    this.cache.set(rel, { mtimeMs: stat.mtimeMs, size: stat.size, meta })
    return { meta, content: raw, body: docBody(raw) }
  }

  async saveDoc(
    rel: string,
    content: string,
    baseHash: string | null,
    force = false
  ): Promise<SaveResult> {
    const absPath = this.abs(rel)
    if (!force && baseHash) {
      try {
        const current = await fs.readFile(absPath, 'utf8')
        if (sha256(current) !== baseHash) {
          return { ok: false, conflict: true, diskContent: current }
        }
      } catch {
        return { ok: false, conflict: true, diskContent: '' }
      }
    }
    await writeAtomic(absPath, content)
    this.suppressWrites()
    const stat = await fs.stat(absPath)
    const meta = parseDoc(rel, content, stat.mtimeMs)
    this.docs.set(rel, meta)
    this.raw.set(rel, content)
    this.cache.set(rel, { mtimeMs: stat.mtimeMs, size: stat.size, meta })
    return { ok: true, meta }
  }

  async createDoc(rel: string, content: string): Promise<DocMeta> {
    const absPath = this.abs(rel)
    await fs.mkdir(dirname(absPath), { recursive: true })
    try {
      await fs.access(absPath)
      throw new Error('A file already exists at that path')
    } catch (error) {
      if (error instanceof Error && error.message.includes('already exists')) throw error
    }
    await writeAtomic(absPath, content)
    this.suppressWrites()
    const stat = await fs.stat(absPath)
    const meta = parseDoc(rel, content, stat.mtimeMs)
    this.docs.set(rel, meta)
    this.raw.set(rel, content)
    this.cache.set(rel, { mtimeMs: stat.mtimeMs, size: stat.size, meta })
    return meta
  }

  async createDir(rel: string): Promise<void> {
    await fs.mkdir(this.abs(rel), { recursive: true })
    this.suppressWrites()
  }

  async renamePath(from: string, to: string): Promise<void> {
    await fs.mkdir(dirname(this.abs(to)), { recursive: true })
    await fs.rename(this.abs(from), this.abs(to))
    this.suppressWrites()
    await this.scan()
  }

  private trashDir(): string {
    return join(this.root, '.codeslate', 'trash')
  }

  async deletePath(rel: string): Promise<TrashItem> {
    if (rel === '.codeslate' || rel.startsWith('.codeslate/')) {
      throw new Error('App metadata cannot be deleted')
    }
    const absPath = this.abs(rel)
    const stat = await fs.stat(absPath)
    const id = randomUUID()
    const entry = join(this.trashDir(), id)
    await fs.mkdir(entry, { recursive: true })
    await fs.rename(absPath, join(entry, 'payload'))
    const item: TrashItem = {
      id,
      originalPath: toPosix(rel),
      name: basename(rel),
      kind: stat.isDirectory() ? 'dir' : 'file',
      deletedAt: new Date().toISOString()
    }
    await fs.writeFile(join(entry, 'meta.json'), `${JSON.stringify(item, null, 2)}\n`, 'utf8')
    this.suppressWrites()
    await this.scan()
    return item
  }

  async listTrash(): Promise<TrashItem[]> {
    if (!this.root) return []
    let entries
    try {
      entries = await fs.readdir(this.trashDir(), { withFileTypes: true })
    } catch {
      return []
    }
    const items: TrashItem[] = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      try {
        const raw = await fs.readFile(join(this.trashDir(), entry.name, 'meta.json'), 'utf8')
        const item = JSON.parse(raw) as TrashItem
        if (!item?.id || !item.originalPath || !item.deletedAt) continue
        await fs.access(join(this.trashDir(), entry.name, 'payload'))
        items.push(item)
      } catch {
        // Ignore incomplete or corrupt trash entries.
      }
    }
    return items.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))
  }

  async restoreTrash(id: string): Promise<{ path: string }> {
    const entry = join(this.trashDir(), id)
    const meta = JSON.parse(await fs.readFile(join(entry, 'meta.json'), 'utf8')) as TrashItem
    if (!meta?.originalPath) throw new Error('Trash entry is invalid')

    const dir = dirname(meta.originalPath)
    const ext = extname(meta.originalPath)
    const base = basename(meta.originalPath, ext)
    const prefix = dir && dir !== '.' ? `${toPosix(dir)}/` : ''
    let target = meta.originalPath
    let index = 1
    while (await this.fileExists(target)) {
      const suffix = index === 1 ? '-restored' : `-restored-${index}`
      target = `${prefix}${base}${suffix}${ext}`
      index += 1
    }

    await fs.mkdir(dirname(this.abs(target)), { recursive: true })
    await fs.rename(join(entry, 'payload'), this.abs(target))
    await fs.rm(entry, { recursive: true, force: true })
    this.suppressWrites()
    await this.scan()
    return { path: target }
  }

  async emptyTrash(): Promise<void> {
    if (!this.root) return
    await fs.rm(this.trashDir(), { recursive: true, force: true })
  }

  async updateTaskStatus(rel: string, status: TaskStatus): Promise<DocMeta> {
    const absPath = this.abs(rel)
    const raw = await fs.readFile(absPath, 'utf8')
    const parsed = matter(raw)
    const data = { ...(parsed.data as Record<string, unknown>), status }
    const next = matter.stringify(parsed.content, data)
    await writeAtomic(absPath, next)
    this.suppressWrites()
    const stat = await fs.stat(absPath)
    const meta = parseDoc(rel, next, stat.mtimeMs)
    this.docs.set(rel, meta)
    this.raw.set(rel, next)
    this.cache.set(rel, { mtimeMs: stat.mtimeMs, size: stat.size, meta })
    return meta
  }

  async updateTask(rel: string, input: TaskInput): Promise<DocMeta> {
    const absPath = this.abs(rel)
    const raw = await fs.readFile(absPath, 'utf8')
    const parsed = matter(raw)
    const data = { ...(parsed.data as Record<string, unknown>) }
    const title = input.title.replace(/\s+/g, ' ').trim() || 'Untitled task'
    data.type = 'task'
    data.title = title
    data.status = normalizeStatus(input.status)
    data.priority = normalizePriority(input.priority)
    data.tags = normalizeTags(input.tags)
    if (input.due) data.due = input.due
    else delete data.due
    const project = input.project?.trim()
    if (project) data.project = project
    else delete data.project

    const description = input.body.trim()
    const content = `\n# ${title}\n${description ? `\n${description}\n` : '\n'}`
    const next = matter.stringify(content, data)
    await writeAtomic(absPath, next)
    this.suppressWrites()
    const stat = await fs.stat(absPath)
    const meta = parseDoc(rel, next, stat.mtimeMs)
    this.docs.set(rel, meta)
    this.raw.set(rel, next)
    this.cache.set(rel, { mtimeMs: stat.mtimeMs, size: stat.size, meta })
    return meta
  }

  async updateSnippet(rel: string, input: SnippetInput): Promise<DocMeta> {
    const absPath = this.abs(rel)
    const raw = await fs.readFile(absPath, 'utf8')
    const parsed = matter(raw)
    const data = { ...(parsed.data as Record<string, unknown>) }
    const title = input.title.replace(/\s+/g, ' ').trim() || 'Untitled snippet'
    const language = input.language.trim() || 'text'
    data.type = 'snippet'
    data.title = title
    data.language = language
    data.tags = normalizeTags(input.tags)

    const description = input.description.trim()
    const code = input.code.replace(/\s+$/, '')
    const parts = [`\n# ${title}\n`]
    if (description) parts.push(`\n${description}\n`)
    parts.push(`\n~~~${language}\n${code}\n~~~\n`)
    const next = matter.stringify(parts.join(''), data)
    await writeAtomic(absPath, next)
    this.suppressWrites()
    const stat = await fs.stat(absPath)
    const meta = parseDoc(rel, next, stat.mtimeMs)
    this.docs.set(rel, meta)
    this.raw.set(rel, next)
    this.cache.set(rel, { mtimeMs: stat.mtimeMs, size: stat.size, meta })
    return meta
  }

  private async fileExists(rel: string): Promise<boolean> {
    try {
      await fs.access(this.abs(rel))
      return true
    } catch {
      return false
    }
  }

  /**
   * Update a document's title and keep its filename in sync. Project pages stay
   * at `project.md` because that filename is part of the workspace convention.
   */
  async renameDocTitle(rel: string, rawTitle: string): Promise<DocContent> {
    const title = rawTitle.replace(/\s+/g, ' ').trim()
    if (!title) throw new Error('Title cannot be empty')

    const absPath = this.abs(rel)
    const raw = await fs.readFile(absPath, 'utf8')
    let data: Record<string, unknown> = {}
    let body = raw
    try {
      const parsed = matter(raw)
      data = { ...(parsed.data as Record<string, unknown>) }
      body = parsed.content
    } catch {
      // Malformed frontmatter is treated as a plain body.
    }

    const previousTitle = asString(data.title) ?? firstHeading(body)
    const heading = /^(#\s+)(.+?)\s*$/m.exec(body)
    if (
      heading &&
      previousTitle &&
      heading[2].trim().toLowerCase() === previousTitle.toLowerCase()
    ) {
      body = body.replace(/^(#\s+)(.+?)\s*$/m, `$1${title}`)
    }
    data.title = title
    const next = matter.stringify(body, data)
    await writeAtomic(absPath, next)

    let newRel = rel
    if (basename(rel).toLowerCase() !== 'project.md') {
      const dir = dirname(rel)
      const prefix = dir && dir !== '.' ? `${toPosix(dir)}/` : ''
      const ext = extname(rel) || '.md'
      const base = filenameFromTitle(title)
      newRel = `${prefix}${base}${ext}`
      const caseOnly =
        (process.platform === 'win32' || process.platform === 'darwin') &&
        newRel.toLowerCase() === rel.toLowerCase()
      let index = 1
      while (newRel !== rel && !caseOnly && (await this.fileExists(newRel))) {
        index += 1
        newRel = `${prefix}${base}-${index}${ext}`
      }
    }

    if (newRel !== rel) {
      await fs.mkdir(dirname(this.abs(newRel)), { recursive: true })
      await fs.rename(absPath, this.abs(newRel))
    }
    this.suppressWrites()

    const stat = await fs.stat(this.abs(newRel))
    const meta = parseDoc(newRel, next, stat.mtimeMs)
    this.docs.delete(rel)
    this.raw.delete(rel)
    this.cache.delete(rel)
    this.docs.set(newRel, meta)
    this.raw.set(newRel, next)
    this.cache.set(newRel, { mtimeMs: stat.mtimeMs, size: stat.size, meta })
    return { meta, content: next, body: docBody(next) }
  }

  private async attachmentTarget(
    originalName: string
  ): Promise<{ rel: string; name: string }> {
    const ext = extname(originalName)
    const stem =
      basename(originalName, ext)
        .replace(/[\\/:*?"<>|()\u0000-\u001f]+/g, '-')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
        .slice(0, 80) || 'attachment'

    let name = `${stem}${ext}`
    let index = 1
    while (await this.fileExists(`Attachments/${name}`)) {
      index += 1
      name = `${stem}-${index}${ext}`
    }
    return { rel: `Attachments/${name}`, name }
  }

  async createFromTemplate(
    templateRel: string,
    targetRel: string,
    title: string
  ): Promise<DocMeta> {
    const raw = await fs.readFile(this.abs(templateRel), 'utf8')
    let data: Record<string, unknown> = {}
    let body = raw
    try {
      const parsed = matter(raw)
      data = { ...(parsed.data as Record<string, unknown>) }
      body = parsed.content
    } catch {
      // Malformed template frontmatter is treated as a plain body.
    }

    const cleanTitle = title.replace(/\s+/g, ' ').trim() || 'Untitled'
    const now = new Date()
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`
    data.title = cleanTitle
    body = body
      .replace(/\{\{date\}\}/g, date)
      .replace(/\{\{time\}\}/g, time)
      .replace(/\{\{title\}\}/g, cleanTitle)
    return this.createDoc(targetRel, matter.stringify(body, data))
  }

  async importAttachment(sourcePath: string): Promise<{ path: string; name: string }> {
    if (!this.root) throw new Error('No workspace is open')
    const stat = await fs.stat(sourcePath)
    if (!stat.isFile()) throw new Error('Only files can be attached')

    const target = await this.attachmentTarget(basename(sourcePath))
    const abs = this.abs(target.rel)
    await fs.mkdir(dirname(abs), { recursive: true })
    await fs.copyFile(sourcePath, abs)
    this.suppressWrites()
    return { path: target.rel, name: target.name }
  }

  async importAttachmentBytes(
    originalName: string,
    data: Uint8Array
  ): Promise<{ path: string; name: string }> {
    if (!this.root) throw new Error('No workspace is open')
    const target = await this.attachmentTarget(originalName)
    const abs = this.abs(target.rel)
    await fs.mkdir(dirname(abs), { recursive: true })
    await fs.writeFile(abs, data)
    this.suppressWrites()
    return { path: target.rel, name: target.name }
  }

  async readAssetDataUrl(rel: string): Promise<string> {
    if (!this.root) throw new Error('No workspace is open')
    const data = await fs.readFile(this.abs(rel))
    return `data:${mimeForPath(rel)};base64,${data.toString('base64')}`
  }

  search(query: string): SearchHit[] {
    const needle = query.trim().toLowerCase()
    if (!needle) return []
    const terms = needle.split(/\s+/).filter(Boolean)
    const hits: SearchHit[] = []

    for (const [rel, meta] of this.docs) {
      const raw = this.raw.get(rel) ?? ''
      const title = meta.title.toLowerCase()
      const body = raw.toLowerCase()
      let score = 0
      for (const term of terms) {
        if (title.includes(term)) score += 14
        const count = body.split(term).length - 1
        if (count > 0) score += Math.min(count, 8)
      }
      if (meta.tags.some((tag) => tag.toLowerCase().includes(needle))) score += 7
      if (meta.project?.toLowerCase().includes(needle)) score += 5
      if (score > 0) {
        hits.push({
          path: rel,
          title: meta.title,
          type: meta.type,
          snippet: snippetAround(raw, terms[0]),
          score
        })
      }
    }

    return hits.sort((a, b) => b.score - a.score).slice(0, 25)
  }

  backlinks(rel: string): DocMeta[] {
    const target = this.docs.get(rel)
    if (!target) return []
    const names = new Set<string>([
      basename(rel, extname(rel)).toLowerCase(),
      target.title.toLowerCase()
    ])
    const result: DocMeta[] = []
    for (const [path, meta] of this.docs) {
      if (path === rel) continue
      const raw = this.raw.get(path) ?? ''
      const linkRe = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g
      let match: RegExpExecArray | null
      let found = false
      while ((match = linkRe.exec(raw))) {
        const rawTarget = match[1].trim()
        const short = rawTarget.split('/').pop()?.toLowerCase() ?? ''
        if (names.has(rawTarget.toLowerCase()) || names.has(short)) {
          found = true
          break
        }
      }
      if (found) result.push(meta)
    }
    return result
  }
}

export const workspace = new Workspace()
