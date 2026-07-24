export interface CloudSession {
  serverReady: boolean
  configured: boolean
  authenticated: boolean
  username?: string | null
}

interface AuthResult extends CloudSession {
  error?: string
}

async function authRequest(body?: Record<string, string>) {
  const response = await fetch('/api/auth', {
    method: body ? 'POST' : 'GET',
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json() as AuthResult
  if (!response.ok) throw new Error(result.error ?? 'The cloud service is unavailable.')
  return result
}

export async function getCloudSession(): Promise<CloudSession> {
  try {
    return await authRequest()
  } catch {
    return { serverReady: false, configured: false, authenticated: false }
  }
}

export function setupCloudAccount(password: string, setupKey: string) {
  return authRequest({ action: 'setup', username: 'akhil', password, setupKey })
}

export function signInToCloud(username: string, password: string) {
  return authRequest({ action: 'login', username, password })
}

export function changeCloudPassword(password: string) {
  return authRequest({ action: 'change-password', password })
}

export function signOutOfCloud() {
  return authRequest({ action: 'logout' })
}
