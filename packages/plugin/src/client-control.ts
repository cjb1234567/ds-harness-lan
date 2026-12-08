import type { ControlResult } from './control-result.js'
import type { PluginRouteCallResult } from '@dsh-remote/protocol'
import type { HarnessMode } from './harness-target.js'
import type {
  ConnectedRemote,
  HostAuthorizationControl,
  RemoteDeviceView,
  RemoteDirectoryListing,
  RemoteWorkspaceSelection,
  RemoteWorkspaceView,
} from './client-runtime-contract.js'
import { ClientModeError, fail, isRecord, ok, record } from './client-runtime-contract.js'
import type { RemoteFileViewerEndpoint } from './file-viewer-contract.js'
import { LoopbackPreview } from './loopback-preview.js'
import { isAllowedPluginRoute } from './plugin-route-bridge.js'
import type { OAuthProvider } from './server-api.js'
import { ClientServerApi } from './server-api.js'

/** Collaborates with one ClientModeRuntime; never creates a second session or connection state. */
export interface ClientControlContext {
  readonly detailedStatus: () => Promise<Record<string, unknown>>
  readonly devices: () => Promise<RemoteDeviceView[]>
  readonly lan?: boolean
  readonly server: ClientServerApi
  readonly authorizeClientWithAccount: (email: string, password: string) => Promise<unknown>
  readonly startClientOAuthQrLogin: (provider: OAuthProvider) => Promise<unknown>
  readonly pollClientOAuthQrLogin: (qrId: string) => Promise<unknown>
  readonly activeRemote: () => ConnectedRemote | undefined
  preview: LoopbackPreview | undefined
  readonly listRemoteDirectory: (targetDeviceId: string, path?: string, signal?: AbortSignal) => Promise<RemoteDirectoryListing>
  readonly listRemoteWorkspaces: (targetDeviceId: string, signal?: AbortSignal) => Promise<RemoteWorkspaceView[]>
  readonly openRemoteWorkspace: (targetDeviceId: string, path: string, signal?: AbortSignal) => Promise<Record<string, unknown>>
  readonly consumeWorkspaceSelection: (selection: RemoteWorkspaceSelection) => Record<string, unknown>
  readonly callRemoteFileViewer: (endpoint: RemoteFileViewerEndpoint, payload: unknown, signal?: AbortSignal) => Promise<unknown>
  readonly pluginRoute: (route: string, body: unknown, signal: AbortSignal) => Promise<PluginRouteCallResult>
  readonly host: HostAuthorizationControl | undefined
  readonly setHostAuthorization: (enabled: boolean) => Promise<unknown>
  readonly setMode: (mode: HarnessMode, targetDeviceId?: string, signal?: AbortSignal) => Promise<Record<string, unknown>>
}

export class ClientControl {
  constructor(private readonly context: ClientControlContext) {}

  async handleControl(endpoint: string, payload: unknown, signal: AbortSignal): Promise<ControlResult<unknown>> {
    try {
      if (endpoint === 'status') return ok(await this.context.detailedStatus())
      if (endpoint === 'client.authorization.status') {
        return ok({ hasCredentials: this.context.lan === true || await this.context.server.hasStoredAuthorization(), ...(this.context.lan ? { mode: 'lan' } : {}) })
      }
      if (this.context.lan && (endpoint.startsWith('client.account.') || endpoint === 'host.account.login'
        || endpoint === 'host.registration-code.submit')) {
        throw new ClientModeError('LAN_ACCOUNT_UNAVAILABLE', 'Account login is unavailable in LAN mode. Configure the Host address and LAN access token locally.')
      }
      if (endpoint === 'devices') return ok(await this.context.devices())
      if (endpoint === 'client.account.providers') return ok(await this.context.server.oauthProviders())
      if (endpoint === 'client.account.login') {
        const value = record(payload)
        if (typeof value.email !== 'string' || typeof value.password !== 'string') {
          throw new ClientModeError('INVALID_MESSAGE', 'Email and password are required.')
        }
        return ok(await this.context.authorizeClientWithAccount(value.email, value.password))
      }
      if (endpoint === 'client.account.qr.start') {
        const value = record(payload)
        const provider = value.provider ?? 'zhihu'
        if (typeof provider !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(provider)) {
          throw new ClientModeError('INVALID_MESSAGE', 'An OAuth provider ID is required.')
        }
        return ok(await this.context.startClientOAuthQrLogin(provider))
      }
      if (endpoint === 'client.account.qr.poll') {
        const value = record(payload)
        if (typeof value.qrId !== 'string' || value.qrId.length < 20) {
          throw new ClientModeError('INVALID_MESSAGE', 'A QR login session is required.')
        }
        return ok(await this.context.pollClientOAuthQrLogin(value.qrId))
      }
      if (endpoint === 'preview.open') {
        const remote = this.context.activeRemote()
        if (remote === undefined) throw new ClientModeError('TRANSPORT_CLOSED', 'Connect to a Remote Host first.')
        this.context.preview ??= new LoopbackPreview(remote.client)
        return ok(await this.context.preview.open(record(payload).port as number))
      }
      if (endpoint === 'directory.list') {
        const value = record(payload)
        if (typeof value.targetDeviceId !== 'string') throw new ClientModeError('INVALID_MESSAGE', 'A Host is required.')
        return ok(await this.context.listRemoteDirectory(
          value.targetDeviceId,
          typeof value.path === 'string' ? value.path : undefined,
          signal,
        ))
      }
      if (endpoint === 'workspaces.list') {
        const value = record(payload)
        if (typeof value.targetDeviceId !== 'string') throw new ClientModeError('INVALID_MESSAGE', 'A Host is required.')
        return ok(await this.context.listRemoteWorkspaces(value.targetDeviceId, signal))
      }
      if (endpoint === 'workspace.open') {
        const value = record(payload)
        if (typeof value.targetDeviceId !== 'string' || typeof value.path !== 'string') {
          throw new ClientModeError('INVALID_MESSAGE', 'A Host and working directory are required.')
        }
        return ok(await this.context.openRemoteWorkspace(value.targetDeviceId, value.path, signal))
      }
      if (endpoint === 'workspace.selection.consume') {
        const value = record(payload)
        if (typeof value.targetDeviceId !== 'string' || typeof value.workspaceId !== 'string') {
          throw new ClientModeError('INVALID_MESSAGE', 'A Host and Workspace are required.')
        }
        return ok(this.context.consumeWorkspaceSelection({
          targetDeviceId: value.targetDeviceId,
          workspaceId: value.workspaceId,
          ...(typeof value.sessionId === 'string' ? { sessionId: value.sessionId } : {}),
        }))
      }
      if (endpoint === 'fileviewer.stat' || endpoint === 'fileviewer.readRange' || endpoint === 'fileviewer.list') {
        const method = endpoint === 'fileviewer.stat'
          ? 'stat'
          : endpoint === 'fileviewer.readRange' ? 'readRange' : 'list'
        return ok(await this.context.callRemoteFileViewer(method, payload, signal))
      }
      if (endpoint === 'plugin.route') {
        const value = record(payload)
        if (typeof value.route !== 'string' || !isAllowedPluginRoute(value.route)) {
          throw new ClientModeError('INVALID_MESSAGE', 'A valid plugin route is required.')
        }
        if (!isRecord(value.body)) throw new ClientModeError('INVALID_MESSAGE', 'A plugin route body object is required.')
        return ok(await this.context.pluginRoute(value.route, value.body, signal))
      }
      if (endpoint === 'host.account.login') {
        if (this.context.host === undefined) throw new ClientModeError('METHOD_NOT_ALLOWED', 'This plugin is not running as a Host.')
        const value = record(payload)
        if (typeof value.email !== 'string' || typeof value.password !== 'string') {
          throw new ClientModeError('INVALID_MESSAGE', 'Email and password are required.')
        }
        return ok(await this.context.host.authorizeHostWithAccount(value.email, value.password))
      }
      if (endpoint === 'host.authorization.set') {
        const value = record(payload)
        if (typeof value.enabled !== 'boolean') {
          throw new ClientModeError('INVALID_MESSAGE', 'Host authorization state is required.')
        }
        return ok(await this.context.setHostAuthorization(value.enabled))
      }
      if (endpoint === 'host.registration-code.submit') {
        if (this.context.host === undefined) throw new ClientModeError('METHOD_NOT_ALLOWED', 'This plugin is not running as a Host.')
        const value = record(payload)
        if (typeof value.code !== 'string' || value.code.trim() === '') {
          throw new ClientModeError('INVALID_MESSAGE', 'A Host registration code is required.')
        }
        return ok(await this.context.host.authorizeHostWithCode(value.code))
      }
      if (endpoint === 'mode.set') {
        const value = record(payload)
        if (value.mode !== 'local' && value.mode !== 'remote') throw new ClientModeError('INVALID_MESSAGE', 'Mode must be local or remote.')
        return ok(await this.context.setMode(value.mode, typeof value.targetDeviceId === 'string' ? value.targetDeviceId : undefined, signal))
      }
      throw new ClientModeError('METHOD_NOT_FOUND', 'The remote-mode control method does not exist.')
    } catch (error) {
      return fail(error)
    }
  }
}
