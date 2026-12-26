export const PASSWORD_MIN_LENGTH = 8

export function validatePassword(password: string, confirmation: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Das Passwort muss mindestens ${PASSWORD_MIN_LENGTH} Zeichen lang sein.`
  }
  if (password !== confirmation) {
    return 'Die Passwörter stimmen nicht überein.'
  }
  return null
}
