import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAuthenticatedUser, parseRepoUrl, validateRepo } from '../../src/main/github'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('GitHub API', () => {
  it('validates a repository with the expected endpoint and headers', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        name: 'notes',
        full_name: 'octocat/notes',
        private: true,
        default_branch: 'main',
        html_url: 'https://github.com/octocat/notes',
        owner: { login: 'octocat' },
        permissions: { push: true }
      })
    )
    vi.stubGlobal('fetch', fetchMock)

    const info = await validateRepo('https://github.com/octocat/notes', 'secret-token')
    expect(info).toMatchObject({
      owner: 'octocat',
      repo: 'notes',
      fullName: 'octocat/notes',
      private: true,
      defaultBranch: 'main',
      canPush: true
    })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.github.com/repos/octocat/notes')
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer secret-token',
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    })
  })

  it('treats a repo without a permissions block as pushable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          name: 'notes',
          full_name: 'octocat/notes',
          private: false,
          default_branch: 'main',
          html_url: 'https://github.com/octocat/notes',
          owner: { login: 'octocat' }
        })
      )
    )
    const info = await validateRepo('octocat/notes', 'token')
    expect(info.canPush).toBe(true)
  })

  it('turns GitHub auth failures into actionable messages', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: 'Bad credentials' }, 401))
    )
    await expect(validateRepo('octocat/notes', 'bad')).rejects.toThrow(/rejected this token/)

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: 'Resource not accessible' }, 403))
    )
    await expect(validateRepo('octocat/notes', 'bad')).rejects.toThrow(/denied access/)

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: 'Not Found' }, 404))
    )
    await expect(validateRepo('octocat/notes', 'bad')).rejects.toThrow(/Repository not found/)
  })

  it('returns null when the user profile cannot be read', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ message: 'Forbidden' }, 403))
    )
    expect(await getAuthenticatedUser('token')).toBeNull()
  })

  it('normalizes repository URLs', () => {
    expect(parseRepoUrl('git@github.com:octocat/notes.git')).toEqual({
      owner: 'octocat',
      repo: 'notes',
      url: 'https://github.com/octocat/notes.git'
    })
  })
})
