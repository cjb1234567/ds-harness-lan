import { LanHostListener } from './lan-host.js'
import { WorkspaceUploadHost } from './workspace-upload.js'
import { workspaceUploadRootResolver } from './workspace-upload-authority.js'
import { LoopbackHost } from './loopback-host.js'
import { TerminalPolicy } from './terminal-policy.js'
import { createEvent, type RemoteWorkspaceTypeDescription } from '@dsh-remote/protocol'
import { ConnectionController } from './connection-controller.js'
import type { ResolvedConfig } from './config.js'
import type { HostIdentity, IdentityStore } from './identity-store.js'
import {
  harnessSessionGeneration,
  readHarnessDistributionVersion,
} from './harness-version.js'
import type { SafeLogger } from './logging.js'
import { RpcRouter } from './rpc-router.js'
import { RemoteFileViewerBridge, type FileViewerHostServiceLike } from './file-viewer-bridge.js'
import {
  HostServerApi,
  ServerApiError,
  type DeviceAuthorization,
  type OAuthProvider,
  type OAuthProviderInfo,
  type OAuthQrPollResult,
  type OAuthQrSession,
} from './server-api.js'
import { HostServerConnection } from './server-connection.js'
import { ServerCredentialStore } from './server-credentials.js'
import { HarnessRemoteBridge } from './harness-remote-bridge.js'
import type { PluginRouteDispatcher } from './plugin-route-bridge.js'
import { PluginRouteBridge } from './plugin-route-bridge.js'
import type { LocalTypertGateway } from './typert-gateway-contract.js'
import { loadNodeRtcFactory } from './werift-rtc.js'
import type { AuthenticatedPeerChannel } from './types.js'

export interface HostConnectedClient {
  deviceId: string
  name: string
  platform?: string
  mode?: 'LAN' | 'P2P' | 'TURN' | 'Relay'
}

export interface HostRemoteStatus {
  deviceId?: string
  configured: boolean
  online: boolean
  reconnecting: boolean
  lastActiveAt?: number
  error?: string
  account?: string
  authorized: boolean
  accountRequired: boolean
  connectedClients: HostConnectedClient[]
}

export class HostPluginRuntime {
  readonly connections: ConnectionController
  private readonly terminalOwners = new Map<string, string>()
  private readonly loopbackHosts = new Set<LoopbackHost>()
  private terminalEnabled: boolean
  private loopbackPorts: readonly number[]
  private identity?: HostIdentity
  private readonly serverApi?: HostServerApi
  private serverConnection?: HostServerConnection
  private lanListener?: LanHostListener
  private harnessVersion?: string
  private closed = false

  constructor(
    private readonly config: ResolvedConfig,
    private readonly identities: IdentityStore,
    private readonly logger: SafeLogger,
    private readonly localGateway?: LocalTypertGateway,
    private readonly fileViewerHost?: () => FileViewerHostServiceLike | undefined,
    private readonly pluginRoutes?: (peer?: unknown) => PluginRouteDispatcher | undefined,
  ) {
    this.terminalEnabled = config.terminal.enabled
    this.loopbackPorts = [...config.loopback.ports]
    this.connections = new ConnectionController(this.identities, (context, send) => {
      const peerGateway = this.localGateway?.createPeer?.() ?? this.localGateway
      const harnessRemote = peerGateway?.supportsCarrier === true
        ? new HarnessRemoteBridge(
            peerGateway,
            (event, data) => send(createEvent(event, data)),
            this.logger,
            this.harnessVersion,
            new TerminalPolicy(() => this.terminalEnabled, context.peerDeviceId, this.terminalOwners),
          )
        : undefined
      const fileViewer = new RemoteFileViewerBridge(
        () => this.fileViewerHost?.(),
        this.logger,
      )
      // The dispatcher must resolve inside the callback: the DSH connection
      // service (and its shared fetch handler) may become ready after this
      // plugin is activated.
      const dispatcher = this.pluginRoutes?.(peerGateway?.peer)
      const pluginRoute = dispatcher === undefined ? undefined : new PluginRouteBridge(dispatcher, this.logger)
      return new RpcRouter(
        undefined,
        this.logger,
        fileViewer,
        harnessRemote,
        () => this.hostCapabilities(),
        // Handles and their lifetime belong to this connection; only policy is shared.
        this.createLoopbackHost(),
        () => this.hostWorkspaceTypes(),
        pluginRoute,
        new WorkspaceUploadHost(workspaceUploadRootResolver(
          peerGateway,
          () => harnessSessionGeneration(this.harnessVersion) === 'v3',
        ), undefined, context.transportMode),
      )
    }, this.logger)
    if (config.serverUrl !== undefined) {
      this.serverApi = new HostServerApi(config.serverUrl, new ServerCredentialStore(identities.directory))
    }
  }

  setTerminalEnabled(enabled: boolean): void {
    this.terminalEnabled = enabled
  }

  setLoopbackPorts(ports: readonly number[]): void {
    this.loopbackPorts = [...ports]
    for (const loopback of this.loopbackHosts) loopback.setPorts(this.loopbackPorts)
  }

  private createLoopbackHost(): LoopbackHost {
    let loopback: LoopbackHost
    loopback = new LoopbackHost(() => this.loopbackPorts, () => this.loopbackHosts.delete(loopback))
    this.loopbackHosts.add(loopback)
    return loopback
  }

  async start(): Promise<void> {
    if (this.closed) throw new Error('remote runtime is closed')
    this.identity = await this.identities.loadOrCreate(this.config.deviceName)
    this.logger.info('host identity ready', {
      deviceId: shortId(this.identity.deviceId),
      fingerprint: this.identity.fingerprint,
      server: this.config.serverUrl ?? 'not configured',
    })
    this.harnessVersion = await this.readHarnessVersion()
    this.lanListener = new LanHostListener(this.config.lan, this.identities, this.connections, this.logger, {
      harnessVersion: this.harnessVersion,
      clientVersion: '0.5.23-lan.1',
    })
    await this.lanListener.start()
    if (this.serverApi !== undefined) {
      this.serverApi.setHarnessVersion(this.harnessVersion)
      this.serverApi.bindIdentity(this.identity)
      this.serverConnection = this.createServerConnection(this.identity)
      if (this.config.hostControl?.enabled !== false) this.serverConnection.start()
    }
  }

  currentIdentity(): HostIdentity {
    if (this.identity === undefined) throw new Error('remote runtime has not started')
    return this.identity
  }

  acceptAuthenticatedPeer(channel: AuthenticatedPeerChannel): Promise<void> {
    this.currentIdentity()
    return this.connections.accept(channel)
  }

  hostStatus(): HostRemoteStatus {
    const error = this.serverConnection?.lastError()
    const authorization = this.serverApi?.currentAuthorization()
    return {
      ...(this.identity === undefined ? {} : { deviceId: this.identity.deviceId }),
      configured: this.config.lan.enabled,
      online: this.lanListener?.status().listening ?? false,
      reconnecting: false,
      ...(this.serverConnection?.lastActivity() === undefined
        ? {}
        : { lastActiveAt: this.serverConnection.lastActivity() }),
      ...(error === undefined ? {} : { error }),
      ...(authorization?.account === undefined ? {} : { account: authorization.account }),
      authorized: true,
      accountRequired: false,
      connectedClients: this.listConnectedClients(),
    }
  }

  async hasStoredAuthorization(): Promise<boolean> {
    return this.serverApi?.hasStoredAuthorization() ?? false
  }

  private listConnectedClients(): HostConnectedClient[] {
    return this.connections.connectedPeers().map(peer => {
      const trusted = this.identities.trustedPeer(peer.deviceId)
      return {
        deviceId: peer.deviceId,
        name: trusted?.name.trim() ?? '',
        ...(trusted === undefined ? {} : { platform: trusted.platform }),
        ...(peer.mode === undefined ? {} : { mode: peer.mode }),
      }
    })
  }

  localHarnessVersion(): string | undefined {
    return this.harnessVersion
  }

  reconnectHost(): void {
    if (this.closed) throw new Error('remote runtime is closed')
    if (this.serverConnection === undefined) {
      throw new ServerApiError('SERVER_NOT_CONFIGURED', 'Configure serverUrl before reconnecting.', false)
    }
    this.serverConnection.reconnect()
  }

  async hostOAuthProviders(): Promise<OAuthProviderInfo[]> {
    if (this.serverApi === undefined) {
      throw new ServerApiError('SERVER_NOT_CONFIGURED', 'Remote Host Server is unavailable.', false)
    }
    return this.serverApi.oauthProviders()
  }

  async startHostOAuthQrLogin(provider: OAuthProvider): Promise<OAuthQrSession> {
    if (this.serverApi === undefined) {
      throw new ServerApiError('SERVER_NOT_CONFIGURED', 'Remote Host Server is unavailable.', false)
    }
    return this.serverApi.startOAuthQrLogin(provider)
  }

  async pollHostOAuthQrLogin(qrId: string): Promise<OAuthQrPollResult> {
    if (this.serverApi === undefined) {
      throw new ServerApiError('SERVER_NOT_CONFIGURED', 'Remote Host Server is unavailable.', false)
    }
    const result = await this.serverApi.pollOAuthQrLogin(this.currentIdentity(), qrId, async () => {
      await this.serverConnection?.stop()
      this.identity = await this.identities.reset(this.config.deviceName)
      this.serverApi!.bindIdentity(this.identity)
      this.serverConnection = this.createServerConnection(this.identity)
      return this.identity
    })
    if (result.status === 'complete') {
      this.serverConnection?.reconnect()
      this.logger.info('Host account authorized through OAuth QR login')
    }
    return result
  }

  async clearHostAuthorization(): Promise<void> {
    await this.serverConnection?.stop()
    let revokeFailure: unknown
    try {
      await this.serverApi?.revokeCurrentDevice()
    } catch (error) {
      revokeFailure = error
    }
    this.identity = await this.identities.reset(this.config.deviceName)
    this.serverApi?.bindIdentity(this.identity)
    if (this.serverApi !== undefined) this.serverConnection = this.createServerConnection(this.identity)
    this.logger.info('Host authorization cleared')
    if (revokeFailure !== undefined) throw revokeFailure
  }

  async authorizeHostAsOwned(accessToken: string, account?: string): Promise<DeviceAuthorization> {
    if (this.serverApi === undefined) {
      throw new ServerApiError('SERVER_NOT_CONFIGURED', 'Configure serverUrl before enabling Host access.', false)
    }
    let result
    try {
      result = await this.serverApi.authorizeOwnedRole(this.currentIdentity(), accessToken, account)
    } catch (error) {
      if (!(error instanceof ServerApiError) || error.code !== 'DEVICE_REVOKED') throw error
      await this.serverConnection?.stop()
      this.identity = await this.identities.reset(this.config.deviceName)
      this.serverApi.bindIdentity(this.identity)
      this.serverConnection = this.createServerConnection(this.identity)
      result = await this.serverApi.authorizeOwnedRole(this.identity, accessToken, account)
      this.logger.info('Rotated revoked Host identity before owned-device authorization')
    }
    this.serverConnection?.resume()
    this.logger.info('Host authorized as an owned device')
    return result
  }

  async authorizeHostWithAccount(email: string, password: string): Promise<DeviceAuthorization> {
    if (this.serverApi === undefined) {
      throw new ServerApiError('SERVER_NOT_CONFIGURED', 'Configure serverUrl before signing in.', false)
    }
    const result = await this.serverApi.authorizeWithAccount(this.currentIdentity(), email, password, async () => {
      await this.serverConnection?.stop()
      this.identity = await this.identities.reset(this.config.deviceName)
      this.serverApi!.bindIdentity(this.identity)
      this.serverConnection = this.createServerConnection(this.identity)
      this.logger.info('Rotated revoked Host identity before account authorization')
      return this.identity
    })
    this.serverConnection?.resume()
    this.logger.info('Host account authorized')
    return result
  }

  async authorizeHostWithCode(code: string): Promise<DeviceAuthorization> {
    if (this.serverApi === undefined) {
      throw new ServerApiError('SERVER_NOT_CONFIGURED', 'Configure serverUrl before entering a Host registration code.', false)
    }
    const result = await this.serverApi.authorizeHostWithCode(this.currentIdentity(), code)
    this.serverConnection?.resume()
    this.logger.info('Host registration code authorized')
    return result
  }

  async revokePeer(deviceId: string): Promise<boolean> {
    const revoked = await this.identities.revokePeer(deviceId)
    if (revoked) await this.connections.revoke(deviceId)
    return revoked
  }

  async close(): Promise<void> {
    if (this.closed) return
    this.closed = true
    this.serverApi?.close()
    await this.lanListener?.close()
    await this.serverConnection?.stop()
    await this.connections.close()
    this.logger.info('host runtime stopped')
  }

  diagnostics() {
    return {
      loaded: this.identity !== undefined,
      deviceId: this.identity === undefined ? undefined : shortId(this.identity.deviceId),
      identityValid: this.identity !== undefined,
      serverConfigured: this.config.serverUrl !== undefined,
      serverOnline: this.serverConnection?.isOnline() ?? false,
      serverError: this.serverConnection?.lastError(),
      online: this.connections.isOnline(),
      activeConnections: this.connections.connectionCount(),
      peerDeviceId: this.connections.peerDeviceId() === undefined ? undefined : shortId(this.connections.peerDeviceId()!),
      peerDeviceIds: this.connections.peerDeviceIds().map(shortId),
      trustedPeers: this.identities.listTrustedPeers().length,
      capabilities: this.hostCapabilities(),
      workspaceTypes: this.hostWorkspaceTypes(),
    }
  }

  private createServerConnection(identity: HostIdentity): HostServerConnection {
    return new HostServerConnection(
      this.config,
      identity,
      this.identities,
      this.serverApi!,
      this.connections,
      this.logger,
      undefined,
      this.config.forceRelay
        ? undefined
        : () => loadNodeRtcFactory({ routeTargets: this.config.serverUrl === undefined ? [] : [this.config.serverUrl] }),
      () => this.hostCapabilities(),
      this.harnessVersion,
    )
  }

  private async readHarnessVersion(): Promise<string | undefined> {
    const version = await readHarnessDistributionVersion()
    if (version === undefined) this.logger.warn('Harness version is unavailable')
    return version
  }

  private hostCapabilities(): string[] {
    const capabilities: string[] = ['workspace.upload.v1']
    if (this.loopbackPorts.length > 0) capabilities.push('loopback.http-ws.v1')
    if (this.localGateway?.supportsCarrier === true) {
      capabilities.push(
        harnessSessionGeneration(this.harnessVersion) === 'v3' ? 'harness.remote.v3' : 'harness.remote.v1',
        'harness.remote.transfer.v1',
      )
    }
    if (this.localGateway?.supportsCarrier && this.terminalEnabled) capabilities.push('harness.terminal.v1')
    if (this.fileViewerHost?.() !== undefined) capabilities.push('fileviewer.read.v1')
    if (this.pluginRoutes?.() !== undefined) capabilities.push('plugin.route.v1')
    return capabilities
  }

  private hostWorkspaceTypes(): RemoteWorkspaceTypeDescription[] {
    const types: RemoteWorkspaceTypeDescription[] = []
    return types
  }

}

function shortId(value: string): string { return value.length <= 12 ? value : `${value.slice(0, 8)}…${value.slice(-4)}` }
