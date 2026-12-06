# Code Slate — delivery plan (2-day build)

Status: **delivered** · Scope: solo build with OpenCode · Targets: Linux and Windows

This document reflects what was actually built in the two-day sprint. The original ten-week product plan was cut to one coherent vertical slice so the project could be demonstrated end to end.

> **Post-sprint additions:** GitHub backup is implemented with a user-supplied personal access token and a private repository, documented in [SYNC.md](SYNC.md). Display scaling, resizable/full-screen reading, inline title/file renaming, drag-and-drop images/files/URLs, clipboard image paste, trash/restore, tabs and back/forward history, tag filters, templates, daily notes, and Markdown/HTML/PDF export were also added. The cut list below reflects the original sprint scope.

## 1. Goal

Ship a desktop app that proves one idea: **a developer workspace can be a folder of Markdown files, with structure added by the app rather than stored in a database.**

Success meant a reviewer could, in under ten minutes:

1. Open a folder of Markdown and understand the workspace at a glance.
2. Edit a note with live preview and see the file change on disk.
3. Search the workspace and follow links between notes.
4. Move a task on a Kanban board and see its frontmatter update.
5. Change a file outside the app and watch the app react.
6. Install the app from a package on Linux.

## 2. Constraints

| Constraint | Consequence |
| --- | --- |
| 2 days, one developer + OpenCode | One vertical slice; no speculative infrastructure |
| Linux and Windows | Electron; avoid platform-specific APIs |
| Kanban required | Tasks are first-class Markdown files, board is a view |
| Offline-first, no DB | In-memory index rebuilt from the filesystem |
| Repository under `~/code` | `~/code/code-slate` |
| College deliverable | Tests, README, demo script, and a packaged artifact |

## 3. Scope

### Shipped

| Area | Implementation |
| --- | --- |
| Workspace | Starter workspace creation, folder picker, recent workspaces, recursive scan, nested tree, create/rename/delete |
| Editor | CodeMirror 6, Markdown language support, line numbers, history, line wrapping |
| Preview | `react-markdown` + `remark-gfm` + `rehype-highlight`; split/edit/preview modes |
| Saving | Explicit save + 1.2 s debounced autosave; atomic temp-file + rename writes |
| Conflicts | SHA-256 base-hash comparison; reload or overwrite banner; watcher-driven reload |
| Metadata | YAML frontmatter via `gray-matter`; title/tags/type/status/priority/due/project |
| Linking | `[[Target]]` and `[[Target|alias]]`; backlinks computed across the workspace |
| Search | Weighted title/body/tag/project search; command palette with actions and recents |
| Tasks | Task files with a form-based editor, four statuses, priorities, due dates, project filter, native HTML5 drag-and-drop; source files hidden from the explorer |
| Projects | `project.md` convention, project cards, task counts, project inference from paths |
| Snippets | Form-based editor for language, tags, description, and code; syntax highlight; copy to clipboard; source files hidden from the explorer |
| Dashboard | Counts, recent files, due-soon tasks, projects |
| Capture | Quick capture into `Inbox/` as note or task |
| Filesystem | Recursive `fs.watch`, 250 ms debounce, 900 ms self-write suppression, rescan |
| UI | Dark/light themes, toasts, modal dialogs, keyboard shortcuts, empty states |
| Packaging | Linux AppImage; Windows portable cross-build; NSIS target configured |

### Cut (and why)

| Feature | Reason |
| --- | --- |
| Git panel / diff / commit | Valuable, but needs its own conflict and staging model; not on the demo path |
| Sync and collaboration | Contradicts the offline-first demo; large surface area |
| Plugin system | Architecture and security work that would not be visible in a demo |
| AI features | External dependency and API keys; orthogonal to the core idea |
| Encryption | Key management and recovery are a project on their own |
| Attachment uploads | Clipboard/drag-drop file handling and asset paths; deferred |
| Multi-file snippets | The single-file snippet proves the concept in the time available |
| Mermaid and KaTeX | Extra renderers and bundle weight; code highlighting was the priority |
| Visual frontmatter editor | Direct YAML editing is acceptable for developers in an MVP |
| Mobile client | Out of scope for Electron |

## 4. Architecture

```text
┌──────────────────────────── Electron ────────────────────────────┐
│ main process (Node)                                              │
│  index.ts      window, menus, IPC validation, recents config     │
│  workspace.ts  scan, parse, read/save, search, backlinks, watch  │
│  demo.ts       deterministic demo workspace                      │
│                                                                  │
│ preload (contextBridge)  window.api = typed, minimal surface      │
│                                                                  │
│ renderer (React + Zustand + CodeMirror + Tailwind)               │
│  store.ts      disk state mirror + UI actions                    │
│  components/   Dashboard, NoteView, TasksView, Snippets, etc.    │
└──────────────────────────────────────────────────────────────────┘
             │                                   ▲
             ▼                                   │
      workspace folder ────────────── fs.watch ──┘
```

### Key decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| App shell | `electron-vite` + React + TypeScript | Fast scaffold, HMR, separate main/preload/renderer builds |
| Storage | Markdown + YAML frontmatter, no DB | Portability and Git-friendliness are the product thesis |
| Index | In-memory map rebuilt on scan | Simple, correct, fast enough for personal workspaces |
| Editor | CodeMirror 6 | Small, extensible, good Markdown support, no Monaco weight |
| Preview | `react-markdown` + GFM + highlight.js | Reliable rendering and familiar code themes |
| Kanban DnD | Native HTML5 drag events | No extra dependency; sufficient for four columns |
| Watching | `fs.watch({ recursive: true })` | Avoids bundling chokidar into the main process |
| Writes | Temp file + `rename` | Avoids partially written notes |
| Conflicts | Content hash vs. base hash | Detects external edits without locking files |
| Security | `contextIsolation`, `sandbox`, no `nodeIntegration`, path containment | Renderer cannot touch arbitrary files |
| Validation | Manual guards at IPC boundaries | Kept dependencies and schema surface small |
| Packaging | Bundle all deps; ship `out/` + `package.json` | All runtime libraries are bundled by Vite |

### Data model

`DocMeta` is derived, never stored separately:

```ts
{
  path, title, type, tags,
  status?, priority?, due?, project?, language?,
  mtimeMs, hash
}
```

Type inference order: explicit `type` frontmatter → `project.md` → path contains `Tasks/` → path contains `Snippets/` → path contains `Docs/` → `note`.

Task statuses are normalized (`doing` → `in-progress`, `completed` → `done`, etc.). When the board changes a status, the body and unknown frontmatter keys are preserved via `matter.stringify`.

## 5. Schedule

### Day 1 — working core

| Block | Work |
| --- | --- |
| Morning | Scaffold electron-vite/React/TS/Tailwind; shared types; preload bridge; window and IPC skeleton |
| Midday | Workspace engine: scan, frontmatter parsing, type/tag/project inference, read/save with hash conflict, search, backlinks |
| Afternoon | Zustand store and app shell; file tree; CodeMirror editor; Markdown preview; save/autosave and conflict banner |
| Evening | Command palette; dashboard; tasks board with drag-and-drop; snippets; quick capture; themes |

### Day 2 — hardening and delivery

| Block | Work |
| --- | --- |
| Morning | Demo workspace generator; file watcher and external-change handling; edge cases (path escape, unknown frontmatter, missing files) |
| Midday | Unit tests; Playwright Electron smoke test; fix UI issues found by the real app |
| Afternoon | README, demo script, plan, screenshots, icon; typecheck and production build |
| Evening | Linux AppImage packaging; verify unpacked app; document Windows packaging caveats |

## 6. Testing

### Automated

- **Unit** (`npm test`, Vitest): 15 tests covering indexing/type inference, search, backlinks, task status updates, structured task/snippet updates preserving body and unknown keys, starter workspace creation, conflict detection, normal saves, create/delete, and path containment.
- **End-to-end** (`npm run test:e2e`, Playwright + Electron): 30 checks against a temporary workspace:
  - the explorer hides task and snippet source files;
  - open a recent workspace and render the dashboard;
  - open a note from the explorer;
  - render and follow wiki links;
  - `Ctrl+S` persists to disk;
  - external write raises the conflict banner;
  - "Keep mine" writes local content and replaces external content;
  - Kanban drag-and-drop updates `status` on disk;
  - the structured task editor persists title, priority, status, and body;
  - the structured snippet editor extracts and persists code and metadata;
  - command palette searches the workspace;
  - navigation back to the dashboard;
  - no renderer console errors; and the preview renders frontmatter as a metadata card rather than body text.

The smoke test also generates `docs/screenshot-dashboard.png`, `docs/screenshot-tasks.png`, and `docs/screenshot-palette.png`. It can target the packaged app with `CODE_SLATE_EXECUTABLE=...`.

### Manual checklist

- [x] Welcome → demo → dashboard
- [x] Edit, autosave, explicit save
- [x] External edit reload
- [x] Conflict banner: reload and keep-mine
- [x] Wiki link navigation and backlinks
- [x] Search and palette keyboard navigation
- [x] Kanban drag across all four columns
- [x] Quick capture note and task
- [x] Rename/delete/create via explorer
- [x] Light/dark theme
- [x] AppImage build and launch

### Results

- `npm run typecheck`: pass
- `npm test`: 15/15 pass
- `npm run test:e2e`: 30/30 pass
- `npm run build`: pass
- `npm run package:linux`: pass; `release/Code Slate-0.1.0-x86_64.AppImage` (~121 MB)
- AppImage smoke test (`CODE_SLATE_EXECUTABLE=... APPIMAGE_EXTRACT_AND_RUN=1`): 30/30 pass
- `electron-builder --win dir`: pass; portable zip (~153 MB)
- `electron-builder --win nsis`: blocked at installer generation because Wine is not installed; the unpacked Windows build itself succeeded

## 7. Risks and mitigations

| Risk | Mitigation | Outcome |
| --- | --- | --- |
| Electron postinstall blocked by npm 11 | Document `node node_modules/electron/install.js` | Needed once |
| Watcher feedback loops on save | Suppress events for 900 ms after app writes; debounce rescans | Stable in testing |
| External edits overwriting unsaved work | Hash-based conflict detection + explicit banner | Covered by unit and e2e tests |
| Scope creep | Fixed cut list; one vertical slice | Shipped |
| Cross-platform build unavailable | Linux artifact built; Windows portable cross-built; NSIS documented | NSIS installer needs Windows/Wine |
| Bundle size from CodeMirror language data | Accept for offline app; renderer ~2.6 MB | Acceptable |
| No FUSE on a reviewer's machine | Document `--appimage-extract-and-run` | Documented |

## 8. Known limitations

- Task and snippet files are deliberately not editable in the explorer; their dedicated editors are the supported path.
- Plain-text search only: no ranking beyond simple term weights, no fuzzy matching.
- No tag management UI; tags are edited in frontmatter.
- No rename-on-wiki-link update; links are matched by file name or title at read time.
- Autosave delay is fixed (1.2 s); no preference.
- Watcher behavior depends on platform support for recursive `fs.watch`.
- Nesting depth and very large workspaces have not been benchmarked.
- The app is not code-signed; Windows SmartScreen would warn.
- The Windows portable build is cross-built but not runtime-tested on Windows here.
- The NSIS installer cannot be produced on this Linux machine without Wine.

## 9. Future roadmap

1. Git status, diff preview, and commit from the workspace.
2. Frontmatter/tag editor and saved searches.
3. File-level filters and fuzzy search.
4. Link autocomplete and rename propagation.
5. Multi-file snippets and attachment handling.
6. Preferences (autosave interval, editor font, ignored folders).
7. CI builds for Linux and Windows, code signing, auto-update.
8. Optional sync while keeping local files authoritative.

## 10. Deliverables

- Source: `~/code/code-slate`
- Product overview and feature rationale: `README.md`
- Demo script and Q&A notes: `docs/DEMO.md`
- Screenshots: `docs/screenshot-*.png`
- Linux package: `release/Code Slate-0.1.0-x86_64.AppImage`
- Windows portable package: `release/Code Slate-0.1.0-x64-win-portable.zip`
- Tests: `tests/unit/workspace.test.ts`, `tests/e2e/smoke.mjs`
- App icon: `build/icon.svg` → `build/icon.png` / `build/icon.ico`
