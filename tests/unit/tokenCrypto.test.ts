import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { decryptLocalToken, encryptLocalToken } from '../../src/main/tokenCrypto'

describe('local token encryption', () => {
  it('round-trips a token', () => {
    const key = randomBytes(32)
    const record = encryptLocalToken('github_pat_example', key)
    expect(record.mode).toBe('local')
    expect(record.value).not.toContain('github_pat_example')
    expect(decryptLocalToken(record, key)).toBe('github_pat_example')
  })

  it('uses a fresh IV for every encryption', () => {
    const key = randomBytes(32)
    const first = encryptLocalToken('same token', key)
    const second = encryptLocalToken('same token', key)
    expect(first.iv).not.toBe(second.iv)
    expect(first.value).not.toBe(second.value)
  })

  it('rejects a tampered record and the wrong key', () => {
    const key = randomBytes(32)
    const record = encryptLocalToken('secret', key)
    expect(() =>
      decryptLocalToken({ ...record, tag: Buffer.alloc(16).toString('base64') }, key)
    ).toThrow()
    expect(() => decryptLocalToken(record, randomBytes(32))).toThrow()
  })

  it('requires a 32-byte key', () => {
    expect(() => encryptLocalToken('secret', randomBytes(16))).toThrow(/32 bytes/)
  })
})
