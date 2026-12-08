import { describe, expect, it, vi } from 'vitest'
import { workspaceUploadRootResolver } from '../src/workspace-upload-authority.js'
import type { LocalTypertGateway } from '../src/typert-gateway-contract.js'

it('uses the official authenticated Harness list and fails closed on unknown sessions, missing cwd and upstream denial', async () => {
  const dispatch = vi.fn(async () => ({ ok: true, value: { items: [
    { sessionId: 'visible', cwd: '/trusted/workspace' }, { sessionId: 'no-cwd' },
  ] } }))
  const gateway = { supportsCarrier: true, dispatch } as unknown as LocalTypertGateway
  const resolve = workspaceUploadRootResolver(gateway, () => true)
  const signal = new AbortController().signal
  expect(await resolve('visible', signal)).toBe('/trusted/workspace')
  expect(dispatch).toHaveBeenCalledWith('session/list', { args: { _request: {} } }, signal)
  expect(await resolve('hidden', signal)).toBeUndefined()
  expect(await resolve('no-cwd', signal)).toBeUndefined()
  dispatch.mockResolvedValueOnce({ ok: false } as never)
  expect(await resolve('visible', signal)).toBeUndefined()
  await expect(workspaceUploadRootResolver(gateway, () => false)('visible', signal)).rejects.toThrow()
})

it('rejects retired external session namespaces before consulting native authority', async () => {
  const dispatch = vi.fn()
  const resolve = workspaceUploadRootResolver({ supportsCarrier: true, dispatch } as unknown as LocalTypertGateway, () => true)
  const controller = new AbortController()
  for (const prefix of ['codex', 'acp', 'cursor', 'antigravity', 'pi', 'opencode', 'claude']) {
    await expect(resolve(prefix + ':session', controller.signal)).rejects.toMatchObject({ code: 'UPLOAD_WORKSPACE_UNAVAILABLE' })
  }
  expect(dispatch).not.toHaveBeenCalled()
  controller.abort()
  await expect(resolve('visible', controller.signal)).rejects.toThrow()
  expect(dispatch).not.toHaveBeenCalled()
})
