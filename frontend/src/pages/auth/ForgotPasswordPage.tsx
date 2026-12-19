import { ArrowLeft, ArrowRight, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AuthLayout } from '../../components/auth/AuthLayout'
import { getApiError } from '../../services/api'
import { authService } from '../../services/auth'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [resetUrl, setResetUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    setResetUrl('')
    setSubmitting(true)
    try {
      const result = await authService.forgotPassword(email.trim())
      setMessage(result.message)
      if (result.reset_url) setResetUrl(result.reset_url)
    } catch (requestError) {
      setError(getApiError(requestError, 'We could not start a password reset. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <div className="form-heading">
        <span className="form-kicker">A LITTLE RESET</span>
        <h2>Forgot your password?</h2>
        <p>Enter the email linked to your account and we’ll help you get back in.</p>
      </div>
      {message ? (
        <div className="reset-notice" role="status">
          <span className="notice-icon"><Mail size={21} /></span>
          <p>{message}</p>
          {resetUrl && <a className="reset-link" href={resetUrl}>Continue to choose a new password <ArrowRight size={16} /></a>}
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="forgot-email">Email address</label>
            <div className="input-shell">
              <Mail className="field-icon" size={17} aria-hidden="true" />
              <input id="forgot-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </div>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button" type="submit" disabled={submitting}>
            {submitting ? <><span className="button-spinner" /> Sending instructions</> : <>Send reset instructions <ArrowRight size={17} /></>}
          </button>
        </form>
      )}
      <p className="form-switch"><Link to="/login"><ArrowLeft size={15} /> Back to sign in</Link></p>
    </AuthLayout>
  )
}

export default ForgotPasswordPage
