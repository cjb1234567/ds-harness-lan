import type { Translate } from '../client-locale.js'
import type { StatusFeed } from '../status-stream.js'
import { deepSeekWorkspaceIcon } from './icons.js'
import { pendingWorkspaceSelectionKey } from './navigation.js'
import { connectedClientModeLabel, connectedProgress, connectionErrorMessage, formatPlatform, messageOf } from './presentation.js'
import { createRemoteProgressView, runConnectHostProgress } from './progress.js'
import { createLanSettingsPanel } from './settings.js'
import type {
  ClientReact,
  RemoteConnectionProgress,
  RemoteDevice,
  RemoteDirectoryListing,
  RemoteStatus,
  RemoteWorkspaceView,
} from './types.js'

export function createRemoteWorkspaceAction(React: ClientReact) {
  const RemoteProgressView = createRemoteProgressView(React)
  const LanSettingsPanel = createLanSettingsPanel(React)
  function RemoteWorkspaceAction(props: {
    wide: boolean
    control: <T>(endpoint: string, payload?: unknown) => Promise<T>
    statusFeed: StatusFeed<RemoteStatus>
    subscribeOpen: (listener: () => void) => () => void
    t: Translate
    openSettings?: () => void
  }): unknown {
    const { t } = props
    const connectionErrorMessageFor = (reason: unknown, translate: Translate): string => {
      if (typeof reason === 'object' && reason !== null && 'code' in reason) {
        const code = (reason as { code?: unknown }).code
        if (typeof code === 'string') return connectionErrorMessage(code, translate)
      }
      return messageOf(reason)
    }
    const [open, setOpen] = React.useState(false)
    const [status, setStatus] = React.useState<RemoteStatus | undefined>(undefined)
    const [devices, setDevices] = React.useState<RemoteDevice[]>([])
    const [selectedHost, setSelectedHost] = React.useState<RemoteDevice | undefined>(undefined)
    // The Host being connected right now: its row stays visible as a collapsed
    // summary so the progress panel below it is on screen without scrolling.
    const [connectingHost, setConnectingHost] = React.useState<RemoteDevice | undefined>(undefined)
    const [workspaces, setWorkspaces] = React.useState<RemoteWorkspaceView[]>([])
    const [directory, setDirectory] = React.useState<RemoteDirectoryListing | undefined>(undefined)
    const [path, setPath] = React.useState('')
    const [addingWorkspace, setAddingWorkspace] = React.useState(false)
    const [showAllWorkspaces, setShowAllWorkspaces] = React.useState(false)
    const workspaceListId = 'dsh-remote-workspace-list'
    const [devicesOpen, setDevicesOpen] = React.useState(false)
    const [busy, setBusy] = React.useState(false)
    const [progress, setProgress] = React.useState<RemoteConnectionProgress | undefined>(undefined)
    const progressRun = React.useRef(0)
    const pageRef = React.useRef<HTMLElement | null>(null)
    const [notice, setNotice] = React.useState<string | undefined>(undefined)
    const [error, setError] = React.useState<string | undefined>(undefined)

    React.useEffect(() => {
      if (!open) {
        setDevicesOpen(false)
        setBusy(false)
      }
    }, [open])

    React.useEffect(() => {
      if (!open) return
      const frame = window.requestAnimationFrame(() => pageRef.current?.focus())
      return () => window.cancelAnimationFrame(frame)
    }, [open])

    React.useEffect(() => {
      if (!open) return
      const closeOnEscape = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape') return
        if (devicesOpen) {
          event.stopPropagation()
          setDevicesOpen(false)
          return
        }
        setOpen(false)
      }
      window.addEventListener('keydown', closeOnEscape)
      return () => window.removeEventListener('keydown', closeOnEscape)
    }, [open, devicesOpen])

    React.useEffect(() => {
      if (!devicesOpen) return
      const closeOnPointer = (event: MouseEvent): void => {
        const target = event.target
        if (!(target instanceof Element)) return
        if (target.closest('.dshRemoteConnectedMenu') !== null) return
        setDevicesOpen(false)
      }
      window.addEventListener('mousedown', closeOnPointer)
      return () => window.removeEventListener('mousedown', closeOnPointer)
    }, [devicesOpen])

    React.useEffect(() => {
      if ((status?.host?.connectedClients?.length ?? 0) === 0) setDevicesOpen(false)
    }, [status?.host?.connectedClients?.length])

    React.useEffect(() => {
      void props.control<RemoteStatus>('status').then(setStatus).catch(() => undefined)
    }, [])

    React.useEffect(() => {
      const remoteActive = status?.mode === 'remote'
      document.documentElement.classList.toggle('dshRemoteTargetActive', remoteActive)
      return () => {
        if (remoteActive) document.documentElement.classList.remove('dshRemoteTargetActive')
      }
    }, [status?.mode])

    const selectHost = async (host: RemoteDevice): Promise<void> => {
      setBusy(true)
      setError(undefined)
      setConnectingHost(host)
      setShowAllWorkspaces(false)
      try {
        const result = await runConnectHostProgress(
          status?.preferredTransports,
          host.deviceId,
          props.control,
          { label: 'remoteProgressLoadingWorkspaces', detail: 'remoteProgressLoadingWorkspacesDetail' },
          setProgress,
          progressRun,
          async () => {
            // The first request establishes the selected Host connection.
            const nextWorkspaces = await props.control<RemoteWorkspaceView[]>('workspaces.list', {
              targetDeviceId: host.deviceId,
            })
            const nextStatus = await props.control<RemoteStatus>('status').catch(() => undefined)
            if (nextStatus !== undefined) setStatus(nextStatus)
            return {
              workspaces: nextWorkspaces,
              status: nextStatus,
            }
          },
          result => connectedProgress(result.status),
        )
        setWorkspaces(result.workspaces)
        setSelectedHost(host)
        setPath('')
        setAddingWorkspace(false)
        setDirectory(undefined)
      } catch (reason) {
        setError(connectionErrorMessageFor(reason, t))
      } finally {
        // A failed attempt expands the full Host list again; a successful one
        // is represented by `selectedHost`.
        setConnectingHost(undefined)
        setBusy(false)
      }
    }

    const browseDirectory = async (nextPath?: string): Promise<void> => {
      if (selectedHost === undefined) return
      setBusy(true)
      setError(undefined)
      try {
        const listing = await props.control<RemoteDirectoryListing>('directory.list', {
          targetDeviceId: selectedHost.deviceId,
          ...(nextPath === undefined ? {} : { path: nextPath }),
        })
        setDirectory(listing)
        setPath(listing.path)
      } catch (reason) {
        setError(connectionErrorMessageFor(reason, t))
      } finally {
        setBusy(false)
      }
    }

    const startAddingWorkspace = (): void => {
      setAddingWorkspace(true)
      setShowAllWorkspaces(false)
      setDirectory(undefined)
      setPath('')
      void browseDirectory()
    }

    const cancelAddingWorkspace = (): void => {
      setAddingWorkspace(false)
      setDirectory(undefined)
      setPath('')
    }

    const refreshRemote = async (): Promise<void> => {
      setBusy(true)
      setNotice(undefined)
      setError(undefined)
      try {
        const nextStatus = await props.control<RemoteStatus>('status')
        setStatus(nextStatus)
        if (nextStatus.controlUnavailable) {
          setError(t('remoteControlUnavailable'))
          return
        }
        if (!nextStatus.available) {
          setDevices([])
          setSelectedHost(undefined)
          setWorkspaces([])
          setShowAllWorkspaces(false)
          setPath('')
          setAddingWorkspace(false)
          setDirectory(undefined)
          return
        }
        try {
          const nextDevices = await props.control<RemoteDevice[]>('devices')
          setDevices(nextDevices)
          if (selectedHost !== undefined) {
            const nextSelectedHost = nextDevices.find(device => device.deviceId === selectedHost.deviceId)
            if (nextSelectedHost === undefined) {
              setSelectedHost(undefined)
              setWorkspaces([])
              setShowAllWorkspaces(false)
              setPath('')
              setAddingWorkspace(false)
              setDirectory(undefined)
            } else {
              setSelectedHost(nextSelectedHost)
              void props.control<RemoteWorkspaceView[]>('workspaces.list', { targetDeviceId: nextSelectedHost.deviceId })
                .then(w => setWorkspaces(w)).catch(() => undefined)
            }
          }
        } catch (reason) {
          setError(connectionErrorMessageFor(reason, t))
        }
      } catch (reason) {
        setError(connectionErrorMessageFor(reason, t))
      } finally {
        setBusy(false)
      }
    }

    const show = async (): Promise<void> => {
      setShowAllWorkspaces(false)
      setOpen(true)
      await refreshRemote()
    }

    React.useEffect(() => props.subscribeOpen(() => { void show() }), [props.subscribeOpen, show])

    React.useEffect(() => {
      // While the host picker lists Hosts, the pushed status keeps the Host
      // account line and the connection progress current; the subscription
      // replays the latest status immediately.
      if (!open || selectedHost !== undefined) return
      return props.statusFeed.subscribe(setStatus)
    }, [open, selectedHost])

    const chooseAnotherHost = (): void => {
      setSelectedHost(undefined)
      setWorkspaces([])
      setShowAllWorkspaces(false)
      setDirectory(undefined)
      setPath('')
      setAddingWorkspace(false)
      setError(undefined)
    }

    const openLocalWorkspaces = async (): Promise<void> => {
      setBusy(true)
      setError(undefined)
      try {
        await props.control('mode.set', { mode: 'local' })
        window.location.reload()
      } catch (reason) {
        setError(messageOf(reason))
        setBusy(false)
      }
    }

    const openWorkspace = async (selection?: { path: string }): Promise<void> => {
      const targetPath = (selection?.path ?? path).trim()
      if (selectedHost === undefined || targetPath === '') return
      setBusy(true)
      setError(undefined)
      try {
        const nextStatus = await props.control<RemoteStatus>('workspace.open', { targetDeviceId: selectedHost.deviceId, path: targetPath })
        setStatus(nextStatus)
        if (nextStatus.workspaceSelection !== undefined) {
          window.sessionStorage.setItem(pendingWorkspaceSelectionKey, JSON.stringify(nextStatus.workspaceSelection))
        }
        window.location.reload()
      } catch (reason) {
        setError(messageOf(reason))
        setBusy(false)
      }
    }

    const remoteLabel = status?.mode === 'remote'
      ? t('activeRemote', { name: status.target?.name ?? t('host') })
      : t('remoteEntry')
    const remoteActionLabel = status?.mode === 'remote'
      ? `${remoteLabel} · ${t('exitRemote')}`
      : remoteLabel
    const visibleWorkspaces = showAllWorkspaces ? workspaces : workspaces.slice(0, 3)
    const selectedHostDetails = selectedHost === undefined ? undefined : [
      formatPlatform(selectedHost.platform),
      selectedHost.harnessVersion === undefined ? undefined : t('harnessVersion', { version: selectedHost.harnessVersion }),
      selectedHost.clientVersion === undefined ? undefined : t('pluginVersion', { version: selectedHost.clientVersion }),
    ].filter(Boolean).join(' · ')
    const connectedClients = status?.host?.connectedClients ?? []
    const connectedCount = connectedClients.length
    const connectedCountLabel = t('connectedClientCount', { count: connectedCount })
    const connectedMenu = status?.hostAuthorizationAvailable === true
      ? React.createElement('div', {
        className: `dshRemoteConnectedMenu${devicesOpen ? ' isOpen' : ''}`,
      },
        React.createElement('a', {
          href: connectedCount > 0 ? '#connected-devices' : undefined,
          className: `dshRemoteConnectedCount${connectedCount > 0 ? ' isOnline isInteractive' : ''}`,
          'aria-expanded': connectedCount > 0 ? devicesOpen : undefined,
          'aria-haspopup': connectedCount > 0 ? 'dialog' : undefined,
          title: connectedCountLabel,
          'aria-label': connectedCountLabel,
          onClick: (event: Event) => {
            event.preventDefault()
            if (connectedCount === 0) return
            setDevicesOpen(current => !current)
          },
        }, connectedCountLabel),
        devicesOpen && connectedCount > 0
          ? React.createElement('div', {
            className: 'dshRemoteConnectedPanel',
            id: 'connected-devices',
            role: 'dialog',
            'aria-label': t('currentConnectedDevices'),
          },
            React.createElement('strong', { className: 'dshRemoteConnectedPanelTitle' }, t('currentConnectedDevices')),
            React.createElement(
              'div',
              { className: 'dshRemoteClientList', 'aria-label': t('currentConnectedDevices') },
              ...connectedClients.map(client => React.createElement('div', {
                key: client.deviceId,
                className: 'dshRemoteClientRow',
              },
                React.createElement('span', null,
                  React.createElement('strong', null, client.name.trim() === '' ? t('unknownDevice') : client.name),
                  React.createElement('small', null, [
                    client.platform === undefined ? undefined : formatPlatform(client.platform),
                    connectedClientModeLabel(client.mode, t),
                  ].filter(Boolean).join(' · '))),
                React.createElement('small', { className: 'dshRemoteClientOnline' }, t('connected')))),
            ))
          : null)
      : null

    // While a Host is connecting only that row stays listed, so the progress
    // panel below the list is visible without scrolling past every device.
    const listedHosts = connectingHost === undefined ? devices : [connectingHost]

    return React.createElement(React.Fragment, null,
      React.createElement('div', { className: `dshRemoteSidebarEntry${status?.mode === 'remote' ? ' isActive' : ''}${props.wide ? ' isWide' : ' isRail'}` },
        React.createElement(status?.mode === 'remote' && props.wide ? 'div' : 'button', {
          ...(status?.mode === 'remote' && props.wide ? {} : {
            type: 'button',
            disabled: status?.mode === 'remote' && busy,
            onClick: () => void (status?.mode === 'remote' ? openLocalWorkspaces() : show()),
          }),
          className: 'dshRemoteModeButton',
          title: props.wide ? remoteLabel : remoteActionLabel,
          'aria-label': props.wide ? remoteLabel : remoteActionLabel,
        }, React.createElement('svg', {
          className: 'dshRemoteComputerIcon',
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
          React.createElement('rect', { x: 3, y: 4, width: 18, height: 13, rx: 2 }),
          React.createElement('path', { d: 'M8 21h8M12 17v4' })), props.wide
          ? React.createElement('span', { className: 'dshRemoteSidebarLabel' }, remoteLabel)
          : null),
        status?.mode === 'remote' && props.wide ? React.createElement('button', {
          type: 'button',
          className: 'dshRemoteExitLink',
          disabled: busy,
          onClick: () => void openLocalWorkspaces(),
        }, t('exitRemote')) : null),
      !open ? null : React.createElement('div', {
        className: 'dshRemoteBackdrop',
        role: 'presentation',
        onMouseDown: (event: MouseEvent) => { if (event.target === event.currentTarget) setOpen(false) },
      }, React.createElement('section', {
        className: `dshRemotePage${selectedHost === undefined ? '' : ' hasSelectedHost'}`,
        role: 'dialog',
        'aria-modal': true,
        'aria-label': selectedHost?.name ?? t('remoteTitle'),
        tabIndex: -1,
        ref: pageRef,
      },
        React.createElement('header', { className: 'dshRemotePageHeader' },
          React.createElement('div', { className: 'dshRemotePageIntro' },
            React.createElement('div', { className: 'dshRemotePageTitleRow' },
              React.createElement('strong', null, selectedHost?.name ?? t('remoteTitle')),
              selectedHost === undefined ? React.createElement('a', {
                className: 'dshRemoteStarLink',
                href: 'https://github.com/liguobao/ds-harness-remote',
                target: '_blank',
                rel: 'noreferrer',
              }, t('starProject')) : null),
            React.createElement('p', null, selectedHostDetails ?? t('remoteDescription'))),
          React.createElement('div', { className: 'dshRemotePageActions' },
            selectedHost === undefined ? null : React.createElement('button', {
              type: 'button',
              className: 'dshRemotePageBack',
              disabled: busy,
              title: t('backToHosts'),
              onClick: chooseAnotherHost,
            }, t('backToHosts')),
            React.createElement('button', {
              type: 'button',
              className: 'dshRemotePageRefresh',
              disabled: busy,
              title: t('refreshRemote'),
              'aria-label': t('refreshRemote'),
              onClick: () => void refreshRemote(),
            }, t('refreshRemoteShort')),
            React.createElement('button', { type: 'button', className: 'dshRemotePageClose', onClick: () => setOpen(false), 'aria-label': t('close') }, '×'))),
        React.createElement('main', { className: 'dshRemotePageBody' },
          status?.mode === 'remote' ? React.createElement('button', {
            type: 'button',
            className: 'dshRemoteLocalLink',
            disabled: busy,
            onClick: () => void openLocalWorkspaces(),
          }, t('openLocalWorkspaces')) : null,
          React.createElement(React.Fragment, null,
            React.createElement(React.Fragment, null,
              selectedHost === undefined ? React.createElement('section', { className: 'dshRemoteHosts', 'aria-label': t('chooseHost') },
                React.createElement('details', { className: 'dshLanManager' },
                  React.createElement('summary', null, t('lanManageConnections')),
                  React.createElement(LanSettingsPanel, { control: props.control, t, onChanged: refreshRemote, onConnect: async (id: string) => {
                    const hosts = await props.control<RemoteDevice[]>('devices')
                    const entry = hosts.find(item => item.deviceId === id)
                    if (entry === undefined || !entry.online) throw new Error(t('connectionReachability'))
                    await selectHost(entry)
                  } })),
                React.createElement('p', { className: 'dshRemoteHint' }, t('lanDirectHint')),
                React.createElement('div', { className: 'dshRemoteSectionHeading' },
                  React.createElement('div', { className: 'dshRemoteSectionTitle' },
                    React.createElement('strong', null, t('chooseHost')),
                    connectedMenu)),
                React.createElement('div', {
                  className: `dshRemoteHostList${connectingHost === undefined ? '' : ' isCollapsed'}`,
                  'aria-busy': connectingHost === undefined ? undefined : true,
                }, listedHosts.length === 0
                  ? (error !== undefined ? null : React.createElement('p', null, busy ? t('checkingConnection') : t('lanNoHosts')))
                  : listedHosts.map(device => React.createElement('button', {
                    type: 'button',
                    key: device.deviceId,
                    disabled: busy || !device.online,
                    'aria-current': connectingHost?.deviceId === device.deviceId ? 'true' : undefined,
                    onClick: () => void selectHost(device),
                  }, React.createElement('span', null,
                    React.createElement('strong', null, device.name),
                    React.createElement('small', null, [
                      formatPlatform(device.platform),
                      device.harnessVersion === undefined ? undefined : t('harnessVersion', { version: device.harnessVersion }),
                      device.clientVersion === undefined ? undefined : t('pluginVersion', { version: device.clientVersion }),
                    ].filter(Boolean).join(' · '))),
                    React.createElement('small', null, t(device.online ? 'online' : 'offline')))))) : null,
              React.createElement(RemoteProgressView, { progress, t }),
              selectedHost === undefined
                ? (connectingHost === undefined ? React.createElement(React.Fragment, null,
                  React.createElement('p', { className: 'dshRemoteHint' }, t('selectHostHint')),
                  React.createElement('footer', { className: 'dshRemoteAccountFooter' },
                    React.createElement('span', null, t('lanTitle')),
                    props.openSettings === undefined ? null : React.createElement('button', {
                      type: 'button', className: 'dshRemoteAccountSettings',
                      onClick: props.openSettings,
                      'aria-label': t('settings'), title: t('settings'),
                    }, t('settings')),
                    null)) : null)
                : React.createElement('section', { className: 'dshRemoteBrowser', 'aria-label': t('chooseDirectory') },
                  React.createElement('div', { className: 'dshRemoteSectionHeading dshRemoteWorkspaceHeading' },
                    React.createElement('strong', null, t(addingWorkspace ? 'addRemoteWorkspace' : 'existingWorkspaces')),
                    addingWorkspace
                      ? React.createElement('button', {
                        type: 'button',
                        className: 'dshRemoteCancelWorkspace',
                        disabled: busy,
                        onClick: cancelAddingWorkspace,
                      }, t('cancelAddWorkspace'))
                      : React.createElement('button', {
                        type: 'button',
                        className: 'dshRemoteAddWorkspace',
                        disabled: busy,
                        title: t('addRemoteWorkspace'),
                        'aria-label': t('addRemoteWorkspace'),
                        onClick: () => startAddingWorkspace(),
                      }, React.createElement('svg', {
                        className: 'dshRemoteAddWorkspaceIcon', viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false,
                      }, React.createElement('path', { d: 'M8 3v10M3 8h10', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' })))),
                  addingWorkspace
                    ? React.createElement('div', { className: 'dshRemoteFolderBrowser' },
                      directory === undefined
                        ? React.createElement('p', null, t('loadingDirectory'))
                        : React.createElement(React.Fragment, null,
                          React.createElement('nav', { className: 'dshRemoteCrumbs', 'aria-label': t('currentDirectory') },
                            directory.crumbs.map(crumb => React.createElement('button', {
                              type: 'button', key: crumb.path, disabled: busy || crumb.path === directory.path,
                              onClick: () => void browseDirectory(crumb.path),
                            }, crumb.path === directory.home ? '⌂' : crumb.name))),
                          React.createElement('div', { className: 'dshRemoteFolderList' }, directory.entries.filter(entry => !entry.hidden).length === 0
                            ? React.createElement('p', null, t('emptyDirectory'))
                            : directory.entries.filter(entry => !entry.hidden).map(entry => React.createElement('button', {
                              type: 'button', key: entry.path, disabled: busy, onClick: () => void browseDirectory(entry.path),
                            }, React.createElement('span', { 'aria-hidden': true }, '▱'), React.createElement('span', null, entry.name)))),
                          directory.truncated ? React.createElement('small', null, t('directoryTruncated')) : null))
                    : React.createElement('div', { className: 'dshRemoteWorkspaceLists' },
                      React.createElement(React.Fragment, null,
                        React.createElement('div', { id: workspaceListId, className: 'dshRemoteDirectoryList' }, workspaces.length === 0
                          ? React.createElement('p', null, t('noRemoteWorkspaces'))
                          : visibleWorkspaces.map(workspace => React.createElement('button', {
                            type: 'button', key: workspace.workspaceId, disabled: busy,
                            className: path === workspace.path ? 'isSelected' : '',
                            'aria-pressed': path === workspace.path,
                            onClick: () => setPath(workspace.path),
                            onDoubleClick: () => void openWorkspace({ path: workspace.path }),
                          }, React.createElement('img', { className: 'dshRemoteWorkspaceIcon', src: deepSeekWorkspaceIcon, alt: '', 'aria-hidden': true }),
                            React.createElement('span', null, workspace.title), React.createElement('small', null, workspace.path))),
                          workspaces.length <= 3 || showAllWorkspaces ? null : React.createElement('button', {
                            type: 'button',
                            className: 'dshRemoteWorkspaceMore',
                            disabled: busy,
                            'aria-controls': workspaceListId,
                            'aria-label': t('showAllWorkspaces'),
                            onClick: () => setShowAllWorkspaces(true),
                          }, React.createElement('span', { 'aria-hidden': true }, '…'))))),
                  React.createElement('footer', { className: 'dshRemoteOpenBar' },
                    React.createElement('div', null, React.createElement('span', null, t('currentDirectory')), React.createElement('strong', null, path || '—')),
                    React.createElement('button', {
                      type: 'button',
                      disabled: busy || path.trim() === '',
                      onClick: () => void openWorkspace(),
                    }, t(busy ? 'openingWorkspace' : addingWorkspace ? 'confirmAddWorkspace' : 'openWorkspace')))))),
          notice === undefined ? null : React.createElement('p', { className: 'dshRemoteNotice', role: 'status' }, notice),
              error === undefined ? null : React.createElement('p', { className: 'dshRemoteError', role: 'alert' }, error)))))
  }

  return RemoteWorkspaceAction
}
