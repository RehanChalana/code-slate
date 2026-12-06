import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import type { CodeSlateAPI, FsEvent, SyncState } from '../shared/types'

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
  renameDocTitle: (path, title) => ipcRenderer.invoke('doc:rename-title', path, title),
  createFromTemplate: (templatePath, targetPath, title) =>
    ipcRenderer.invoke('doc:create-from-template', templatePath, targetPath, title),
  importAttachment: (sourcePath) => ipcRenderer.invoke('attachment:import', sourcePath),
  importAttachmentBytes: (name, data) =>
    ipcRenderer.invoke('attachment:import-bytes', name, data),
  getPathForFile: (file) =>
    webUtils.getPathForFile(file as Parameters<typeof webUtils.getPathForFile>[0]),
  readAssetDataUrl: (path) => ipcRenderer.invoke('asset:read-data-url', path),
  createDir: (path) => ipcRenderer.invoke('dir:create', path),
  renamePath: (from, to) => ipcRenderer.invoke('fs:rename', from, to),
  deletePath: (path) => ipcRenderer.invoke('fs:delete', path),
  listTrash: () => ipcRenderer.invoke('trash:list'),
  restoreTrash: (id) => ipcRenderer.invoke('trash:restore', id),
  emptyTrash: () => ipcRenderer.invoke('trash:empty'),
  updateTaskStatus: (path, status) => ipcRenderer.invoke('task:status', path, status),
  updateTask: (path, input) => ipcRenderer.invoke('task:update', path, input),
  updateSnippet: (path, input) => ipcRenderer.invoke('snippet:update', path, input),
  search: (query) => ipcRenderer.invoke('search', query),
  backlinks: (path) => ipcRenderer.invoke('doc:backlinks', path),
  openInShell: (path) => ipcRenderer.invoke('shell:open', path),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
  setZoom: (factor) => ipcRenderer.send('window:set-zoom', factor),
  exportMarkdown: (content, suggestedName) =>
    ipcRenderer.invoke('export:markdown', content, suggestedName),
  exportHtml: (html, suggestedName) =>
    ipcRenderer.invoke('export:html', html, suggestedName),
  exportPdf: (html, suggestedName) => ipcRenderer.invoke('export:pdf', html, suggestedName),
  confirm: (message, detail) => ipcRenderer.invoke('dialog:confirm', message, detail),
  onFsEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, payload: FsEvent): void => callback(payload)
    ipcRenderer.on('fs:event', listener)
    return () => {
      ipcRenderer.removeListener('fs:event', listener)
    }
  },
  getSyncState: () => ipcRenderer.invoke('sync:state'),
  validateSyncRepo: (repoUrl, token) => ipcRenderer.invoke('sync:validate', repoUrl, token),
  connectSync: (input) => ipcRenderer.invoke('sync:connect', input),
  disconnectSync: () => ipcRenderer.invoke('sync:disconnect'),
  syncNow: () => ipcRenderer.invoke('sync:now'),
  rememberSyncToken: () => ipcRenderer.invoke('sync:remember'),
  setSyncAuto: (enabled, intervalSeconds) =>
    ipcRenderer.invoke('sync:set-auto', enabled, intervalSeconds),
  resolveSync: (strategy) => ipcRenderer.invoke('sync:resolve', strategy),
  restoreWorkspace: (repoUrl, token, rememberToken) =>
    ipcRenderer.invoke('sync:restore', repoUrl, token, rememberToken),
  onSyncEvent: (callback) => {
    const listener = (_event: IpcRendererEvent, payload: SyncState): void => callback(payload)
    ipcRenderer.on('sync:event', listener)
    return () => {
      ipcRenderer.removeListener('sync:event', listener)
    }
  },
  platform: process.platform
}

contextBridge.exposeInMainWorld('api', api)
