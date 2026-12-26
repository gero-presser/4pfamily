import { describe, expect, it } from 'vitest'
import { PASSWORD_MIN_LENGTH, validatePassword } from './password'

describe('Passwort-Validierung', () => {
  it('akzeptiert übereinstimmende ausreichende Passwörter', () => {
    expect(validatePassword('sicheresPasswort', 'sicheresPasswort')).toBeNull()
  })

  it('fordert die konfigurierte Mindestlänge', () => {
    expect(validatePassword('kurz', 'kurz')).toContain(String(PASSWORD_MIN_LENGTH))
  })

  it('meldet unterschiedliche Passwörter', () => {
    expect(validatePassword('langgenug1', 'anders123')).toBe('Die Passwörter stimmen nicht überein.')
  })
})
