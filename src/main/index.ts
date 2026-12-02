import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { createDemoWorkspace, createStarterWorkspace } from './demo'
import { workspace } from './workspace'
import type { Priority, SnippetInput, TaskInput, TaskStatus, WorkspaceSnapshot } from '../shared/types'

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
  return snapshot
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
      return workspace.saveDoc(docPath, content, hash, force === true)
    }
  )

  ipcMain.handle('doc:create', async (_event, path: unknown, content: unknown) => {
    const docPath = requireString(path, 'document path')
    if (typeof content !== 'string') throw new Error('Invalid document content')
    return workspace.createDoc(docPath, content)
  })

  ipcMain.handle('dir:create', async (_event, path: unknown) => {
    await workspace.createDir(requireString(path, 'folder path'))
  })

  ipcMain.handle('fs:rename', async (_event, from: unknown, to: unknown) => {
    await workspace.renamePath(requireString(from, 'source path'), requireString(to, 'target path'))
  })

  ipcMain.handle('fs:delete', async (_event, path: unknown) => {
    await workspace.deletePath(requireString(path, 'path'))
  })

  ipcMain.handle('task:status', async (_event, path: unknown, status: unknown) => {
    const allowed: TaskStatus[] = ['backlog', 'todo', 'in-progress', 'done']
    const next = requireString(status, 'status') as TaskStatus
    if (!allowed.includes(next)) throw new Error('Invalid task status')
    return workspace.updateTaskStatus(requireString(path, 'task path'), next)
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
    return workspace.updateTask(requireString(path, 'task path'), task)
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
    return workspace.updateSnippet(requireString(path, 'snippet path'), snippet)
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

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  workspace.setChangeHandler((event) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send('fs:event', event)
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

app.on('before-quit', () => {
  workspace.close()
})
