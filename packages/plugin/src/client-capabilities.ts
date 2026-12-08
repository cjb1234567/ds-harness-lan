import { RemoteClientCore } from '@dsh-remote/client-core'
import { MAX_REMOTE_CAPABILITY_ENTRIES } from '@dsh-remote/protocol'
import type { RemoteHostFeatures } from './client-runtime-contract.js'
import { ClientModeError, isRecord } from './client-runtime-contract.js'

/** Empty profile before authenticated capability discovery. */
export function remoteHostFeatures(clientVersion?: string): RemoteHostFeatures {
  return {
    commandList: false,
    fileViewer: false,
    terminal: false,
    remoteGateway: false,
    pluginRoute: false,
  }
}

export async function probeRemoteHostFeatures(
  client: RemoteClientCore,
  clientVersion?: string,
): Promise<RemoteHostFeatures> {
  let value: unknown
  try {
    value = await client.rpc('harness.transport.describe', {})
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'METHOD_NOT_FOUND') {
      throw new ClientModeError('FEATURE_NOT_SUPPORTED', 'This Host predates Typert Remote capability discovery. Upgrade the Host.')
    }
    throw error
  }
  if (!isRecord(value) || !Array.isArray(value.capabilities)
    || value.capabilities.length > MAX_REMOTE_CAPABILITY_ENTRIES
    || value.capabilities.some(capability => typeof capability !== 'string')) {
    throw new ClientModeError('INVALID_MESSAGE', 'The remote Host returned invalid transport capabilities.')
  }
  const capabilities = new Set(value.capabilities as string[])
  const remoteV1 = capabilities.has('harness.remote.v1')
  const remoteV3 = capabilities.has('harness.remote.v3')
  const terminal = capabilities.has('harness.terminal.v1')
  if (remoteV1 && remoteV3) {
    throw new ClientModeError('INVALID_MESSAGE', 'The remote Host advertised conflicting Harness Session formats.')
  }
  const sessionFormat = remoteV3 ? 3 as const : undefined
  const remoteGateway = remoteV3 || remoteV1
  if (!remoteGateway) {
    throw new ClientModeError('FEATURE_NOT_SUPPORTED', 'The remote Host exposes no supported Harness transport.')
  }
  return {
    commandList: remoteGateway,
    fileViewer: capabilities.has('fileviewer.read.v1'),
    terminal,
    remoteGateway,
    ...(sessionFormat === undefined ? {} : { sessionFormat }),
    pluginRoute: capabilities.has('plugin.route.v1'),
  }
}
