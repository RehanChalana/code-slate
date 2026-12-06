import { promises as fs } from 'node:fs'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from 'playwright-core'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..')
const tmp = join('/tmp/opencode', `codeslate-smoke-${Date.now()}`)
const workspace = join(tmp, 'Code Slate Demo')
const configHome = join(tmp, 'config')
const exportDir = join(tmp, 'exports')

const errors = []
const failures = []
let app
let page

function check(condition, message) {
  if (condition) {
    console.log(`  ok  ${message}`)
  } else {
    failures.push(message)
    console.error(`  FAIL ${message}`)
  }
}

async function write(root, rel, content) {
  const path = join(root, rel)
  await fs.mkdir(dirname(path), { recursive: true })
  await fs.writeFile(path, content, 'utf8')
}

async function read(root, rel) {
  return fs.readFile(join(root, rel), 'utf8')
}

async function waitForDir(rel, timeout = 8000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    try {
      const stat = await fs.stat(join(workspace, rel))
      if (stat.isDirectory()) return true
    } catch {
      // Directory may not exist yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 120))
  }
  return false
}

async function waitForFile(rel, predicate, timeout = 8000) {
  const started = Date.now()
  let last = ''
  while (Date.now() - started < timeout) {
    try {
      last = await read(workspace, rel)
      if (predicate(last)) return last
    } catch {
      // File may be mid-write.
    }
    await new Promise((resolve) => setTimeout(resolve, 120))
  }
  return last
}

async function waitForDisk(path, predicate = () => true, timeout = 20000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    try {
      const data = await fs.readFile(path)
      if (predicate(data)) return data
    } catch {
      // File may not have been written yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  return null
}

async function seed() {
  await write(
    workspace,
    'Notes/Alpha.md',
    `---
type: note
title: Alpha
tags:
  - smoke
---

# Alpha

This note links to [[Beta]] and is used by the smoke test.
`
  )
  await write(
    workspace,
    'Notes/Beta.md',
    `---
type: note
title: Beta
tags:
  - smoke
---

# Beta

Back to [[Alpha]].
`
  )
  await write(
    workspace,
    'Projects/Phoenix/project.md',
    `---
type: project
title: Phoenix
status: active
---

# Phoenix

A project used by the smoke test.
`
  )
  await write(
    workspace,
    'Projects/Phoenix/Tasks/task-a.md',
    `---
id: task-a
type: task
title: Smoke task
status: todo
priority: high
due: 2026-12-10
project: Phoenix
tags:
  - smoke
---

# Smoke task

Drag me across the board.
`
  )
  await write(
    workspace,
    'Snippets/retry.md',
    `---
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
`
  )
  await write(
    workspace,
    'Inbox/idea.md',
    `---
type: note
title: Inbox idea
---

# Inbox idea

Captured thought.
`
  )

  const config = JSON.stringify({ recent: [workspace] }, null, 2)
  for (const name of ['code-slate', 'Code Slate']) {
    await fs.mkdir(join(configHome, name), { recursive: true })
    await fs.writeFile(join(configHome, name, 'config.json'), config, 'utf8')
  }
}

async function main() {
  await fs.rm(tmp, { recursive: true, force: true })
  await seed()

  const packaged = process.env.CODE_SLATE_EXECUTABLE
  const electronPath = packaged || join(repo, 'node_modules/electron/dist/electron')
  check(existsSync(electronPath), packaged ? 'packaged executable is present' : 'electron binary is present')

  app = await electron.launch({
    executablePath: electronPath,
    args: packaged ? ['--no-sandbox'] : ['.', '--no-sandbox'],
    cwd: repo,
    env: {
      ...process.env,
      XDG_CONFIG_HOME: configHome,
      ELECTRON_DISABLE_SECURITY_WARNINGS: 'true',
      CODE_SLATE_EXPORT_DIR: exportDir
    },
    timeout: 40000
  })

  page = await app.firstWindow()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })

  await page.waitForLoadState('domcontentloaded')
  await page.getByRole('button', { name: /Code Slate Demo/ }).first().click({ timeout: 20000 })
  await page.getByText('Good morning').or(page.getByText('Good afternoon')).or(page.getByText('Good evening')).first().waitFor({ timeout: 20000 })
  check(true, 'opened a recent workspace and rendered the dashboard')

  const aside = page.locator('aside')
  const tree = aside.locator('.min-h-0.flex-1.overflow-y-auto')
  check((await aside.getByText('Smoke task', { exact: true }).count()) === 0, 'explorer hides task source files')
  check((await aside.getByText('Retry helper', { exact: true }).count()) === 0, 'explorer hides snippet source files')
  check((await aside.getByText('Snippets', { exact: true }).count()) === 0, 'explorer hides the snippet folder')

  const stats = page.locator('main').getByText('Open tasks')
  check(await stats.count() > 0, 'dashboard shows task statistics')

  await aside.getByRole('button', { name: 'Filter by tag smoke' }).click()
  check(
    (await tree.getByText('Phoenix', { exact: true }).count()) === 0,
    'tag filter hides notes without the tag'
  )
  check(
    (await tree.getByText('Alpha', { exact: true }).count()) > 0,
    'tag filter keeps matching notes'
  )
  await aside.getByRole('button', { name: 'Clear filters' }).click()
  await tree.getByText('Phoenix', { exact: true }).first().waitFor({ timeout: 10000 })
  check(true, 'clearing filters restores the explorer')

  await page.getByText('Alpha', { exact: true }).first().click()
  await page.locator('.cm-content').waitFor({ timeout: 10000 })
  check(true, 'opened a note from the explorer')

  const metaCard = page.locator('.md section').filter({ hasText: 'Metadata' })
  await metaCard.waitFor({ timeout: 10000 })
  check((await metaCard.count()) > 0, 'preview renders frontmatter as a metadata card')
  check(
    !(await page.locator('.md').innerText()).includes('type: note'),
    'preview does not print raw frontmatter as body text'
  )

  const wiki = page.locator('.md a', { hasText: 'Beta' })
  await wiki.waitFor({ timeout: 10000 })
  check(await wiki.count() > 0, 'markdown preview renders wiki links')

  await wiki.first().click()
  await page.locator('.cm-content').waitFor({ timeout: 10000 })
  await page.waitForFunction(() => {
    const editor = document.querySelector('.cm-content')
    return editor && editor.textContent.includes('Back to')
  }, undefined, { timeout: 10000 })
  check(true, 'clicking a wiki link opens the linked note')

  await page.getByText('Alpha', { exact: true }).first().click()
  const editor = page.locator('.cm-content')
  await editor.waitFor({ timeout: 10000 })
  await editor.click()
  await page.keyboard.type('SMOKE_EDIT')
  await page.keyboard.press('Control+s')
  const saved = await waitForFile('Notes/Alpha.md', (text) => text.includes('SMOKE_EDIT'))
  check(saved.includes('SMOKE_EDIT'), 'Ctrl+S persists edits to disk')

  await editor.click()
  await page.keyboard.type('UNSAVED_LOCAL')
  await fs.writeFile(
    join(workspace, 'Notes/Alpha.md'),
    '---\ntype: note\ntitle: Alpha\n---\n\n# Alpha\n\nEXTERNAL_CHANGE\n',
    'utf8'
  )
  await page.getByText('changed on disk').waitFor({ timeout: 10000 })
  check(true, 'external edits raise a save conflict banner')

  await page.getByRole('button', { name: 'Keep mine' }).click()
  const kept = await waitForFile('Notes/Alpha.md', (text) => text.includes('UNSAVED_LOCAL'))
  check(kept.includes('UNSAVED_LOCAL'), '"Keep mine" writes local content to disk')
  check(!kept.includes('EXTERNAL_CHANGE'), 'overwrite replaces the external content')

  await page.locator('header').getByRole('button', { name: 'Tasks', exact: true }).click()
  await page.getByRole('heading', { name: 'Smoke task' }).waitFor({ timeout: 10000 })
  check(true, 'kanban board lists task cards')

  await page.evaluate(() => {
    const card = [...document.querySelectorAll('article')].find((element) =>
      element.textContent?.includes('Smoke task')
    )
    const column = [...document.querySelectorAll('section')].find(
      (element) =>
        element.querySelector('header')?.textContent?.includes('In progress') &&
        !element.querySelector('article')
    )
    if (!card || !column) throw new Error('Could not find card or column')
    const data = new DataTransfer()
    card.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: data }))
    column.dispatchEvent(new DragEvent('dragover', { bubbles: true, dataTransfer: data }))
    column.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: data }))
  })
  const moved = await waitForFile('Projects/Phoenix/Tasks/task-a.md', (text) =>
    text.includes('status: in-progress')
  )
  check(moved.includes('status: in-progress'), 'drag-and-drop moves a task to another column on disk')

  await page.getByRole('heading', { name: 'Smoke task' }).click()
  await page.locator('#task-title').waitFor({ timeout: 10000 })
  check(true, 'clicking a task opens the structured task editor')
  check((await page.locator('#task-status').inputValue()) === 'in-progress', 'task editor reflects the board status')
  await page.locator('#task-title').fill('Smoke task renamed')
  await page.locator('#task-priority').selectOption('urgent')
  await page.getByRole('button', { name: 'Save task' }).click()
  await page.locator('#task-title').waitFor({ state: 'hidden', timeout: 10000 })
  const editedTask = await waitForFile(
    'Projects/Phoenix/Tasks/task-a.md',
    (text) => text.includes('title: Smoke task renamed')
  )
  check(editedTask.includes('status: in-progress'), 'task editor keeps the board status')
  check(editedTask.includes('priority: urgent'), 'task editor persists priority changes')
  check(editedTask.includes('Drag me across the board.'), 'task editor preserves the task body')
  check(editedTask.includes('type: task'), 'task file stays Markdown with frontmatter')
  await page.getByRole('heading', { name: 'Smoke task renamed' }).waitFor({ timeout: 10000 })

  await page.locator('header').getByRole('button', { name: 'Snippets', exact: true }).click()
  await page.getByRole('heading', { name: 'Retry helper' }).click()
  await page.locator('#snippet-code').waitFor({ timeout: 10000 })
  check(true, 'clicking a snippet opens the structured snippet editor')
  check((await page.locator('#snippet-code').inputValue()).includes('export const retry = 3'), 'snippet editor extracts code from the Markdown file')
  await page.locator('#snippet-title').fill('Retry helper v2')
  await page.locator('#snippet-code').fill('export const retry = 5\nexport const timeout = 2000')
  await page.getByRole('button', { name: 'Save snippet' }).click()
  await page.locator('#snippet-code').waitFor({ state: 'hidden', timeout: 10000 })
  const editedSnippet = await waitForFile(
    'Snippets/retry.md',
    (text) => text.includes('export const retry = 5')
  )
  check(editedSnippet.includes('title: Retry helper v2'), 'snippet editor persists the title')
  check(editedSnippet.includes('export const timeout = 2000'), 'snippet editor persists code changes')
  check(editedSnippet.includes('~~~typescript'), 'snippet stays a fenced Markdown code block')
  await page.getByRole('heading', { name: 'Retry helper v2' }).waitFor({ timeout: 10000 })

  await page.keyboard.press('Control+k')
  await page.locator('input[placeholder*="Search notes"]').waitFor({ timeout: 10000 })
  await page.keyboard.type('Phoenix')
  await page.locator('[role="dialog"]').getByText('Phoenix', { exact: true }).first().waitFor({ timeout: 10000 })
  check(true, 'command palette searches across the workspace')
  await page.keyboard.press('Escape')

  await page.locator('header').getByRole('button', { name: 'Home', exact: true }).click()
  await page.getByText('Good morning').or(page.getByText('Good afternoon')).or(page.getByText('Good evening')).first().waitFor()
  check(true, 'dashboard renders after navigation')

  await page.keyboard.press('Control+n')
  const homeNote = await waitForFile('Notes/Untitled.md', (text) => text.includes('# Untitled'))
  check(homeNote.includes('# Untitled'), 'new note from Home is created in Notes')
  check(!existsSync(join(workspace, 'Inbox/Untitled.md')), 'new note from Home is not created in Inbox')

  await page.locator('button[title="Rename note"]').click()
  const titleInput = page.getByRole('textbox', { name: 'Note title' })
  await titleInput.waitFor({ timeout: 10000 })
  await titleInput.fill('Renamed Note')
  await titleInput.press('Enter')
  const renamedNote = await waitForFile('Notes/renamed-note.md', (text) =>
    text.includes('title: Renamed Note')
  )
  check(renamedNote.includes('# Renamed Note'), 'renaming from the note header updates the title and heading')
  check(!existsSync(join(workspace, 'Notes/Untitled.md')), 'renaming from the note header renames the file')

  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('\n\nformat me')
  await page.keyboard.press('Shift+Home')
  await page.getByRole('button', { name: 'Bold (Ctrl/Cmd+B)' }).click()
  const formatted = await waitForFile(
    'Notes/renamed-note.md',
    (text) => text.includes('**format me**'),
    10000
  )
  check(formatted.includes('**format me**'), 'markdown toolbar applies bold formatting')

  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII='
  await page.evaluate((base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))
    const file = new File([bytes], 'clipboard.png', { type: 'image/png' })
    const data = new DataTransfer()
    data.items.add(file)
    const target = document.querySelector('.cm-content')
    if (!target) throw new Error('Editor content not found')
    target.dispatchEvent(
      new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true
      })
    )
  }, pngBase64)
  const pasted = await waitForFile(
    'Notes/renamed-note.md',
    (text) => text.includes('clipboard.png'),
    10000
  )
  check(pasted.includes('clipboard.png'), 'pasting an image inserts an attachment')
  check(
    existsSync(join(workspace, 'Attachments/clipboard.png')),
    'pasted image is copied into Attachments'
  )

  await page.getByRole('button', { name: 'Full-screen preview' }).click()
  const reader = page.locator('div.fixed.inset-0.z-40')
  await reader.getByText('Renamed Note').first().waitFor({ timeout: 10000 })
  check(true, 'full-screen preview opens the rendered note')
  await page.keyboard.press('Escape')
  await reader.waitFor({ state: 'hidden', timeout: 10000 })
  check(true, 'Escape closes the full-screen preview')

  const divider = page.locator('[role="separator"]')
  await divider.waitFor({ timeout: 10000 })
  const splitContainer = divider.locator('..')
  const beforeSplit = await splitContainer.evaluate((el) => getComputedStyle(el).gridTemplateColumns)
  const splitBox = await splitContainer.boundingBox()
  const dividerBox = await divider.boundingBox()
  if (splitBox && dividerBox) {
    await page.mouse.move(dividerBox.x + dividerBox.width / 2, dividerBox.y + 40)
    await page.mouse.down()
    await page.mouse.move(splitBox.x + splitBox.width * 0.7, dividerBox.y + 40, { steps: 8 })
    await page.mouse.up()
  }
  const afterSplit = await splitContainer.evaluate((el) => getComputedStyle(el).gridTemplateColumns)
  check(beforeSplit !== afterSplit, 'the editor and preview divider can be dragged')

  await page.evaluate(() => {
    const target = document.querySelector('.cm-content')
    if (!target) throw new Error('Editor content not found')
    const rect = target.getBoundingClientRect()
    const data = new DataTransfer()
    data.setData('text/uri-list', 'https://example.com/reference')
    target.dispatchEvent(
      new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer: data,
        clientX: rect.left + 60,
        clientY: rect.top + 30
      })
    )
  })
  const droppedLink = await waitForFile(
    'Notes/renamed-note.md',
    (text) => text.includes('https://example.com/reference'),
    10000
  )
  check(droppedLink.includes('https://example.com/reference'), 'dropping a URL inserts a Markdown link')

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=',
    'base64'
  )
  await fs.mkdir(join(workspace, 'Attachments'), { recursive: true })
  await fs.writeFile(join(workspace, 'Attachments/drop-test.png'), png)
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('\n\n![drop-test](../Attachments/drop-test.png)')
  await page.keyboard.press('Control+s')
  await waitForFile('Notes/renamed-note.md', (text) => text.includes('drop-test.png'))
  await page.waitForFunction(
    () => {
      const image = document.querySelector('.md img[alt="drop-test"]')
      return Boolean(image && image.complete && image.naturalWidth > 0)
    },
    undefined,
    { timeout: 10000 }
  )
  check(true, 'workspace images render in the preview')

  await page.locator('header').getByRole('button', { name: 'Home', exact: true }).click()
  await page.locator('aside').getByRole('button', { name: 'Projects', exact: true }).click()
  await page.locator('header').getByRole('button', { name: 'New note (Ctrl+N)' }).click()
  const folderNote = await waitForFile('Projects/Untitled.md', (text) =>
    text.includes('# Untitled')
  )
  check(folderNote.includes('# Untitled'), 'new note can be created inside a selected folder')

  await page.locator('header').getByRole('button', { name: 'Home', exact: true }).click()
  await page.locator('aside').getByRole('button', { name: 'New folder' }).click()
  const folderPrompt = page.locator('[role="dialog"] input')
  await folderPrompt.waitFor({ timeout: 10000 })
  await folderPrompt.fill('Notes/Group Test')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  check(await waitForDir('Notes/Group Test'), 'new folder can be created from the explorer')
  await page.locator('header').getByRole('button', { name: 'New note (Ctrl+N)' }).click()
  const groupedNote = await waitForFile('Notes/Group Test/Untitled.md', (text) =>
    text.includes('# Untitled')
  )
  check(groupedNote.includes('# Untitled'), 'new note inherits the newly created folder')
  await page.locator('header').getByRole('button', { name: 'Home', exact: true }).click()

  await page.locator('aside').getByRole('button', { name: 'New note from template' }).click()
  const templateDialog = page.locator('[role="dialog"]')
  await templateDialog.getByText('New note from template').waitFor({ timeout: 10000 })
  if ((await templateDialog.getByRole('button', { name: /Add starter templates/ }).count()) > 0) {
    await templateDialog.getByRole('button', { name: /Add starter templates/ }).click()
    await waitForFile('Templates/Meeting notes.md', (text) => text.includes('Meeting notes'))
  }
  const meetingTemplate = templateDialog
    .getByRole('button')
    .filter({ hasText: 'Meeting notes' })
    .first()
  await meetingTemplate.waitFor({ timeout: 10000 })
  await meetingTemplate.click()
  const templateNote = await waitForFile(
    'Notes/meeting-notes.md',
    (text) => text.includes('Meeting notes —')
  )
  check(templateNote.includes('Meeting notes —'), 'new note can be created from a template')

  const now = new Date()
  const dailyDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`
  await page.locator('aside').getByRole('button', { name: "Open today's daily note" }).click()
  const dailyNote = await waitForFile(
    `Daily/${dailyDate}.md`,
    (text) => text.includes(`# ${dailyDate}`)
  )
  check(dailyNote.includes(`# ${dailyDate}`), "one-click daily note creates today's journal")

  await page.locator('header').getByRole('button', { name: 'Home', exact: true }).click()
  await page.locator('aside').getByText('Alpha', { exact: true }).first().click()
  await page.locator('.cm-content').waitFor({ timeout: 10000 })
  await page.locator('aside').getByText('Beta', { exact: true }).first().click()
  await page.locator('.cm-content').waitFor({ timeout: 10000 })
  check(
    (await page.locator('button[title="Notes/Alpha.md"]').count()) > 0 &&
      (await page.locator('button[title="Notes/Beta.md"]').count()) > 0,
    'tabs track the open notes'
  )

  await page.getByRole('button', { name: 'Back (Alt+Left)' }).click()
  await page.waitForFunction(
    () => document.querySelector('.cm-content')?.textContent.includes('SMOKE_EDIT'),
    undefined,
    { timeout: 10000 }
  )
  check(true, 'back navigation returns to the previous note')
  await page.getByRole('button', { name: 'Forward (Alt+Right)' }).click()
  await page.waitForFunction(
    () => document.querySelector('.cm-content')?.textContent.includes('Back to'),
    undefined,
    { timeout: 10000 }
  )
  check(true, 'forward navigation returns to the next note')
  await page.locator('button[title="Notes/Alpha.md"]').click()
  await page.waitForFunction(
    () => document.querySelector('.cm-content')?.textContent.includes('SMOKE_EDIT'),
    undefined,
    { timeout: 10000 }
  )
  check(true, 'tabs switch between open notes')

  await page.evaluate(() => window.api.deletePath('Notes/Beta.md'))
  await page.locator('header').getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByText('Backup & sync').waitFor({ timeout: 10000 })
  await page.getByText('Notes/Beta.md', { exact: true }).waitFor({ timeout: 10000 })
  check(true, 'deleted notes appear in the trash')
  await page.getByRole('button', { name: 'Restore' }).first().click()
  const restoredBeta = await waitForFile('Notes/Beta.md', (text) => text.includes('Back to'))
  check(restoredBeta.includes('Back to'), 'trash restore brings the note back')

  check(
    (await page.locator('header').getByRole('button', { name: 'Set up GitHub backup' }).count()) > 0,
    'top bar exposes GitHub backup status'
  )
  await page.locator('header').getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByText('Backup & sync').waitFor({ timeout: 10000 })
  check(true, 'settings renders the GitHub backup section')
  await page.getByText('Backup & sync').scrollIntoViewIfNeeded()
  await page.locator('#sync-repo').waitFor({ timeout: 10000 })
  await page.locator('#sync-token').waitFor({ timeout: 10000 })
  check(true, 'GitHub backup setup collects a repository URL and token')
  check(
    (await page.getByRole('button', { name: 'Back up this workspace' }).count()) > 0,
    'GitHub backup setup exposes the connect action'
  )
  const syncState = await page.evaluate(() => window.api.getSyncState())
  if (!syncState.keychainAvailable) {
    check(
      (await page.getByText('Remember token on this device').count()) > 0,
      'offers opt-in local token storage when no system keychain is available'
    )
  }

  await page.getByRole('button', { name: '125%', exact: true }).click()
  const zoomSetting = await page.evaluate(() => localStorage.getItem('codeslate-zoom'))
  check(zoomSetting === '1.25', 'display scale setting is persisted')
  await page.getByRole('button', { name: '100%', exact: true }).click()

  await page.locator('#editor-font').selectOption('16')
  const fontSetting = await page.evaluate(() => ({
    stored: localStorage.getItem('codeslate-editor-font'),
    css: getComputedStyle(document.documentElement)
      .getPropertyValue('--cs-editor-font-size')
      .trim()
  }))
  check(
    fontSetting.stored === '16' && fontSetting.css === '16px',
    'editor font size setting updates the editor'
  )

  await page.locator('header').getByRole('button', { name: 'Home', exact: true }).click()
  await page.locator('aside').getByText('Renamed Note', { exact: true }).first().click()
  await page.locator('.cm-content').waitFor({ timeout: 10000 })
  const editorFontSize = await page
    .locator('.cm-content')
    .evaluate((element) => getComputedStyle(element).fontSize)
  check(editorFontSize === '16px', 'editor font size applies to the note editor')

  await page.getByRole('button', { name: 'Export note' }).click()
  const exportDialog = page.getByRole('dialog')
  await exportDialog.getByText('Markdown (.md)').waitFor({ timeout: 10000 })
  check(
    (await exportDialog.getByText('HTML (.html)').count()) > 0 &&
      (await exportDialog.getByText('PDF (.pdf)').count()) > 0 &&
      (await exportDialog.getByText('Print-friendly view').count()) > 0,
    'export dialog offers Markdown, HTML, PDF, and print'
  )
  await exportDialog.getByRole('button').filter({ hasText: 'Markdown (.md)' }).click()
  const markdownExport = await waitForDisk(join(exportDir, 'Renamed Note.md'))
  check(
    Boolean(markdownExport && markdownExport.toString('utf8').includes('# Renamed Note')),
    'Markdown export writes the note'
  )

  await page.getByRole('button', { name: 'Export note' }).click()
  const htmlDialog = page.getByRole('dialog')
  await htmlDialog.getByText('HTML (.html)').waitFor({ timeout: 10000 })
  await htmlDialog.getByRole('button').filter({ hasText: 'HTML (.html)' }).click()
  const htmlExport = await waitForDisk(join(exportDir, 'Renamed Note.html'))
  check(
    Boolean(
      htmlExport &&
        htmlExport.toString('utf8').includes('<article class="note">') &&
        htmlExport.toString('utf8').includes('data:image/png')
    ),
    'HTML export embeds workspace images'
  )

  await page.getByRole('button', { name: 'Export note' }).click()
  const pdfDialog = page.getByRole('dialog')
  await pdfDialog.getByText('PDF (.pdf)').waitFor({ timeout: 10000 })
  await pdfDialog.getByRole('button').filter({ hasText: 'PDF (.pdf)' }).click()
  const pdfExport = await waitForDisk(join(exportDir, 'Renamed Note.pdf'), (data) =>
    data.subarray(0, 4).toString() === '%PDF'
  )
  check(Boolean(pdfExport), 'PDF export writes a valid PDF')

  const relevant = errors.filter(
    (text) => !text.includes('Autofill') && !text.includes('Electron Security Warning')
  )
  check(relevant.length === 0, `no renderer errors${relevant.length ? `: ${relevant.join(' | ')}` : ''}`)
}

try {
  await main()
} catch (error) {
  failures.push(error instanceof Error ? error.message : String(error))
  console.error(error)
  if (page) {
    try {
      await page.screenshot({ path: join('/tmp/opencode', 'codeslate-smoke-failure.png') })
    } catch {
      // Ignore screenshot failures.
    }
  }
} finally {
  if (app) await app.close().catch(() => undefined)
  await fs.rm(tmp, { recursive: true, force: true })
}

if (failures.length > 0) {
  console.error(`\n${failures.length} smoke check(s) failed`)
  process.exitCode = 1
} else {
  console.log('\nAll smoke checks passed')
}
