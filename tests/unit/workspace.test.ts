import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createStarterWorkspace } from '../../src/main/demo'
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

  it('exposes the Markdown body separately from the raw file', async () => {
    const doc = await workspace.readDoc('Projects/Octoman/Tasks/task-001.md')
    expect(doc.content).toContain('---')
    expect(doc.body).toContain('# Implement SCHIP')
    expect(doc.body).not.toContain('custom_field')
  })

  it('updates task fields through the structured editor API', async () => {
    const path = 'Projects/Octoman/Tasks/task-001.md'
    const meta = await workspace.updateTask(path, {
      title: 'Ship SCHIP',
      status: 'done',
      priority: 'urgent',
      due: '2026-12-31',
      project: 'Phoenix',
      tags: ['golang', 'release'],
      body: 'Updated description.\n\n- [ ] verify the opcodes'
    })

    expect(meta.title).toBe('Ship SCHIP')
    expect(meta.status).toBe('done')
    expect(meta.priority).toBe('urgent')
    expect(meta.due).toBe('2026-12-31')
    expect(meta.project).toBe('Phoenix')
    expect(meta.tags).toEqual(['golang', 'release'])

    const doc = await workspace.readDoc(path)
    expect(doc.content).toContain('custom_field: keep-me')
    expect(doc.content).toContain('id: task-001')
    expect(doc.body).toContain('# Ship SCHIP')
    expect(doc.body).toContain('Updated description.')
    expect(doc.body).toContain('verify the opcodes')
    expect(doc.body).not.toContain('Body text that must survive')
  })

  it('updates a snippet through the structured editor API', async () => {
    const path = 'Snippets/fetch.md'
    const meta = await workspace.updateSnippet(path, {
      title: 'Retry helper',
      language: 'go',
      tags: ['network', 'go'],
      description: 'Retries a request three times.',
      code: 'resp, err := client.Do(req)'
    })

    expect(meta.type).toBe('snippet')
    expect(meta.language).toBe('go')
    expect(meta.tags).toEqual(['network', 'go'])

    const doc = await workspace.readDoc(path)
    expect(doc.body).toContain('# Retry helper')
    expect(doc.body).toContain('Retries a request three times.')
    expect(doc.body).toContain('~~~go')
    expect(doc.body).toContain('client.Do(req)')
    expect(doc.body).not.toContain('export const retry')
  })

  it('creates and deletes documents inside the workspace', async () => {
    const meta = await workspace.createDoc('Inbox/Idea.md', '---\ntype: note\ntitle: Idea\n---\n\n# Idea\n')
    expect(meta.title).toBe('Idea')
    expect(workspace.snapshot().docs.some((doc) => doc.path === 'Inbox/Idea.md')).toBe(true)

    await workspace.deletePath('Inbox/Idea.md')
    expect(workspace.snapshot().docs.some((doc) => doc.path === 'Inbox/Idea.md')).toBe(false)
  })

  it('initializes a new workspace with starter folders and a welcome note', async () => {
    const starterRoot = join(root, 'Starter Workspace')
    await createStarterWorkspace(starterRoot)

    const entries = await fs.readdir(starterRoot)
    expect(entries).toEqual(expect.arrayContaining(['Inbox', 'Notes', 'Projects', 'Snippets']))

    const welcome = await fs.readFile(join(starterRoot, 'Notes/Welcome.md'), 'utf8')
    expect(welcome).toContain('Welcome to Starter Workspace')
    expect(welcome).toContain('type: note')
    expect(welcome).toContain('[[Another note]]')

    const config = JSON.parse(
      await fs.readFile(join(starterRoot, '.codeslate/config.json'), 'utf8')
    ) as { name: string }
    expect(config.name).toBe('Starter Workspace')
  })

  it('renames a note title and keeps the filename in sync', async () => {
    const result = await workspace.renameDocTitle('Notes/Welcome.md', 'Start Here')

    expect(result.meta.path).toBe('Notes/start-here.md')
    expect(result.meta.title).toBe('Start Here')
    expect(result.content).toContain('title: Start Here')
    expect(result.body).toContain('# Start Here')
    await expect(fs.access(join(root, 'Notes/Welcome.md'))).rejects.toThrow()
    expect(await fs.readFile(join(root, 'Notes/start-here.md'), 'utf8')).toContain('Start Here')
  })

  it('adds a suffix when the title filename already exists', async () => {
    await write(root, 'Notes/start-here.md', '# Existing\n')
    const result = await workspace.renameDocTitle('Notes/Welcome.md', 'Start Here')
    expect(result.meta.path).toBe('Notes/start-here-2.md')
    expect(await fs.readFile(join(root, 'Notes/start-here.md'), 'utf8')).toContain('Existing')
  })

  it('keeps project.md at its conventional filename', async () => {
    const result = await workspace.renameDocTitle(
      'Projects/Octoman/project.md',
      'Octoman Reloaded'
    )
    expect(result.meta.path).toBe('Projects/Octoman/project.md')
    expect(result.meta.title).toBe('Octoman Reloaded')
    expect(result.body).toContain('# Octoman Reloaded')
  })

  it('adds frontmatter when renaming a plain Markdown note', async () => {
    await write(root, 'Inbox/Idea.md', '# Idea\n\nSome body.\n')
    const result = await workspace.renameDocTitle('Inbox/Idea.md', 'Better Idea')
    expect(result.meta.path).toBe('Inbox/better-idea.md')
    expect(result.content).toContain('title: Better Idea')
    expect(result.body).toContain('# Better Idea')
    expect(result.body).toContain('Some body.')
  })

  it('imports dropped attachments with safe, unique names', async () => {
    const sourceDir = await fs.mkdtemp(join(tmpdir(), 'codeslate-attachment-'))
    const source = join(sourceDir, 'My Photo.png')
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47])
    await fs.writeFile(source, bytes)

    const first = await workspace.importAttachment(source)
    expect(first.path).toBe('Attachments/My-Photo.png')
    expect(await fs.readFile(join(root, first.path))).toEqual(bytes)

    const second = await workspace.importAttachment(source)
    expect(second.path).toBe('Attachments/My-Photo-2.png')

    await fs.rm(sourceDir, { recursive: true, force: true })
  })

  it('creates notes from templates with placeholder expansion', async () => {
    await write(
      root,
      'Templates/Daily note.md',
      '---\ntype: note\ntitle: Daily note\ntags:\n  - daily\n---\n\n# {{date}}\n\nCreated {{title}} at {{time}}.\n'
    )
    const meta = await workspace.createFromTemplate(
      'Templates/Daily note.md',
      'Daily/2026-12-06.md',
      '2026-12-06'
    )
    expect(meta.title).toBe('2026-12-06')
    expect(meta.tags).toContain('daily')
    const doc = await workspace.readDoc('Daily/2026-12-06.md')
    expect(doc.content).toContain('# 2026-12-06')
    expect(doc.content).toContain('Created 2026-12-06 at')
    expect(doc.content).not.toContain('{{date}}')
    expect(doc.content).not.toContain('{{title}}')
  })

  it('creates tasks from a reusable task template', async () => {
    await write(
      root,
      'Templates/Task.md',
      '---\ntype: task\ntitle: Task\nstatus: todo\npriority: high\ntags:\n  - reusable\n---\n\n# {{title}}\n\n- [ ] step\n'
    )
    const meta = await workspace.createFromTemplate(
      'Templates/Task.md',
      'Inbox/task-new.md',
      'New task'
    )
    expect(meta.type).toBe('task')
    expect(meta.status).toBe('todo')
    expect(meta.priority).toBe('high')
    const doc = await workspace.readDoc('Inbox/task-new.md')
    expect(doc.body).toContain('# New task')
    expect(doc.body).toContain('step')
  })

  it('moves deleted files to trash and restores them', async () => {
    const item = await workspace.deletePath('Notes/Welcome.md')
    expect(item.originalPath).toBe('Notes/Welcome.md')
    expect(workspace.snapshot().docs.some((doc) => doc.path === 'Notes/Welcome.md')).toBe(false)
    expect((await workspace.listTrash()).map((entry) => entry.id)).toContain(item.id)

    const restored = await workspace.restoreTrash(item.id)
    expect(restored.path).toBe('Notes/Welcome.md')
    expect(workspace.snapshot().docs.some((doc) => doc.path === 'Notes/Welcome.md')).toBe(true)
    expect(await workspace.listTrash()).toHaveLength(0)
  })

  it('restores a trashed item beside a new file with the same name', async () => {
    const item = await workspace.deletePath('Notes/Welcome.md')
    await write(root, 'Notes/Welcome.md', '# Replacement\n')
    await workspace.scan()
    const restored = await workspace.restoreTrash(item.id)
    expect(restored.path).toBe('Notes/Welcome-restored.md')
    expect(await fs.readFile(join(root, 'Notes/Welcome.md'), 'utf8')).toContain('Replacement')
  })

  it('can empty the trash', async () => {
    await workspace.deletePath('Notes/Welcome.md')
    expect(await workspace.listTrash()).toHaveLength(1)
    await workspace.emptyTrash()
    expect(await workspace.listTrash()).toHaveLength(0)
  })

  it('rejects an empty title without touching the file', async () => {
    await expect(workspace.renameDocTitle('Notes/Welcome.md', '   ')).rejects.toThrow(/empty/)
    expect(await fs.readFile(join(root, 'Notes/Welcome.md'), 'utf8')).toContain('title: Welcome')
  })

  it('rejects paths outside the workspace', async () => {
    await expect(workspace.readDoc('../outside.md')).rejects.toThrow()
  })
})
