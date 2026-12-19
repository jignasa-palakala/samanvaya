import { api } from './api'
import type { GeneratedVenueLayout, VenueLayout } from '../types/venue'

export const layoutsService = {
  async generate(eventId: string, requirements: Record<string, unknown>): Promise<GeneratedVenueLayout> {
    const response = await api.post<GeneratedVenueLayout>(
      `/api/events/${eventId}/venue/generate-layout`,
      requirements,
    )
    return response.data
  },
  async get(eventId: string): Promise<VenueLayout | null> {
    try {
      const response = await api.get<VenueLayout>(`/api/events/${eventId}/layout`)
      return response.data
    } catch (error: unknown) {
      if ((error as { response?: { status?: number } }).response?.status === 404) return null
      throw error
    }
  },
  async save(eventId: string, layout: VenueLayout): Promise<VenueLayout> {
    const response = await api.put<VenueLayout>(`/api/events/${eventId}/layout`, layout)
    return response.data
  },
  async validate(eventId: string, layout: VenueLayout): Promise<{
    feasible: boolean
    estimated_capacity: number
    warnings: Array<{ level: 'warning' | 'error'; title: string; detail: string }>
  }> {
    const response = await api.post<{
      feasible: boolean
      estimated_capacity: number
      warnings: Array<{ level: 'warning' | 'error'; title: string; detail: string }>
    }>(
      `/api/events/${eventId}/venue/validate`,
      layout,
    )
    return response.data
  },
}
