import { api } from './api'
import {
  type EventRequest,
  type WeddingEvent,
} from '../types/events'

export const eventsService = {
  async list(): Promise<WeddingEvent[]> {
    const response = await api.get<WeddingEvent[]>('/api/events')
    return response.data
  },

  async get(eventId: string): Promise<WeddingEvent> {
    const response = await api.get<WeddingEvent>(`/api/events/${eventId}`)
    return response.data
  },

  async create(data: EventRequest): Promise<WeddingEvent> {
    const response = await api.post<WeddingEvent>('/api/events', data)
    return response.data
  },

  async update(eventId: string, data: EventRequest): Promise<WeddingEvent> {
    const response = await api.put<WeddingEvent>(
      `/api/events/${eventId}`,
      data,
    )
    return response.data
  },

  async remove(eventId: string): Promise<void> {
    await api.delete(`/api/events/${eventId}`)
  },
}
