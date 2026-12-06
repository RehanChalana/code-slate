import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

export interface LocalEncryptedToken {
  mode: 'local'
  iv: string
  tag: string
  value: string
}

const ALGORITHM = 'aes-256-gcm'

function assertKey(key: Buffer): void {
  if (key.length !== 32) throw new Error('Local token key must be 32 bytes')
}

export function encryptLocalToken(token: string, key: Buffer): LocalEncryptedToken {
  assertKey(key)
  const iv = randomBytes(12)
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const value = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    mode: 'local',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    value: value.toString('base64')
  }
}

export function decryptLocalToken(record: LocalEncryptedToken, key: Buffer): string {
  assertKey(key)
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(record.iv, 'base64'))
  decipher.setAuthTag(Buffer.from(record.tag, 'base64'))
  return Buffer.concat([
    decipher.update(Buffer.from(record.value, 'base64')),
    decipher.final()
  ]).toString('utf8')
}
