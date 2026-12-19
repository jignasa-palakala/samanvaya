import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthLayout } from '../../components/auth/AuthLayout'
import { useAuth } from '../../contexts/AuthContext'

const oauthErrors: Record<string, string> = {
  invalid_state: 'Your secure sign-in session could not be verified. Please try again.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_not_configured: 'Google sign-in is not configured yet. Ask your administrator to add the Google OAuth credentials.',
  google_sign_in_failed: 'Google sign-in could not be completed. Please try again.',
  google_profile_incomplete: 'Google did not provide a verified email address for this account.',
}

export function AuthCallbackPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { refreshUser } = useAuth()
  const [error, setError] = useState('')

  useEffect(() => {
    const oauthError = searchParams.get('error')
    if (oauthError) {
      setError(oauthErrors[oauthError] ?? 'Google sign-in could not be completed.')
      return
    }
    let active = true
    void refreshUser().then((user) => {
      if (!active) return
      if (user) navigate('/dashboard', { replace: true })
      else setError('We could not verify your Google sign-in. Please try again.')
    })
    return () => { active = false }
  }, [navigate, refreshUser, searchParams])

  return (
    <AuthLayout>
      <div className="form-heading">
        <span className="form-kicker">SECURE SIGN IN</span>
        <h2>{error ? 'Let’s try that again' : 'Just a moment…'}</h2>
        <p>{error || 'We’re finishing your secure sign-in.'}</p>
      </div>
      {!error && <span className="callback-spinner" aria-label="Completing sign in" />}
      {error && <p className="form-switch"><Link to="/login">Return to sign in</Link></p>}
    </AuthLayout>
  )
}

export default AuthCallbackPage
