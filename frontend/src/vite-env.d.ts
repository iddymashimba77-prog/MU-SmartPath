import 'vite/client'

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_AUTH_BOOTSTRAP?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
