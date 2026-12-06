import { ExternalLink, Eye, EyeOff, HardDriveDownload, KeyRound, Loader2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '@/store'
import { Button, Modal } from './ui'

const fieldClass =
  'w-full rounded-md border border-line bg-bg px-2.5 py-2 text-sm text-fg outline-none placeholder:text-muted/60 focus:border-accent'
const labelClass =
  'mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted'

export function RestoreDialog({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): ReactNode {
  const restoreFromGitHub = useStore((state) => state.restoreFromGitHub)
  const validateSyncRepo = useStore((state) => state.validateSyncRepo)
  const [repoUrl, setRepoUrl] = useState('')
  const [token, setToken] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [remember, setRemember] = useState(false)
  const [keychainAvailable, setKeychainAvailable] = useState<boolean | null>(null)

  useEffect(() => {
    if (!open) return
    setRepoUrl('')
    setToken('')
    setShowToken(false)
    setBusy(false)
    setError(null)
    setRemember(false)
    void window.api
      .getSyncState()
      .then((state) => setKeychainAvailable(state.keychainAvailable))
      .catch(() => setKeychainAvailable(null))
  }, [open])

  const submit = async (): Promise<void> => {
    if (busy) return
    if (!repoUrl.trim() || !token.trim()) {
      setError('Enter both the repository URL and a GitHub token.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await validateSyncRepo(repoUrl.trim(), token.trim())
      const restored = await restoreFromGitHub(
        repoUrl.trim(),
        token.trim(),
        keychainAvailable === false ? remember : undefined
      )
      if (restored) onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not restore this repository.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} className="max-w-lg">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <HardDriveDownload size={16} className="text-accent" />
        <h2 className="flex-1 text-sm font-semibold">Restore from GitHub</h2>
      </div>

      <div className="space-y-3 px-4 py-4">
        <div className="flex items-start gap-2 rounded-md border border-line bg-panel2/50 px-3 py-2.5 text-[11px] leading-relaxed text-muted">
          <KeyRound size={14} className="mt-0.5 shrink-0 text-accent" />
          <p>
            Clone a Code Slate backup into a new folder on this machine. You will choose the folder
            after the repository is validated.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 text-[11px]">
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

        <div>
          <label className={labelClass} htmlFor="restore-repo">
            Repository URL
          </label>
          <input
            id="restore-repo"
            value={repoUrl}
            onChange={(event) => setRepoUrl(event.target.value)}
            placeholder="https://github.com/you/code-slate-workspace"
            className={fieldClass}
            spellCheck={false}
            autoComplete="off"
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="restore-token">
            Personal access token
          </label>
          <div className="relative">
            <input
              id="restore-token"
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

        {keychainAvailable === false ? (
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
                Encrypted with a local key in Code Slate’s app-data folder. It is never synced, but
                it is less protected than a system keychain.
              </span>
            </span>
          </label>
        ) : null}

        {error ? (
          <div className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-[11px] text-danger">
            {error}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-line/70 pt-3">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={() => void submit()} disabled={busy}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : <HardDriveDownload size={13} />}
            Choose folder and restore
          </Button>
        </div>
      </div>
    </Modal>
  )
}
