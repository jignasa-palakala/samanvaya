export interface AuthUser {
  id: string
  name: string
  email: string
  phone: string | null
}

export interface AuthResponse {
  user: AuthUser
}

export interface SignupInput {
  name: string
  email: string
  phone: string
  password: string
  confirmPassword: string
  termsAccepted: boolean
}

export type SignupField = keyof SignupInput
export type FormErrors = Partial<Record<SignupField | 'email' | 'password', string>>

export interface PasswordStrength {
  score: number
  label: string
  checks: {
    length: boolean
    lowercase: boolean
    uppercase: boolean
    number: boolean
    symbol: boolean
  }
}

export function getPasswordStrength(password: string): PasswordStrength {
  const checks = {
    length: password.length >= 10,
    lowercase: /[a-z]/.test(password),
    uppercase: /[A-Z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  }
  const score = Object.values(checks).filter(Boolean).length
  const label = score < 2 ? 'Too short' : score < 4 ? 'Could be stronger' : 'Strong'
  return { score, label, checks }
}

export function validateSignup(input: SignupInput): FormErrors {
  const errors: FormErrors = {}
  if (input.name.trim().length < 2) errors.name = 'Please enter your full name.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }
  if (input.phone.trim() && !/^[+()\d.\-\s]{7,32}$/.test(input.phone.trim())) {
    errors.phone = 'Enter a valid phone number.'
  }
  const strength = getPasswordStrength(input.password)
  if (!strength.checks.length || strength.score < 4) {
    errors.password = 'Use 10+ characters with at least three character types.'
  }
  if (input.confirmPassword !== input.password) {
    errors.confirmPassword = 'Your passwords do not match.'
  }
  if (!input.termsAccepted) {
    errors.termsAccepted = 'Please agree to the terms and privacy policy.'
  }
  return errors
}

export function validateLogin(email: string, password: string): FormErrors {
  const errors: FormErrors = {}
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    errors.email = 'Enter a valid email address.'
  }
  if (!password) errors.password = 'Enter your password.'
  return errors
}
