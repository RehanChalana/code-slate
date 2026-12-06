import { spawnSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import git from 'isomorphic-git'
import * as nodeFs from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  addRemote,
  cloneRepo,
  commitAll,
  currentBranch,
  ensureRepoFiles,
  fetchRemote,
  initRepo,
  keepLocalAsMerge,
  keepRemote,
  localHead,
  mergeRemote,
  pushRemote,
  relation,
  remoteHasCommits,
  remoteHead
} from '../../src/main/git'
import { parseRepoUrl } from '../../src/main/github'
import { startGitServer, type TestGitServer } from './gitServer'

const author = { name: 'Test User', email: 'test@example.com' }

async function write(root: string, rel: string, content: string): Promise<void> {
  const path = join(root, rel)
  await fs.mkdir(join(path, '..'), { recursive: true })
  await fs.writeFile(path, content, 'utf8')
}

async function bareRepo(path: string): Promise<void> {
  await git.init({ fs: nodeFs, dir: path, bare: true })
}

describe('parseRepoUrl', () => {
  it('accepts HTTPS, SSH, and owner/repo forms', () => {
    expect(parseRepoUrl('https://github.com/octocat/notes').url).toBe(
      'https://github.com/octocat/notes.git'
    )
    expect(parseRepoUrl('https://github.com/octocat/notes.git').repo).toBe('notes')
    expect(parseRepoUrl('git@github.com:octocat/notes.git').owner).toBe('octocat')
    expect(parseRepoUrl('octocat/notes').repo).toBe('notes')
    expect(parseRepoUrl('  https://github.com/octocat/notes/  ').owner).toBe('octocat')
  })

  it('rejects other hosts and malformed input', () => {
    expect(() => parseRepoUrl('https://gitlab.com/octocat/notes')).toThrow(/github\.com/)
    expect(() => parseRepoUrl('https://github.com/octocat')).toThrow(/repository URL/)
    expect(() => parseRepoUrl('')).toThrow(/repository URL/)
  })
})

describe('Git engine', () => {
  let root: string
  let remote: string
  let remoteUrl: string
  let work: string
  let server: TestGitServer

  beforeEach(async () => {
    root = await fs.mkdtemp(join(tmpdir(), 'codeslate-sync-'))
    remote = join(root, 'remote.git')
    work = join(root, 'work')
    await bareRepo(remote)
    spawnSync('git', ['--git-dir', remote, 'symbolic-ref', 'HEAD', 'refs/heads/main'])
    spawnSync('git', ['--git-dir', remote, 'config', 'http.receivepack', 'true'])
    server = await startGitServer(root)
    remoteUrl = `${server.url}/remote.git`
    await fs.mkdir(work, { recursive: true })
    await initRepo(work, 'main')
    await ensureRepoFiles(work, true)
    await addRemote(work, remoteUrl)
    await write(work, 'Notes/hello.md', '# Hello\n\nfirst version\n')
    await write(work, '.codeslate/config.json', '{"name":"test"}\n')
  })

  afterEach(async () => {
    await server.close()
    await fs.rm(root, { recursive: true, force: true })
  })

  it('commits the workspace, excludes .codeslate, and pushes to a remote', async () => {
    const commit = await commitAll(work, author)
    expect(commit).not.toBeNull()
    expect(commit?.changed).toContain('Notes/hello.md')
    expect(commit?.changed.some((path) => path.startsWith('.codeslate'))).toBe(false)

    const files = await git.listFiles({ fs: nodeFs, dir: work })
    expect(files).toContain('Notes/hello.md')
    expect(files).not.toContain('.codeslate/config.json')

    expect(await remoteHasCommits(remoteUrl, 'token')).toBe(false)
    await pushRemote(work, 'token', 'main')
    expect(await remoteHasCommits(remoteUrl, 'token')).toBe(true)
    expect((await relation(work, 'main')).relation).toBe('equal')
  })

  it('clones, pulls fast-forward changes, and pushes local changes back', async () => {
    await commitAll(work, author)
    await pushRemote(work, 'token', 'main')

    const cloneDir = join(root, 'clone')
    await fs.mkdir(cloneDir)
    await cloneRepo(cloneDir, remoteUrl, 'token')
    expect(await currentBranch(cloneDir)).toBe('main')
    expect(await fs.readFile(join(cloneDir, 'Notes/hello.md'), 'utf8')).toContain('first version')

    await write(work, 'Notes/hello.md', '# Hello\n\nfrom the first machine\n')
    await commitAll(work, author)
    await pushRemote(work, 'token', 'main')

    await fetchRemote(cloneDir, 'token', 'main')
    expect((await relation(cloneDir, 'main')).relation).toBe('behind')
    await mergeRemote(cloneDir, 'main', author)
    expect(await fs.readFile(join(cloneDir, 'Notes/hello.md'), 'utf8')).toContain(
      'from the first machine'
    )

    await write(cloneDir, 'Notes/other.md', '# Other\n\nfrom the second machine\n')
    await commitAll(cloneDir, author)
    await pushRemote(cloneDir, 'token', 'main')

    await fetchRemote(work, 'token', 'main')
    expect((await relation(work, 'main')).relation).toBe('behind')
    await mergeRemote(work, 'main', author)
    expect(await fs.readFile(join(work, 'Notes/other.md'), 'utf8')).toContain(
      'from the second machine'
    )
  })

  it('merges divergent edits to different files', async () => {
    await commitAll(work, author)
    await pushRemote(work, 'token', 'main')

    const cloneDir = join(root, 'clone')
    await fs.mkdir(cloneDir)
    await cloneRepo(cloneDir, remoteUrl, 'token')

    await write(work, 'Notes/first.md', '# First\n\nfrom machine one\n')
    await commitAll(work, author)
    await pushRemote(work, 'token', 'main')

    await write(cloneDir, 'Notes/second.md', '# Second\n\nfrom machine two\n')
    await commitAll(cloneDir, author)
    await fetchRemote(cloneDir, 'token', 'main')
    expect((await relation(cloneDir, 'main')).relation).toBe('diverged')

    await mergeRemote(cloneDir, 'main', author)
    expect(await fs.readFile(join(cloneDir, 'Notes/first.md'), 'utf8')).toContain(
      'from machine one'
    )
    expect(await fs.readFile(join(cloneDir, 'Notes/second.md'), 'utf8')).toContain(
      'from machine two'
    )
    await pushRemote(cloneDir, 'token', 'main')

    const verify = join(root, 'verify')
    await fs.mkdir(verify)
    await cloneRepo(verify, remoteUrl, 'token')
    expect(await fs.readFile(join(verify, 'Notes/first.md'), 'utf8')).toContain('from machine one')
    expect(await fs.readFile(join(verify, 'Notes/second.md'), 'utf8')).toContain('from machine two')
  })

  it('aborts on conflicting edits without touching the working tree', async () => {
    await commitAll(work, author)
    await pushRemote(work, 'token', 'main')

    const cloneDir = join(root, 'clone')
    await fs.mkdir(cloneDir)
    await cloneRepo(cloneDir, remoteUrl, 'token')

    await write(work, 'Notes/hello.md', '# Hello\n\nlocal version\n')
    await commitAll(work, author)
    await pushRemote(work, 'token', 'main')

    await write(cloneDir, 'Notes/hello.md', '# Hello\n\ngithub version\n')
    await commitAll(cloneDir, author)
    await fetchRemote(cloneDir, 'token', 'main')
    expect((await relation(cloneDir, 'main')).relation).toBe('diverged')

    let failed = false
    try {
      await mergeRemote(cloneDir, 'main', author)
    } catch (error) {
      failed = true
      const name = error instanceof Error ? error.name : ''
      expect(['MergeConflictError', 'MergeNotSupportedError']).toContain(name)
    }
    expect(failed).toBe(true)
    expect(await fs.readFile(join(cloneDir, 'Notes/hello.md'), 'utf8')).toContain(
      'github version'
    )
  })

  it('can keep the local version as a merge commit and push it', async () => {
    await commitAll(work, author)
    await pushRemote(work, 'token', 'main')

    const cloneDir = join(root, 'clone')
    await fs.mkdir(cloneDir)
    await cloneRepo(cloneDir, remoteUrl, 'token')

    await write(work, 'Notes/hello.md', '# Hello\n\nlocal version\n')
    await commitAll(work, author)
    await pushRemote(work, 'token', 'main')

    await write(cloneDir, 'Notes/hello.md', '# Hello\n\ngithub version\n')
    await commitAll(cloneDir, author)
    await fetchRemote(cloneDir, 'token', 'main')
    const remoteOid = await remoteHead(cloneDir, 'main')
    expect(remoteOid).toBeTruthy()

    await keepLocalAsMerge(cloneDir, 'main', remoteOid as string, author)
    await pushRemote(cloneDir, 'token', 'main')

    const verify = join(root, 'verify')
    await fs.mkdir(verify)
    await cloneRepo(verify, remoteUrl, 'token')
    expect(await fs.readFile(join(verify, 'Notes/hello.md'), 'utf8')).toContain('github version')
  })

  it('can keep the GitHub version and preserve the local commit in a backup branch', async () => {
    await commitAll(work, author)
    await pushRemote(work, 'token', 'main')

    const cloneDir = join(root, 'clone')
    await fs.mkdir(cloneDir)
    await cloneRepo(cloneDir, remoteUrl, 'token')

    await write(work, 'Notes/hello.md', '# Hello\n\nremote wins\n')
    await commitAll(work, author)
    await pushRemote(work, 'token', 'main')

    await write(cloneDir, 'Notes/hello.md', '# Hello\n\nlocal loses\n')
    await write(cloneDir, 'Notes/local-only.md', '# Only here\n')
    await commitAll(cloneDir, author)
    await fetchRemote(cloneDir, 'token', 'main')
    const remoteOid = await remoteHead(cloneDir, 'main')
    const localOid = await localHead(cloneDir)
    expect(remoteOid).toBeTruthy()

    await keepRemote(cloneDir, 'main', remoteOid as string)
    expect(await localHead(cloneDir)).toBe(remoteOid)
    expect(await fs.readFile(join(cloneDir, 'Notes/hello.md'), 'utf8')).toContain('remote wins')
    await expect(fs.stat(join(cloneDir, 'Notes/local-only.md'))).rejects.toThrow()

    const branches = await git.listBranches({ fs: nodeFs, dir: cloneDir })
    expect(branches.some((branch) => branch.startsWith('codeslate-backup-'))).toBe(true)
    expect(localOid).not.toBe(remoteOid)
  })

  it('commits nothing when there are no changes', async () => {
    expect(await commitAll(work, author)).not.toBeNull()
    expect(await commitAll(work, author)).toBeNull()
  })
})
