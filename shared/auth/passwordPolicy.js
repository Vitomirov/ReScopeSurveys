/**
 * Password acceptance rules — single source for API and SPA.
 * Composition + length aligned with common enterprise / OWASP ASVS practice.
 */
export const MIN_PASSWORD_LENGTH = 12
export const MAX_PASSWORD_LENGTH = 128

/** Helper text shown under new-password fields. */
export const PASSWORD_HINT =
  'At least 12 characters with upper & lower case, a number, and a special character.'

/**
 * @param {unknown} password
 * @returns {{ ok: true } | { ok: false, error: string }}
 */
export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` }
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, error: `Password must be at most ${MAX_PASSWORD_LENGTH} characters.` }
  }
  if (!/[a-z]/.test(password)) {
    return { ok: false, error: 'Password must include a lowercase letter.' }
  }
  if (!/[A-Z]/.test(password)) {
    return { ok: false, error: 'Password must include an uppercase letter.' }
  }
  if (!/[0-9]/.test(password)) {
    return { ok: false, error: 'Password must include a number.' }
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { ok: false, error: 'Password must include a special character (for example !@#$%).' }
  }
  return { ok: true }
}
