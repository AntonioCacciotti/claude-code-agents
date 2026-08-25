export interface ServerTime {
  currentTime: string
  unixTimestamp: number
}

export type ServerTimeOutcome =
  | { ok: true; time: ServerTime }
  | { ok: false; error: string }

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  'http://localhost:8001'

/**
 * Fetches the current time from the backend. Never computes a time
 * client-side — the server is the single source of truth.
 */
export async function fetchServerTime(): Promise<ServerTimeOutcome> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/time`)

    const data: unknown = await response.json()

    if (!response.ok) {
      const message =
        typeof data === 'object' &&
        data !== null &&
        'error' in data &&
        typeof (data as { error: unknown }).error === 'string'
          ? (data as { error: string }).error
          : 'Something went wrong'
      return { ok: false, error: message }
    }

    const currentTime =
      typeof data === 'object' && data !== null && 'current_time' in data
        ? (data as { current_time: unknown }).current_time
        : undefined
    const unixTimestamp =
      typeof data === 'object' && data !== null && 'unix_timestamp' in data
        ? (data as { unix_timestamp: unknown }).unix_timestamp
        : undefined

    if (typeof currentTime !== 'string' || typeof unixTimestamp !== 'number') {
      return { ok: false, error: 'Received an unexpected response from the server' }
    }

    return { ok: true, time: { currentTime, unixTimestamp } }
  } catch {
    return { ok: false, error: 'Unable to reach server time service' }
  }
}
