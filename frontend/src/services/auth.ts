import { api } from './api'
import type { AuthResponse, AuthUser } from '../types/auth'

export interface SignupRequest {
  name: string
  email: string
  phone?: string
  password: string
  terms_accepted: boolean
}

export interface LoginRequest {
  email: string
  password: string
  remember_me: boolean
}

export interface MessageResponse {
  message: string
  reset_url?: string | null
}

export const authService = {
  async signup(data: SignupRequest): Promise<AuthUser> {
    const response = await api.post<AuthResponse>('/api/auth/signup', data)
    return response.data.user
  },

  async login(data: LoginRequest): Promise<AuthUser> {
    const response = await api.post<AuthResponse>('/api/auth/login', data)
    return response.data.user
  },

  async me(): Promise<AuthUser> {
    const response = await api.get<AuthUser>('/api/auth/me')
    return response.data
  },

  async logout(): Promise<void> {
    await api.post('/api/auth/logout')
  },

  async forgotPassword(email: string): Promise<MessageResponse> {
    const response = await api.post<MessageResponse>('/api/auth/forgot-password', { email })
    return response.data
  },

  async resetPassword(token: string, password: string): Promise<MessageResponse> {
    const response = await api.post<MessageResponse>('/api/auth/reset-password', {
      token,
      password,
    })
    return response.data
  },

  async googleAuthorizationUrl(): Promise<string> {
    const response = await api.get<{ authorization_url: string }>('/api/auth/google')
    return response.data.authorization_url
  },
}
