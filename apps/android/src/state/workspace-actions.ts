import * as Haptics from 'expo-haptics'
import { friendlyError } from '../lib/errors'
import { workspaceStableKey } from '../lib/workspace-key'
import { getVisibleWorkspaceSessions } from '../lib/workspace-sessions'


import type { AndroidRemoteRuntime } from '../services/remote-runtime'
import { saveFavoriteWorkspaces } from '../services/storage'
import type { RemoteSession,WorkspaceView } from '../types'

import type { AppState,StoreAccess } from './store-state'

interface WorkspaceAccess extends StoreAccess {
  connection: AndroidRemoteRuntime
  getConnectionGeneration(): number

}

export function createWorkspaceActions({ set, get, connection, getConnectionGeneration }: WorkspaceAccess): Pick<AppState,
  'refreshWorkspaces' | 'workspaceRename' | 'workspaceDelete' | 'workspaceMove' | 'toggleFavoriteWorkspace' | 'removeFavoriteWorkspace' | 'openFavoriteWorkspaceSession' | 'hostListDirectory' | 'workspaceCreate'> {
  let mutationGeneration = 0
  let refreshGeneration = 0

  function captureConnection() {
    const generation = getConnectionGeneration()
    const deviceId = get().selectedDevice?.deviceId
    const { config, identity } = get()
    let sameBackend = () => true
    return {
      bind<T>(requireBackend: () => T): T {
        const client = requireBackend()
        const previous = sameBackend
        sameBackend = () => {
          try { return previous() && requireBackend() === client } catch { return false }
        }
        return client
      },
      current: () => generation === getConnectionGeneration()
        && get().config === config && get().identity === identity
        && get().connection.phase === 'connected'
        && get().selectedDevice?.deviceId === deviceId && sameBackend(),
    }
  }

  function beginMutation() {
    const scope = captureConnection()
    const operation = ++mutationGeneration
    const busyAction = get().busyAction
    return {
      bind: scope.bind,
      current: () => scope.current() && operation === mutationGeneration && get().busyAction === busyAction,
    }
  }

  return {
    async refreshWorkspaces(backend = get().workspaceCatalog?.backend ?? 'harness') {
      if (get().connection.phase !== 'connected') return
      const scope = captureConnection()
      const refresh = ++refreshGeneration
      const mutation = mutationGeneration
      const busyAction = get().busyAction
      const current = () => scope.current() && refresh === refreshGeneration
        && mutation === mutationGeneration && get().busyAction === busyAction
      set({ workspaceCatalog: { backend, loading: true } })
      try {

        if (!current()) return
        let catalog: { workspaces: WorkspaceView[]; sessions: RemoteSession[] }
        let archivedSessionIds: string[] | undefined
        const proxy = scope.bind(() => connection.requireProxy())
        const [workspaces, sessions] = await Promise.all([proxy.workspaceList(), proxy.sessionList()])
        catalog = { workspaces: workspaces.items, sessions }
        archivedSessionIds = workspaces.archivedSessionIds
        if (!current()) return
        set(state => ({

          workspaces: [...state.workspaces.filter(item => (item.backend ?? 'harness') !== backend), ...catalog.workspaces],
          sessions: [...state.sessions.filter(item => (item.backend ?? 'harness') !== backend), ...catalog.sessions],
          ...(archivedSessionIds === undefined ? {} : { archivedSessionIds }),
          selectedSession: catalog.sessions.find(item => item.sessionId === state.selectedSession?.sessionId) ?? state.selectedSession,
          workspaceCatalog: { backend, loading: false },
        }))
      } catch (error) {
        if (!current()) return
        // A category failure stays with that category, including late tab switches.
        set({ workspaceCatalog: { backend, loading: false, error: friendlyError(error) } })
      } finally {
        if (scope.current() && refresh === refreshGeneration && get().workspaceCatalog?.loading) {
          set({ workspaceCatalog: { backend, loading: false } })
        }
      }
    },

    async workspaceRename(workspaceId, title) {
      if (get().connection.phase !== 'connected') return false
      set({ busyAction: `rename-workspace:${workspaceId}`, error: undefined })
      const scope = beginMutation()
      try {

        const proxy = scope.bind(() => connection.requireProxy())
        const workspace = await proxy.workspaceRename(workspaceId, title)
        if (!scope.current()) return false
        set(state => ({
          workspaces: state.workspaces.map(item => item.workspaceId === workspaceId ? workspace : item),
          busyAction: undefined,
        }))
        return true
      } catch (error) {
        if (!scope.current()) return false
        set({ busyAction: undefined, error: friendlyError(error) })
        return false
      }
    },

    async workspaceDelete(workspaceId) {
      if (get().connection.phase !== 'connected') return false
      set({ busyAction: `delete-workspace:${workspaceId}`, error: undefined })
      const scope = beginMutation()
      try {

        const proxy = scope.bind(() => connection.requireProxy())
        await proxy.workspaceDelete(workspaceId)
        if (!scope.current()) return false
        set(state => ({
          workspaces: state.workspaces.filter(item => item.workspaceId !== workspaceId),
          sessions: state.sessions.filter(session => {
            const workspace = state.workspaces.find(item => item.workspaceId === workspaceId)
            return workspace === undefined || !workspace.sessionIds.includes(session.sessionId)
          }),
          busyAction: undefined,
        }))
        return true
      } catch (error) {
        if (!scope.current()) return false
        set({ busyAction: undefined, error: friendlyError(error) })
        return false
      }
    },

    async workspaceMove(workspaceId, beforeWorkspaceId) {
      if (get().connection.phase !== 'connected') return false
      set({ busyAction: `move-workspace:${workspaceId}`, error: undefined })
      const scope = beginMutation()
      try {

        const proxy = scope.bind(() => connection.requireProxy())
        const workspaceIds = await proxy.workspaceInsertBefore(workspaceId, beforeWorkspaceId)
        if (!scope.current()) return false
        const byId = new Map(get().workspaces.map(item => [item.workspaceId, item]))
        set({
          workspaces: [
            ...workspaceIds.flatMap(id => byId.get(id) === undefined ? [] : [byId.get(id)!]),
          ],
          busyAction: undefined,
        })
        return true
      } catch (error) {
        if (!scope.current()) return false
        set({ busyAction: undefined, error: friendlyError(error) })
        return false
      }
    },

    async toggleFavoriteWorkspace(workspace) {
      const device = get().selectedDevice
      if (device === undefined) return false
      const key = workspaceStableKey(workspace, device.platform)
      const current = get().favoriteWorkspaces
      const existing = current.some(item => item.deviceId === device.deviceId && item.key === key)
      const next = existing
        ? current.filter(item => !(item.deviceId === device.deviceId && item.key === key))
        : [...current, {
          deviceId: device.deviceId,
          deviceName: device.name,
          key,
          workspaceId: workspace.workspaceId,
          backend: workspace.backend ?? 'harness',
          title: workspace.title,
          path: workspace.path,
          addedAt: Date.now(),
        }]
      try {
        await saveFavoriteWorkspaces(next)
      } catch (error) {
        set({ error: friendlyError(error) })
        return existing
      }
      set({ favoriteWorkspaces: next })
      await Haptics.notificationAsync(existing
        ? Haptics.NotificationFeedbackType.Warning
        : Haptics.NotificationFeedbackType.Success)
      return !existing
    },

    async removeFavoriteWorkspace(deviceId, key) {
      const current = get().favoriteWorkspaces
      const next = current.filter(item => !(item.deviceId === deviceId && item.key === key))
      if (next.length === current.length) return false
      try {
        await saveFavoriteWorkspaces(next)
      } catch (error) {
        set({ error: friendlyError(error) })
        return false
      }
      set({ favoriteWorkspaces: next })
      return true
    },

    async openFavoriteWorkspaceSession(key) {
      let state = get()
      if (state.connection.phase !== 'connected') return undefined
      const scope = captureConnection()
      const shortcut = [...state.favoriteWorkspaces, ...state.recentWorkspaces]
        .find(item => item.deviceId === state.selectedDevice?.deviceId && item.key === key)
      const remembered = state.workspaces.find(item => workspaceStableKey(item, state.selectedDevice?.platform) === key)
      const backend = shortcut?.backend ?? remembered?.backend ?? 'harness'
      await state.refreshWorkspaces(backend)
      state = get()
      if (!scope.current() || state.workspaceCatalog?.backend !== backend || state.workspaceCatalog.error) return undefined
      const workspace = state.workspaces.find(item => workspaceStableKey(item, state.selectedDevice?.platform) === key)
      if (workspace === undefined) return undefined
      const session = latestWorkspaceSession(state.sessions, workspace, state.archivedSessionIds)
      if (session === undefined) return undefined
      return await state.openSession(session) ? session : undefined
    },

    async hostListDirectory(path) {
      if (get().connection.phase !== 'connected') return undefined
      const scope = captureConnection()
      try {
        const result = await scope.bind(() => connection.requireProxy()).hostListDirectory(path)
        return scope.current() ? result : undefined
      } catch (error) {
        if (!scope.current()) return undefined
        set({ error: friendlyError(error) })
        return undefined
      }
    },

    async workspaceCreate(path) {
      if (get().connection.phase !== 'connected') return undefined
      set({
        busyAction: 'create-workspace',
        error: undefined,
      })
      const scope = beginMutation()
      try {

        const proxy = scope.bind(() => connection.requireProxy())
        const { workspace } = await proxy.workspaceCreate(path)
        if (!scope.current()) return undefined
        set(state => ({
          workspaces: [...state.workspaces.filter(item => item.workspaceId !== workspace.workspaceId), workspace],
          busyAction: undefined,
        }))
        return workspace
      } catch (error) {
        if (!scope.current()) return undefined
        set({ busyAction: undefined, error: friendlyError(error) })
        return undefined
      }
    },
  }
}

/** Most recently updated conversation inside a workspace; undefined when it has none yet. */
function latestWorkspaceSession(sessions: RemoteSession[], workspace: WorkspaceView, archivedSessionIds: string[]): RemoteSession | undefined {
  let latest: RemoteSession | undefined
  for (const session of getVisibleWorkspaceSessions(workspace, sessions, archivedSessionIds)) {
    if (latest === undefined || session.updatedAt > latest.updatedAt) latest = session
  }
  return latest
}
