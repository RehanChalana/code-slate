# Code Slate

**An offline-first, Markdown-native workspace for developers.** Notes, technical docs, snippets, projects, and tasks live in one desktop app. Every document is a plain Markdown file in a folder you choose — no database, no account, no server.

![Dashboard](docs/screenshot-dashboard.png)

Built with Electron, React, TypeScript, CodeMirror 6, and Tailwind CSS.

## Why it exists

Developer knowledge gets scattered across note apps, README files, snippet managers, and issue trackers. Code Slate keeps the useful structure — projects, tasks, tags, links, search — while leaving the content as portable Markdown that works in any editor and can be versioned with Git.

- **Markdown is the source of truth.** No hidden database. Delete the app and the workspace still opens anywhere.
- **Filesystem-first.** Open an existing folder; Code Slate indexes it in place instead of forcing an import.
- **Offline by design.** Search, editing, preview, tasks, and snippets are all local.
- **Developer-shaped.** CodeMirror editing, syntax highlighting, frontmatter, wiki links, backlinks, and a keyboard-first command palette.

## Features in this build

| Area | What works |
| --- | --- |
| Workspace | Create a starter workspace, open any folder, recent workspaces, nested explorer, create/rename/delete files and folders |
| Editing | CodeMirror 6 editor, live split preview, autosave, `Ctrl/Cmd+S`, GFM tables and task lists |
| Markdown | YAML frontmatter, fenced code highlighting, wiki links `[[Target]]`, backlinks |
| Search | Full-text search across titles, bodies, tags, and projects; `Ctrl/Cmd+K` command palette |
| Tasks | Form-based task editor with status, priority, due date, project, tags; Kanban board with drag-and-drop; source files hidden from the explorer |
| Projects | `project.md` pages, project filter on the board, task counts on the dashboard |
| Snippets | Form-based snippet editor with language, tags, description, and code; one-click copy; source files hidden from the explorer |
| Dashboard | Recent documents, open/done counts, due-soon list, projects |
| Capture | Quick capture to `Inbox/` as a note or task (`Ctrl/Cmd+Shift+N`) |
| Filesystem | Recursive watcher, external-change reload, save-conflict detection with SHA-256 |
| UI | Dark/light themes, toasts, dialogs, keyboard shortcut reference |

### Deliberately out of scope for the 2-day build

Git panel, sync/collaboration, plugins, AI features, encryption, attachment uploads, multi-file snippets, Mermaid/KaTeX rendering, mobile clients, and a visual frontmatter editor. See [docs/PLAN.md](docs/PLAN.md) for the tradeoffs and roadmap.

## Screenshots

| Tasks board | Command palette |
| --- | --- |
| ![Tasks](docs/screenshot-tasks.png) | ![Palette](docs/screenshot-palette.png) |

## Workspace format

A workspace is just a directory of Markdown files. Type is inferred from frontmatter and folder conventions, so existing notes need no migration.

Notes and project pages open directly in the Markdown editor. **Task and snippet files are intentionally hidden from the explorer**: Code Slate presents dedicated form-based editors and writes the Markdown for you, while the files stay readable and portable on disk.

```text
my-workspace/
├── Inbox/
├── Notes/
│   ├── architecture.md
│   └── instruction-set.md
├── Projects/
│   └── Octoman/
│       ├── project.md
│       └── Tasks/
│           └── task-001-schip.md
└── Snippets/
    └── fetch-retry.md
```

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

## Getting started

Requirements: **Node.js 20+** and npm. Linux or Windows.

```bash
npm install

# npm may block Electron's postinstall script (npm 11 allow-scripts).
# If node_modules/electron/dist/electron is missing, run:
node node_modules/electron/install.js

npm run dev
```

`npm run dev` starts Electron with hot reload. To run the built app:

```bash
npm start
```

On first launch, choose **Create workspace** to initialize a new folder with starter directories and a welcome note, **Open workspace** to pick an existing folder of Markdown files, or **Try the demo** for a populated sample workspace in your Documents folder.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development app with hot reload |
| `npm run build` | Build main, preload, and renderer into `out/` |
| `npm start` | Build, then run the production bundle |
| `npm run typecheck` | TypeScript checks for Node and web projects |
| `npm test` | Unit tests for the workspace engine (Vitest) |
| `npm run test:e2e` | Build and run the Playwright Electron smoke test (needs a display) |
| `npm run package:linux` | Build a Linux AppImage into `release/` |
| `npm run package:win` | Build a Windows NSIS installer (needs Windows or Wine) |
| `npm run package:win:dir` | Cross-build an unpacked Windows app into `release/win-unpacked` |

## Testing

- `tests/unit/workspace.test.ts` covers indexing and type inference, search, backlinks, task status updates, structured task/snippet updates with frontmatter preservation, starter workspace creation, save conflicts, normal saves, create/delete, and path containment.
- `tests/e2e/smoke.mjs` launches the real Electron app against a temporary workspace and verifies: explorer hiding of task/snippet source files, opening a recent workspace, dashboard stats, note editing, `Ctrl+S`, wiki-link navigation, frontmatter rendered as a metadata card, conflict detection, "Keep mine", Kanban drag-and-drop writing to disk, structured task and snippet editing, command palette search, and a clean renderer console.

```bash
npm test          # 15 unit tests
npm run test:e2e  # 30 end-to-end checks
```

The smoke test writes temporary workspaces under `/tmp/opencode` and deletes them afterwards. It also refreshes the screenshots in `docs/`.

## Build artifacts

These are produced locally in `release/` (ignored by Git):

| Platform | Artifact | Notes |
| --- | --- | --- |
| Linux | `Code Slate-0.1.0-x86_64.AppImage` | Executable; run directly, or use `APPIMAGE_EXTRACT_AND_RUN=1` if FUSE is unavailable |
| Windows (portable) | `Code Slate-0.1.0-x64-win-portable.zip` | Unzip and run `Code Slate.exe`; no installer required |
| Windows (installer) | `Code Slate-0.1.0-x64.exe` | Requires `npm run package:win` on Windows or with Wine installed |

The Linux AppImage and the unpacked app are smoke-tested end to end on Linux. The Windows portable build is cross-built from Linux; it has not been runtime-tested on a Windows machine in this environment.

To recreate the portable zip after `npm run package:win:dir`:

```bash
cd release && zip -qr "Code Slate-0.1.0-x64-win-portable.zip" win-unpacked
```

```bash
chmod +x "release/Code Slate-0.1.0-x86_64.AppImage"
"./release/Code Slate-0.1.0-x86_64.AppImage"
```

## Architecture

```text
src/
├── main/            Electron main process (Node)
│   ├── index.ts     window, IPC handlers, recents config
│   ├── workspace.ts workspace engine: scan, parse, save, search, backlinks, watcher
│   └── demo.ts      deterministic demo workspace generator
├── preload/         contextBridge API (window.api)
├── renderer/        React + Zustand UI
│   └── src/
│       ├── store.ts app state and actions
│       └── components/
└── shared/          shared TypeScript types
```

- The **main process** owns all filesystem access and workspace state.
- The **preload** exposes a small typed API; the renderer never touches Node.
- The **renderer** is a single-page React app with a Zustand store; UI state is separate from disk state.
- **No database.** The workspace index is an in-memory map rebuilt on scan.

### Security

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- IPC arguments are validated in the main process; document paths are resolved and checked to stay inside the workspace root.
- A CSP limits scripts to the app bundle; external links open in the system browser.
- Writes are atomic (temp file + rename) and guarded by a content hash to detect external edits.

### Filesystem watching

`fs.watch(root, { recursive: true })` is debounced (250 ms) and suppresses events caused by the app's own writes (900 ms). A rescan refreshes the index; if the open document changed on disk:

- no unsaved edits → reload it automatically;
- unsaved edits → show a conflict banner with **Reload from disk** / **Keep mine**.

## 2-day scope

This repository is a sprint deliverable, not the full product vision. The goal was a demo-complete core that proves the "Markdown is the source of truth" idea end to end. The cut list, schedule, risks, and future roadmap are documented in [docs/PLAN.md](docs/PLAN.md); a presentation script is in [docs/DEMO.md](docs/DEMO.md).

Priorities for a next iteration: Git status/diff integration, file-level search filters, a frontmatter/tag editor, multi-file snippets, attachment handling, and a Windows CI build.

## License

MIT — see [LICENSE](LICENSE).
