vi.mock('../src/services/storage', () => ({ saveRecentWorkspaces: vi.fn() }))
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { runScenarios } from '../../../scripts/test-scenarios.mjs'
import type { AppState, StoreAccess } from '../src/state/store-state'
import type { HistoryEntry, RemoteSession } from '../src/types'
import { backendGroups, browseStatus } from '../src/lib/backend-groups'
import { foldHistory } from '../src/state/event-reducer'

const { client, proxy } = vi.hoisted(() => ({
  client: { request: vi.fn(), subscribe: vi.fn(), configureHistory: vi.fn() },
  proxy: { sessionHistory: vi.fn(), messageFeedbackList: vi.fn(), sessionPrompt: vi.fn() },
}))
vi.mock('expo-haptics', () => ({ impactAsync: vi.fn(), ImpactFeedbackStyle: { Light: 'light' } }))

vi.mock('../src/services/remote-runtime', () => ({ AndroidRemoteRuntime: class {
  async configureHistory(value: boolean) { await client.configureHistory(value) }
  requireProxy() { return proxy }
} }))
import { SessionRuntime } from '../src/state/session-runtime'
import { createSessionActions } from '../src/state/session-actions'
import { createPromptActions } from '../src/state/prompt-actions'

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve() }
const thread = (id: string) => ({ id, cwd: '/fixture', name: id, createdAt: 1, updatedAt: 1, status: { type: 'idle' }, turns: [] })
const session = (id: string): RemoteSession => ({ sessionId: id, backend: 'harness', updatedAt: 1, running: false, blank: false })
const event = (seq: number): HistoryEntry => ({ event: { type: 'assistant/message', seq, time: seq * 1000,
  data: { turn: seq, message: { id: `m${seq}`, content: [{ type: 'text', text: `message ${seq}` }] } } } })
const page = (id: string, seqs = [20], hasMore = false) => ({ events: seqs.map(event), hasMore })
let state: AppState, runtime: SessionRuntime, access: StoreAccess
function prepareScenario() {
  vi.resetAllMocks()
  state = { connection: { phase: 'connected' }, selectedDevice: { deviceId: 'host' }, sessions: [], messages: {},
    sessionLifecycles: {}, feedbackBySession: {}, currentWorkSessionIds: [], historyHasMore: false, historyLoadingOlder: false,
    reconnect: vi.fn(async () => false) } as unknown as AppState
  access = { get: () => state, set: change => { state = { ...state, ...(typeof change === 'function' ? change(state) : change) } } }
  runtime = new SessionRuntime(access)
  runtime.rememberRecentWorkspace = vi.fn(async () => undefined)
  runtime.refreshSessionModels = vi.fn(async () => undefined)
  Object.assign(state, createSessionActions({ ...access, runtime }), createPromptActions({ ...access, runtime }))
  proxy.messageFeedbackList.mockResolvedValue([])
  proxy.sessionHistory.mockResolvedValue({ events: [event(20)], hasMore: false })
}
beforeEach(prepareScenario)

describe('fast browsing without changing writer ownership', () => {
  it('reconfigures global history mode before reads and invalidates pagination across mode changes', async () => {
    const target = session('a')
    state.compactHistory = false
    await state.openSession(target)
    state.messages[target.sessionId] = foldHistory([event(1), event(20)], target.sessionId, true)
    state.oldestLoadedSeq = 1
    state.historyHasMore = true
    state.compactHistory = true
    const configure = deferred<void>()
    client.configureHistory.mockReturnValueOnce(configure.promise)
    const previousReads = proxy.sessionHistory.mock.calls.length
    const opening = state.openSession(target)
    await tick()
    expect(proxy.sessionHistory.mock.calls).toHaveLength(previousReads)
    configure.resolve()
    expect(await opening).toBe(true)
    expect(state.messages[target.sessionId]?.map(item => item.id)).toEqual(['m20'])
    expect(state.oldestLoadedSeq).toBe(20)
    expect(state.historyHasMore).toBe(false)
    state.compactHistory = false
    expect(await state.openSession(target)).toBe(true)
    expect(client.configureHistory.mock.calls).toEqual([[false], [true], [false]])
    expect(state.messages[target.sessionId]?.map(item => item.id)).toEqual(['m20'])
  })

  it.each(['success', 'failure'] as const)('ignores retired history %s after A to B switching', async outcome => {
    const delayed = deferred<ReturnType<typeof page>>(), a = session('a'), b = session('b')
      proxy.sessionHistory.mockImplementation(async id => id === 'a' ? delayed.promise : page('b'))
    const openingA = state.openSession(a); await tick()
    expect(await state.openSession(b)).toBe(true)
    if (outcome === 'success') delayed.resolve(page('a')); else delayed.reject(new Error('late failure'))
    expect(await openingA).toBe(false)
    expect(state.selectedSession?.sessionId).toBe(b.sessionId)
    expect(state.messages[a.sessionId]).toBeUndefined()
    expect(state.error).toBeUndefined()
  })

  it.each([true, false])('keeps cached pagination only with overlapping history: %s', async overlap => {
    const a = session('a'), b = session('b')
    state.selectedSession = a; state.sessions = [a, b]
    state.messages[a.sessionId] = foldHistory([event(1), event(20)], a.sessionId, true)
    state.oldestLoadedSeq = 1; state.historyHasMore = false
    await state.openSession(b)
    proxy.sessionHistory.mockResolvedValue(page('a', overlap ? [20, 21] : [40, 41], true))
    await state.openSession(a)
    expect(state.oldestLoadedSeq).toBe(overlap ? 1 : 40)
    expect(state.historyHasMore).toBe(!overlap)
    expect(state.messages[a.sessionId]?.length).toBe(overlap ? 3 : 2)
    if (!overlap) {
      proxy.sessionHistory.mockResolvedValueOnce(page('a', [30, 31], true))
      await state.loadOlderHistory()
      expect(state.oldestLoadedSeq).toBe(30)
      expect(state.messages[a.sessionId]?.length).toBe(4)
    }
  })

  it.each(['success', 'failure'] as const)('discards older-page %s after changing host generation', async outcome => {
    const a = session('a'), delayed = deferred<ReturnType<typeof page>>()
    state.selectedSession = a; state.oldestLoadedSeq = 20; state.historyHasMore = true
    proxy.sessionHistory.mockReturnValue(delayed.promise)
    const pending = state.loadOlderHistory()
    runtime.connectionGeneration++
    state.selectedDevice = { deviceId: 'another-host' } as never
    state.messages = {}; state.historyLoadingOlder = false; state.error = 'new host'
    if (outcome === 'success') delayed.resolve(page('a', [1])); else delayed.reject(new Error('old host'))
    await pending
    expect(state.messages).toEqual({}); expect(state.error).toBe('new host')
    expect(state.historyLoadingOlder).toBe(false)
  })

  it('recovers a read timeout only once with a new abort scope', async () => {
    const a = session('a'), timeout = Object.assign(new Error('RPC timed out'), { code: 'RPC_TIMEOUT' })
    proxy.sessionHistory.mockRejectedValue(timeout)
    state.reconnect = vi.fn(async () => { runtime.connectionGeneration++; runtime.sessionLoadGeneration++; runtime.sessionReadAbort?.abort(); return true })
    expect(await state.openSession(a)).toBe(false)
    expect(state.reconnect).toHaveBeenCalledTimes(1)
    expect(state.error).toBeDefined()
  })

})
