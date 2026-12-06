import { promises as fs } from 'node:fs'
import { basename, join } from 'node:path'
import { app } from 'electron'
import { STARTER_TEMPLATES } from '../shared/templates'

function datePlus(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function task(options: {
  id: string
  title: string
  status: string
  priority: string
  due: number
  tags: string[]
  project: string
  body: string
}): string {
  return `---
id: ${options.id}
type: task
title: ${options.title}
status: ${options.status}
priority: ${options.priority}
due: ${datePlus(options.due)}
project: ${options.project}
tags:
${options.tags.map((tag) => `  - ${tag}`).join('\n')}
---

# ${options.title}

${options.body}
`
}

async function write(root: string, rel: string, content: string): Promise<void> {
  const path = join(root, rel)
  await fs.mkdir(join(path, '..'), { recursive: true })
  await fs.writeFile(path, content, 'utf8')
}

export async function createStarterWorkspace(root: string): Promise<void> {
  const name = basename(root)
  await fs.mkdir(join(root, '.codeslate'), { recursive: true })
  await fs.writeFile(
    join(root, '.codeslate', 'config.json'),
    `${JSON.stringify({ version: 1, name }, null, 2)}\n`,
    'utf8'
  )
  for (const folder of ['Inbox', 'Notes', 'Projects', 'Snippets', 'Templates', 'Daily']) {
    await fs.mkdir(join(root, folder), { recursive: true })
  }
  for (const template of STARTER_TEMPLATES) {
    await write(root, template.path, template.content)
  }
  await write(
    root,
    'Notes/Welcome.md',
    `---
type: note
title: Welcome to ${name}
tags:
  - getting-started
---

# Welcome to ${name}

This folder is your workspace. Every note, project, task, and snippet is a
Markdown file stored here — there is no database and no account.

## Get started

- Press **Ctrl/Cmd + N** to create a note.
- Press **Ctrl/Cmd + K** to search or run a command.
- Open **Tasks** in the top bar to create and drag tasks.
- Open **Snippets** to save reusable code.
- Use wiki links such as \`[[Another note]]\` to connect notes. A missing
  target is created when you click it.

## Folders

| Folder | Purpose |
| --- | --- |
| \`Notes/\` | General notes and technical documentation |
| \`Projects/\` | Project pages and their tasks |
| \`Inbox/\` | Quick captures |
| \`Snippets/\` | Reusable code snippets |

Task and snippet files are managed by their dedicated editors, so they do not
appear as raw files in the explorer. Everything remains plain Markdown on disk.
`
  )
}

export async function createDemoWorkspace(): Promise<string> {
  const documents = app.getPath('documents')
  const root = join(documents, 'Code Slate Demo')
  await fs.mkdir(root, { recursive: true })

  await write(
    root,
    '.codeslate/config.json',
    `${JSON.stringify({ version: 1, name: 'Code Slate Demo' }, null, 2)}\n`
  )
  for (const template of STARTER_TEMPLATES) {
    await write(root, template.path, template.content)
  }

  await write(
    root,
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
- [[welcome]]

## Milestones

- [x] Fetch, decode, execute loop
- [x] 64x32 monochrome display
- [ ] SCHIP high-resolution mode
- [ ] Sound timer
`
  )

  await write(
    root,
    'Projects/Octoman/Tasks/task-001-schip.md',
    task({
      id: 'task-001',
      title: 'Implement SCHIP instructions',
      status: 'in-progress',
      priority: 'high',
      due: 3,
      tags: ['golang', 'emulator'],
      project: 'Octoman',
      body: `Implement the additional SCHIP instruction set, including 00CN, 00FB, 00FC,
and the extended register operations.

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
    root,
    'Projects/Octoman/Tasks/task-002-keypad.md',
    task({
      id: 'task-002',
      title: 'Persist keypad state between frames',
      status: 'todo',
      priority: 'medium',
      due: 5,
      tags: ['golang'],
      project: 'Octoman',
      body: `The keypad currently clears every frame. Track held keys so games that
poll multiple times per frame behave correctly.
`
    })
  )

  await write(
    root,
    'Projects/Octoman/Tasks/task-003-tests.md',
    task({
      id: 'task-003',
      title: 'Write instruction tests',
      status: 'done',
      priority: 'high',
      due: -1,
      tags: ['golang', 'testing'],
      project: 'Octoman',
      body: `Table-driven tests for the fetch/decode/execute cycle. Covers arithmetic,
jumps, draw, and the stack.
`
    })
  )

  await write(
    root,
    'Projects/Octoman/Tasks/task-004-audio.md',
    task({
      id: 'task-004',
      title: 'Add sound timer output',
      status: 'backlog',
      priority: 'low',
      due: 12,
      tags: ['golang', 'audio'],
      project: 'Octoman',
      body: `Play a tone while the sound timer is non-zero. Keep it behind a build tag
so headless tests stay silent.
`
    })
  )

  await write(
    root,
    'Notes/welcome.md',
    `---
type: note
title: Welcome to Code Slate
tags:
  - meta
  - getting-started
---

# Welcome to Code Slate

Code Slate is a local-first workspace. Everything you see here is a Markdown
file in this folder — there is no database and no account.

## Try it

- Press **Ctrl/Cmd + K** to search or run a command.
- Edit this note and press **Ctrl/Cmd + S**.
- Open the **Tasks** view and drag a card between columns.
- Click a wiki link such as [[architecture]] or [[instruction-set]].

## Why plain files?

Your notes stay readable in any editor, portable across machines, and
versionable with Git. Code Slate adds structure on top without locking the
content away.
`
  )

  await write(
    root,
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

Back to [[welcome]].
`
  )

  await write(
    root,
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
    root,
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
    root,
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

  return root
}
