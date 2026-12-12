import { useState } from 'react'
import { useApi } from '@/config/api'
import { updateProfile as updateProfileApi } from '@/api/auth/profile'
import { updateProfileLocal, logout } from '@/utils/data/authStore'
import { AUTH_ACCOUNT, AUTH_PROFILE, AUTH_VALIDATION } from '@/constants/auth/authCopy'
import { PASSWORD_HINT, validatePassword } from '@shared/auth/passwordPolicy.js'
import { AccountPageShell, FormNotice, PasswordField, SubmitButton } from '@/components/auth/shared/AuthFormParts.jsx'
import { navMarketingHome } from '@/utils/routing/appRoute'

/**
 * Full-screen gate after policy upgrade (or admin temp password).
 * Session stays valid; surveys and org data are untouched.
 */
export function MustChangePasswordPage({ session, onSessionUpdate, onLogout }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!currentPassword) {
      setError('Enter your current password to set a new one.')
      return
    }
    const check = validatePassword(password)
    if (!check.ok) { setError(check.error); return }
    if (password !== confirm) { setError(AUTH_VALIDATION.passwordsMismatch); return }

    setLoading(true)
    try {
      const body = { currentPassword, newPassword: password }
      if (useApi) {
        const data = await updateProfileApi(body)
        onSessionUpdate?.(data.session)
      } else {
        const result = updateProfileLocal(session.userId, body)
        if (!result.ok) {
          setError(result.error)
          return
        }
        onSessionUpdate?.(result.session)
      }
    } catch (err) {
      setError(err.message || 'Could not update password.')
    } finally {
      setLoading(false)
    }
  }

  const signOut = async () => {
    await logout()
    onLogout?.()
    navMarketingHome()
  }

  return (
    <AccountPageShell
      title={AUTH_ACCOUNT.mustChangeTitle}
      subtitle={AUTH_ACCOUNT.mustChangeSubtitle}
      footer={(
        <p className="text-sm text-ink-500 mt-5">
          <button
            type="button"
            onClick={signOut}
            className="font-semibold text-brand-600 hover:text-brand-700"
          >
            {AUTH_ACCOUNT.backToSignIn}
          </button>
        </p>
      )}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <PasswordField
          label={AUTH_PROFILE.currentPassword}
          value={currentPassword}
          onChange={setCurrentPassword}
          placeholder="Current password"
          autoFocus
          autoComplete="current-password"
        />
        <PasswordField
          label={AUTH_ACCOUNT.newPassword}
          value={password}
          onChange={setPassword}
          hint={PASSWORD_HINT}
        />
        <PasswordField
          label={AUTH_ACCOUNT.confirmPassword}
          value={confirm}
          onChange={setConfirm}
          hint={PASSWORD_HINT}
        />
        <FormNotice>{error}</FormNotice>
        <SubmitButton loading={loading}>{AUTH_ACCOUNT.mustChangeButton}</SubmitButton>
      </form>
    </AccountPageShell>
  )
}

export default MustChangePasswordPage
