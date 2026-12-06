import { promises as fs } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from 'playwright-core'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..', '..')
const docs = join(repo, 'docs')
const tmp = join('/tmp/opencode', `codeslate-screens-${Date.now()}`)
const workspace = join(tmp, 'Code Slate Demo')
const configHome = join(tmp, 'config')

async function write(root, rel, content) {
  const path = join(root, rel)
  await fs.mkdir(dirname(path), { recursive: true })
  await fs.writeFile(path, content, 'utf8')
}

function task({ id, title, status, priority, due, project, tags, body }) {
  return `---
id: ${id}
type: task
title: ${title}
status: ${status}
priority: ${priority}
due: ${due}
project: ${project}
tags:
${tags.map((tag) => `  - ${tag}`).join('\n')}
---

# ${title}

${body}
`
}

async function seed() {
  await write(
    workspace,
    'Notes/architecture.md',
    `---
type: note
title: Emulator architecture
tags:
  - architecture
  - design
---

# Emulator architecture

The emulator is split into four small pieces so each one can be tested alone.

![Architecture](../Attachments/architecture.svg)

| Component | Responsibility |
| --- | --- |
| \`memory\` | 4 KB RAM, font sprites, ROM loading |
| \`cpu\` | Fetch, decode, execute, registers |
| \`display\` | 64x32 monochrome framebuffer |
| \`input\` | Hex keypad mapping |

## Main loop

~~~go
for {
    opcode := cpu.Fetch()
    cpu.Execute(opcode)
    display.DrawIfDirty()
    input.Poll()
}
~~~

The loop is deliberately boring. All the interesting state lives in \`cpu\` and
\`display\`, which makes deterministic tests easy to write.

See [[instruction-set]] for the opcodes.
`
  )

  await write(
    workspace,
    'Notes/instruction-set.md',
    `---
type: note
title: SCHIP instruction set
tags:
  - chip8
  - reference
---

# SCHIP instruction set

A quick reference for the instructions we still need to implement.

## High resolution

- \`00FF\` — enable 128x64 mode
- \`00FE\` — disable high resolution
- \`00Cn\` — scroll display down n pixels

## Extended ops

- \`Fx30\` — point I at a large font sprite
- \`Fx75\` — store registers in persistent memory
- \`Fx85\` — load registers from persistent memory

See [[architecture]] for how these fit into the main loop.
`
  )

  await write(
    workspace,
    'Projects/Octoman/project.md',
    `---
type: project
title: Octoman
status: active
tags:
  - chip8
  - emulator
  - golang
---

# Octoman

A CHIP-8 and SCHIP emulator written in Go, built to learn how virtual machines,
memory, and instruction decoding actually work.

## Links

- [[architecture]]
- [[instruction-set]]

## Milestones

- [x] Fetch, decode, execute loop
- [x] 64x32 monochrome display
- [ ] SCHIP high-resolution mode
- [ ] Sound timer
`
  )

  await write(
    workspace,
    'Projects/Octoman/Tasks/task-001-schip.md',
    task({
      id: 'task-001',
      title: 'Implement SCHIP instructions',
      status: 'in-progress',
      priority: 'high',
      due: '2026-12-10',
      project: 'Octoman',
      tags: ['golang', 'emulator'],
      body: `Implement the additional SCHIP instruction set, including 00CN, 00FB,
00FC, and the extended register operations.

## Checklist

- [x] Research the instruction set
- [ ] Implement high-resolution mode
- [ ] Write tests for each opcode

## References

- [[instruction-set]]
- [[architecture]]
`
    })
  )

  await write(
    workspace,
    'Projects/Octoman/Tasks/task-002-keypad.md',
    task({
      id: 'task-002',
      title: 'Persist keypad state between frames',
      status: 'todo',
      priority: 'medium',
      due: '2026-12-12',
      project: 'Octoman',
      tags: ['golang'],
      body: `The keypad currently clears every frame. Track held keys so games that
poll multiple times per frame behave correctly.
`
    })
  )

  await write(
    workspace,
    'Projects/Octoman/Tasks/task-003-tests.md',
    task({
      id: 'task-003',
      title: 'Write instruction tests',
      status: 'done',
      priority: 'high',
      due: '2026-12-04',
      project: 'Octoman',
      tags: ['golang', 'testing'],
      body: `Table-driven tests for the fetch/decode/execute cycle. Covers arithmetic,
jumps, draw, and the stack.
`
    })
  )

  await write(
    workspace,
    'Snippets/fetch-retry.md',
    `---
type: snippet
title: Fetch with retry
language: typescript
tags:
  - network
  - http
---

# Fetch with retry

Retries idempotent requests with exponential backoff and jitter.

~~~ts
export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  attempts = 3
): Promise<Response> {
  let lastError: unknown
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, init)
      if (response.ok || response.status < 500) return response
      lastError = new Error(\`HTTP \${response.status}\`)
    } catch (error) {
      lastError = error
    }
    const delay = 200 * 2 ** attempt + Math.random() * 100
    await new Promise((resolve) => setTimeout(resolve, delay))
  }
  throw lastError
}
~~~
`
  )

  await write(
    workspace,
    'Templates/Meeting notes.md',
    `---
type: note
title: Meeting notes
tags:
  - meeting
---

# Meeting notes — {{date}}

**Attendees:**

## Agenda

- 

## Notes

## Actions

- [ ] 
`
  )

  await write(
    workspace,
    'Templates/Daily note.md',
    `---
type: note
title: Daily note
tags:
  - daily
---

# {{date}}

## Focus

- [ ] 

## Notes

## Done
`
  )

  await write(
    workspace,
    'Templates/Project brief.md',
    `---
type: note
title: Project brief
tags:
  - project
---

# Project brief — {{title}}

## Goal

## Scope

## Milestones

- [ ] 
`
  )

  await write(
    workspace,
    'Inbox/quick-capture.md',
    `---
type: note
title: Quick capture
tags:
  - inbox
---

# Quick capture

Drop half-formed ideas here. Press Ctrl/Cmd + Shift + N from anywhere.
`
  )

  await fs.mkdir(join(workspace, 'Attachments'), { recursive: true })
  await fs.writeFile(
    join(workspace, 'Attachments/architecture.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="250" viewBox="0 0 720 250">
  <rect width="720" height="250" rx="14" fill="#0f131b"/>
  <g font-family="ui-sans-serif, system-ui, sans-serif" font-size="17" fill="#d7deea" text-anchor="middle">
    <rect x="28" y="90" width="130" height="64" rx="10" fill="#161c27" stroke="#7aa2f7"/>
    <text x="93" y="128">Memory</text>
    <rect x="202" y="90" width="130" height="64" rx="10" fill="#161c27" stroke="#9ece6a"/>
    <text x="267" y="128">CPU</text>
    <rect x="376" y="90" width="130" height="64" rx="10" fill="#161c27" stroke="#e0af68"/>
    <text x="441" y="128">Display</text>
    <rect x="550" y="90" width="130" height="64" rx="10" fill="#161c27" stroke="#7dcfff"/>
    <text x="615" y="128">Input</text>
    <path d="M158 122h44M332 122h44M506 122h44" stroke="#46536a" stroke-width="2"/>
    <path d="M202 122l-8-5v10l8-5zM376 122l-8-5v10l8-5zM550 122l-8-5v10l8-5z" fill="#46536a"/>
    <text x="360" y="48" fill="#8b97ab" font-size="14" letter-spacing="3">OCTOMAN / CHIP-8</text>
  </g>
</svg>
`,
    'utf8'
  )
}

async function main() {
  await fs.rm(tmp, { recursive: true, force: true })
  await fs.mkdir(docs, { recursive: true })
  await seed()

  const config = JSON.stringify({ recent: [workspace] }, null, 2)
  for (const name of ['code-slate', 'Code Slate']) {
    await fs.mkdir(join(configHome, name), { recursive: true })
    await fs.writeFile(join(configHome, name, 'config.json'), config, 'utf8')
  }

  const app = await electron.launch({
    executablePath: join(repo, 'node_modules/electron/dist/electron'),
    args: ['.', '--no-sandbox'],
    cwd: repo,
    env: {
      ...process.env,
      XDG_CONFIG_HOME: configHome,
      ELECTRON_DISABLE_SECURITY_WARNINGS: 'true'
    },
    timeout: 40000
  })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await page.getByRole('button', { name: /Code Slate Demo/ }).first().click({ timeout: 20000 })
  await page.getByText('Good morning').or(page.getByText('Good afternoon')).or(page.getByText('Good evening')).first().waitFor()
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(docs, 'screenshot-dashboard.png') })

  await page.locator('header').getByRole('button', { name: 'Tasks', exact: true }).click()
  await page.getByRole('heading', { name: 'Implement SCHIP instructions' }).waitFor()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(docs, 'screenshot-tasks.png') })

  await page.locator('header').getByRole('button', { name: 'Home', exact: true }).click()
  await page.locator('aside').getByText('Emulator architecture', { exact: true }).click()
  await page.locator('.cm-content').waitFor()
  await page.locator('aside').getByText('SCHIP instruction set', { exact: true }).click()
  await page.locator('.cm-content').waitFor()
  await page.locator('button[title="Notes/architecture.md"]').click()
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(docs, 'screenshot-editor.png') })

  await page.getByRole('button', { name: 'Full-screen preview' }).click()
  await page.getByRole('button', { name: /Exit/ }).waitFor()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(docs, 'screenshot-reader.png') })
  await page.keyboard.press('Escape')

  await page.locator('aside').getByRole('button', { name: 'New note from template' }).click()
  await page.getByText('New note from template').waitFor()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(docs, 'screenshot-templates.png') })
  await page.mouse.click(15, 15)

  await page.locator('aside').getByRole('button', { name: 'Filter by tag architecture' }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(docs, 'screenshot-filters.png') })
  await page.locator('aside').getByRole('button', { name: 'Clear filters' }).click()

  await page.locator('header').getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByText('Backup & sync').waitFor()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(docs, 'screenshot-settings.png') })

  await page.evaluate(() => window.api.deletePath('Inbox/quick-capture.md'))
  await page.getByRole('button', { name: 'Refresh trash' }).click()
  await page.getByText('Inbox/quick-capture.md', { exact: true }).waitFor()
  await page.getByText('Inbox/quick-capture.md', { exact: true }).scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(docs, 'screenshot-trash.png') })
  await page.getByRole('button', { name: 'Restore' }).first().click()

  await page.getByText('Backup & sync').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(docs, 'screenshot-sync.png') })

  await page.locator('header').getByRole('button', { name: 'Home', exact: true }).click()
  await page.locator('aside').getByText('Emulator architecture', { exact: true }).click()
  await page.locator('.cm-content').waitFor()
  await page.getByRole('button', { name: 'Export note' }).click()
  await page.getByText('Markdown (.md)').waitFor()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(docs, 'screenshot-export.png') })
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()

  await page.keyboard.press('Control+k')
  await page.locator('input[placeholder*="Search notes"]').waitFor()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(docs, 'screenshot-palette.png') })
  await page.keyboard.press('Escape')

  await app.close()
  await fs.rm(tmp, { recursive: true, force: true })
  console.log('Screenshots written to docs/')
}

try {
  await main()
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
