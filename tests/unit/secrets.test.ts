import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  userData: '',
  keychainAvailable: false
}))

vi.mock('electron', () => ({
  app: {
    getPath: () => mocks.userData
  },
  safeStorage: {
    isEncryptionAvailable: () => mocks.keychainAvailable,
    encryptString: (value: string) => Buffer.from(`encrypted:${value}`, 'utf8'),
    decryptString: (value: Buffer) => value.toString('utf8').replace(/^encrypted:/, '')
  }
}))

async function loadSecrets(): Promise<typeof import('../../src/main/secrets')> {
  vi.resetModules()
  return import('../../src/main/secrets')
}

describe('token storage', () => {
  let root: string

  beforeEach(async () => {
    mocks.userData = await fs.mkdtemp(join(tmpdir(), 'codeslate-secrets-'))
    mocks.keychainAvailable = false
    root = join(mocks.userData, 'workspace')
    await fs.mkdir(root, { recursive: true })
  })

  afterEach(async () => {
    await fs.rm(mocks.userData, { recursive: true, force: true })
  })

  it('persists an opted-in local token across a restart without a keychain', async () => {
    const first = await loadSecrets()
    expect(await first.saveToken(root, 'github_pat_local', true)).toBe('local')

    const raw = await fs.readFile(join(mocks.userData, 'sync-secrets.json'), 'utf8')
    expect(raw).not.toContain('github_pat_local')

    const second = await loadSecrets()
    expect(await second.getToken(root)).toBe('github_pat_local')
    expect(await second.getTokenMode(root)).toBe('local')
  })

  it('does not persist a token when the user does not opt in', async () => {
    const first = await loadSecrets()
    expect(await first.saveToken(root, 'github_pat_session', false)).toBe('session')

    const second = await loadSecrets()
    expect(await second.getToken(root)).toBeNull()
    expect(await second.getTokenMode(root)).toBeNull()
  })

  it('uses the keychain when it is available', async () => {
    mocks.keychainAvailable = true
    const first = await loadSecrets()
    expect(await first.saveToken(root, 'github_pat_keychain', false)).toBe('keychain')

    const second = await loadSecrets()
    expect(await second.getToken(root)).toBe('github_pat_keychain')
    expect(await second.getTokenMode(root)).toBe('keychain')
  })

  it('removes a previously remembered token when the user opts out', async () => {
    const first = await loadSecrets()
    await first.saveToken(root, 'github_pat_old', true)

    const second = await loadSecrets()
    expect(await second.saveToken(root, 'github_pat_new', false)).toBe('session')

    const third = await loadSecrets()
    expect(await third.getToken(root)).toBeNull()
  })

  it('deletes a remembered token', async () => {
    const first = await loadSecrets()
    await first.saveToken(root, 'github_pat_delete', true)
    await first.deleteToken(root)

    const second = await loadSecrets()
    expect(await second.getToken(root)).toBeNull()
  })
})
