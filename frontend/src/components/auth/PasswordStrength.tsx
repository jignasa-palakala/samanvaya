import { getPasswordStrength } from '../../types/auth'

export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null
  const strength = getPasswordStrength(password)
  return (
    <div className="password-strength" aria-live="polite">
      <div className="strength-meter" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            className={step <= strength.score ? `strength-fill strength-${strength.score}` : ''}
            key={step}
          />
        ))}
      </div>
      <span className="strength-label">{strength.label}</span>
      <span className="sr-only">
        Password requirements: at least 10 characters, lowercase, uppercase, number and symbol.
      </span>
    </div>
  )
}
