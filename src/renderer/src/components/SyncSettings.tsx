import {
  CheckCircle2,
  CircleAlert,
  Cloud,
  CloudCheck,
  CloudOff,
  CloudUpload,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  HardDriveDownload,
  KeyRound,
  Loader2,
  RefreshCw,
  Unplug
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { SyncState } from '@shared/types'
import { timeAgo } from '@/lib/format'
import { useStore } from '@/store'
import { RestoreDialog } from './RestoreDialog'
import { Badge, Button } from './ui'

const fieldClass =
  'w-full rounded-md border border-line bg-bg px-2.5 py-2 text-sm text-fg outline-none placeholder:text-muted/60 focus:border-accent'
const labelClass =
  'mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted'

function lastSyncLabel(state: SyncState): string {
  if (!state.lastSyncAt) return 'Not synced yet'
  const ms = Date.parse(state.lastSyncAt)
  return Number.isNaN(ms) ? state.lastSyncAt : `Last sync ${timeAgo(ms)}`
}

function statusView(state: SyncState): {
  icon: ReactNode
  label: string
  tone: string
  detail: string
} {
  if (state.status === 'syncing') {
    return {
      icon: <Loader2 size={16} className="animate-spin text-accent" />,
      label: 'Syncing',
      tone: 'text-accent',
      detail: state.phase ?? 'Talking to GitHub'
    }
  }
  if (state.status === 'conflict') {
    return {
      icon: <CircleAlert size={16} className="text-warn" />,
      label: 'Conflict',
      tone: 'text-warn',
      detail: 'Local and GitHub versions need reconciling'
    }
  }
  if (state.status === 'auth-required') {
    return {
      icon: <KeyRound size={16} className="text-warn" />,
      label: 'Token required',
      tone: 'text-warn',
      detail: 'Reconnect to resume backups'
    }
  }
  if (state.status === 'offline') {
    return {
      icon: <CloudOff size={16} className="text-muted" />,
      label: 'Offline',
      tone: 'text-muted',
      detail: 'Will retry when the connection returns'
    }
  }
  if (state.status === 'error') {
    return {
      icon: <CircleAlert size={16} className="text-danger" />,
      label: 'Needs attention',
      tone: 'text-danger',
      detail: state.error?.message ?? 'The last backup did not finish'
    }
  }
  return {
    icon: <CloudCheck size={16} className="text-accent2" />,
    label: state.lastSyncAt ? 'Backed up' : 'Ready',
    tone: 'text-accent2',
    detail: lastSyncLabel(state)
  }
}

function relationLabel(state: SyncState): string | null {
  if (state.relation === 'ahead') return 'Local changes pending'
  if (state.relation === 'behind') return 'GitHub has newer changes'
  if (state.relation === 'diverged') return 'History has diverged'
  return null
}

export function SyncSettings(): ReactNode {
  const sync = useStore((state) => state.sync)
  const connectSync = useStore((state) => state.connectSync)
  const validateSyncRepo = useStore((state) => state.validateSyncRepo)
  const disconnectSync = useStore((state) => state.disconnectSync)
  const syncNow = useStore((state) => state.syncNow)
  const setSyncAuto = useStore((state) => state.setSyncAuto)
  const resolveSync = useStore((state) => state.resolveSync)
  const rememberSyncToken = useStore((state) => state.rememberSyncToken)

  const [repoUrl, setRepoUrl] = useState('')
  const [token, setToken] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [remember, setRemember] = useState(false)

  useEffect(() => {
    if (sync?.status === 'auth-required') setRemember(Boolean(sync.rememberToken))
  }, [sync?.status, sync?.rememberToken])

  const configured = Boolean(sync?.configured)
  const needsToken = sync?.status === 'auth-required'
  const keychainAvailable = sync?.keychainAvailable !== false
  const showSetup = !configured || needsToken
  const view = sync?.configured ? statusView(sync) : null
  const relation = sync?.configured ? relationLabel(sync) : null
  const reconnectUrl = sync?.repoUrl ?? repoUrl

  const submit = async (): Promise<void> => {
    if (busy) return
    const url = (needsToken ? reconnectUrl : repoUrl).trim()
    const value = token.trim()
    if (!url || !value) {
      setError('Enter both the repository URL and a GitHub token.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await validateSyncRepo(url, value)
      const ok = await connectSync({
        repoUrl: url,
        token: value,
        rememberToken: keychainAvailable ? undefined : remember
      })
      if (ok) {
        setToken('')
        setRepoUrl('')
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not validate the GitHub token.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mt-4 rounded-lg border border-line bg-panel">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <Cloud size={13} className="text-muted" />
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Backup &amp; sync</h2>
        {sync?.configured ? (
          <Badge className="ml-auto normal-case tracking-normal">
            {sync.autoSync ? `Auto every ${sync.intervalSeconds}s` : 'Manual'}
          </Badge>
        ) : null}
      </header>

      <div className="space-y-4 px-4 py-4">
        {view ? (
          <div className="flex items-start gap-3 rounded-md border border-line bg-panel2/60 px-3 py-2.5">
            <span className="mt-0.5">{view.icon}</span>
            <div className="min-w-0 flex-1">
              <div className={`text-sm font-medium ${view.tone}`}>{view.label}</div>
              <div className="mt-0.5 break-words text-[11px] text-muted">{view.detail}</div>
              {sync?.error && sync.status !== 'syncing' && sync.status !== 'error' ? (
                <div className="mt-1 break-words text-[11px] text-danger/90">{sync.error.message}</div>
              ) : null}
            </div>
          </div>
        ) : null}

        {sync?.configured ? (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
              <button
                onClick={() => sync.repoUrl && void window.api.openExternal(sync.repoUrl)}
                className="inline-flex items-center gap-1 text-fg/80 hover:text-accent"
              >
                <ExternalLink size={11} />
                {sync.repoName}
              </button>
              <span className="inline-flex items-center gap-1">
                <GitBranch size={11} /> {sync.branch}
              </span>
              <span>{lastSyncLabel(sync)}</span>
              {relation ? <span className="text-warn">{relation}</span> : null}
              {sync.lastCommit ? (
                <span className="font-mono text-[10px]">{sync.lastCommit.slice(0, 7)}</span>
              ) : null}
              {sync.tokenStored ? (
                <span className={sync.tokenStorage === 'session' ? 'text-warn' : ''}>
                  Token:{' '}
                  {sync.tokenStorage === 'keychain'
                    ? 'system keychain'
                    : sync.tokenStorage === 'local'
                      ? 'local encrypted'
                      : 'session only'}
                </span>
              ) : null}
            </div>

            {sync.tokenStorage === 'local' ? (
              <div className="rounded-md border border-line bg-panel2/40 px-3 py-2 text-[10px] leading-relaxed text-muted">
                The token is stored with a local key in Code Slate’s app-data folder. It is never
                synced, but a system keychain would provide stronger protection.
              </div>
            ) : null}

            {sync.tokenStorage === 'session' ? (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-[10px] leading-relaxed text-warn">
                <span className="min-w-0 flex-1">
                  The token is kept for this session only. Reconnect after restarting, or remember it
                  on this device now.
                </span>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => void rememberSyncToken()}
                  disabled={sync.status === 'syncing'}
                >
                  Remember on this device
                </Button>
              </div>
            ) : null}

            {sync.status === 'conflict' ? (
              <div className="rounded-md border border-warn/40 bg-warn/10 px-3 py-3">
                <div className="text-sm font-medium text-warn">Backup conflict</div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Nothing was overwritten. Choose which version of the workspace should win.
                </p>
                {sync.conflicts && sync.conflicts.length > 0 ? (
                  <ul className="mt-2 max-h-28 overflow-y-auto font-mono text-[10px] text-fg/70">
                    {sync.conflicts.slice(0, 12).map((path) => (
                      <li key={path} className="truncate">
                        {path}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="primary" size="sm" onClick={() => void resolveSync('local')}>
                    Keep local files
                  </Button>
                  <Button variant="subtle" size="sm" onClick={() => void resolveSync('remote')}>
                    Keep GitHub files
                  </Button>
                </div>
                <p className="mt-2 text-[10px] text-muted">
                  Keeping local creates a merge commit. Keeping GitHub first saves the local version to a
                  backup branch.
                </p>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => void syncNow()}
                disabled={
                  sync.status === 'syncing' ||
                  sync.status === 'conflict' ||
                  sync.status === 'auth-required'
                }
              >
                {sync.status === 'syncing' ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <RefreshCw size={13} />
                )}
                Sync now
              </Button>
              <Button
                variant="subtle"
                size="sm"
                onClick={() => sync.repoUrl && void window.api.openExternal(sync.repoUrl)}
              >
                <ExternalLink size={13} /> Open on GitHub
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void disconnectSync()}>
                <Unplug size={13} /> Disconnect
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-4 border-t border-line/70 pt-3">
              <label className="flex items-center gap-2 text-[12px] text-fg/80">
                <input
                  type="checkbox"
                  checked={sync.autoSync}
                  onChange={(event) => void setSyncAuto(event.target.checked, sync.intervalSeconds)}
                  className="h-3.5 w-3.5 accent-[var(--cs-accent)]"
                />
                Back up automatically
              </label>
              <label className="flex items-center gap-2 text-[11px] text-muted">
                Check GitHub every
                <select
                  value={sync.intervalSeconds}
                  onChange={(event) => void setSyncAuto(sync.autoSync, Number(event.target.value))}
                  className="rounded border border-line bg-bg px-1.5 py-1 text-[11px] text-fg outline-none focus:border-accent"
                >
                  <option value={30}>30 seconds</option>
                  <option value={60}>1 minute</option>
                  <option value={300}>5 minutes</option>
                  <option value={900}>15 minutes</option>
                </select>
              </label>
            </div>
          </>
        ) : null}

        {showSetup ? (
          <div className={sync?.configured ? 'space-y-3 border-t border-line/70 pt-4' : 'space-y-3'}>
            <div className="flex items-start gap-2 rounded-md border border-line bg-panel2/50 px-3 py-2.5 text-[11px] leading-relaxed text-muted">
              <KeyRound size={14} className="mt-0.5 shrink-0 text-accent" />
              <p>
                Code Slate has no GitHub account and never sees your password. Create a fine-grained
                token with <span className="text-fg/85">Contents: read and write</span> for one
                repository. The token is sent only to github.com.{' '}
                {keychainAvailable
                  ? 'It is encrypted with the operating system keychain.'
                  : 'No system keychain is available. Choose “Remember token on this device” below to store an encrypted copy in Code Slate’s app-data folder; otherwise it is kept for this session only.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-3 text-[11px]">
              <button
                onClick={() =>
                  void window.api.openExternal(
                    'https://github.com/new?name=code-slate-workspace&visibility=private'
                  )
                }
                className="inline-flex items-center gap-1 text-accent hover:underline"
              >
                <ExternalLink size={11} /> Create a private repository
              </button>
              <button
                onClick={() =>
                  void window.api.openExternal(
                    'https://github.com/settings/personal-access-tokens/new'
                  )
                }
                className="inline-flex items-center gap-1 text-accent hover:underline"
              >
                <ExternalLink size={11} /> Create a fine-grained token
              </button>
            </div>

            {!needsToken ? (
              <div>
                <label className={labelClass} htmlFor="sync-repo">
                  Repository URL
                </label>
                <input
                  id="sync-repo"
                  value={repoUrl}
                  onChange={(event) => setRepoUrl(event.target.value)}
                  placeholder="https://github.com/you/code-slate-workspace"
                  className={fieldClass}
                  spellCheck={false}
                  autoComplete="off"
                />
              </div>
            ) : (
              <div className="break-all font-mono text-[11px] text-muted">{reconnectUrl}</div>
            )}

            <div>
              <label className={labelClass} htmlFor="sync-token">
                Personal access token
              </label>
              <div className="relative">
                <input
                  id="sync-token"
                  type={showToken ? 'text' : 'password'}
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void submit()
                  }}
                  placeholder="github_pat_… or ghp_…"
                  className={`${fieldClass} pr-9 font-mono`}
                  spellCheck={false}
                  autoComplete="off"
                />
                <button
                  onClick={() => setShowToken((value) => !value)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-fg"
                  title={showToken ? 'Hide token' : 'Show token'}
                  aria-label={showToken ? 'Hide token' : 'Show token'}
                >
                  {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            {!keychainAvailable ? (
              <label className="flex cursor-pointer items-start gap-2 rounded-md border border-line bg-panel2/40 px-3 py-2.5 text-[11px] text-fg/80">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--cs-accent)]"
                />
                <span>
                  <span className="font-medium text-fg">Remember token on this device</span>
                  <span className="mt-0.5 block text-[10px] leading-relaxed text-muted">
                    Encrypted with a local key in Code Slate’s app-data folder. It is never synced,
                    but it is less protected than a system keychain. Leave this off to keep the token
                    for this session only.
                  </span>
                </span>
              </label>
            ) : null}

            {error ? (
              <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-[11px] text-danger">
                {error}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" size="sm" onClick={() => void submit()} disabled={busy}>
                {busy ? <Loader2 size={13} className="animate-spin" /> : <CloudUpload size={13} />}
                {needsToken ? 'Reconnect backup' : 'Back up this workspace'}
              </Button>
              {needsToken ? (
                <Button variant="ghost" size="sm" onClick={() => void disconnectSync()}>
                  <Unplug size={13} /> Disconnect
                </Button>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setRestoreOpen(true)}>
                  <HardDriveDownload size={13} /> Restore from GitHub
                </Button>
              )}
            </div>

            <p className="text-[10px] leading-relaxed text-muted">
              The workspace is committed as a normal Git repository. You can browse the history,
              clone it elsewhere, or revoke the token at any time. Code Slate never force-pushes or
              silently overwrites conflicting notes.
            </p>
          </div>
        ) : null}

        {sync?.configured && sync.status === 'idle' ? (
          <div className="flex items-center gap-1.5 text-[10px] text-muted/80">
            <CheckCircle2 size={11} className="text-accent2" />
            Every note, task, project, and snippet is included in the backup.
          </div>
        ) : null}
      </div>

      <RestoreDialog open={restoreOpen} onClose={() => setRestoreOpen(false)} />
    </section>
  )
}
