import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { CodeSlateAPI, FsEvent } from '../shared/types'

const api: CodeSlateAPI = {
  pickWorkspace: () => ipcRenderer.invoke('workspace:pick'),
  createWorkspace: () => ipcRenderer.invoke('workspace:create'),
  openWorkspace: (root) => ipcRenderer.invoke('workspace:open', root),
  openDemo: () => ipcRenderer.invoke('workspace:demo'),
  getRecent: () => ipcRenderer.invoke('workspace:recent'),
  rescan: () => ipcRenderer.invoke('workspace:rescan'),
  readDoc: (path) => ipcRenderer.invoke('doc:read', path),
  saveDoc: (path, content, baseHash, force) =>
    ipcRenderer.invoke('doc:save', path, content, baseHash, force),
  createDoc: (path, content) => ipcRenderer.invoke('doc:create', path, content),
  createDir: (path) => ipcRenderer.invoke('dir:create', path),
  renamePath: (from, to) => ipcRenderer.invoke('fs:rename', from, to),
  deletePath: (path) => ipcRenderer.invoke('fs:delete', path),
  updateTaskStatus: (path, status) => ipcRenderer.invoke('task:status', path, status),
  updateTask: (path, input) => ipcRenderer.invoke('task:update', path, input),
  updateSnippet: (path, input) => ipcRenderer.invoke('snippet:update', path, input),
  search: (query) => ipcRenderer.invoke('search', query),
  backlinks: (path) => ipcRenderer.invoke('doc:backlinks', path),
  openInShell: (path) => ipcRenderer.invoke('shell:open', path),
  confirm: (message, detail) => ipcRenderer.invoke('dialog:confirm', message, detail),
  onFsEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, payload: FsEvent): void => callback(payload)
    ipcRenderer.on('fs:event', listener)
    return () => {
      ipcRenderer.removeListener('fs:event', listener)
    }
  },
  platform: process.platform
}

contextBridge.exposeInMainWorld('api', api)
