function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) {
    return fallback
  }

  return value.toLowerCase() === 'true'
}

const rawApiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000/api/v1/'

export const appConfig = {
  appName: 'MU SmartPath',
  apiBaseUrl: normalizeBaseUrl(rawApiBaseUrl),
  authBootstrap: parseBoolean(import.meta.env.VITE_AUTH_BOOTSTRAP, true),
  mode: import.meta.env.MODE,
} as const
