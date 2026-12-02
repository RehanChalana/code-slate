# Code Slate — demo script

A 6–7 minute walkthrough for a college project review. The goal is to show one idea clearly: **the workspace is just Markdown files, and the app adds developer structure on top.**

## Before you start

```bash
cd ~/code/code-slate
npm install
npm run dev          # or: npm start
```

- [ ] Use a 1360×860 or larger window; the board and split editor are designed for it.
- [ ] Reset the demo workspace so the first run is predictable:
      `rm -rf "$HOME/Documents/Code Slate Demo"`
- [ ] Click **Try the demo** on the welcome screen. It creates `~/Documents/Code Slate Demo`. (Also point out **Create workspace**, which initializes a new folder with starter directories.)
- [ ] Keep a terminal open in the demo folder for the filesystem moment:
      `cd "$HOME/Documents/Code Slate Demo"`
- [ ] Optional: open `Notes/welcome.md` in a plain text editor to prove the files are ordinary Markdown.

## 0:00 — Frame the problem (30 s)

> "Developer notes end up split between note apps, README files, snippets, and task trackers. Most tools put your writing in a database or a cloud account. Code Slate is an offline-first workspace where the Markdown files are the source of truth. The app is a lens over a folder — delete it and nothing is lost."

Mention the constraints up front: solo build, two days, Electron + React + TypeScript, Linux and Windows.

## 0:30 — Workspace and dashboard (45 s)

1. Point at the sidebar: the whole workspace tree, not a flat list.
2. Dashboard shows notes, open tasks, completed tasks, snippets, recent documents, due dates, and projects.
3. Say: "Everything on this screen is derived by scanning `.md` files. There is no database."

## 1:15 — Editing and preview (60 s)

1. Open `Notes/welcome.md`.
2. Point out the split view: CodeMirror editor on the left, live Markdown preview on the right.
3. Type a sentence. It saves automatically; `Ctrl/Cmd+S` also saves. The status chip goes from **Save** to **Saved**.
4. Show the code block highlighting in `Notes/instruction-set.md` or `Snippets/fetch-retry.md`.

Talk track: "Frontmatter is YAML, everything else is ordinary Markdown. Unknown frontmatter keys are preserved when the app edits a file."

## 2:15 — Links, backlinks, search (60 s)

1. In `welcome.md`, click the wiki link `[[architecture]]`.
2. Scroll to the bottom of a note to show **Linked from** backlinks.
3. Press `Ctrl/Cmd+K` and search for `schip` or `retry`.
4. Show that the palette mixes full-text results with commands (new note, switch view, theme, rescan).

## 3:15 — Tasks and Kanban (75 s)

1. Click **Tasks** in the top bar.
2. Show the four columns, project filter, priority dots, due dates, and tags.
3. Drag **Persist keypad state between frames** from **To do** to **In progress**.
4. Switch to the terminal and run:

   ```bash
   sed -n '1,12p' Projects/Octoman/Tasks/task-002-keypad.md
   ```

   Point at `status: in-progress`. "The board is a view. The file is the data."

5. Click a card to open Code Slate's structured task editor. Change the priority or title and save; point out that the Markdown file is still updated on disk, but the raw task file is intentionally hidden from the explorer.

## 4:30 — Snippets and quick capture (45 s)

1. Open **Snippets** and copy the retry helper; the copy icon confirms. Click the card to open the snippet editor and show the form around the stored code.
2. Press `Ctrl/Cmd+Shift+N`, type an idea, choose **Task**, and capture it. It appears in `Inbox/` and on the board.

## 5:15 — Filesystem is the source of truth (45 s)

1. Open `Notes/architecture.md`.
2. In the terminal, append a line:

   ```bash
   printf '\nEdited outside Code Slate.\n' >> Notes/architecture.md
   ```

3. The open note reloads automatically — no refresh button.

Optional conflict demo (needs quick hands because autosave is 1.2 s): type a word in the app, then immediately run the command above in a prepared terminal. The app shows **Reload from disk / Keep mine** instead of silently overwriting. If timing is awkward, skip it and mention it is covered by the automated smoke test.

4. Open the same file in `nano` or VS Code to show identical content. Delete the extra line afterwards if you like.

## 6:00 — Wrap-up (30 s)

- Toggle the theme from the top bar; open **Settings** to show the workspace path, counts, and shortcut reference.
- Close with the scope statement: "In two days I built the demo-complete core: workspace, editor, preview, search, wiki links/backlinks, save conflicts, tasks/Kanban, snippets, quick capture, and packaging. Git integration, sync, plugins, AI, and attachments are documented as future work."

## If something goes wrong

| Problem | Recovery |
| --- | --- |
| Demo folder already exists / looks stale | Delete `~/Documents/Code Slate Demo`, restart, click **Try the demo** |
| AppImage will not start | `chmod +x "release/Code Slate-0.1.0-x86_64.AppImage"`; on systems without FUSE use `--appimage-extract-and-run` or `APPIMAGE_EXTRACT_AND_RUN=1` |
| Drag-and-drop does not register | Click the card to open the task and show `status:` in the frontmatter; mention the Playwright test drives the same drag events |
| Search result is slow the first time | The workspace is indexed on open; wait for the scan to finish (usually < 1 s for the demo) |
| Electron binary missing after install | `node node_modules/electron/install.js` (npm 11 blocks postinstall by default) |

## Likely questions

**Why not a database?**
The product bet is portability: files remain readable, diffable, and Git-versionable. The index is rebuilt in memory, which is enough for personal workspaces. A database would add migration and lock-in costs without improving the core demo.

**How do you handle two writers?**
Every save compares the SHA-256 of the file on disk with the hash the editor started from. If they differ, the app refuses to overwrite and offers reload or keep-mine. The file watcher also detects external edits.

**Is it actually cross-platform?**
The stack is Electron and Node APIs available on Linux and Windows. The Linux AppImage is built and smoke-tested here. A portable Windows build is produced with `npm run package:win:dir` and zipped; producing the NSIS installer needs a Windows machine or Wine.

**What was cut, and why?**
Git panel, sync, plugins, AI, encryption, uploads, Mermaid/KaTeX, and multi-file snippets. Two days was enough for one coherent vertical slice; those features each add substantial surface area. See `docs/PLAN.md`.

**What was the hardest part?**
Keeping disk state, editor state, and the watcher consistent: avoiding feedback loops from the app's own writes, debouncing rescans, and detecting conflicts without blocking typing.
