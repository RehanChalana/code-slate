# Code Slate

### Your offline Jira + Confluence + progress tracker — for you and your agents.

**Code Slate is an offline-first, Markdown-native workspace for developers.** Plan tasks on a Kanban board, write docs and notes with wiki links, track progress on a dashboard, keep snippets, and back the whole workspace up to your own private GitHub repo.

Everything is a plain `.md` file in a folder you choose. No database. No Code Slate account. No server. Readable by any editor, diffable in Git, and ready for the agents working alongside you.

[![Website](https://img.shields.io/badge/website-GitHub%20Pages-7aa2f7)](https://rehanchalana.github.io/code-slate/)
[![GitHub stars](https://img.shields.io/github/stars/RehanChalana/code-slate?style=social)](https://github.com/RehanChalana/code-slate)
[![License: MIT](https://img.shields.io/badge/license-MIT-9ece6a)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-45-47848F)](https://www.electronjs.org/)
[![Markdown](https://img.shields.io/badge/source-Markdown-e0af68)](https://commonmark.org/)

**Links:** [Website](https://rehanchalana.github.io/code-slate/) · [GitHub backup guide](docs/SYNC.md) · [Delivery notes](docs/PLAN.md) · [Demo script](docs/DEMO.md)

⭐ **If Code Slate is useful, star the repo** — it helps other developers discover it: <https://github.com/RehanChalana/code-slate>

![Code Slate editor](docs/screenshot-editor.png)

## Why Code Slate?

Developer knowledge is usually split across three kinds of tools:

- an issue tracker for tasks and progress,
- a wiki for docs, decisions, and references,
- a notes app for everything that does not fit in either.

Code Slate puts the useful structure of all three into one local workspace, while keeping the content portable:

| Need | Jira | Confluence | Code Slate |
| --- | --- | --- | --- |
| Tasks, board, priorities, due dates | Yes | No | **Yes** |
| Docs, wiki links, backlinks | No | Yes | **Yes** |
| Progress dashboard and project rollups | Partial | No | **Yes** |
| Offline-first and local files | No | No | **Yes** |
| Plain Markdown you can edit anywhere | No | Partial | **Yes** |
| Agent/LLM-readable workspace | API only | API only | **Yes — files on disk** |
| Backup you own | Cloud | Cloud | **Your private GitHub repo** |

Code Slate is a lightweight personal/team workspace, not a replacement for Jira at enterprise scale. It is for developers who want their project memory to live in the same folder as their code.

## Screenshots

| Dashboard | Tasks |
| --- | --- |
| ![Dashboard](docs/screenshot-dashboard.png) | ![Kanban tasks](docs/screenshot-tasks.png) |

| Editor, tabs, and split preview | Full-screen reader |
| --- | --- |
| ![Editor](docs/screenshot-editor.png) | ![Reader](docs/screenshot-reader.png) |

| Templates and daily notes | Tag browser and filters |
| --- | --- |
| ![Templates](docs/screenshot-templates.png) | ![Filters](docs/screenshot-filters.png) |

| Trash and restore | GitHub backup |
| --- | --- |
| ![Trash](docs/screenshot-trash.png) | ![GitHub backup](docs/screenshot-sync.png) |

| Export | Command palette |
| --- | --- |
| ![Export](docs/screenshot-export.png) | ![Command palette](docs/screenshot-palette.png) |

## Features

| Area | What works |
| --- | --- |
| Workspace | Starter/demo workspaces, open any folder, recent workspaces, nested explorer, folder selection, create/rename/delete files and folders, create notes inside a folder |
| Tasks | Kanban board with backlog/todo/in-progress/done, priorities, due dates, project filter, drag-and-drop writing status to disk, structured task editor |
| Notes | CodeMirror 6, live split preview, draggable editor/preview split, full-screen rendered reader, inline title rename with file rename, formatting toolbar and shortcuts, autosave, `Ctrl/Cmd+S` |
| Markdown | GFM tables and task lists, YAML frontmatter, syntax highlighting, wiki links `[[Target]]`, backlinks, metadata card |
| Navigation | Tabs for open notes, back/forward history, `Alt+Left/Right` and `Ctrl/Cmd+[/]` |
| Search | Full-text search across titles, bodies, tags, and projects; `Ctrl/Cmd+K` command palette |
| Organization | Tag browser, explorer filters by type/tag/project, projects, nested folders |
| Attachments | Drag images/files or URLs into the editor; paste screenshots; files copied to `Attachments/`; workspace images render in preview and exports |
| Templates | Note and task templates stored as Markdown in `Templates/`, starter templates, one-click daily notes in `Daily/` |
| Safety | Local trash with restore, undo toast, content-hash save conflicts, watcher-driven reload |
| Export | Markdown, standalone HTML with embedded images, PDF, print-friendly reading view |
| Display | 80–150% UI scale, independent editor font size |
| Backup | Optional GitHub backup with your own token, automatic sync, conflict-safe pull/merge, restore into a new folder |
| UI | Dark/light themes, toasts, dialogs, keyboard reference, responsive sidebar |

![Task board](docs/screenshot-tasks.png)

## Built for you and your agents

Agents are good at editing files. Code Slate gives them a stable, inspectable workspace instead of another proprietary API:

```text
my-workspace/
├── Notes/
│   ├── architecture.md          # title, tags, wiki links
│   └── instruction-set.md
├── Projects/Octoman/
│   ├── project.md
│   └── Tasks/
│       ├── task-001-schip.md    # status: in-progress
│       └── task-002-keypad.md
├── Snippets/fetch-retry.md
├── Templates/
│   ├── Meeting notes.md
│   └── Daily note.md
├── Daily/2026-12-06.md
├── Attachments/architecture.svg
└── Inbox/quick-capture.md
```

- **Predictable paths:** tasks live in `Projects/<Name>/Tasks/`; snippets in `Snippets/`; daily notes in `Daily/`.
- **Structured frontmatter:** status, priority, due date, project, and tags are YAML fields.
- **No hidden state:** the in-memory index is derived from files and rebuilt on scan.
- **Git-native:** sync is a normal Git history, so you can diff what an agent changed.
- **Offline by default:** network access is only needed for optional GitHub backup.

## Workspace format

A workspace is just a directory of Markdown files. Type is inferred from frontmatter and folder conventions, so existing notes need no migration.

Notes and project pages open directly in the Markdown editor. **Task and snippet files are intentionally hidden from the explorer**: Code Slate presents dedicated form-based editors and writes the Markdown for you, while the files stay readable and portable on disk.

### Note

```markdown
---
type: note
title: Emulator architecture
tags:
  - architecture
  - design
---

# Emulator architecture

See [[instruction-set]] for the opcodes.

Back to [[welcome]].
```

- `[[Target]]` links by file name or title; `[[Target|alias]]` changes the label.
- Backlinks are computed from wiki links across the workspace.
- A `# Heading` is used as the title when frontmatter has no `title`.

### Task

```markdown
---
id: task-001
type: task
title: Implement SCHIP instructions
status: in-progress
priority: high
due: 2026-12-10
project: Octoman
tags:
  - golang
---

# Implement SCHIP instructions

Any Markdown body, checklists, references, and wiki links.
```

- Statuses: `backlog`, `todo`, `in-progress`, `done`.
- Priorities: `low`, `medium`, `high`, `urgent`.
- Dragging a card on the board rewrites `status` in the file and preserves the body and unknown frontmatter keys.
- Files under a `Tasks/` folder, or with `type: task`, appear on the board.

### Snippet

```markdown
---
type: snippet
title: Retry helper
language: typescript
tags:
  - network
---

# Retry helper

~~~ts
export const retry = 3
~~~
```

### Project

A file named `project.md` (or `type: project`) marks a folder as a project. Tasks under `Projects/<Name>/Tasks/` are associated automatically.

## GitHub backup

Keep a private copy of the entire workspace in your own GitHub repository. There is no Code Slate account, server, or shared credential: you create the repository and a personal access token, and the app talks directly to `github.com`.

1. Create an empty **private** repository on GitHub.
2. Create a **fine-grained personal access token** limited to that repository with **Contents: read and write** (Metadata read is included automatically).
3. In Code Slate, open **Settings → Backup & sync**, paste the repository URL and token, and choose **Back up this workspace**.
4. On another machine, use **Restore from GitHub** on the welcome screen or in Settings to clone the backup into a new folder.

What happens:

- Each sync commits the workspace to Git and pushes to your repository. Notes, tasks, projects, snippets, attachments, and templates are included.
- `.codeslate/`, temporary files, OS junk, and common build folders (`node_modules`, `dist`, `out`, `release`, …) are excluded.
- Auto-sync backs up after a short idle period when files change. The interval is configurable, and manual **Sync now** is always available.
- If GitHub and the workspace changed the same files, the merge is aborted without touching local files. The conflict panel lets you keep local files (as a merge commit) or keep GitHub files (after saving the local commit to a backup branch).
- The token is encrypted with the operating system keychain when available. If no keychain is available, you can opt into **Remember token on this device**, which encrypts it with a local key in the app-data folder; otherwise it is kept for the current session only. Tokens are never written into the workspace or the repository.

See [docs/SYNC.md](docs/SYNC.md) for the full guide, permission setup, and troubleshooting.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + K` | Search and command palette |
| `Ctrl/Cmd + N` | New note |
| `Ctrl/Cmd + Shift + N` | Quick capture |
| `Ctrl/Cmd + S` | Save current note |
| `Ctrl/Cmd + B` | Bold in the editor; toggle explorer outside the editor |
| `Ctrl/Cmd + I` | Italic |
| `Ctrl/Cmd + E` | Inline code |
| `Ctrl/Cmd + Shift + K` | Insert link |
| `Ctrl/Cmd + Shift + H` | Heading |
| `Ctrl/Cmd + Shift + L` | Checklist |
| `Ctrl/Cmd + +` / `-` / `0` | Zoom UI in / out / reset |
| `Alt + Left/Right` or `Ctrl/Cmd + [ / ]` | Back / forward |
| `Esc` | Close palette, dialog, or full-screen reader |

## Getting started

Requirements: **Node.js 20+** and npm. Linux or Windows. The app itself does not require Git to be installed.

```bash
npm install

# npm may block Electron's postinstall script (npm 11 allow-scripts).
# If node_modules/electron/dist/electron is missing, run:
node node_modules/electron/install.js

npm run dev
```

On first launch, choose **Create workspace** to initialize a new folder with starter directories, templates, and a welcome note, **Open workspace** to pick an existing folder of Markdown files, or **Try the demo** for a populated sample workspace in your Documents folder.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development app with hot reload |
| `npm run build` | Build main, preload, and renderer into `out/` |
| `npm start` | Build, then run the production bundle |
| `npm run typecheck` | TypeScript checks for Node and web projects |
| `npm test` | Unit tests for the workspace, Git engine, GitHub client, and token storage |
| `npm run test:e2e` | Build and run the Playwright Electron smoke test (needs a display) |
| `npm run screenshots` | Build and regenerate the README/site screenshots |
| `npm run package:linux` | Build a Linux AppImage into `release/` |
| `npm run package:win` | Build a Windows NSIS installer (needs Windows or Wine) |
| `npm run package:win:dir` | Cross-build an unpacked Windows app into `release/win-unpacked` |

## Testing

- `tests/unit/workspace.test.ts` covers indexing and type inference, search, backlinks, task status updates, structured task/snippet updates with frontmatter preservation, starter workspace creation, save conflicts, normal saves, create/delete, trash/restore/empty, title/file rename, templates, attachments, and path containment.
- `tests/unit/sync.test.ts` exercises the real Git engine against a local smart-HTTP remote: initial push, clone, fast-forward pull, clean merge, conflicting merge that leaves files untouched, keep-local and keep-GitHub resolution, `.codeslate` exclusion, and no-op commits.
- `tests/unit/github.test.ts` covers repository URL parsing, GitHub API request shape, permission detection, and friendly auth/permission/not-found errors.
- `tests/unit/tokenCrypto.test.ts` covers the AES-256-GCM round trip, per-token IVs, tamper rejection, and key-length validation used by opt-in local token storage.
- `tests/unit/secrets.test.ts` simulates restarts and verifies keychain storage, opt-in local persistence, session-only behavior, opt-out cleanup, and deletion.
- `tests/e2e/smoke.mjs` launches the real Electron app against a temporary workspace and verifies: explorer hiding, dashboard stats, task board drag-and-drop, structured task/snippet editing, note editing and conflict handling, wiki links, title/file rename, formatting toolbar, clipboard image paste, URL drop, workspace image rendering, full-screen reader, draggable split, tags/filters, templates, daily notes, tabs, back/forward, trash/restore, display scaling, editor font size, export (Markdown/HTML/PDF), GitHub backup settings, and a clean renderer console.

```bash
npm test          # 49 unit tests
npm run test:e2e  # 69 checks (one is keychain-dependent)
npm run screenshots
```

The Git engine tests use a local smart-HTTP remote backed by `git http-backend`, so a system Git installation is needed to run `npm test`. The app itself does not require Git.

## Architecture

```text
src/
├── main/            Electron main process (Node)
│   ├── index.ts     window, IPC handlers, recents, exports, asset protocol
│   ├── workspace.ts workspace engine: scan, parse, save, search, backlinks, watcher, trash, attachments, templates
│   ├── sync.ts      GitHub backup orchestrator, auto-sync, config, conflicts
│   ├── git.ts       Git engine (isomorphic-git) for commit, fetch, merge, push, clone
│   ├── github.ts    GitHub API validation and identity lookup
│   ├── secrets.ts   keychain/local/session token storage
│   ├── tokenCrypto.ts AES-256-GCM helpers for opt-in local token storage
│   └── demo.ts      deterministic demo workspace generator
├── preload/         contextBridge API (window.api)
├── renderer/        React + Zustand UI
│   ├── src/
│   │   ├── store.ts app state, tabs, history, trash, templates, display
│   │   └── components/  Dashboard, NoteView, Editor, Preview, Tasks, Settings, dialogs
│   └── src/lib/     frontmatter, export HTML, formatting helpers
└── shared/          shared TypeScript types and starter templates
```

- The **main process** owns all filesystem access and workspace state.
- The **preload** exposes a small typed API; the renderer never touches Node.
- The **renderer** is a single-page React app with a Zustand store; UI state is separate from disk state.
- **No database.** The workspace index is an in-memory map rebuilt on scan.
- **Workspace images** are served through a restricted `codeslate-asset:` protocol that only resolves paths inside the open workspace.

### Security

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- IPC arguments are validated in the main process; document paths are resolved and checked to stay inside the workspace root.
- A CSP limits scripts to the app bundle; external links open in the system browser.
- Writes are atomic (temp file + rename) and guarded by a content hash to detect external edits.
- GitHub tokens live only in the main process, are encrypted with the OS keychain when available (or with an explicit opt-in local key), are never written into the workspace or Git remote, and are sent only to `github.com`.
- Trash and local app metadata live under `.codeslate/` and are excluded from Git backup.

### Filesystem watching

`fs.watch(root, { recursive: true })` is debounced (250 ms) and suppresses events caused by the app's own writes (900 ms). A rescan refreshes the index; if the open document changed on disk:

- no unsaved edits → reload it automatically;
- unsaved edits → show a conflict banner with **Reload from disk** / **Keep mine**.

## GitHub Pages

The `docs/` folder is also a self-contained landing page:

- Site: <https://rehanchalana.github.io/code-slate/>
- Source: [`docs/index.html`](docs/index.html)
- To publish it, enable **GitHub Pages → Deploy from a branch → `main` → `/docs`** in the repository settings.
- `npm run screenshots` refreshes the images used by both the README and the site.

## Known limitations and next steps

- Wiki links are not rewritten automatically when a note is renamed yet.
- GitHub conflict resolution is whole-workspace, not per file.
- No Git LFS, submodules, or shallow history in the bundled Git engine.
- Attachments are copied into `Attachments/`; there is no attachment browser or orphan cleanup yet.
- Tabs/history are in-memory and reset when the app restarts.
- The app is not code-signed; Windows SmartScreen may warn.
- The Windows package is cross-built from Linux and has not been runtime-tested on Windows here.

Priorities for a next iteration: wiki-link propagation on rename, per-file conflict resolution, attachment browser/orphan cleanup, persisted tabs, file-level search filters, a frontmatter/tag editor, multi-file snippets, and a Windows CI build.

## 2-day sprint origin

This repository started as a two-day sprint deliverable proving the "Markdown is the source of truth" idea end to end. The feature set has since grown with GitHub backup, display scaling, full-screen reading, resizable splits, inline title/file rename, drag-and-drop images/URLs, clipboard images, trash/restore, tabs/history, tag filters, templates, daily notes, and export. The original cut list, schedule, risks, and roadmap are in [docs/PLAN.md](docs/PLAN.md); a presentation script is in [docs/DEMO.md](docs/DEMO.md).

## License

MIT — see [LICENSE](LICENSE).
