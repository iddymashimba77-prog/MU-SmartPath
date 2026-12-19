import axios from 'axios'
import { z } from 'zod'

const detailSchema = z.union([
  z.string(),
  z.array(z.string()),
  z.record(z.string(), z.unknown()),
])

const payloadSchema = z
  .object({
    detail: detailSchema.optional(),
    non_field_errors: z.array(z.string()).optional(),
  })
  .catchall(z.unknown())

const knownErrorCodes = new Set([
  'ERR_NETWORK',
  'ECONNABORTED',
  'ERR_BAD_REQUEST',
  'ERR_BAD_RESPONSE',
])

export interface ApiErrorDetails {
  status?: number
  code?: string
  fieldErrors?: Record<string, string[]>
}

export class ApiError extends Error {
  readonly status: number | null
  readonly code: string | null
  readonly fieldErrors: Record<string, string[]>

  constructor(message: string, details: ApiErrorDetails = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = details.status ?? null
    this.code = details.code ?? null
    this.fieldErrors = details.fieldErrors ?? {}
  }
}

function normalizeDetail(detail: unknown): string {
  if (typeof detail === 'string') {
    return detail
  }

  if (Array.isArray(detail) && detail.every((item) => typeof item === 'string')) {
    return detail.join(' ')
  }

  return 'The request could not be completed.'
}

function collectFieldErrors(payload: Record<string, unknown>): Record<string, string[]> {
  const result: Record<string, string[]> = {}

  Object.entries(payload).forEach(([key, value]) => {
    if (key === 'detail') {
      return
    }

    if (typeof value === 'string') {
      result[key] = [value]
      return
    }

    if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
      result[key] = value
    }
  })

  return result
}

function parsePayload(data: unknown): { message: string; fieldErrors: Record<string, string[]> } {
  const parsed = payloadSchema.safeParse(data)

  if (!parsed.success) {
    return { message: 'The request could not be completed.', fieldErrors: {} }
  }

  const payload = parsed.data as Record<string, unknown>
  const fieldErrors = collectFieldErrors(payload)
  const detail = payload.detail

  if (detail !== undefined) {
    const message = normalizeDetail(detail)

    if (typeof detail === 'object' && detail !== null && !Array.isArray(detail)) {
      Object.entries(detail).forEach(([key, value]) => {
        if (typeof value === 'string') {
          fieldErrors[key] = [value]
        } else if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
          fieldErrors[key] = value
        }
      })
    }

    return { message, fieldErrors }
  }

  const firstFieldError = Object.values(fieldErrors)[0]?.[0]

  return {
    message: firstFieldError ?? 'The request could not be completed.',
    fieldErrors,
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error
  }

  if (axios.isAxiosError(error)) {
    const status = error.response?.status
    const code = error.code && (knownErrorCodes.has(error.code) || error.code.startsWith('ERR_'))
      ? error.code
      : undefined
    const { message, fieldErrors } = parsePayload(error.response?.data)

    return new ApiError(message, { status, code, fieldErrors })
  }

  if (error instanceof Error) {
    return new ApiError(error.message)
  }

  return new ApiError('An unexpected error occurred.')
}
