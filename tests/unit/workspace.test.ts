import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Workspace } from '../../src/main/workspace'

async function write(root: string, rel: string, content: string): Promise<void> {
  const path = join(root, rel)
  await fs.mkdir(join(path, '..'), { recursive: true })
  await fs.writeFile(path, content, 'utf8')
}

const welcome = `---
type: note
title: Welcome
tags:
  - meta
  - getting-started
---

# Welcome

Start with [[Architecture]].
`

const architecture = `# Architecture

The emulator has a memory, a CPU, and a display.
`

const project = `---
type: project
title: Octoman
status: active
---

# Octoman
`

const task = `---
id: task-001
type: task
title: Implement SCHIP
status: in-progress
priority: high
due: 2026-11-10
project: Octoman
tags:
  - golang
custom_field: keep-me
---

# Implement SCHIP

Body text that must survive a status change.

- [ ] high resolution mode
`

const snippet = `---
type: snippet
title: Fetch retry
language: typescript
tags:
  - network
---

# Fetch retry

~~~ts
export const retry = 3
~~~
`

describe('Workspace', () => {
  let root: string
  let workspace: Workspace

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), 'codeslate-test-'))
    await write(root, 'Notes/Welcome.md', welcome)
    await write(root, 'Notes/Architecture.md', architecture)
    await write(root, 'Projects/Octoman/project.md', project)
    await write(root, 'Projects/Octoman/Tasks/task-001.md', task)
    await write(root, 'Snippets/fetch.md', snippet)
    workspace = new Workspace()
    await workspace.open(root)
  })

  afterEach(async () => {
    workspace.close()
    await fs.rm(root, { recursive: true, force: true })
  })

  it('indexes markdown files and infers types', () => {
    const docs = workspace.snapshot().docs
    const byPath = Object.fromEntries(docs.map((doc) => [doc.path, doc]))

    expect(byPath['Notes/Welcome.md'].title).toBe('Welcome')
    expect(byPath['Notes/Welcome.md'].tags).toEqual(['meta', 'getting-started'])
    expect(byPath['Notes/Architecture.md'].title).toBe('Architecture')
    expect(byPath['Projects/Octoman/project.md'].type).toBe('project')
    expect(byPath['Projects/Octoman/Tasks/task-001.md'].type).toBe('task')
    expect(byPath['Projects/Octoman/Tasks/task-001.md'].status).toBe('in-progress')
    expect(byPath['Projects/Octoman/Tasks/task-001.md'].priority).toBe('high')
    expect(byPath['Projects/Octoman/Tasks/task-001.md'].due).toBe('2026-11-10')
    expect(byPath['Projects/Octoman/Tasks/task-001.md'].project).toBe('Octoman')
    expect(byPath['Snippets/fetch.md'].type).toBe('snippet')
    expect(byPath['Snippets/fetch.md'].language).toBe('typescript')
  })

  it('returns title, body, and tag search hits', () => {
    expect(workspace.search('welcome')[0]?.path).toBe('Notes/Welcome.md')
    expect(workspace.search('display').some((hit) => hit.path === 'Notes/Architecture.md')).toBe(true)
    expect(workspace.search('network')[0]?.path).toBe('Snippets/fetch.md')
    expect(workspace.search('nothing-matches-this')).toHaveLength(0)
  })

  it('resolves backlinks from wiki links', () => {
    const links = workspace.backlinks('Notes/Architecture.md')
    expect(links.map((link) => link.path)).toContain('Notes/Welcome.md')
    expect(workspace.backlinks('Notes/Welcome.md')).toHaveLength(0)
  })

  it('preserves the body and unknown frontmatter when changing task status', async () => {
    const path = 'Projects/Octoman/Tasks/task-001.md'
    const before = await workspace.readDoc(path)
    const meta = await workspace.updateTaskStatus(path, 'done')
    const after = await workspace.readDoc(path)

    expect(meta.status).toBe('done')
    expect(after.content).toContain('Body text that must survive a status change.')
    expect(after.content).toContain('custom_field: keep-me')
    expect(after.content).not.toBe(before.content)
    expect(workspace.snapshot().docs.find((doc) => doc.path === path)?.status).toBe('done')
  })

  it('detects a conflicting external write', async () => {
    const path = 'Notes/Welcome.md'
    const doc = await workspace.readDoc(path)
    const external = doc.content.replace('Start with', 'Edited elsewhere. Start with')
    await fs.writeFile(join(root, path), external, 'utf8')

    const result = await workspace.saveDoc(path, `${doc.content}\nmine\n`, doc.meta.hash)
    expect(result.ok).toBe(false)
    expect(result.conflict).toBe(true)
    expect(result.diskContent).toBe(external)
  })

  it('saves normally when the base hash still matches', async () => {
    const path = 'Notes/Welcome.md'
    const doc = await workspace.readDoc(path)
    const next = `${doc.content}\nA new line.\n`
    const result = await workspace.saveDoc(path, next, doc.meta.hash)
    expect(result.ok).toBe(true)
    expect(result.meta?.hash).not.toBe(doc.meta.hash)
    const reread = await workspace.readDoc(path)
    expect(reread.content).toBe(next)
  })

  it('creates and deletes documents inside the workspace', async () => {
    const meta = await workspace.createDoc('Inbox/Idea.md', '---\ntype: note\ntitle: Idea\n---\n\n# Idea\n')
    expect(meta.title).toBe('Idea')
    expect(workspace.snapshot().docs.some((doc) => doc.path === 'Inbox/Idea.md')).toBe(true)

    await workspace.deletePath('Inbox/Idea.md')
    expect(workspace.snapshot().docs.some((doc) => doc.path === 'Inbox/Idea.md')).toBe(false)
  })

  it('rejects paths outside the workspace', async () => {
    await expect(workspace.readDoc('../outside.md')).rejects.toThrow()
  })
})
