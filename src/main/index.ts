import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, shell } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createDemoWorkspace, createStarterWorkspace } from './demo'
import { remoteHasCommits } from './git'
import { parseRepoUrl, validateRepo } from './github'
import { sync } from './sync'
import { workspace } from './workspace'
import type {
  Priority,
  SnippetInput,
  SyncConnectInput,
  TaskInput,
  TaskStatus,
  WorkspaceSnapshot
} from '../shared/types'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'codeslate-asset',
    privileges: { standard: true, secure: true, supportFetchAPI: true }
  }
])

interface AppConfig {
  recent: string[]
}

const configPath = (): string => join(app.getPath('userData'), 'config.json')

async function readConfig(): Promise<AppConfig> {
  try {
    const raw = await fs.readFile(configPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<AppConfig>
    return { recent: Array.isArray(parsed.recent) ? parsed.recent : [] }
  } catch {
    return { recent: [] }
  }
}

async function addRecent(root: string): Promise<void> {
  const config = await readConfig()
  config.recent = [root, ...config.recent.filter((entry) => entry !== root)].slice(0, 8)
  await fs.mkdir(app.getPath('userData'), { recursive: true })
  await fs.writeFile(configPath(), `${JSON.stringify(config, null, 2)}\n`, 'utf8')
}

function safeExportName(value: unknown): string {
  const raw = typeof value === 'string' ? value : 'note'
  return (
    raw
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || 'note'
  )
}

async function chooseExportPath(
  window: BrowserWindow | null,
  suggestedName: unknown,
  extension: string,
  filterName: string
): Promise<string | null> {
  const testDir = process.env['CODE_SLATE_EXPORT_DIR']
  if (testDir) {
    await fs.mkdir(testDir, { recursive: true })
    return join(testDir, `${safeExportName(suggestedName)}.${extension}`)
  }
  const options = {
    title: `Export note as ${filterName}`,
    defaultPath: join(
      app.getPath('documents'),
      `${safeExportName(suggestedName)}.${extension}`
    ),
    filters: [{ name: filterName, extensions: [extension] }]
  }
  const result = window
    ? await dialog.showSaveDialog(window, options)
    : await dialog.showSaveDialog(options)
  return result.canceled || !result.filePath ? null : result.filePath
}

function requireString(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Invalid ${name}`)
  }
  return value
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map((entry) => String(entry).trim()).filter(Boolean)
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid document fields')
  }
  return value as Record<string, unknown>
}

const TASK_STATUSES: TaskStatus[] = ['backlog', 'todo', 'in-progress', 'done']
const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent']

async function openWorkspace(root: string): Promise<WorkspaceSnapshot> {
  const snapshot = await workspace.open(root)
  await addRecent(snapshot.root)
  try {
    await sync.attach(snapshot.root)
  } catch {
    // A backup configuration problem must never prevent the workspace from opening.
  }
  return snapshot
}

function parseSyncInput(value: unknown): SyncConnectInput {
  const input = record(value)
  const repoUrl = requireString(input.repoUrl, 'repository URL')
  const token = requireString(input.token, 'GitHub token').trim()
  const result: SyncConnectInput = { repoUrl, token }
  if (typeof input.autoSync === 'boolean') result.autoSync = input.autoSync
  if (typeof input.intervalSeconds === 'number' && Number.isFinite(input.intervalSeconds)) {
    result.intervalSeconds = input.intervalSeconds
  }
  if (typeof input.rememberToken === 'boolean') result.rememberToken = input.rememberToken
  return result
}

function registerIpc(): void {
  ipcMain.handle('workspace:pick', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Open a Code Slate workspace',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return null
    return openWorkspace(result.filePaths[0])
  })

  ipcMain.handle('workspace:open', async (_event, root: unknown) =>
    openWorkspace(requireString(root, 'workspace path'))
  )

  ipcMain.handle('workspace:create', async () => {
    const result = await dialog.showSaveDialog({
      title: 'Create a Code Slate workspace',
      buttonLabel: 'Create workspace',
      defaultPath: join(app.getPath('documents'), 'Code Slate Workspace')
    })
    if (result.canceled || !result.filePath) return null

    const root = result.filePath
    const existing = await fs.stat(root).catch(() => null)
    if (existing) {
      if (!existing.isDirectory()) throw new Error('That path is a file, not a folder')
      const entries = await fs.readdir(root)
      if (entries.length > 0) {
        throw new Error('Choose a new or empty folder for the workspace')
      }
    } else {
      await fs.mkdir(root, { recursive: true })
    }

    await createStarterWorkspace(root)
    return openWorkspace(root)
  })

  ipcMain.handle('workspace:demo', async () => {
    const root = await createDemoWorkspace()
    return openWorkspace(root)
  })

  ipcMain.handle('workspace:recent', async () => {
    const config = await readConfig()
    const existing: string[] = []
    for (const root of config.recent) {
      try {
        const stat = await fs.stat(root)
        if (stat.isDirectory()) existing.push(root)
      } catch {
        // Workspace was moved or deleted; drop it from the list.
      }
    }
    return existing
  })

  ipcMain.handle('workspace:rescan', async () => {
    const snapshot = await workspace.scan()
    await addRecent(snapshot.root)
    return snapshot
  })

  ipcMain.handle('doc:read', async (_event, path: unknown) =>
    workspace.readDoc(requireString(path, 'document path'))
  )

  ipcMain.handle(
    'doc:save',
    async (
      _event,
      path: unknown,
      content: unknown,
      baseHash: unknown,
      force: unknown
    ) => {
      const docPath = requireString(path, 'document path')
      if (typeof content !== 'string') throw new Error('Invalid document content')
      const hash = typeof baseHash === 'string' ? baseHash : null
      const result = await workspace.saveDoc(docPath, content, hash, force === true)
      if (result.ok) sync.notifyLocalChange()
      return result
    }
  )

  ipcMain.handle('doc:create', async (_event, path: unknown, content: unknown) => {
    const docPath = requireString(path, 'document path')
    if (typeof content !== 'string') throw new Error('Invalid document content')
    const meta = await workspace.createDoc(docPath, content)
    sync.notifyLocalChange()
    return meta
  })

  ipcMain.handle('doc:rename-title', async (_event, path: unknown, title: unknown) => {
    const doc = await workspace.renameDocTitle(
      requireString(path, 'document path'),
      requireString(title, 'title')
    )
    sync.notifyLocalChange()
    return doc
  })

  ipcMain.handle(
    'doc:create-from-template',
    async (_event, templatePath: unknown, targetPath: unknown, title: unknown) => {
      const meta = await workspace.createFromTemplate(
        requireString(templatePath, 'template path'),
        requireString(targetPath, 'target path'),
        requireString(title, 'title')
      )
      sync.notifyLocalChange()
      return meta
    }
  )

  ipcMain.handle('attachment:import', async (_event, sourcePath: unknown) => {
    const result = await workspace.importAttachment(
      requireString(sourcePath, 'attachment path')
    )
    sync.notifyLocalChange()
    return result
  })

  ipcMain.handle('asset:read-data-url', async (_event, path: unknown) =>
    workspace.readAssetDataUrl(requireString(path, 'asset path'))
  )

  ipcMain.handle('attachment:import-bytes', async (_event, name: unknown, data: unknown) => {
    const label = requireString(name, 'attachment name')
    const bytes =
      data instanceof ArrayBuffer
        ? new Uint8Array(data)
        : data instanceof Uint8Array
          ? data
          : null
    if (!bytes) throw new Error('Invalid attachment data')
    const result = await workspace.importAttachmentBytes(label, bytes)
    sync.notifyLocalChange()
    return result
  })

  ipcMain.handle('dir:create', async (_event, path: unknown) => {
    await workspace.createDir(requireString(path, 'folder path'))
    sync.notifyLocalChange()
  })

  ipcMain.handle('fs:rename', async (_event, from: unknown, to: unknown) => {
    await workspace.renamePath(requireString(from, 'source path'), requireString(to, 'target path'))
    sync.notifyLocalChange()
  })

  ipcMain.handle('fs:delete', async (_event, path: unknown) => {
    const item = await workspace.deletePath(requireString(path, 'path'))
    sync.notifyLocalChange()
    return item
  })

  ipcMain.handle('trash:list', async () => workspace.listTrash())

  ipcMain.handle('trash:restore', async (_event, id: unknown) => {
    const result = await workspace.restoreTrash(requireString(id, 'trash id'))
    sync.notifyLocalChange()
    return result
  })

  ipcMain.handle('trash:empty', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const options = {
      type: 'warning' as const,
      buttons: ['Cancel', 'Empty trash'],
      defaultId: 1,
      cancelId: 0,
      title: 'Code Slate',
      message: 'Empty trash?',
      detail: 'This permanently deletes everything in the local trash. It cannot be undone.'
    }
    const result = window
      ? await dialog.showMessageBox(window, options)
      : await dialog.showMessageBox(options)
    if (result.response !== 1) return false
    await workspace.emptyTrash()
    return true
  })

  ipcMain.handle('task:status', async (_event, path: unknown, status: unknown) => {
    const allowed: TaskStatus[] = ['backlog', 'todo', 'in-progress', 'done']
    const next = requireString(status, 'status') as TaskStatus
    if (!allowed.includes(next)) throw new Error('Invalid task status')
    const meta = await workspace.updateTaskStatus(requireString(path, 'task path'), next)
    sync.notifyLocalChange()
    return meta
  })

  ipcMain.handle('task:update', async (_event, path: unknown, fields: unknown) => {
    const input = record(fields)
    const status = requireString(input.status, 'status') as TaskStatus
    const priority = requireString(input.priority, 'priority') as Priority
    if (!TASK_STATUSES.includes(status)) throw new Error('Invalid task status')
    if (!PRIORITIES.includes(priority)) throw new Error('Invalid task priority')
    const due = optionalString(input.due)
    const task: TaskInput = {
      title: requireString(input.title, 'title'),
      status,
      priority,
      tags: stringArray(input.tags),
      body: typeof input.body === 'string' ? input.body : ''
    }
    if (due) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error('Invalid due date')
      task.due = due
    }
    const project = optionalString(input.project)
    if (project) task.project = project
    const meta = await workspace.updateTask(requireString(path, 'task path'), task)
    sync.notifyLocalChange()
    return meta
  })

  ipcMain.handle('snippet:update', async (_event, path: unknown, fields: unknown) => {
    const input = record(fields)
    const snippet: SnippetInput = {
      title: requireString(input.title, 'title'),
      language: optionalString(input.language) ?? 'text',
      tags: stringArray(input.tags),
      description: typeof input.description === 'string' ? input.description : '',
      code: typeof input.code === 'string' ? input.code : ''
    }
    const meta = await workspace.updateSnippet(requireString(path, 'snippet path'), snippet)
    sync.notifyLocalChange()
    return meta
  })

  ipcMain.handle('doc:backlinks', async (_event, path: unknown) =>
    workspace.backlinks(requireString(path, 'document path'))
  )

  ipcMain.handle('search', async (_event, query: unknown) => {
    if (typeof query !== 'string') return []
    return workspace.search(query)
  })

  ipcMain.handle('shell:open', async (_event, path: unknown) => {
    const rel = requireString(path, 'path')
    await shell.openPath(workspace.absolutePath(rel))
  })

  ipcMain.on('window:set-zoom', (event, factor: unknown) => {
    if (typeof factor !== 'number' || !Number.isFinite(factor)) return
    const window = BrowserWindow.fromWebContents(event.sender)
    window?.webContents.setZoomFactor(Math.min(2, Math.max(0.5, factor)))
  })

  ipcMain.handle('export:markdown', async (event, content: unknown, suggestedName: unknown) => {
    if (typeof content !== 'string') throw new Error('Invalid Markdown content')
    const window = BrowserWindow.fromWebContents(event.sender)
    const filePath = await chooseExportPath(window, suggestedName, 'md', 'Markdown')
    if (!filePath) return null
    await fs.writeFile(filePath, content, 'utf8')
    return filePath
  })

  ipcMain.handle('export:html', async (event, html: unknown, suggestedName: unknown) => {
    if (typeof html !== 'string') throw new Error('Invalid HTML content')
    const window = BrowserWindow.fromWebContents(event.sender)
    const filePath = await chooseExportPath(window, suggestedName, 'html', 'HTML')
    if (!filePath) return null
    await fs.writeFile(filePath, html, 'utf8')
    return filePath
  })

  ipcMain.handle('export:pdf', async (event, html: unknown, suggestedName: unknown) => {
    if (typeof html !== 'string') throw new Error('Invalid HTML content')
    const window = BrowserWindow.fromWebContents(event.sender)
    const filePath = await chooseExportPath(window, suggestedName, 'pdf', 'PDF')
    if (!filePath) return null

    const tempDir = await fs.mkdtemp(join(app.getPath('temp'), 'codeslate-export-'))
    const tempFile = join(tempDir, 'note.html')
    await fs.writeFile(tempFile, html, 'utf8')
    const printWindow = new BrowserWindow({
      show: false,
      webPreferences: { sandbox: true }
    })
    try {
      await printWindow.loadFile(tempFile)
      await new Promise((resolve) => setTimeout(resolve, 200))
      const pdf = await printWindow.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4'
      })
      await fs.writeFile(filePath, pdf)
      return filePath
    } finally {
      printWindow.destroy()
      await fs.rm(tempDir, { recursive: true, force: true })
    }
  })

  ipcMain.handle('shell:open-external', async (_event, url: unknown) => {
    const value = requireString(url, 'url')
    let parsed: URL
    try {
      parsed = new URL(value)
    } catch {
      throw new Error('Invalid URL')
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Only web links can be opened')
    }
    await shell.openExternal(parsed.toString())
  })

  ipcMain.handle('sync:state', async () => sync.getState())

  ipcMain.handle('sync:validate', async (_event, repoUrl: unknown, token: unknown) =>
    validateRepo(
      requireString(repoUrl, 'repository URL'),
      requireString(token, 'GitHub token').trim()
    )
  )

  ipcMain.handle('sync:connect', async (_event, input: unknown) =>
    sync.connect(parseSyncInput(input))
  )

  ipcMain.handle('sync:disconnect', async () => sync.disconnect())

  ipcMain.handle('sync:now', async () => sync.syncNow('manual'))

  ipcMain.handle('sync:remember', async () => sync.rememberToken())

  ipcMain.handle('sync:set-auto', async (_event, enabled: unknown, intervalSeconds: unknown) =>
    sync.setAuto(enabled === true, typeof intervalSeconds === 'number' ? intervalSeconds : 60)
  )

  ipcMain.handle('sync:resolve', async (_event, strategy: unknown) => {
    if (strategy !== 'local' && strategy !== 'remote') {
      throw new Error('Invalid conflict strategy')
    }
    return sync.resolve(strategy)
  })

  ipcMain.handle(
    'sync:restore',
    async (_event, repoUrl: unknown, token: unknown, rememberToken: unknown) => {
      const url = requireString(repoUrl, 'repository URL')
      const value = requireString(token, 'GitHub token').trim()
      await validateRepo(url, value)
      if (!(await remoteHasCommits(parseRepoUrl(url).url, value))) {
        throw new Error('That repository has no content to restore yet')
      }
      const result = await dialog.showOpenDialog({
        title: 'Choose a folder for the restored workspace',
        buttonLabel: 'Restore here',
        properties: ['openDirectory', 'createDirectory']
      })
      if (result.canceled || !result.filePaths[0]) return null
      const target = result.filePaths[0]
      await sync.restore(target, url, value, rememberToken === true)
      return openWorkspace(target)
    }
  )

  ipcMain.handle('dialog:confirm', async (event, message: unknown, detail: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const options = {
      type: 'warning' as const,
      buttons: ['Cancel', 'Move to trash'],
      defaultId: 1,
      cancelId: 0,
      title: 'Code Slate',
      message: requireString(message, 'message'),
      detail: typeof detail === 'string' ? detail : undefined
    }
    const result = window
      ? await dialog.showMessageBox(window, options)
      : await dialog.showMessageBox(options)
    return result.response === 1
  })
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0b0e14',
    title: 'Code Slate',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  window.on('ready-to-show', () => window.show())
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== window.webContents.getURL()) event.preventDefault()
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return window
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()

if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows()
    if (!window) return
    if (window.isMinimized()) window.restore()
    window.focus()
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    protocol.handle('codeslate-asset', async (request) => {
      try {
        if (!workspace.root) return new Response('Not found', { status: 404 })
        const url = new URL(request.url)
        const rel = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
        if (!rel) return new Response('Not found', { status: 404 })
        return await net.fetch(pathToFileURL(workspace.absolutePath(rel)).toString())
      } catch {
        return new Response('Not found', { status: 404 })
      }
    })
    workspace.setChangeHandler((event) => {
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send('fs:event', event)
      }
    })
    sync.setChangeHandler((state) => {
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send('sync:event', state)
      }
    })
    registerIpc()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  let quitting = false
  let quitSyncStarted = false

  app.on('before-quit', (event) => {
    if (quitting) {
      workspace.close()
      return
    }
    if (quitSyncStarted || !sync.shouldSyncOnQuit()) {
      workspace.close()
      sync.shutdown()
      return
    }

    event.preventDefault()
    quitSyncStarted = true
    let finished = false
    const finish = (): void => {
      if (finished) return
      finished = true
      quitting = true
      workspace.close()
      sync.shutdown()
      app.quit()
    }
    setTimeout(finish, 4000)
    void sync.syncNow('quit').finally(finish)
  })
}
