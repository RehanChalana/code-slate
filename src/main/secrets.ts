import { app, safeStorage } from 'electron'
import { promises as fs } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { join } from 'node:path'
import type { TokenStorageMode } from '../shared/types'
import {
  decryptLocalToken,
  encryptLocalToken,
  type LocalEncryptedToken
} from './tokenCrypto'

/**
 * Tokens are stored per workspace and never written into the workspace or the
 * Git repository. Preferred storage is the OS keychain via safeStorage. When no
 * keychain is available the user can opt into local AES-GCM storage, or keep
 * the token in memory for the current session only.
 */
interface KeychainSecret {
  mode: 'keychain'
  value: string
}

type SecretRecord = KeychainSecret | LocalEncryptedToken
type SecretFile = Record<string, SecretRecord | string>

interface LoadedToken {
  token: string
  mode: TokenStorageMode
}

const sessionTokens = new Map<string, LoadedToken>()

function secretsPath(): string {
  return join(app.getPath('userData'), 'sync-secrets.json')
}

function localKeyPath(): string {
  return join(app.getPath('userData'), 'sync-key.bin')
}

function rootKey(root: string): string {
  return createHash('sha256').update(root).digest('hex')
}

function encryptionAvailable(): boolean {
  try {
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}

async function readSecrets(): Promise<SecretFile> {
  try {
    const raw = await fs.readFile(secretsPath(), 'utf8')
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as SecretFile
  } catch {
    return {}
  }
}

async function writeSecrets(secrets: SecretFile): Promise<void> {
  await fs.mkdir(app.getPath('userData'), { recursive: true })
  await fs.writeFile(secretsPath(), `${JSON.stringify(secrets, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600
  })
}

async function localKey(): Promise<Buffer> {
  await fs.mkdir(app.getPath('userData'), { recursive: true })
  try {
    const key = await fs.readFile(localKeyPath())
    if (key.length !== 32) throw new Error('Local token key is invalid')
    return key
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code !== 'ENOENT') throw error
  }

  const key = randomBytes(32)
  try {
    await fs.writeFile(localKeyPath(), key, { mode: 0o600, flag: 'wx' })
    return key
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    const existing = await fs.readFile(localKeyPath())
    if (existing.length !== 32) throw new Error('Local token key is invalid')
    return existing
  }
}

async function loadToken(root: string): Promise<LoadedToken | null> {
  const key = rootKey(root)
  const cached = sessionTokens.get(key)
  if (cached) return cached

  const secrets = await readSecrets()
  const record = secrets[key]
  if (!record) return null

  // Older versions stored the safeStorage ciphertext directly as a string.
  if (typeof record === 'string') {
    if (!encryptionAvailable()) return null
    try {
      const token = safeStorage.decryptString(Buffer.from(record, 'base64'))
      const loaded = { token, mode: 'keychain' as const }
      sessionTokens.set(key, loaded)
      return loaded
    } catch {
      return null
    }
  }

  if (record.mode === 'keychain') {
    if (!encryptionAvailable()) return null
    try {
      const token = safeStorage.decryptString(Buffer.from(record.value, 'base64'))
      const loaded = { token, mode: 'keychain' as const }
      sessionTokens.set(key, loaded)
      return loaded
    } catch {
      return null
    }
  }

  if (record.mode === 'local') {
    try {
      const value = await localKey()
      const token = decryptLocalToken(record, value)
      const loaded = { token, mode: 'local' as const }
      sessionTokens.set(key, loaded)
      return loaded
    } catch {
      return null
    }
  }

  return null
}

export function canPersistToken(): boolean {
  return encryptionAvailable()
}

export async function saveToken(
  root: string,
  token: string,
  remember: boolean
): Promise<TokenStorageMode> {
  const key = rootKey(root)
  const secrets = await readSecrets()

  if (encryptionAvailable()) {
    try {
      secrets[key] = {
        mode: 'keychain',
        value: safeStorage.encryptString(token).toString('base64')
      }
      await writeSecrets(secrets)
      sessionTokens.set(key, { token, mode: 'keychain' })
      return 'keychain'
    } catch {
      // Fall through to local/session storage.
    }
  }

  if (remember) {
    try {
      const value = await localKey()
      secrets[key] = encryptLocalToken(token, value)
      await writeSecrets(secrets)
      sessionTokens.set(key, { token, mode: 'local' })
      return 'local'
    } catch {
      // Fall through to session storage.
    }
  }

  if (key in secrets) {
    delete secrets[key]
    await writeSecrets(secrets)
  }
  sessionTokens.set(key, { token, mode: 'session' })
  return 'session'
}

export async function getToken(root: string): Promise<string | null> {
  return (await loadToken(root))?.token ?? null
}

export async function getTokenMode(root: string): Promise<TokenStorageMode | null> {
  return (await loadToken(root))?.mode ?? null
}

export async function hasToken(root: string): Promise<boolean> {
  return (await loadToken(root)) !== null
}

export async function deleteToken(root: string): Promise<void> {
  const key = rootKey(root)
  sessionTokens.delete(key)
  const secrets = await readSecrets()
  if (!(key in secrets)) return
  delete secrets[key]
  await writeSecrets(secrets)
}
