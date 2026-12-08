import type { ControlResult } from './control-result.js'
import type { PluginRouteCallResult } from '@dsh-remote/protocol'
import type { RtcPeerConnectionFactory } from '@dsh-remote/webrtc'
import type { HarnessMode } from './harness-target.js'
import { probeRemoteHostFeatures, remoteHostFeatures } from './client-capabilities.js'
import { ClientConnection } from './client-connection.js'
import { ClientReconnect } from './client-reconnect.js'
import { ClientControl } from './client-control.js'
import type {
  ConnectedRemote,
  ConnectionProgressState,
  HostAuthorizationControl,
  HostConnectionHandle,
  RemoteDeviceView,
  RemoteDirectoryListing,
  RemoteWorkspaceSelection,
  RemoteWorkspaceView,
} from './client-runtime-contract.js'
import { ClientModeError, HOST_AUTHORIZATION_ERRORS, shortId } from './client-runtime-contract.js'
import {
  readRemoteWorkspaceBaseline,
  workspaceRecordId,
} from './client-workspace-queries.js'
import type { ResolvedConfig } from './config.js'
import type { HostWebServerLike } from './control-route.js'
import { registerControlRoute } from './control-route.js'
import type { RemoteFileViewerEndpoint } from './file-viewer-contract.js'
import { harnessSessionGeneration } from './harness-version.js'
import type { HostIdentity, IdentityStore } from './identity-store.js'
import type { SafeLogger } from './logging.js'
import { LoopbackPreview } from './loopback-preview.js'
import { discoverLanDevices } from './lan-discovery.js'
import { RemoteTypertGateway } from './remote-typert-gateway.js'
import { safeErrorCode } from './safe-error.js'
import { RemoteSessionTools, type SessionToolOperation } from './remote-session-tools.js'
import type { OAuthProvider } from './server-api.js'
import { ClientServerApi, ServerApiError } from './server-api.js'
import type { TypertGatewayLike } from './typert-gateway-contract.js'
import { TypertGatewaySwitch } from './typert-gateway-switch.js'
import type { WeriftFactoryOptions } from './werift-rtc.js'
import { loadNodeRtcFactory } from './werift-rtc.js'

export class ClientModeRuntime {
  private async connect(targetDeviceId: string, signal?: AbortSignal): Promise<ConnectedRemote> {
    const lifetime = this.remoteLifetime.signal
    const connectionSignal = signal === undefined ? lifetime : AbortSignal.any([lifetime, signal])
    connectionSignal.throwIfAborted()
    const remote = await this.connection.connect(targetDeviceId, connectionSignal)
    if (connectionSignal.aborted || this.closed) {
      await remote.client.close().catch(() => undefined)
      throw new ClientModeError('CANCELLED', 'The Remote connection request was superseded or closed.')
    }
    if (!remote.client.getStats().connected) {
      await remote.client.close().catch(() => undefined)
      throw new ClientModeError('TRANSPORT_CLOSED', 'The Remote connection closed before it became ready.', true)
    }
    remote.client.onClose(error => this.handleRemoteClose(remote, error))
    return remote
  }

  handleControl(endpoint: string, payload: unknown, signal: AbortSignal): Promise<ControlResult<unknown>> {
    return this.control.handleControl(endpoint, payload, signal)
  }
  private readonly connection: ClientConnection
  private readonly control: ClientControl
  private preview?: LoopbackPreview
  private identity?: HostIdentity
  private connected?: ConnectedRemote
  private pendingWorkspaceSelection?: RemoteWorkspaceSelection
  private readonly gatewaySwitch: TypertGatewaySwitch
  private connectionProgress?: ConnectionProgressState
  private connectionProgressRun = 0
  private closed = false
  private remoteLifetime = new AbortController()
  private selectionLifetime = new AbortController()
  private readonly reconnect: ClientReconnect
  private recoverable?: ConnectedRemote
  private recoveryGeneration = 0
  private readonly sessionTools = new RemoteSessionTools((hostId, signal, query) => this.withToolRemote(hostId, signal, query))

  runSessionTool(operation: SessionToolOperation, args: unknown, signal: AbortSignal): Promise<unknown> {
    this.assertHostAuthorizationForDeviceDiscovery()
    if (this.closed) throw new ClientModeError('CANCELLED', 'The Remote runtime is closed.')
    return this.sessionTools.run(operation, args, signal)
  }

  constructor(
    private readonly config: ResolvedConfig,
    private readonly identities: IdentityStore,
    private readonly server: ClientServerApi,
    typertGateway: TypertGatewayLike,
    private readonly logger: SafeLogger,
    private readonly host?: HostAuthorizationControl,
    private readonly rtcFactoryProvider: (options?: WeriftFactoryOptions) => Promise<RtcPeerConnectionFactory | undefined> = loadNodeRtcFactory,
  ) {
    const owner = this
    this.reconnect = new ClientReconnect(config.reconnect)
    this.connection = new ClientConnection({
      get connectionProgressRun() { return owner.connectionProgressRun },
      set connectionProgressRun(value) { owner.connectionProgressRun = value },
      get connectionProgress() { return owner.connectionProgress },
      set connectionProgress(value) { owner.connectionProgress = value },
      requireIdentity: (...args) => owner.requireIdentity(...args),
      get server() { return owner.server },
      get config() { return owner.config },
      get rtcFactoryProvider() { return owner.rtcFactoryProvider },
      get logger() { return owner.logger },
      get identities() { return owner.identities },
    })
    this.control = new ClientControl({
      detailedStatus: (...args) => owner.detailedStatus(...args),
      devices: (...args) => owner.devices(...args),
      get lan() { return owner.config.lan !== undefined },
      get server() { return owner.server },
      authorizeClientWithAccount: (...args) => owner.authorizeClientWithAccount(...args),
      startClientOAuthQrLogin: (...args) => owner.startClientOAuthQrLogin(...args),
      pollClientOAuthQrLogin: (...args) => owner.pollClientOAuthQrLogin(...args),
      activeRemote: (...args) => owner.activeRemote(...args),
      get preview() { return owner.preview },
      set preview(value) { owner.preview = value },
      listRemoteDirectory: (...args) => owner.listRemoteDirectory(...args),
      listRemoteWorkspaces: (...args) => owner.listRemoteWorkspaces(...args),
      openRemoteWorkspace: (...args) => owner.openRemoteWorkspace(...args),
      consumeWorkspaceSelection: (...args) => owner.consumeWorkspaceSelection(...args),
      callRemoteFileViewer: (...args) => owner.callRemoteFileViewer(...args),
      pluginRoute: (...args) => owner.pluginRoute(...args),
      get host() { return owner.host },
      setHostAuthorization: (...args) => owner.setHostAuthorization(...args),
      setMode: (...args) => owner.setMode(...args),
    })
    this.gatewaySwitch = new TypertGatewaySwitch(typertGateway)
  }

  async start(): Promise<void> {
    if (this.closed) throw new Error('client remote-mode runtime is closed')
    this.identity = await this.identities.loadOrCreate(this.config.deviceName)
    if (this.config.lan === undefined) this.server.bindIdentity(this.identity)
    this.gatewaySwitch.install()
    this.logger.info('client remote-mode identity ready', {
      deviceId: shortId(this.identity.deviceId),
      fingerprint: this.identity.fingerprint,
    })
    // A previously authorized Client should make the local Host controllable
    // on startup as well. Do not register an anonymous Client just to probe:
    // only persisted Client credentials opt into this default.
    if (this.config.lan === undefined && this.config.hostControl?.enabled !== false
      && this.host !== undefined
      && this.server.hasStoredAuthorization !== undefined) {
      try {
        if (await this.server.hasStoredAuthorization()
          && (this.host.hasStoredAuthorization === undefined || !await this.host.hasStoredAuthorization())) {
          await this.authorizeHostByDefault()
        }
      } catch (error) {
        this.logger.warn('automatic Host authorization failed', { code: safeErrorCode(error) })
      }
    }
  }

  async authorizeHostByDefault(): Promise<void> {
    if (this.config.lan !== undefined) return
    try {
      if (this.host === undefined) return
      if (this.config.hostControl?.enabled === false) return
      if (this.host.hostStatus().authorized) return
      if (this.host.hasStoredAuthorization !== undefined && await this.host.hasStoredAuthorization()) return
      const credentials = await this.server.authenticate(this.requireIdentity())
      await this.host.authorizeHostAsOwned(credentials.accessToken, credentials.account)
    } catch (error) {
      this.logger.warn('automatic Host authorization failed', { code: safeErrorCode(error) })
    }
  }

  registerControl(connection: HostConnectionHandle, webServer?: HostWebServerLike): () => Promise<void> {
    return registerControlRoute(connection, (endpoint, payload, signal) => this.control.handleControl(endpoint, payload, signal), webServer)
  }

  status(): Record<string, unknown> {
    const targetStatus = this.gatewaySwitch.status()
    return {
      available: this.config.lan !== undefined || this.config.serverUrl !== undefined,
      ...(this.config.lan === undefined ? {} : {
        lan: { enabled: this.config.lan.enabled, bindAddress: this.config.lan.bindAddress,
          port: this.config.lan.port, configuredHosts: this.config.lan.hosts.length },
        clientAuthorized: true,
      }),
      identityReady: this.identity !== undefined,
      deviceId: this.identity?.deviceId,
      deviceName: this.identity?.name,
      serverUrl: this.config.serverUrl,
      ...targetStatus,
      connected: this.connected !== undefined,
      recoveryGeneration: this.recoveryGeneration,
      transport: this.connected?.client.getStats().mode ?? 'Disconnected',
      connectedTargetDeviceId: this.connected?.target.deviceId,
      preferredTransports: this.config.lan !== undefined ? ['lan'] : this.config.forceRelay ? ['relay'] : ['lan', 'p2p', 'turn', 'relay'],
      connectedHostDeviceId: this.connected?.hostDeviceId ?? this.connected?.target.deviceId,
      ...(this.connectionProgress === undefined ? {} : {
        connectionProgress: {
          targetDeviceId: this.connectionProgress.targetDeviceId,
          phase: this.connectionProgress.phase,
          ...(this.connectionProgress.activeTransports === undefined
            ? {}
            : { activeTransports: [...this.connectionProgress.activeTransports] }),
        },
      }),
      remoteFeatures: this.connected?.features ?? remoteHostFeatures(),
      ...(this.pendingWorkspaceSelection === undefined
        ? {}
        : { workspaceSelection: { ...this.pendingWorkspaceSelection } }),
      hostAuthorizationAvailable: this.config.lan !== undefined || this.host !== undefined,
      ...(this.host === undefined ? {} : { host: this.host.hostStatus() }),
    }
  }

  private async closePreview(): Promise<void> {
    const preview = this.preview; this.preview = undefined
    await preview?.close()
  }

  private async detailedStatus(): Promise<Record<string, unknown>> {
    const connected = this.connected
    if (connected === undefined || this.identity === undefined) return this.status()
    const details = await connected.transport.connectionDetails()
    if (this.connected !== connected) return this.status()
    return {
      ...this.status(),
      network: {
        ...details,
        local: {
          deviceId: this.identity.deviceId,
          name: this.identity.name,
          platform: process.platform,
        },
        remote: {
          deviceId: connected.hostDeviceId ?? connected.target.deviceId,
          configuredHostId: connected.target.deviceId,
          name: connected.target.name,
          platform: connected.target.platform,
        },
      },
    }
  }

  async devices(signal?: AbortSignal): Promise<RemoteDeviceView[]> {
    signal = signal === undefined ? this.remoteLifetime.signal : AbortSignal.any([signal, this.remoteLifetime.signal])
    signal?.throwIfAborted()
    if (this.closed) throw new ClientModeError('CANCELLED', 'The Remote runtime is closed.')
    this.assertHostAuthorizationForDeviceDiscovery()
    this.requireIdentity()
    if (this.config.lan !== undefined) return discoverLanDevices(this.config.lan, signal)
    const serverDevices = await this.server.listDevices(signal)
    signal?.throwIfAborted()
    const remoteDevices = serverDevices.filter(device => device.deviceId !== this.host?.hostStatus().deviceId)
    const results = await Promise.allSettled(remoteDevices.map(async device => {
      signal?.throwIfAborted()
      await this.connection.authorizeHostPeer(device, signal)
      const presence = await this.server.presenceFor(device.deviceId, signal).catch(() => ({ online: false }))
      signal?.throwIfAborted()
      this.assertHostAuthorizationForDeviceDiscovery()
      return { ...device, ...presence }
    }))
    signal.throwIfAborted()
    this.assertHostAuthorizationForDeviceDiscovery()
    const failure = results.find(result => result.status === 'rejected')
    if (failure?.status === 'rejected') throw failure.reason
    return results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
  }

  /**
   * Device discovery is exposed through the local app control route. When this
   * installation also runs a Host, keep that route closed after the Host's
   * Server credential has become terminally invalid. The Client credential can
   * remain usable for a short time after a revoke, so checking only
   * `ClientServerApi.listDevices()` would otherwise leak the device directory
   * from a Host that the user has already been told to re-authorize.
   */
  private assertHostAuthorizationForDeviceDiscovery(): void {
    if (this.config.lan !== undefined) return
    const status = this.host?.hostStatus()
    if (status === undefined || status.error === undefined || !HOST_AUTHORIZATION_ERRORS.has(status.error)) return
    const message = status.error === 'DEVICE_REVOKED'
      ? 'The local Host was revoked on the Server. Sign out and authorize this Host again.'
      : 'The local Host authorization is no longer valid. Sign out and authorize this Host again.'
    throw new ClientModeError(status.error, message)
  }

  async authorizeClientWithAccount(email: string, password: string): Promise<unknown> {
    if (this.config.lan !== undefined) throw new ClientModeError('LAN_ACCOUNT_UNAVAILABLE', 'Account authorization is unavailable in LAN mode. Configure LAN Host access locally.')
    let authorization
    try {
      authorization = await this.server.authorizeWithAccount(this.requireIdentity(), email, password)
    } catch (error) {
      if (!(error instanceof ServerApiError) || error.code !== 'DEVICE_REVOKED') throw error
      this.identity = await this.identities.reset(this.config.deviceName)
      this.server.bindIdentity(this.identity)
      authorization = await this.server.authorizeWithAccount(this.identity, email, password)
    }
    await this.authorizeHostByDefault()
    this.logger.info('Client account authorized')
    return authorization
  }

  async startClientOAuthQrLogin(provider: OAuthProvider): Promise<unknown> {
    if (this.config.lan !== undefined) throw new ClientModeError('LAN_ACCOUNT_UNAVAILABLE', 'Account authorization is unavailable in LAN mode. Configure LAN Host access locally.')
    return this.server.startOAuthQrLogin(provider)
  }

  async pollClientOAuthQrLogin(qrId: string): Promise<unknown> {
    if (this.config.lan !== undefined) throw new ClientModeError('LAN_ACCOUNT_UNAVAILABLE', 'Account authorization is unavailable in LAN mode. Configure LAN Host access locally.')
    const result = await this.server.pollOAuthQrLogin(this.requireIdentity(), qrId, async () => {
      this.identity = await this.identities.reset(this.config.deviceName)
      this.server.bindIdentity(this.identity)
      this.logger.info('Rotated revoked Client identity before QR authorization retry')
      return this.identity
    })
    if (result.status === 'complete') this.logger.info('Client account authorized with QR login')
    if (result.status === 'complete') await this.authorizeHostByDefault()
    return result
  }

  async clearClientAuthorization(): Promise<void> {
    if (this.config.lan !== undefined) throw new ClientModeError('LAN_ACCOUNT_UNAVAILABLE', 'Account authorization is unavailable in LAN mode. Configure LAN Host access locally.')
    const cleanup = this.leaveRemote()
    const results = await Promise.allSettled([cleanup, this.server.revokeCurrentDevice()])
    // Local identity rotation also completes when Server revocation fails.
    this.identity = await this.identities.reset(this.config.deviceName)
    this.server.bindIdentity(this.identity)
    const failure = results.find(result => result.status === 'rejected')
    if (failure?.status === 'rejected') throw failure.reason
  }

  async setHostAuthorization(enabled: boolean): Promise<unknown> {
    if (this.config.lan !== undefined) throw new ClientModeError('LAN_AUTHORIZATION_LOCAL_ONLY', 'LAN Host access is configured locally; account authorization is unavailable.')
    if (this.host === undefined) throw new ClientModeError('METHOD_NOT_ALLOWED', 'This plugin is not running as a Host.')
    if (!enabled) {
      await this.host.clearHostAuthorization()
      return this.status()
    }
    const credentials = await this.server.authenticate(this.requireIdentity())
    await this.host.authorizeHostAsOwned(credentials.accessToken, credentials.account)
    return this.status()
  }

  async setMode(mode: HarnessMode, targetDeviceId?: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
    if (mode === 'local') {
      await this.leaveRemote()
      this.logger.info('Harness target switched', { mode: 'local' })
      return this.status()
    }
    if (targetDeviceId === undefined || targetDeviceId.length === 0) {
      throw new ClientModeError('INVALID_MESSAGE', 'A targetDeviceId is required for remote mode.')
    }
    signal = this.beginSelection(signal)
    const lifetime = this.remoteLifetime.signal
    const next = await this.connect(targetDeviceId, signal)
    try {
      this.assertRemoteCompatible(next)
    } catch (error) {
      this.connection.clearConnectionProgress(next.progressRunId)
      await next.client.close().catch(() => undefined)
      throw error
    }
    const previous = this.connected
    await this.closePreview()
    if (signal.aborted || lifetime.aborted || this.closed) {
      await next.client.close().catch(() => undefined)
      throw new ClientModeError('CANCELLED', 'The Remote connection request was superseded or closed.')
    }
    this.connected = next
    this.connection.clearConnectionProgress(next.progressRunId)
    this.pendingWorkspaceSelection = undefined
    this.assertRemoteCurrent(next, signal)
    this.selectRemoteTarget(next)
    await previous?.client.close().catch(() => undefined)
    this.logger.info('Harness target switched', { mode: 'remote', targetDeviceId: shortId(next.target.deviceId) })
    return this.status()
  }

  async listRemoteDirectory(targetDeviceId: string, path?: string, signal?: AbortSignal): Promise<RemoteDirectoryListing> {
    const remote = await this.ensureConnected(targetDeviceId, signal)
    const value = await new RemoteTypertGateway(remote.client).invoke({
      namespace: 'directoryPicker', method: 'list',
      args: path === undefined ? {} : { path },
      ...(signal === undefined ? {} : { signal }),
    })
    return value as RemoteDirectoryListing
  }

  async listRemoteWorkspaces(targetDeviceId: string, signal?: AbortSignal): Promise<RemoteWorkspaceView[]> {
    const remote = await this.ensureConnected(targetDeviceId, signal)
    return readRemoteWorkspaceBaseline(new RemoteTypertGateway(remote.client), signal)
  }

  /** Read-only Agent discovery owns a temporary carrier, never the UI selection. */
  async discoverToolWorkspaces(targetDeviceId: string, signal: AbortSignal): Promise<{
    workspaces: Array<RemoteWorkspaceView & { backend: 'harness' }>
    unavailable: Array<{ backend: 'harness'; code: string }>
  }> {
    return this.withToolRemote(targetDeviceId, signal, async (remote, activeSignal) => {
      activeSignal.throwIfAborted()
      try {
        const rows = await readRemoteWorkspaceBaseline(new RemoteTypertGateway(remote.client), activeSignal)
        return { workspaces: rows.map(row => ({ ...row, backend: 'harness' as const })), unavailable: [] }
      } catch {
        activeSignal.throwIfAborted()
        return { workspaces: [], unavailable: [{ backend: 'harness', code: 'BACKEND_UNAVAILABLE' }] }
      }
    })
  }

  private async withToolRemote<T>(
    targetDeviceId: string,
    signal: AbortSignal,
    query: (remote: ConnectedRemote, signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    this.assertHostAuthorizationForDeviceDiscovery()
    if (this.closed) throw new ClientModeError('CANCELLED', 'The Remote runtime is closed.')
    const activeSignal = AbortSignal.any([signal, this.remoteLifetime.signal])
    // A device has one Control connection. Opening a second connection with
    // the same identity replaces the warm UI connection on the Server.
    const shared = this.connected
    if (shared?.target.deviceId === targetDeviceId) {
      this.assertRemoteCurrent(shared, activeSignal)
      const result = await query(shared, activeSignal)
      this.assertRemoteCurrent(shared, activeSignal)
      this.assertHostAuthorizationForDeviceDiscovery()
      return result
    }
    const remote = await this.connection.connect(targetDeviceId, activeSignal, { background: true })
    let closing: Promise<void> | undefined
    const close = () => closing ??= remote.client.close()
    const onAbort = () => { void close().catch(() => undefined) }
    activeSignal.addEventListener('abort', onAbort, { once: true })
    try {
      activeSignal.throwIfAborted()
      const result = await query(remote, activeSignal)
      activeSignal.throwIfAborted()
      this.assertHostAuthorizationForDeviceDiscovery()
      return result
    } finally {
      activeSignal.removeEventListener('abort', onAbort)
      await close()
    }
  }

  async openRemoteWorkspace(targetDeviceId: string, path: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
    if (path.trim() === '') throw new ClientModeError('INVALID_MESSAGE', 'A remote working directory is required.')
    const remote = await this.ensureConnected(targetDeviceId, signal)
    this.assertRemoteCompatible(remote)
    const workspace = await new RemoteTypertGateway(remote.client).invoke({
      namespace: 'workspace', method: 'create',
      args: { request: { path } },
      ...(signal === undefined ? {} : { signal }),
    }) as { workspace: unknown; created: boolean }
    this.assertRemoteCurrent(remote, signal)
    this.selectRemoteTarget(remote)
    const workspaceId = workspaceRecordId(workspace.workspace)
    this.pendingWorkspaceSelection = { targetDeviceId: remote.target.deviceId, workspaceId }
    this.logger.info('Remote workspace opened', { targetDeviceId: shortId(remote.target.deviceId) })
    return { ...this.status(), workspace }
  }

  private consumeWorkspaceSelection(selection: RemoteWorkspaceSelection): Record<string, unknown> {
    const pending = this.pendingWorkspaceSelection
    if (pending?.targetDeviceId === selection.targetDeviceId
      && pending.workspaceId === selection.workspaceId) {
      this.pendingWorkspaceSelection = undefined
    }
    return this.status()
  }

  async close(): Promise<void> {
    if (this.closed) return
    this.closed = true
    if (this.config.lan === undefined) this.server.close?.()
    try {
      await this.leaveRemote()
    } finally {
      this.gatewaySwitch.restore()
    }
  }

  private async leaveRemote(): Promise<void> {
    this.beginSelection()
    this.sessionTools.invalidate()
    this.remoteLifetime.abort(new ClientModeError('CANCELLED', 'The Remote connection was closed.'))
    this.remoteLifetime = new AbortController()
    const previous = this.connected
    this.connected = undefined
    this.connectionProgress = undefined
    this.pendingWorkspaceSelection = undefined
    this.gatewaySwitch.selectLocal()
    // Detach authority synchronously. Closing the carrier also releases pending
    // stream RPCs; one failed stream/preview must never skip carrier cleanup.
    const results = await Promise.allSettled([
      this.closePreview(),
      previous?.client.close(),
    ])
    const failure = results.find(result => result.status === 'rejected')
    if (failure?.status === 'rejected') throw failure.reason
  }

  private async callRemoteFileViewer(
    endpoint: RemoteFileViewerEndpoint,
    payload: unknown,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const remote = this.connected
    if (remote === undefined || this.status().mode !== 'remote') {
      throw new ClientModeError('REMOTE_NOT_CONNECTED', 'No Remote Host is selected.', true)
    }
    if (!remote.features.fileViewer) {
      throw new ClientModeError('FEATURE_NOT_SUPPORTED', 'The selected Remote Host does not support remote file viewing.')
    }
    return remote.client.rpc('fileviewer.call', { endpoint, payload }, signal)
  }

  private async pluginRoute(route: string, body: unknown, signal: AbortSignal): Promise<PluginRouteCallResult> {
    const remote = this.connected
    if (remote === undefined || this.status().mode !== 'remote') {
      throw new ClientModeError('REMOTE_NOT_CONNECTED', 'No Remote Host is selected.', true)
    }
    if (!remote.features.pluginRoute) {
      throw new ClientModeError('FEATURE_NOT_SUPPORTED', 'The connected Host cannot forward plugin routes.')
    }
    return remote.client.rpc('plugin.route.call', { route, body }, signal)
  }

  private activeRemote(): ConnectedRemote | undefined {
    return this.connected
  }

  private selectRemoteTarget(remote: ConnectedRemote): void {
    this.assertRemoteCompatible(remote)
    const target = { deviceId: remote.target.deviceId, name: remote.target.name }
    this.gatewaySwitch.selectRemote(this.remoteTypertGateway(remote), undefined, target)
    this.recoverable = remote
  }

  private remoteTypertGateway(remote: ConnectedRemote): RemoteTypertGateway {
    const localSessionGeneration = harnessSessionGeneration(this.host?.localHarnessVersion?.())
    return new RemoteTypertGateway(
      remote.client,
      localSessionGeneration === 'v3' && remote.features.sessionFormat !== 3 ? 'legacy-to-v3' : undefined,
      remote.harnessVersion,
    )
  }

  private assertRemoteCompatible(remote: ConnectedRemote): void {
    const localRemoteGateway = this.gatewaySwitch.supportsCarrier()
    const localSessionGeneration = harnessSessionGeneration(this.host?.localHarnessVersion?.())
    if (localRemoteGateway && remote.features.remoteGateway) {
      if (localSessionGeneration === 'v3' || remote.features.sessionFormat !== 3) return
      throw new ClientModeError(
        'HARNESS_VERSION_INCOMPATIBLE',
        'The selected Host uses Harness Session V3, but this Client uses the legacy Typert Remote session format.',
      )
    }
    throw new ClientModeError(
      'HARNESS_VERSION_INCOMPATIBLE',
      'Both this Client and the selected Host must provide a compatible Harness Typert Remote Gateway transport.',
    )
  }

  private async ensureConnected(
    targetDeviceId: string,
    signal?: AbortSignal,
    isCurrent?: () => boolean,
  ): Promise<ConnectedRemote> {
    const lifetime = this.remoteLifetime.signal
    if (this.connected?.target.deviceId === targetDeviceId) return this.connected
    signal = this.beginSelection(signal)
    const next = await this.connect(targetDeviceId, signal)
    const assertCurrent = (): void => {
      signal?.throwIfAborted()
      if (this.closed || lifetime.aborted || isCurrent?.() === false) {
        throw new ClientModeError('CANCELLED', 'The Remote connection request was superseded or closed.')
      }
    }
    try {
      // Reject a stale connection before it can detach a newer Host or restore
      // authority after sign-out. Also fence the preview-close await below.
      assertCurrent()
      await this.closePreview()
      assertCurrent()
    } catch (error) {
      this.connection.clearConnectionProgress(next.progressRunId)
      await next.client.close().catch(() => undefined)
      throw error
    }
    const previous = this.connected
    this.connected = next
    this.connection.clearConnectionProgress(next.progressRunId)
    await previous?.client.close().catch(() => undefined)
    return next
  }

  private assertRemoteCurrent(remote: ConnectedRemote, signal?: AbortSignal): void {
    signal?.throwIfAborted()
    if (this.closed || this.connected !== remote) {
      throw new ClientModeError('CANCELLED', 'The Remote workspace request was superseded or closed.')
    }
  }

  private requireIdentity(): HostIdentity {
    if (this.identity === undefined) throw new ClientModeError('IDENTITY_INVALID', 'The client identity is not ready.')
    return this.identity
  }

  private beginSelection(signal?: AbortSignal): AbortSignal {
    this.reconnect.cancel()
    this.recoverable = undefined
    this.selectionLifetime.abort(new ClientModeError('CANCELLED', 'The Remote connection request was superseded or closed.'))
    this.selectionLifetime = new AbortController()
    return AbortSignal.any([this.selectionLifetime.signal, this.remoteLifetime.signal, ...(signal === undefined ? [] : [signal])])
  }

  private handleRemoteClose(remote: ConnectedRemote, error?: Error): void {
    if (this.connected !== remote) return
    const recover = this.recoverable === remote
    this.recoverable = undefined
    this.connected = undefined
    this.connectionProgress = undefined
    this.pendingWorkspaceSelection = undefined
    this.gatewaySwitch.disconnectRemote()
    const cleanup = Promise.allSettled([this.closePreview(), remote.client.close()])
    this.logger.warn('remote Harness transport closed', { targetDeviceId: shortId(remote.target.deviceId) })
    if (!recover || this.closed) return
    this.reconnect.start(async signal => {
      await cleanup
      signal.throwIfAborted()
      const next = await this.connect(remote.target.deviceId, signal)
      try {
        signal.throwIfAborted()
        this.selectRemoteTarget(next)
        this.connected = next
        this.connection.clearConnectionProgress(next.progressRunId)
        this.recoveryGeneration += 1
      } catch (error) {
        await next.client.close().catch(() => undefined)
        throw error
      }
    }, error)
  }
}

export { probeRemoteHostFeatures, remoteHostFeatures } from './client-capabilities.js'
export { ClientModeError } from './client-runtime-contract.js'
export type { HostAuthorizationControl, HostConnectionHandle, HostConnectionRpc, RemoteDeviceView, RemoteDirectoryEntry, RemoteDirectoryListing, RemoteHostFeatures, RemoteWorkspaceView } from './client-runtime-contract.js'
