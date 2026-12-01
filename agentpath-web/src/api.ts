import { useCallback, useEffect, useState } from 'react'

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
  }
}

async function request(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers)
  if (options.method && options.method !== 'GET') headers.set('X-OAL-Request', 'open-agent-lab')
  if (typeof options.body === 'string') headers.set('Content-Type', 'application/json')
  const response = await fetch('/api' + path, { ...options, headers })
  if (!response.ok) {
    const payload: { message?: string; detail?: string } = await response.json().catch(() => ({}))
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('oal-session-expired'))
    throw new ApiError(payload.message || payload.detail || '请求失败，请稍后重试', response.status)
  }
  return response
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await request(path, options)
  const text = await response.text()
  return text ? JSON.parse(text) as T : undefined as T
}

export const put = (body: unknown): RequestInit => ({ method: 'PUT', body: JSON.stringify(body) })
export const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export async function downloadPackage(path: string, payload: unknown, filename: string) {
  const response = await request(path, post(payload))
  saveFile(await response.blob(), filename)
}

export function saveFile(file: Blob, filename: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function useResource<T>(path: string | null) {
  const [value, setValue] = useState<{ path: string | null; data?: T; error?: string }>({ path: null })
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(current => current + 1), [])

  useEffect(() => {
    if (!path) return
    const abort = new AbortController()
    api<T>(path, { signal: abort.signal }).then(
      data => { if (!abort.signal.aborted) setValue({ path, data }) },
      error => { if (!abort.signal.aborted) setValue({ path, error: errorMessage(error) }) },
    )
    return () => abort.abort()
  }, [path, revision])

  const current = value.path === path ? value : undefined
  return { data: current?.data, error: current?.error, refresh }
}

export function errorMessage(error: unknown) {
  return error instanceof Error && error.message !== 'Failed to fetch'
    ? error.message
    : '暂时无法连接服务，请检查服务是否启动。'
}
