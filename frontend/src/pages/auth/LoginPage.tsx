import { ArrowRight, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthLayout } from '../../components/auth/AuthLayout'
import { GoogleButton } from '../../components/auth/GoogleButton'
import { PasswordField } from '../../components/auth/PasswordField'
import { useAuth } from '../../contexts/AuthContext'
import { getApiError } from '../../services/api'
import { validateLogin, type FormErrors } from '../../types/auth'

export function LoginPage() {
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [errors, setErrors] = useState<FormErrors>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationErrors = validateLogin(email, password)
    setErrors(validationErrors)
    setFormError('')
    if (Object.keys(validationErrors).length) return
    setSubmitting(true)
    try {
      await signIn({ email: email.trim(), password, remember_me: rememberMe })
      navigate('/dashboard', { replace: true })
    } catch (error) {
      setFormError(getApiError(error, 'We could not sign you in. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <div className="form-heading">
        <span className="form-kicker">WELCOME BACK</span>
        <h2>Welcome back</h2>
        <p>Sign in to pick up where the planning magic happens.</p>
      </div>
      <GoogleButton label="Sign in with Google" />
      <div className="form-divider"><span>or continue with email</span></div>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="login-email">Email address</label>
          <div className={`input-shell${errors.email ? ' input-error' : ''}`}>
            <Mail className="field-icon" size={17} aria-hidden="true" />
            <input id="login-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'login-email-error' : undefined} required />
          </div>
          {errors.email && <span className="field-error" id="login-email-error" role="alert">{errors.email}</span>}
        </div>
        <PasswordField id="login-password" label="Password" value={password} onChange={setPassword} error={errors.password} autoComplete="current-password" />
        <div className="login-options">
          <label className="remember-option">
            <input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} />
            <span>Remember me</span>
          </label>
          <Link to="/forgot-password">Forgot password?</Link>
        </div>
        {formError && <p className="form-error" role="alert">{formError}</p>}
        <button className="primary-button" type="submit" disabled={submitting}>
          {submitting ? <><span className="button-spinner" /> Signing in</> : <>Sign in <ArrowRight size={17} /></>}
        </button>
      </form>
      <p className="form-switch">New to Samanvaya? <Link to="/signup">Create an account</Link></p>
    </AuthLayout>
  )
}

export default LoginPage
