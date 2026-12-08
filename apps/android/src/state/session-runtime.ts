

import { workspaceStableKey } from '../lib/workspace-key'

import { AndroidRemoteRuntime } from '../services/remote-runtime'
import { saveRecentWorkspaces } from '../services/storage'
import type { MuxStreamFrame,RemoteSession,WorkspaceShortcut } from '../types'
import type { StoreAccess } from './store-state'

export interface SessionAccess extends StoreAccess {
  runtime: SessionRuntime
}

const MUX_FLUSH_MS = 100
const MUX_FLUSH_MAX = 250
const RECENT_WORKSPACE_LIMIT = 3

/** Owns mutable connection generations, active streams and event-coalescing state. */
export class SessionRuntime {
  readonly connection = new AndroidRemoteRuntime()

  connectionGeneration = 0
  /** Rows created before this instant predate the current connection (reconcile scope). */
  connectionStartedAt = 0
  pendingMuxFrames: { generation: number; frame: MuxStreamFrame }[] = []
  muxFlushTimer: ReturnType<typeof setTimeout> | undefined

  historyCompactMode?: boolean
  readonly browsePages = new Map<string, {oldestLoadedSeq?: number; historyHasMore: boolean}>()
  sessionReadAbort: AbortController | undefined
  sessionReadRetry = false
  sessionLoadGeneration = 0
  reconnectFlight: Promise<boolean> | undefined
  createSessionFlight: Promise<boolean> | undefined

  constructor(private readonly store: StoreAccess) {}

  /** Keep native list scheduling outside the synchronous encrypted receive path. */

  /**
   * Coalesce transport frames in one synchronous turn per 100 ms so React can
   * batch rendering. The hard cap bounds the backlog; direct handleMuxFrame
   * calls remain synchronous for state-machine consumers.
   */
  enqueueMuxFrame(generation: number, frame: MuxStreamFrame): void {
    this.pendingMuxFrames.push({ generation, frame })
    if (this.pendingMuxFrames.length >= MUX_FLUSH_MAX) {
      this.flushPendingMuxFrames()
      return
    }
    if (this.muxFlushTimer === undefined) {
      this.muxFlushTimer = setTimeout(() => this.flushPendingMuxFrames(), MUX_FLUSH_MS)
    }
  }

  /** Drain queued frames before any store read that must observe them. */
  flushPendingMuxFrames(): void {
    if (this.muxFlushTimer !== undefined) {
      clearTimeout(this.muxFlushTimer)
      this.muxFlushTimer = undefined
    }
    if (this.pendingMuxFrames.length === 0) return
    const queued = this.pendingMuxFrames
    this.pendingMuxFrames = []
    for (const entry of queued) {
      if (entry.generation !== this.connectionGeneration) continue
      try {
        this.store.get().handleMuxFrame(entry.frame)
      } catch {
        // One malformed frame must neither drop the rest of the batch nor escape
        // the flush (an uncaught throw in the RN runtime is fatal). Frame type
        // only — never payload contents.
        console.warn('mux frame dropped:', entry.frame.payload.type)
      }
    }
  }

  clearPendingMuxFrames(): void {
    if (this.muxFlushTimer !== undefined) {
      clearTimeout(this.muxFlushTimer)
      this.muxFlushTimer = undefined
    }
    this.pendingMuxFrames = []
  }

  async rememberRecentWorkspace(session: RemoteSession): Promise<void> {
    const state = this.store.get()
    const device = state.selectedDevice
    const workspace = state.workspaces.find(item => item.sessionIds.includes(session.sessionId))
    if (device === undefined || workspace === undefined) return
    const key = workspaceStableKey(workspace, device.platform)
    const entry: WorkspaceShortcut = {
      deviceId: device.deviceId,
      deviceName: device.name,
      key,
      workspaceId: workspace.workspaceId,
      backend: workspace.backend ?? 'harness',
      title: workspace.title,
      path: workspace.path,
      addedAt: Date.now(),
    }
    const next = [
      entry,
      ...state.recentWorkspaces.filter(item => !(item.deviceId === device.deviceId && item.key === key)),
    ].slice(0, RECENT_WORKSPACE_LIMIT)
    try {
      await saveRecentWorkspaces(next)
    } catch {
      // The shortcut list is a convenience; a storage failure must not fail the visit.
      return
    }
    this.store.set({ recentWorkspaces: next })
  }

  async refreshSessionModels(sessionId: string): Promise<void> {
    try {
      const models = await this.connection.requireProxy().sessionModels(sessionId)
      this.store.set(state => state.selectedSession?.sessionId === sessionId
        ? { sessionModels: models }
        : {})
    } catch {
      // ignored: the chat stays usable without a model catalog
    }
  }

}
