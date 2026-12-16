import { backendConfig } from './config'
import type { DashboardSnapshot, Heartbeat, IdentifiedEvent, SessionKey } from './types'

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH'
  body?: unknown
  token?: string
  signal?: AbortSignal
  keepalive?: boolean
}

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`Service returned HTTP ${status}`)
  }
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!backendConfig) throw new Error('The service is not configured')
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (options.signal?.aborted) abort()
  options.signal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, 8000)
  try {
    const headers = new Headers()
    if (options.body !== undefined) headers.set('Content-Type', 'application/json')
    if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
    const response = await fetch(backendConfig.url + path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      keepalive: options.keepalive ?? false,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
    if (!response.ok) throw new ApiError(response.status)
    return response.status === 204 ? undefined as T : await response.json() as T
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', abort)
  }
}

const sessionPath = (key: SessionKey, action: string) =>
  `/v1/sessions/${encodeURIComponent(key.session_id)}/${action}`

export const api = backendConfig && {
  create: (body: Heartbeat) => request<SessionKey>('/v1/sessions', { method: 'POST', body }),
  heartbeat: (key: SessionKey, body: Heartbeat) =>
    request<void>(sessionPath(key, 'heartbeat'), { method: 'POST', body, token: key.write_token }),
  disconnect: (key: SessionKey) =>
    request<void>(sessionPath(key, 'disconnect'), { method: 'POST', body: {}, token: key.write_token, keepalive: true }),
  event: (key: SessionKey, body: IdentifiedEvent) =>
    request<void>(sessionPath(key, 'events'), { method: 'POST', body, token: key.write_token }),
  login: (username: string, password: string) =>
    request<{ token: string; expires_at: string }>('/v1/admin/login', { method: 'POST', body: { username, password } }),
  logout: (token: string) => request<void>('/v1/admin/logout', { method: 'POST', token, body: {} }),
  snapshot: (token: string, signal?: AbortSignal) => request<DashboardSnapshot>('/v1/admin/snapshot', { token, signal }),
}
