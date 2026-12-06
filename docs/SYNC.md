# GitHub backup

Code Slate can keep a private copy of a workspace in a GitHub repository. The
backup is a normal Git repository: every note, task, project, and snippet is a
file, and every sync is a commit you can browse, clone, or restore elsewhere.

There is no Code Slate account, no backend, and no shared GitHub credential.
You create the repository and a personal access token, and the app talks
directly to `github.com` from your machine.

## Requirements

- A GitHub account.
- An empty **private** repository for the workspace.
- A **fine-grained personal access token** limited to that repository.

Git does not have to be installed; Code Slate includes a JavaScript Git
implementation.

## Create the repository

1. Open <https://github.com/new>.
2. Choose a name (for example `code-slate-workspace`).
3. Select **Private**.
4. Do **not** initialize it with a README, `.gitignore`, or license. Code Slate
   will create the first commit.

## Create the token

1. Open <https://github.com/settings/personal-access-tokens/new>.
2. Give the token a name such as `Code Slate backup`.
3. Set an expiration you are comfortable with.
4. Under **Repository access**, choose **Only select repositories** and pick the
   repository you just created.
5. Under **Permissions → Repository permissions**, set:
   - **Contents: Read and write**
   - **Metadata: Read** (usually selected automatically)
6. Generate the token and copy it. GitHub only shows it once.

A classic token with the `repo` scope also works, but it grants access to all
of your repositories. The fine-grained token is recommended.

## Connect a workspace

1. Open the workspace in Code Slate.
2. Go to **Settings → Backup & sync**.
3. Paste the repository URL, for example
   `https://github.com/you/code-slate-workspace`.
4. Paste the token and choose **Back up this workspace**.

Code Slate validates the token and repository, initializes a Git repository in
the workspace, makes the first commit, and pushes it. The status changes to
**Backed up** when the push succeeds.

The token is stored only on this machine. It is encrypted with the operating
system keychain when one is available. If no keychain is available, you can tick
**Remember token on this device**: Code Slate then encrypts the token with a
local key in its app-data folder and reuses it across restarts. If you leave that
off, the token is kept in memory for the current session only. The local-key
option is less protected than a system keychain because the key lives on the
same device, but it is never synced. The token is never written into the
workspace or the Git repository.

## What is backed up

The entire workspace is committed, including notes, tasks, projects, snippets,
and any other files you keep there.

Excluded automatically:

- `.codeslate/` — local app metadata.
- Temporary files created by atomic saves (`*.tmp-*`).
- OS junk such as `.DS_Store` and `Thumbs.db`.
- Common build folders: `node_modules`, `out`, `release`, `dist`, `.cache`,
  `.vite`, and `.next`.

New repositories also get a `.gitignore` and `.gitattributes` that keep line
endings stable across Windows and Linux. Existing repositories are left alone;
the exclusions above are added to `.git/info/exclude` instead.

## When it syncs

- **After edits:** once auto-sync is on, Code Slate waits for a short idle period
  after a save and then commits and pushes.
- **Periodically:** when auto-sync is on, it checks GitHub on the configured
  interval (30 seconds to 15 minutes) to pull changes from other machines.
- **On open:** when auto-sync is on, a configured workspace checks GitHub
  shortly after opening.
- **On quit:** a best-effort final sync runs for up to four seconds.
- **Manually:** use **Sync now** in Settings, the cloud icon in the top bar, or
  the command palette.

Auto-sync can be turned off completely. Manual sync still works.

## Restore on another machine

1. Start Code Slate without opening a workspace.
2. Choose **Restore from GitHub**.
3. Paste the repository URL and token.
4. Choose an empty folder.

Code Slate clones the repository into that folder, opens it as a workspace, and
links the same backup configuration. You do not need to re-enter the token for
that workspace on this machine, but a token is required on each machine you use.

## Conflicts

A conflict happens when the workspace and GitHub both changed the same file
since the last sync. Code Slate never resolves this silently and never
force-pushes.

When a conflict is detected:

- The merge is aborted without modifying any workspace file.
- The sync status becomes **Conflict** and lists the affected paths.
- Your local changes are already committed, so nothing is lost.

Choose one of:

- **Keep local files** — creates a merge commit that takes the local version,
  keeps the GitHub history as a parent, and pushes the result.
- **Keep GitHub files** — saves the local commit to a branch named
  `codeslate-backup-<timestamp>`, then resets the workspace to the GitHub
  version. The local version remains recoverable in Git.

Per-file conflict resolution is not implemented yet.

## Security and privacy

- No Code Slate server, account, telemetry, or credential is involved.
- The token is used only for `api.github.com` and `github.com` Git requests.
- The token is held in the Electron main process; the renderer never receives it
  after the connection form is submitted.
- Preferred storage is the OS keychain via Electron `safeStorage` (macOS
  Keychain, Windows DPAPI, Linux KWallet/GNOME Keyring).
- If no keychain is available and you opt in, the token is encrypted with
  AES-256-GCM using a 32-byte local key in `userData/sync-key.bin`; the
  ciphertext lives in `userData/sync-secrets.json`. Both files are restricted to
  your user account. Anyone who can read your whole user account can read the
  key, so this is weaker than a system keychain.
- If you do not opt in, the token is kept in memory only for the session.
- The Git remote is stored as a clean URL, without the token.
- Errors shown in the UI do not include the token.
- Revoke a token at any time at
  <https://github.com/settings/tokens>; the next sync will report that
  reconnection is required.
- Disconnecting in **Settings → Backup & sync** removes the saved token and
  stops syncing. It also removes the `origin` remote if it points at that
  repository, so you can connect a different one later. The local `.git`
  folder, its history, and the GitHub repository stay intact.

## Troubleshooting

| Message | What to check |
| --- | --- |
| Token required / 401 | The token expired or was revoked. Create a new token and reconnect. |
| GitHub denied access / 403 | The token needs **Contents: Read and write** for that repository. If the repository belongs to an organization, authorize the token for SSO. |
| Repository not found / 404 | Check the URL. The token must be scoped to that repository. |
| This repository already has content | Create an empty repository, or use **Restore from GitHub** to clone the existing one into a new folder. |
| Offline | Changes stay local. Code Slate retries when the connection returns or when you sync manually. |
| No keychain warning | Tick **Remember token on this device** when connecting, or use **Remember on this device** on the sync status card, or install/enable a system keyring. Without either, the token is session-only. |
| Push rejected | Someone else pushed while you were syncing. Run **Sync now** again to reconcile. |

## Existing Git repositories

If the workspace already has a `.git` folder, Code Slate adopts it:

- If `origin` is absent, it adds the repository you provide.
- If `origin` already points at a different URL, it refuses to change it.
- If the repository has history, Code Slate fetches and merges it into the
  current branch.

Use the same branch name on both sides. Repositories with unrelated histories
or multiple candidates for a merge base are not supported by the JavaScript Git
engine and will surface an error instead of guessing.

## Limitations

- HTTPS remotes only; SSH is not supported by the bundled Git engine.
- One repository per workspace.
- Conflict resolution is whole-workspace, not per file.
- No Git LFS, submodules, or shallow history.
- No branch picker or pull-request workflow; sync uses the current branch.
- No automatic repository creation by Code Slate; you create it on GitHub.
- GitHub Enterprise and corporate proxy configuration are not exposed yet.
- Large binary attachments are not specifically optimized.
- Without a system keychain, local token encryption is only as strong as access
  to your user account; treat it as convenience, not as strong secret storage.
