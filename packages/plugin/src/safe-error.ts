import { z } from 'zod'

export class RpcError extends Error {
  constructor(readonly code: string, message: string, readonly details?: unknown, readonly retryable = false) { super(message) }
}

export function safeErrorCode(error: unknown): string {
  if (error instanceof RpcError) return error.code
  if (error instanceof z.ZodError) return 'INVALID_MESSAGE'
  // Backend domains throw typed errors (for example OPENCODE_HISTORY_BUSY).
  // Preserve only a conservative constant-shaped code so the Remote UI can
  // name the failure without exposing the underlying message.
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? (error as { code?: unknown }).code
    : undefined
  if (typeof code === 'string' && /^[A-Z][A-Z0-9_]{2,63}$/.test(code)) return code
  return 'INTERNAL_ERROR'
}
