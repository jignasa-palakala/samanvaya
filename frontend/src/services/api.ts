import axios from 'axios'

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? '' : `${window.location.protocol}//${window.location.hostname}:8000`)

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      window.dispatchEvent(new Event('samanvaya:session-expired'))
    }
    return Promise.reject(error)
  },
)

export function getApiError(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const detail: unknown = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      const firstMessage = detail.find(
        (item: unknown): item is { msg: string } =>
          typeof item === 'object' &&
          item !== null &&
          'msg' in item &&
          typeof item.msg === 'string',
      )?.msg
      if (firstMessage) return firstMessage
    }
    if (!error.response) return 'Unable to reach Samanvaya. Check that the API is running.'
  }
  return fallback
}
