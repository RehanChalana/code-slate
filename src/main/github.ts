import type { SyncRepoInfo } from '../shared/types'

const API = 'https://api.github.com'
const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const REPO_RE = /^[A-Za-z0-9._-]+$/

export interface GitHubUser {
  id: number
  login: string
  name: string | null
  email: string | null
}

interface RawRepo {
  name: string
  full_name: string
  private: boolean
  default_branch: string | null
  html_url: string
  owner: { login: string }
  permissions?: { push?: boolean; admin?: boolean; maintain?: boolean }
}

export class GitHubApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'GitHubApiError'
    this.status = status
  }
}

export interface ParsedRepoUrl {
  owner: string
  repo: string
  url: string
}

export function parseRepoUrl(input: string): ParsedRepoUrl {
  const trimmed = input.trim().replace(/\/+$/, '')
  if (!trimmed) throw new Error('Enter a GitHub repository URL')

  let path = trimmed
  if (/^git@github\.com:/i.test(path)) {
    path = path.replace(/^git@github\.com:/i, '')
  } else if (/^https?:\/\//i.test(path)) {
    let parsed: URL
    try {
      parsed = new URL(path)
    } catch {
      throw new Error('That does not look like a valid GitHub URL')
    }
    if (parsed.hostname.toLowerCase() !== 'github.com') {
      throw new Error('Only github.com repositories are supported')
    }
    path = parsed.pathname.replace(/^\/+/, '')
  } else if (trimmed.includes('://')) {
    throw new Error('Only HTTPS GitHub URLs are supported')
  }

  const parts = path.split('/').filter(Boolean)
  if (parts.length < 2) {
    throw new Error('Use a repository URL like https://github.com/owner/repo')
  }
  const owner = parts[0]
  const repo = parts[1].replace(/\.git$/i, '')
  if (!OWNER_RE.test(owner) || !REPO_RE.test(repo)) {
    throw new Error('Invalid GitHub owner or repository name')
  }
  return { owner, repo, url: `https://github.com/${owner}/${repo}.git` }
}

async function githubRequest<T>(
  path: string,
  token: string,
  init?: { method?: string; body?: unknown }
): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method: init?.method ?? 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Code-Slate'
    },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body)
  })

  if (!response.ok) {
    let message = response.statusText
    try {
      const body = (await response.json()) as { message?: string }
      if (body.message) message = body.message
    } catch {
      // Keep the status text when the body is not JSON.
    }
    throw new GitHubApiError(response.status, message || 'GitHub request failed')
  }

  return (await response.json()) as T
}

export async function validateRepo(repoUrl: string, token: string): Promise<SyncRepoInfo> {
  const parsed = parseRepoUrl(repoUrl)
  let repo: RawRepo
  try {
    repo = await githubRequest<RawRepo>(
      `/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`,
      token
    )
  } catch (error) {
    if (error instanceof GitHubApiError) {
      if (error.status === 401) {
        throw new Error('GitHub rejected this token. Check that it is copied correctly and has not expired.')
      }
      if (error.status === 403) {
        throw new Error(
          'GitHub denied access. Give the token Contents read/write access to this repository and authorize SSO if needed.'
        )
      }
      if (error.status === 404) {
        throw new Error(
          'Repository not found, or the token does not have access to it. Check the URL and the token’s repository access.'
        )
      }
    }
    throw error
  }
  const canPush =
    repo.permissions?.push === true ||
    repo.permissions?.admin === true ||
    repo.permissions?.maintain === true ||
    repo.permissions === undefined
  if (!canPush) {
    throw new Error('This token does not have permission to push to that repository')
  }
  return {
    owner: parsed.owner,
    repo: parsed.repo,
    fullName: repo.full_name,
    url: repo.html_url,
    private: repo.private,
    defaultBranch: repo.default_branch ?? 'main',
    canPush
  }
}

export async function getAuthenticatedUser(token: string): Promise<GitHubUser | null> {
  try {
    return await githubRequest<GitHubUser>('/user', token)
  } catch {
    return null
  }
}
