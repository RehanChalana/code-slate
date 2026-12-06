import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import type {
  SyncConnectInput,
  SyncError,
  SyncState,
  SyncStatus,
  TokenStorageMode
} from '../shared/types'
import {
  cloneRepo,
  commitAll,
  currentBranch,
  ensureRepoFiles,
  fetchRemote,
  gitErrorInfo,
  initRepo,
  isGitRepo,
  keepLocalAsMerge,
  keepRemote,
  localHead,
  mergeRemote,
  pushRemote,
  relation,
  remoteHasCommits,
  remoteHead,
  removeRemote,
  addRemote
} from './git'
import { getAuthenticatedUser, parseRepoUrl, validateRepo } from './github'
import {
  canPersistToken,
  deleteToken,
  getToken,
  getTokenMode,
  saveToken
} from './secrets'
import { workspace } from './workspace'

interface SyncConfig {
  root: string
  repoUrl: string
  owner: string
  repo: string
  branch: string
  autoSync: boolean
  intervalSeconds: number
  rememberToken: boolean
  authorName: string
  authorEmail: string
  createdAt: string
  lastSyncAt?: string
  lastCommit?: string
}

const DEFAULT_INTERVAL = 60
const LOCAL_CHANGE_DELAY = 10_000

function emptyState(): SyncState {
  return {
    configured: false,
    status: 'off',
    autoSync: false,
    intervalSeconds: DEFAULT_INTERVAL,
    tokenStored: false,
    tokenPersistent: false,
    tokenStorage: null,
    keychainAvailable: canPersistToken(),
    rememberToken: false
  }
}

function displayRepo(owner: string, repo: string): string {
  return `https://github.com/${owner}/${repo}`
}

function safeAuthorName(value: string): string {
  return value.replace(/[<>\r\n]/g, '').trim() || 'Code Slate'
}

function safeAuthorEmail(value: string): string {
  const email = value.replace(/[<>\s]/g, '')
  return email.includes('@') ? email : 'code-slate@users.noreply.github.com'
}

function authorFromConfig(config: SyncConfig): { name: string; email: string } {
  return {
    name: safeAuthorName(config.authorName || config.owner),
    email: safeAuthorEmail(config.authorEmail || `${config.owner}@users.noreply.github.com`)
  }
}

function networkError(error: unknown): boolean {
  const info = gitErrorInfo(error)
  const message = info.message.toLowerCase()
  return (
    info.name === 'HttpError' &&
    /enotfound|econnrefused|etimedout|eai_again|network|fetch failed|socket hang up/.test(
      message
    )
  ) || /enotfound|econnrefused|etimedout|eai_again|network|fetch failed|socket hang up/.test(message)
}

function classify(error: unknown): { status: SyncStatus; error: SyncError; conflicts?: string[] } {
  const info = gitErrorInfo(error)
  if (info.name === 'MergeConflictError' || info.name === 'MergeNotSupportedError') {
    return {
      status: 'conflict',
      error: {
        code: 'conflict',
        message:
          'GitHub and this workspace changed the same files. Nothing was overwritten. Choose which version to keep.'
      },
      conflicts: info.filepaths.length > 0 ? info.filepaths : undefined
    }
  }
  if (info.status === 401) {
    return {
      status: 'auth-required',
      error: {
        code: 'auth',
        message: 'GitHub rejected the token. It may have expired or been revoked. Reconnect to continue.'
      }
    }
  }
  if (info.status === 403) {
    return {
      status: 'error',
      error: {
        code: 'forbidden',
        message:
          'GitHub denied access. Check that the token can read and write this repository (and authorize SSO if it is in an organization).'
      }
    }
  }
  if (info.status === 404) {
    return {
      status: 'error',
      error: {
        code: 'not-found',
        message: 'Repository not found, or the token does not have access to it.'
      }
    }
  }
  if (networkError(error)) {
    return {
      status: 'offline',
      error: {
        code: 'offline',
        message: 'You are offline. Changes are safe locally and will sync when the connection returns.'
      }
    }
  }
  if (info.name === 'PushRejectedError') {
    return {
      status: 'error',
      error: {
        code: 'push-rejected',
        message: 'GitHub changed while syncing. Run sync again to reconcile the new changes.'
      }
    }
  }
  return {
    status: 'error',
    error: {
      code: 'sync-failed',
      message: info.message || 'The backup could not be completed.'
    }
  }
}

export class SyncManager {
  private configs: Record<string, SyncConfig> = {}
  private loaded = false
  private currentRoot = ''
  private state: SyncState = emptyState()
  private running: Promise<SyncState> | null = null
  private debounceTimer: NodeJS.Timeout | null = null
  private pollTimer: NodeJS.Timeout | null = null
  private openTimer: NodeJS.Timeout | null = null
  private onChange: ((state: SyncState) => void) | null = null

  setChangeHandler(handler: (state: SyncState) => void): void {
    this.onChange = handler
  }

  private emit(): void {
    this.onChange?.(this.state)
  }

  private configPath(): string {
    return join(app.getPath('userData'), 'sync.json')
  }

  private async loadConfigs(): Promise<void> {
    if (this.loaded) return
    this.loaded = true
    try {
      const raw = await fs.readFile(this.configPath(), 'utf8')
      const parsed = JSON.parse(raw) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        this.configs = parsed as Record<string, SyncConfig>
      }
    } catch {
      this.configs = {}
    }
  }

  private async saveConfigs(): Promise<void> {
    await fs.mkdir(app.getPath('userData'), { recursive: true })
    await fs.writeFile(this.configPath(), `${JSON.stringify(this.configs, null, 2)}\n`, 'utf8')
  }

  private stateFromConfig(
    config: SyncConfig,
    tokenStored: boolean,
    tokenStorage: TokenStorageMode | null
  ): SyncState {
    return {
      configured: true,
      root: config.root,
      status: 'idle',
      repoUrl: displayRepo(config.owner, config.repo),
      repoName: `${config.owner}/${config.repo}`,
      branch: config.branch,
      lastSyncAt: config.lastSyncAt,
      lastCommit: config.lastCommit,
      autoSync: config.autoSync,
      intervalSeconds: config.intervalSeconds,
      tokenStored,
      tokenPersistent: tokenStorage === 'keychain' || tokenStorage === 'local',
      tokenStorage,
      keychainAvailable: canPersistToken(),
      rememberToken: config.rememberToken ?? false
    }
  }

  private clearTimers(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer)
    if (this.pollTimer) clearInterval(this.pollTimer)
    if (this.openTimer) clearTimeout(this.openTimer)
    this.debounceTimer = null
    this.pollTimer = null
    this.openTimer = null
  }

  private startTimers(): void {
    this.clearTimers()
    const config = this.configs[this.currentRoot]
    if (!config || !config.autoSync) return
    const seconds = Math.max(30, config.intervalSeconds || DEFAULT_INTERVAL)
    this.pollTimer = setInterval(() => {
      if (this.state.status === 'idle' || this.state.status === 'offline') {
        void this.syncNow('interval')
      }
    }, seconds * 1000)
  }

  async attach(root: string): Promise<void> {
    this.clearTimers()
    this.currentRoot = root
    await this.loadConfigs()
    const config = this.configs[root]
    if (!config) {
      this.state = emptyState()
      this.emit()
      return
    }
    try {
      if (await isGitRepo(root)) await ensureRepoFiles(root, false)
    } catch {
      // Ignore local exclude maintenance problems.
    }
    const tokenStorage = await getTokenMode(root)
    const tokenStored = tokenStorage !== null
    if (this.currentRoot !== root) return
    this.state = this.stateFromConfig(config, tokenStored, tokenStorage)
    if (!tokenStored) {
      this.state.status = 'auth-required'
      this.state.error = {
        code: 'auth',
        message: 'The GitHub token for this workspace is not available. Reconnect to resume backups.'
      }
    } else {
      this.startTimers()
      if (config.autoSync) {
        this.openTimer = setTimeout(() => {
          this.openTimer = null
          if (this.currentRoot === root && this.state.configured) void this.syncNow('open')
        }, 1200)
      }
    }
    this.emit()
  }

  detach(): void {
    this.clearTimers()
    this.currentRoot = ''
    this.state = emptyState()
    this.emit()
  }

  getState(): SyncState {
    const keychainAvailable = canPersistToken()
    if (this.state.keychainAvailable !== keychainAvailable) {
      this.state = { ...this.state, keychainAvailable }
    }
    return this.state
  }

  shouldSyncOnQuit(): boolean {
    return (
      this.state.configured &&
      this.state.autoSync &&
      this.state.tokenStored &&
      this.state.status !== 'auth-required' &&
      this.state.status !== 'conflict'
    )
  }

  private setError(
    status: SyncStatus,
    error: SyncError,
    conflicts?: string[],
    root?: string
  ): void {
    if (root && (this.currentRoot !== root || !this.configs[root])) return
    this.state = {
      ...this.state,
      status,
      phase: undefined,
      error,
      conflicts
    }
    this.emit()
  }

  private setPhase(phase: string, root?: string): void {
    if (root && (this.currentRoot !== root || !this.configs[root])) return
    this.state = { ...this.state, status: 'syncing', phase, error: undefined, conflicts: undefined }
    this.emit()
  }

  private async refreshWorkspace(root: string): Promise<void> {
    if (this.currentRoot !== root || !this.configs[root]) return
    try {
      await workspace.refreshAfterExternalWrite()
    } catch {
      // The next scan or app restart will pick up the files.
    }
  }

  private async authorFor(root: string, token: string, owner: string): Promise<{ name: string; email: string }> {
    const user = await getAuthenticatedUser(token)
    if (user) {
      return {
        name: safeAuthorName(user.name || user.login),
        email: safeAuthorEmail(user.email || `${user.id}+${user.login}@users.noreply.github.com`)
      }
    }
    const config = this.configs[root]
    if (config?.authorName && config.authorEmail) {
      return { name: safeAuthorName(config.authorName), email: safeAuthorEmail(config.authorEmail) }
    }
    return {
      name: safeAuthorName(owner),
      email: safeAuthorEmail(`${owner}@users.noreply.github.com`)
    }
  }

  private async finishSuccess(
    root: string,
    config: SyncConfig,
    extra?: Partial<SyncState>
  ): Promise<SyncState> {
    if (this.configs[root] !== config) return this.state
    const head = await localHead(root)
    const rel = await relation(root, config.branch)
    config.lastSyncAt = new Date().toISOString()
    if (head) config.lastCommit = head
    await this.saveConfigs()
    if (this.currentRoot !== root || this.configs[root] !== config) return this.state
    const tokenStorage = await getTokenMode(root)
    this.state = {
      ...this.stateFromConfig(config, tokenStorage !== null, tokenStorage),
      relation: rel.relation,
      ...extra
    }
    this.emit()
    return this.state
  }

  async connect(input: SyncConnectInput): Promise<SyncState> {
    await this.loadConfigs()
    const root = this.currentRoot
    if (!root) throw new Error('Open a workspace before connecting GitHub')
    const token = input.token.trim()
    if (!token) throw new Error('Enter a GitHub personal access token')
    const parsed = parseRepoUrl(input.repoUrl)
    const info = await validateRepo(parsed.url, token)

    const existing = this.configs[root]
    const rememberToken = input.rememberToken ?? existing?.rememberToken ?? false
    const hadRepo = await isGitRepo(root)
    let remoteCommits = false
    try {
      remoteCommits = await remoteHasCommits(parsed.url, token)
    } catch (error) {
      throw new Error(classify(error).error.message)
    }
    if (!hadRepo && remoteCommits) {
      throw new Error(
        'That repository already has content. Use “Restore from GitHub” to clone it into a new folder instead.'
      )
    }

    if (!hadRepo) {
      await initRepo(root, info.defaultBranch)
    }
    await ensureRepoFiles(root, !hadRepo)
    await addRemote(root, parsed.url)

    const branch = await currentBranch(root)
    const author = await this.authorFor(root, token, parsed.owner)
    const localBefore = await localHead(root)
    await commitAll(root, author)

    if (remoteCommits) {
      try {
        await fetchRemote(root, token, branch)
        const remote = await remoteHead(root, branch)
        if (!localBefore && !(await localHead(root)) && remote) {
          await keepRemote(root, branch, remote)
          await this.refreshWorkspace(root)
        } else {
          await mergeRemote(root, branch, author)
        }
      } catch (error) {
        const info = gitErrorInfo(error)
        if (info.name === 'MergeConflictError' || info.name === 'MergeNotSupportedError') {
          const head = await localHead(root)
          const conflictConfig: SyncConfig = {
            root,
            repoUrl: parsed.url,
            owner: parsed.owner,
            repo: parsed.repo,
            branch,
            autoSync: input.autoSync ?? existing?.autoSync ?? true,
            intervalSeconds:
              input.intervalSeconds ?? existing?.intervalSeconds ?? DEFAULT_INTERVAL,
            rememberToken,
            authorName: author.name,
            authorEmail: author.email,
            createdAt: existing?.createdAt ?? new Date().toISOString(),
            lastCommit: head ?? undefined
          }
          this.configs[root] = conflictConfig
          await this.saveConfigs()
          const tokenStorage = await saveToken(root, token, rememberToken)
          if (this.currentRoot === root) {
            this.state = {
              ...this.stateFromConfig(conflictConfig, true, tokenStorage),
              status: 'conflict',
              error: {
                code: 'conflict',
                message:
                  'This GitHub repository has changes that conflict with the workspace. Nothing was overwritten. Choose which version to keep.'
              },
              conflicts: info.filepaths.length > 0 ? info.filepaths : undefined
            }
            this.startTimers()
            this.emit()
          }
          return this.state
        }
        throw new Error(classify(error).error.message)
      }
    }

    const head = await localHead(root)
    if (head) {
      try {
        await pushRemote(root, token, branch)
      } catch (error) {
        throw new Error(classify(error).error.message)
      }
    }

    const config: SyncConfig = {
      root,
      repoUrl: parsed.url,
      owner: parsed.owner,
      repo: parsed.repo,
      branch,
      autoSync: input.autoSync ?? existing?.autoSync ?? true,
      intervalSeconds: input.intervalSeconds ?? existing?.intervalSeconds ?? DEFAULT_INTERVAL,
      rememberToken,
      authorName: author.name,
      authorEmail: author.email,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      lastSyncAt: head ? new Date().toISOString() : undefined,
      lastCommit: head ?? undefined
    }
    this.configs[root] = config
    await this.saveConfigs()
    const tokenStorage = await saveToken(root, token, rememberToken)
    if (this.currentRoot === root) {
      this.state = this.stateFromConfig(config, true, tokenStorage)
      this.startTimers()
      this.emit()
    }
    return this.state
  }

  async disconnect(): Promise<SyncState> {
    await this.loadConfigs()
    const root = this.currentRoot
    if (!root) return this.state
    const config = this.configs[root]
    if (this.currentRoot === root) this.clearTimers()
    if (config) await removeRemote(root, config.repoUrl)
    await deleteToken(root)
    delete this.configs[root]
    await this.saveConfigs()
    if (this.currentRoot === root) {
      this.state = emptyState()
      this.emit()
    }
    return this.state
  }

  async rememberToken(): Promise<SyncState> {
    await this.loadConfigs()
    const root = this.currentRoot
    const config = this.configs[root]
    if (!root || !config) return this.state
    const token = await getToken(root)
    if (!token) {
      this.setError('auth-required', {
        code: 'auth',
        message: 'Reconnect GitHub to resume backups for this workspace.'
      })
      return this.state
    }
    const tokenStorage = await saveToken(root, token, true)
    config.rememberToken = tokenStorage !== 'session'
    await this.saveConfigs()
    if (this.currentRoot === root && this.configs[root] === config) {
      this.state = {
        ...this.state,
        tokenStored: true,
        tokenStorage,
        tokenPersistent: tokenStorage === 'keychain' || tokenStorage === 'local',
        rememberToken: true,
        keychainAvailable: canPersistToken()
      }
      this.emit()
    }
    return this.state
  }

  async setAuto(enabled: boolean, intervalSeconds: number): Promise<SyncState> {
    await this.loadConfigs()
    const root = this.currentRoot
    const config = this.configs[root]
    if (!config) return this.state
    config.autoSync = enabled
    config.intervalSeconds = Math.max(30, Math.round(intervalSeconds) || DEFAULT_INTERVAL)
    await this.saveConfigs()
    if (this.currentRoot === root) {
      this.state = {
        ...this.state,
        autoSync: config.autoSync,
        intervalSeconds: config.intervalSeconds
      }
      this.startTimers()
      this.emit()
    }
    return this.state
  }

  notifyLocalChange(): void {
    const config = this.configs[this.currentRoot]
    if (!config || !config.autoSync || !this.state.tokenStored) return
    if (
      this.state.status === 'conflict' ||
      this.state.status === 'syncing' ||
      this.state.status === 'auth-required'
    ) {
      return
    }
    if (this.debounceTimer) clearTimeout(this.debounceTimer)
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null
      void this.syncNow('change')
    }, LOCAL_CHANGE_DELAY)
  }

  private async ensureReady(): Promise<{ root: string; config: SyncConfig; token: string }> {
    const root = this.currentRoot
    if (!root) throw new Error('No workspace is open')
    const config = this.configs[root]
    if (!config) throw new Error('GitHub backup is not configured for this workspace')
    const token = await getToken(root)
    if (!token) {
      const error: SyncError = {
        code: 'auth',
        message: 'Reconnect GitHub to resume backups for this workspace.'
      }
      this.setError('auth-required', error)
      throw new Error(error.message)
    }
    return { root, config, token }
  }

  async syncNow(reason = 'manual'): Promise<SyncState> {
    void reason
    if (this.running) return this.running
    this.running = this.performSync().finally(() => {
      this.running = null
    })
    return this.running
  }

  private async performSync(): Promise<SyncState> {
    let ready: { root: string; config: SyncConfig; token: string }
    try {
      ready = await this.ensureReady()
    } catch {
      return this.state
    }
    const { root, config, token } = ready
    let pulled = false

    try {
      this.setPhase('Preparing local changes', root)
      const author = authorFromConfig(config)
      await commitAll(root, author)

      this.setPhase('Checking GitHub', root)
      const hasRemoteHistory = await remoteHasCommits(config.repoUrl, token)
      if (hasRemoteHistory) {
        await fetchRemote(root, token, config.branch)
      }
      const rel = await relation(root, config.branch)

      if (!rel.remote) {
        if (!rel.local) {
          this.state = {
            ...this.state,
            status: 'idle',
            phase: undefined,
            error: undefined,
            conflicts: undefined
          }
          this.emit()
          return this.state
        }
        this.setPhase('Pushing backup', root)
        await pushRemote(root, token, config.branch)
      } else if (rel.relation === 'behind') {
        this.setPhase('Merging GitHub changes', root)
        if (!rel.local && rel.remote) {
          await keepRemote(root, config.branch, rel.remote)
        } else {
          await mergeRemote(root, config.branch, author)
        }
        pulled = true
      } else if (rel.relation === 'diverged') {
        this.setPhase('Merging GitHub changes', root)
        await mergeRemote(root, config.branch, author)
        pulled = true
      }

      if (pulled) {
        await this.refreshWorkspace(root)
      }

      this.setPhase('Pushing backup', root)
      await pushRemote(root, token, config.branch)
      return await this.finishSuccess(root, config)
    } catch (error) {
      const classified = classify(error)
      this.setError(classified.status, classified.error, classified.conflicts, root)
      return this.state
    }
  }

  async resolve(strategy: 'local' | 'remote'): Promise<SyncState> {
    if (this.running) return this.running
    this.running = this.performResolve(strategy).finally(() => {
      this.running = null
    })
    return this.running
  }

  private async performResolve(strategy: 'local' | 'remote'): Promise<SyncState> {
    let ready: { root: string; config: SyncConfig; token: string }
    try {
      ready = await this.ensureReady()
    } catch {
      return this.state
    }
    const { root, config, token } = ready
    try {
      this.setPhase('Resolving conflict', root)
      await fetchRemote(root, token, config.branch)
      const remote = await remoteHead(root, config.branch)
      if (!remote) throw new Error('There is no GitHub version to reconcile')
      const author = authorFromConfig(config)
      // Capture any edits made while the conflict banner was showing so the
      // resolution never discards work that is still only in the working tree.
      await commitAll(root, author)
      if (strategy === 'remote') {
        await keepRemote(root, config.branch, remote)
        await this.refreshWorkspace(root)
        return await this.finishSuccess(root, config)
      }
      await keepLocalAsMerge(root, config.branch, remote, author)
      this.setPhase('Pushing backup', root)
      await pushRemote(root, token, config.branch)
      return await this.finishSuccess(root, config)
    } catch (error) {
      const classified = classify(error)
      this.setError(classified.status, classified.error, classified.conflicts, root)
      return this.state
    }
  }

  async restore(
    target: string,
    repoUrl: string,
    token: string,
    rememberToken = false
  ): Promise<SyncConfig> {
    await this.loadConfigs()
    const parsed = parseRepoUrl(repoUrl)
    await validateRepo(parsed.url, token)
    try {
      if (!(await remoteHasCommits(parsed.url, token))) {
        throw new Error('That repository has no content to restore yet')
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('no content')) throw error
      throw new Error(classify(error).error.message)
    }

    let entries: string[] = []
    try {
      entries = await fs.readdir(target)
    } catch {
      entries = []
    }
    if (entries.length > 0) {
      throw new Error('Choose a new or empty folder to restore into')
    }
    await fs.mkdir(target, { recursive: true })
    try {
      await cloneRepo(target, parsed.url, token)
    } catch (error) {
      throw new Error(classify(error).error.message)
    }
    await ensureRepoFiles(target, false)

    const branch = await currentBranch(target)
    const author = await this.authorFor(target, token, parsed.owner)
    const head = await localHead(target)
    const config: SyncConfig = {
      root: target,
      repoUrl: parsed.url,
      owner: parsed.owner,
      repo: parsed.repo,
      branch,
      autoSync: true,
      intervalSeconds: DEFAULT_INTERVAL,
      rememberToken,
      authorName: author.name,
      authorEmail: author.email,
      createdAt: new Date().toISOString(),
      lastSyncAt: new Date().toISOString(),
      lastCommit: head ?? undefined
    }
    this.configs[target] = config
    await this.saveConfigs()
    await saveToken(target, token, rememberToken)
    return config
  }

  shutdown(): void {
    this.clearTimers()
  }
}

export const sync = new SyncManager()
