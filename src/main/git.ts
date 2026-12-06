import git from 'isomorphic-git'
import http from 'isomorphic-git/http/node'
import * as nodeFs from 'node:fs'
import { promises as fs } from 'node:fs'
import { hostname } from 'node:os'
import { join, resolve, sep } from 'node:path'
import type { SyncRelation } from '../shared/types'

export interface GitAuthor {
  name: string
  email: string
}

export interface CommitOutcome {
  oid: string
  changed: string[]
}

const REMOTE = 'origin'
const EXCLUDED_EXACT = new Set(['.DS_Store', 'Thumbs.db'])
const EXCLUDED_DIRS = new Set([
  '.git',
  '.codeslate',
  'node_modules',
  'out',
  'release',
  'dist',
  '.cache',
  '.vite',
  '.next'
])

// GitHub accepts a personal access token as the Basic Auth username with an
// empty password, which works for both classic and fine-grained tokens.
function auth(token: string): { username: string } {
  return { username: token }
}

function isExcludedPath(filepath: string): boolean {
  const parts = filepath.split('/')
  if (parts.some((part) => EXCLUDED_DIRS.has(part))) return true
  const base = parts[parts.length - 1] ?? ''
  if (EXCLUDED_EXACT.has(base)) return true
  if (/\.tmp-\d+-\d+$/.test(base)) return true
  return false
}

function insideWorkspace(dir: string, filepath: string): string {
  const root = resolve(dir)
  const absolute = resolve(root, filepath)
  const prefix = root.endsWith(sep) ? root : `${root}${sep}`
  if (absolute !== root && !absolute.startsWith(prefix)) {
    throw new Error('Refusing to write outside the workspace')
  }
  return absolute
}

function errorCode(error: unknown): string {
  return typeof error === 'object' && error && 'code' in error
    ? String((error as { code?: unknown }).code)
    : ''
}

function errorStatus(error: unknown): number {
  if (typeof error !== 'object' || !error) return 0
  const data = (error as { data?: { statusCode?: unknown } }).data
  return typeof data?.statusCode === 'number' ? data.statusCode : 0
}

export function isNotFoundError(error: unknown): boolean {
  const code = errorCode(error)
  if (code === 'NotFoundError') return true
  if (errorStatus(error) === 404) return true
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  return message.includes('not found') || message.includes('no commits')
}

export async function isGitRepo(dir: string): Promise<boolean> {
  try {
    const stat = await fs.lstat(join(dir, '.git'))
    return stat.isDirectory() || stat.isFile()
  } catch {
    return false
  }
}

export async function initRepo(dir: string, branch: string): Promise<void> {
  await git.init({ fs: nodeFs, dir, defaultBranch: branch, noHooks: true })
}

export async function ensureRepoFiles(dir: string, isNew: boolean): Promise<void> {
  if (isNew) {
    const gitignore = join(dir, '.gitignore')
    const attributes = join(dir, '.gitattributes')
    const exists = async (path: string): Promise<boolean> =>
      fs.access(path).then(
        () => true,
        () => false
      )
    if (!(await exists(gitignore))) {
      await fs.writeFile(
        gitignore,
        [
          '.codeslate/',
          'node_modules/',
          'out/',
          'release/',
          'dist/',
          '.cache/',
          '.vite/',
          '.next/',
          '*.tmp-*',
          '.DS_Store',
          'Thumbs.db',
          ''
        ].join('\n'),
        'utf8'
      )
    }
    if (!(await exists(attributes))) {
      await fs.writeFile(attributes, '* text=auto eol=lf\n*.md text eol=lf\n', 'utf8')
    }
  }

  const infoDir = join(dir, '.git', 'info')
  await fs.mkdir(infoDir, { recursive: true })
  const excludePath = join(infoDir, 'exclude')
  const existing = await fs.readFile(excludePath, 'utf8').catch(() => '')
  const lines = new Set(
    existing
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  )
  const needed = [
    '.codeslate/',
    'node_modules/',
    'out/',
    'release/',
    'dist/',
    '.cache/',
    '.vite/',
    '.next/',
    '*.tmp-*',
    '.DS_Store',
    'Thumbs.db'
  ].filter((entry) => !lines.has(entry))
  if (needed.length > 0) {
    const prefix = existing && !existing.endsWith('\n') ? '\n' : ''
    await fs.appendFile(excludePath, `${prefix}${needed.join('\n')}\n`, 'utf8')
  }
}

export async function currentBranch(dir: string): Promise<string> {
  try {
    return (await git.currentBranch({ fs: nodeFs, dir, fullname: false })) ?? 'main'
  } catch {
    return 'main'
  }
}

export async function localHead(dir: string): Promise<string | null> {
  try {
    return await git.resolveRef({ fs: nodeFs, dir, ref: 'HEAD' })
  } catch {
    return null
  }
}

export async function remoteHead(dir: string, branch: string): Promise<string | null> {
  try {
    return await git.resolveRef({ fs: nodeFs, dir, ref: `refs/remotes/${REMOTE}/${branch}` })
  } catch {
    return null
  }
}

export async function remoteUrl(dir: string): Promise<string | null> {
  try {
    const value = await git.getConfig({ fs: nodeFs, dir, path: `remote.${REMOTE}.url` })
    return typeof value === 'string' ? value : null
  } catch {
    return null
  }
}

export async function addRemote(dir: string, url: string): Promise<void> {
  const existing = await remoteUrl(dir)
  if (existing && existing !== url) {
    throw new Error('This workspace is already linked to a different Git remote')
  }
  if (!existing) {
    await git.addRemote({ fs: nodeFs, dir, remote: REMOTE, url })
  }
}

export async function removeRemote(dir: string, url: string): Promise<void> {
  try {
    if ((await remoteUrl(dir)) !== url) return
    await git.deleteRemote({ fs: nodeFs, dir, remote: REMOTE })
  } catch {
    // Disconnecting should succeed even if the repository is already gone.
  }
}

export async function remoteHasCommits(url: string, token: string): Promise<boolean> {
  try {
    const info = await git.getRemoteInfo({
      http,
      url,
      onAuth: () => auth(token)
    })
    const refs = info.refs && typeof info.refs === 'object' ? info.refs : {}
    const heads = refs.heads
      ? Object.keys(refs.heads)
      : info.heads
        ? Object.keys(info.heads)
        : []
    const tags = refs.tags ? Object.keys(refs.tags) : info.tags ? Object.keys(info.tags) : []
    return heads.length > 0 || tags.length > 0
  } catch (error) {
    if (isNotFoundError(error)) return false
    throw error
  }
}

async function stageChanges(dir: string): Promise<string[]> {
  const matrix = await git.statusMatrix({ fs: nodeFs, dir, ignored: false })
  const changed: string[] = []
  for (const [filepath, head, workdir, stage] of matrix) {
    if (isExcludedPath(filepath)) continue
    if (workdir === 0) {
      if (head !== 0 || stage !== 0) {
        await git.remove({ fs: nodeFs, dir, filepath })
        changed.push(filepath)
      }
      continue
    }
    if (head === 1 && workdir === 1 && stage === 1) continue
    await git.add({ fs: nodeFs, dir, filepath })
    changed.push(filepath)
  }
  return changed
}

export function commitMessage(changed: string[]): string {
  const list = changed.slice(0, 20).map((path) => `- ${path}`)
  if (changed.length > 20) list.push(`- …and ${changed.length - 20} more`)
  return [
    `Code Slate backup from ${hostname()}`,
    `${new Date().toISOString()}`,
    '',
    `${changed.length} file${changed.length === 1 ? '' : 's'} changed`,
    ...list
  ].join('\n')
}

export async function commitAll(dir: string, author: GitAuthor): Promise<CommitOutcome | null> {
  const changed = await stageChanges(dir)
  if (changed.length === 0) return null
  const oid = await git.commit({
    fs: nodeFs,
    dir,
    message: commitMessage(changed),
    author,
    committer: author
  })
  return { oid, changed }
}

export async function fetchRemote(dir: string, token: string, branch: string): Promise<void> {
  await git.fetch({
    fs: nodeFs,
    http,
    dir,
    remote: REMOTE,
    ref: branch,
    singleBranch: true,
    onAuth: () => auth(token)
  })
}

export async function relation(
  dir: string,
  branch: string
): Promise<{ relation: SyncRelation; local: string | null; remote: string | null }> {
  const local = await localHead(dir)
  const remote = await remoteHead(dir, branch)
  if (!local && !remote) return { relation: 'equal', local, remote }
  if (!local) return { relation: 'behind', local, remote }
  if (!remote) return { relation: 'ahead', local, remote }
  if (local === remote) return { relation: 'equal', local, remote }
  try {
    if (await git.isDescendent({ fs: nodeFs, dir, oid: remote, ancestor: local })) {
      return { relation: 'behind', local, remote }
    }
    if (await git.isDescendent({ fs: nodeFs, dir, oid: local, ancestor: remote })) {
      return { relation: 'ahead', local, remote }
    }
  } catch {
    // Fall through to diverged.
  }
  return { relation: 'diverged', local, remote }
}

export async function mergeRemote(
  dir: string,
  branch: string,
  author: GitAuthor
): Promise<void> {
  await git.merge({
    fs: nodeFs,
    dir,
    ours: branch,
    theirs: `refs/remotes/${REMOTE}/${branch}`,
    author,
    committer: author,
    message: `Merge GitHub backup into ${branch}`,
    fastForward: true,
    abortOnConflict: true,
    allowUnrelatedHistories: false
  })
  // merge updates refs and the index; pull also checks out the working tree.
  await git.checkout({ fs: nodeFs, dir, ref: branch, force: true })
}

export async function pushRemote(dir: string, token: string, branch: string): Promise<void> {
  const result = await git.push({
    fs: nodeFs,
    http,
    dir,
    remote: REMOTE,
    ref: branch,
    onAuth: () => auth(token)
  })
  if (!result.ok) {
    throw new Error(result.error || 'GitHub rejected the push')
  }
}

export async function keepLocalAsMerge(
  dir: string,
  branch: string,
  remoteOid: string,
  author: GitAuthor
): Promise<string> {
  const local = await localHead(dir)
  if (!local) throw new Error('There is no local commit to keep')
  return git.commit({
    fs: nodeFs,
    dir,
    message: `Resolve backup conflict on ${branch}: keep local files`,
    author,
    committer: author,
    parent: [local, remoteOid]
  })
}

export async function keepRemote(
  dir: string,
  branch: string,
  remoteOid: string
): Promise<void> {
  const local = await localHead(dir)
  if (local) {
    const backupRef = `refs/heads/codeslate-backup-${new Date()
      .toISOString()
      .replace(/[:.]/g, '-')}`
    await git.writeRef({ fs: nodeFs, dir, ref: backupRef, value: local, force: true })
    try {
      const localFiles = await git.listFiles({ fs: nodeFs, dir, ref: local })
      const remoteFiles = new Set(await git.listFiles({ fs: nodeFs, dir, ref: remoteOid }))
      for (const filepath of localFiles) {
        if (remoteFiles.has(filepath)) continue
        if (isExcludedPath(filepath)) continue
        await fs.rm(insideWorkspace(dir, filepath), { force: true })
      }
    } catch {
      // If the tree cannot be listed, checkout below still restores tracked files.
    }
  }
  await git.writeRef({
    fs: nodeFs,
    dir,
    ref: `refs/heads/${branch}`,
    value: remoteOid,
    force: true
  })
  await git.checkout({ fs: nodeFs, dir, ref: branch, force: true })
}

export async function cloneRepo(dir: string, url: string, token: string): Promise<void> {
  await git.clone({
    fs: nodeFs,
    http,
    dir,
    url,
    singleBranch: true,
    noHooks: true,
    onAuth: () => auth(token)
  })
}

export function gitErrorInfo(error: unknown): {
  name: string
  message: string
  status: number
  filepaths: string[]
} {
  const name = error instanceof Error ? error.name : 'Error'
  const message = error instanceof Error ? error.message : String(error)
  const data = (error as { data?: { filepaths?: unknown } })?.data
  const filepaths =
    data && Array.isArray(data.filepaths)
      ? data.filepaths.filter((entry): entry is string => typeof entry === 'string')
      : []
  return { name, message, status: errorStatus(error), filepaths }
}
