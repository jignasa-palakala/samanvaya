import { ArrowRight, Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthLayout } from '../../components/auth/AuthLayout'
import { PasswordField } from '../../components/auth/PasswordField'
import { PasswordStrength } from '../../components/auth/PasswordStrength'
import { getApiError } from '../../services/api'
import { authService } from '../../services/auth'
import { getPasswordStrength } from '../../types/auth'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [complete, setComplete] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!token) {
      setError('This password reset link is incomplete. Request a new one.')
      return
    }
    if (getPasswordStrength(password).score < 4) {
      setError('Use at least 10 characters and mix at least three character types.')
      return
    }
    if (confirmPassword !== password) {
      setError('Your passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await authService.resetPassword(token, password)
      setComplete(true)
      window.setTimeout(() => navigate('/login', { replace: true }), 1400)
    } catch (requestError) {
      setError(getApiError(requestError, 'We could not update your password. Request a new reset link.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <div className="form-heading">
        <span className="form-kicker">A FRESH START</span>
        <h2>Choose a new password</h2>
        <p>Make it strong, memorable, and just for you.</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <PasswordField id="reset-password" label="New password" value={password} onChange={setPassword} autoComplete="new-password" />
          <div className="password-hint">
            <PasswordStrength password={password} />
            <span className="hint-copy">10+ characters, with a mix of character types</span>
          </div>
        </div>
        <PasswordField id="reset-confirm-password" label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" />
        {error && <p className="form-error" role="alert">{error}</p>}
        {complete && <p className="form-success" role="status"><Check size={17} /> Password changed. Returning to sign in…</p>}
        <button className="primary-button" type="submit" disabled={submitting || complete}>
          {submitting ? <><span className="button-spinner" /> Updating password</> : <>Update password <ArrowRight size={17} /></>}
        </button>
      </form>
      {!token && <p className="form-switch">Need a new link? <Link to="/forgot-password">Request password reset</Link></p>}
    </AuthLayout>
  )
}

export default ResetPasswordPage
