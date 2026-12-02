import { promises as fs } from 'node:fs'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from 'playwright-core'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..')
const tmp = join('/tmp/opencode', `codeslate-smoke-${Date.now()}`)
const workspace = join(tmp, 'Smoke Workspace')
const configHome = join(tmp, 'config')
const docsDir = join(repo, 'docs')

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
  await fs.mkdir(docsDir, { recursive: true })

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
      ELECTRON_DISABLE_SECURITY_WARNINGS: 'true'
    },
    timeout: 40000
  })

  page = await app.firstWindow()
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })

  await page.waitForLoadState('domcontentloaded')
  await page.getByRole('button', { name: /Smoke Workspace/ }).first().click({ timeout: 20000 })
  await page.getByText('Good morning').or(page.getByText('Good afternoon')).or(page.getByText('Good evening')).first().waitFor({ timeout: 20000 })
  check(true, 'opened a recent workspace and rendered the dashboard')

  const aside = page.locator('aside')
  check((await aside.getByText('Smoke task', { exact: true }).count()) === 0, 'explorer hides task source files')
  check((await aside.getByText('Retry helper', { exact: true }).count()) === 0, 'explorer hides snippet source files')
  check((await aside.getByText('Snippets', { exact: true }).count()) === 0, 'explorer hides the snippet folder')

  const stats = page.locator('main').getByText('Open tasks')
  check(await stats.count() > 0, 'dashboard shows task statistics')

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
  await page.screenshot({ path: join(docsDir, 'screenshot-tasks.png') })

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
  await page.screenshot({ path: join(docsDir, 'screenshot-palette.png') })
  await page.keyboard.press('Escape')

  await page.locator('header').getByRole('button', { name: 'Home', exact: true }).click()
  await page.getByText('Good morning').or(page.getByText('Good afternoon')).or(page.getByText('Good evening')).first().waitFor()
  await page.screenshot({ path: join(docsDir, 'screenshot-dashboard.png') })
  check(true, 'dashboard renders after navigation')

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
