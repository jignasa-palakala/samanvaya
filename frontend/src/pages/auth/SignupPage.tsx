import { ArrowRight, Check, Mail, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthLayout } from '../../components/auth/AuthLayout'
import { GoogleButton } from '../../components/auth/GoogleButton'
import { PasswordField } from '../../components/auth/PasswordField'
import { PasswordStrength } from '../../components/auth/PasswordStrength'
import { useAuth } from '../../contexts/AuthContext'
import { getApiError } from '../../services/api'
import { validateSignup, type FormErrors } from '../../types/auth'

export function SignupPage() {
  const navigate = useNavigate()
  const { signUp } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [errors, setErrors] = useState<FormErrors>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [created, setCreated] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationErrors = validateSignup({
      name, email, phone, password, confirmPassword, termsAccepted,
    })
    setErrors(validationErrors)
    setFormError('')
    if (Object.keys(validationErrors).length) return

    setSubmitting(true)
    try {
      await signUp({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
        terms_accepted: termsAccepted,
      })
      setCreated(true)
      window.setTimeout(() => navigate('/dashboard', { replace: true }), 900)
    } catch (error) {
      setFormError(getApiError(error, 'We could not create your account. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <div className="form-heading">
        <span className="form-kicker">YOUR CELEBRATION STARTS HERE</span>
        <h2>Create your account</h2>
        <p>Bring every lovely detail of your day together.</p>
      </div>

      <GoogleButton label="Sign up with Google" />
      <div className="form-divider"><span>or sign up with email</span></div>

      <form className="auth-form signup-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="signup-name">Full name</label>
          <div className={`input-shell${errors.name ? ' input-error' : ''}`}>
            <UserRound className="field-icon" size={17} aria-hidden="true" />
            <input id="signup-name" name="name" type="text" autoComplete="name" placeholder="Your full name" value={name} onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'signup-name-error' : undefined} required />
          </div>
          {errors.name && <span className="field-error" id="signup-name-error" role="alert">{errors.name}</span>}
        </div>
        <div className="field">
          <label htmlFor="signup-email">Email address</label>
          <div className={`input-shell${errors.email ? ' input-error' : ''}`}>
            <Mail className="field-icon" size={17} aria-hidden="true" />
            <input id="signup-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'signup-email-error' : undefined} required />
          </div>
          {errors.email && <span className="field-error" id="signup-email-error" role="alert">{errors.email}</span>}
        </div>
        <div className="field">
          <label htmlFor="signup-phone">Phone number <span className="optional-label">Optional</span></label>
          <div className={`input-shell${errors.phone ? ' input-error' : ''}`}>
            <span className="phone-prefix" aria-hidden="true">+</span>
            <input id="signup-phone" name="phone" type="tel" autoComplete="tel" placeholder="Country code and number" value={phone} onChange={(event) => setPhone(event.target.value)} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'signup-phone-error' : undefined} />
          </div>
          {errors.phone && <span className="field-error" id="signup-phone-error" role="alert">{errors.phone}</span>}
        </div>
        <div className="field">
          <PasswordField id="signup-password" label="Password" value={password} onChange={setPassword} error={errors.password} autoComplete="new-password" />
          <div className="password-hint">
            <PasswordStrength password={password} />
            <span className="hint-copy">10+ characters, with a mix of character types</span>
          </div>
        </div>
        <PasswordField id="signup-confirm-password" label="Confirm password" value={confirmPassword} onChange={setConfirmPassword} error={errors.confirmPassword} autoComplete="new-password" placeholder="Enter your password again" />
        <div className="consent-row">
          <input id="terms-accepted" type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} aria-invalid={Boolean(errors.termsAccepted)} aria-describedby={errors.termsAccepted ? 'terms-error' : undefined} />
          <label htmlFor="terms-accepted">
            I agree to the Terms of Service and Privacy Policy.
          </label>
        </div>
        {errors.termsAccepted && <span className="field-error consent-error" id="terms-error" role="alert">{errors.termsAccepted}</span>}
        {formError && <p className="form-error" role="alert">{formError}</p>}
        {created && <p className="form-success" role="status"><Check size={17} /> Your account is ready. Taking you to your workspace…</p>}
        <button className="primary-button" type="submit" disabled={submitting || created}>
          {submitting ? <><span className="button-spinner" /> Creating your account</> : <>Create account <ArrowRight size={17} /></>}
        </button>
      </form>

      <p className="form-switch">Already have an account? <Link to="/login">Log in</Link></p>
    </AuthLayout>
  )
}

export default SignupPage
