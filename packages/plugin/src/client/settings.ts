import type { LocalizedMessage, Translate } from '../client-locale.js'
import { lanStyles } from './styles.js'
import { formatLanConnectionUrl, parseLanConnectionUrl } from '../lan-url.js'
import type { StatusFeed } from '../status-stream.js'
import { messageOf } from './presentation.js'
import type { ClientReact, PluginSettingsView, RemoteStatus } from './types.js'

export function createRemotePluginOptions(React: ClientReact) {
  function RemotePluginOptions(props: {
    control: <T>(endpoint: string, payload?: unknown) => Promise<T>
    statusFeed: StatusFeed<RemoteStatus>
    onSignIn: () => void
    t: Translate
    view?: 'summary' | 'page'
  }): unknown {
    const { t } = props
    const [remoteToolsBusy, setRemoteToolsBusy] = React.useState(false)
    const [remoteToolsEnabled, setRemoteToolsEnabled] = React.useState(true)
    const [loaded, setLoaded] = React.useState(false)
    const [writable, setWritable] = React.useState(false)
    const [terminalEnabled, setTerminalEnabled] = React.useState(false)
    const [terminalBusy, setTerminalBusy] = React.useState(false)
    const [notice, setNotice] = React.useState<LocalizedMessage | undefined>(undefined)
    const [error, setError] = React.useState<string | undefined>(undefined)
    const applyView = (view: PluginSettingsView): void => {
      setTerminalEnabled(view.config.terminal?.enabled ?? true)
      setRemoteToolsEnabled(view.config.remoteTools?.enabled ?? true)
      setWritable(view.writable)
      setLoaded(true)
    }

    React.useEffect(() => {
      let active = true
      void props.control<PluginSettingsView>('settings.get').then(view => { if (active) applyView(view) }).catch(reason => { if (active) setError(messageOf(reason)) })
      return () => { active = false }
    }, [])

    const setTerminalRemote = async (enabled: boolean): Promise<void> => {
      const previous = terminalEnabled
      setTerminalEnabled(enabled)
      setTerminalBusy(true)
      setError(undefined)
      setNotice(undefined)
      try {
        const view = await props.control<PluginSettingsView>('settings.development.set', { terminalEnabled: enabled })
        applyView(view)
        setNotice({ key: 'terminalSaved' })
      } catch (reason) {
        setTerminalEnabled(previous)
        setError(messageOf(reason))
      } finally {
        setTerminalBusy(false)
      }
    }

    const setRemoteTools = async (enabled: boolean): Promise<void> => {
      setRemoteToolsBusy(true); setError(undefined); setNotice(undefined)
      try {
        // Include the terminal value for compatibility with older Hosts whose
        // development settings endpoint requires one of the legacy fields.
        const view = await props.control<PluginSettingsView>('settings.development.set', { remoteToolsEnabled: enabled, terminalEnabled })
        applyView(view)
        setNotice({ key: 'remoteToolsSaved' })
      }
      catch (reason) { setRemoteToolsEnabled(!enabled); setError(messageOf(reason)) }
      finally { setRemoteToolsBusy(false) }
    }

    const developmentSetting = React.createElement('section', { className: 'dshRemoteDevelopmentSettings' },
      React.createElement('div', { className: 'dshRemoteAuthorizationSetting' },
        React.createElement('div', null, React.createElement('strong', null, t('terminalRemote')),
          React.createElement('p', null, t('terminalRemoteHint'))),
        React.createElement('input', {
          type: 'checkbox', role: 'switch', checked: terminalEnabled,
          disabled: terminalBusy || !writable, 'aria-label': t('terminalRemote'),
          onChange: (event: Event) => void setTerminalRemote((event.target as HTMLInputElement).checked)
        })),
      React.createElement('div', { className: 'dshRemoteAuthorizationSetting' },
        React.createElement('div', null, React.createElement('strong', null, t('remoteTools')), React.createElement('p', null, t('remoteToolsHint'))),
        React.createElement('input', { type: 'checkbox', role: 'switch', checked: remoteToolsEnabled, disabled: remoteToolsBusy || !writable, 'aria-label': t('remoteTools'), onChange: (event: Event) => { const enabled = (event.target as HTMLInputElement).checked; setRemoteToolsEnabled(enabled); void setRemoteTools(enabled) } })),
      )

    if (props.view === 'summary') return React.createElement('span', null, t('pluginDescription'))

    return React.createElement('div', { className: 'dshRemotePluginCard dshRemotePluginModern isOpen' },
      React.createElement('div', { className: 'dshRemotePluginCardHeader' },
        React.createElement('strong', null, t('lanTitle'))),
      React.createElement('div', { className: 'dshRemotePluginCardBody' },
        React.createElement(LanSettingsPanel, { control: props.control, t }),
        loaded ? developmentSetting : null,
        error === undefined && notice === undefined ? null : React.createElement('p', { className: error === undefined ? 'dshRemoteNotice' : 'dshRemoteError', role: error === undefined ? 'status' : 'alert' }, error ?? t(notice!.key, notice!.params))))
  }

  const LanSettingsPanel = createLanSettingsPanel(React)
  return RemotePluginOptions
}

interface LanHost { id: string; name: string; host: string; port: number; accessToken?: string }
interface LanSettingsView {
  interfaces?: Array<{ name: string; address: string; family: string; internal: boolean }>
  config: { enabled: boolean; bindAddress: string; port: number; accessToken: string; hosts: LanHost[] }
  writable: boolean
  error?: string
  listener?: { configured: boolean; listening: boolean; address?: string; port?: number }
}

export function createLanSettingsPanel(React: ClientReact) {
  return function LanSettingsPanel(props: {
    control: <T>(endpoint: string, payload?: unknown) => Promise<T>
    t: Translate
    onChanged?: () => Promise<void>
    onConnect?: (id: string) => Promise<void>
  }): unknown {
    const { t } = props
    const [view, setView] = React.useState<LanSettingsView | undefined>(undefined)
    const [busy, setBusy] = React.useState(false)
    const [error, setError] = React.useState<string | undefined>(undefined)
    const [notice, setNotice] = React.useState(false)
    const [editing, setEditing] = React.useState<LanHost | undefined>(undefined)
    const [deleting, setDeleting] = React.useState<string | undefined>(undefined)
    const [name, setName] = React.useState('')
    const [host, setHost] = React.useState('')
    const [port, setPort] = React.useState('')
    const [token, setToken] = React.useState('')
    const [listenerTokenVisible, setListenerTokenVisible] = React.useState(false)
    const [connectionUrl, setConnectionUrl] = React.useState('')
    const [shareUrls, setShareUrls] = React.useState<string[]>([])
    const [copied, setCopied] = React.useState(false)
    const invalidateShare = (): void => { setShareUrls([]); setCopied(false) }
    const load = async (): Promise<void> => {
      try { setView(await props.control<LanSettingsView>('lan.settings.get')); setError(undefined) }
      catch { setError(t('lanLoadFailed')) }
    }
    React.useEffect(() => { void load() }, [])
    const validPort = (value: string): boolean => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 65535
    const save = async (patch: Partial<LanSettingsView['config']>): Promise<boolean> => {
      setBusy(true); setError(undefined); setNotice(false); invalidateShare()
      try {
        await props.control('lan.settings.set', patch)
        const saved = await props.control<LanSettingsView>('lan.settings.get')
        setView(previous => {
          if (!previous || patch.enabled !== undefined) return saved
          // Saving a peer must not silently discard unsaved listener fields.
          return { ...saved, config: { ...saved.config, enabled: previous.config.enabled,
            bindAddress: previous.config.bindAddress, port: previous.config.port,
            accessToken: previous.config.accessToken } }
        })
        if (saved.error) throw new Error(t('lanApplyFailed'))
        if (patch.enabled !== undefined && (saved.config.enabled !== patch.enabled
          || saved.config.port !== patch.port || saved.config.bindAddress !== patch.bindAddress
          || (saved.listener && saved.listener.listening !== patch.enabled))) {
          throw new Error(t('lanApplyFailed'))
        }
        setNotice(true)
        await props.onChanged?.()
        return true
      } catch (reason) {
        // A rejected apply may already have stopped the previous listener.
        // Refresh runtime status without discarding the user's retry draft.
        try {
          const actual = await props.control<LanSettingsView>('lan.settings.get')
          setView(previous => previous ? { ...actual, config: { ...previous.config, hosts: actual.config.hosts } } : actual)
        } catch {
          setView(previous => previous ? { ...previous, listener: undefined } : previous)
        }
        setError(messageOf(reason)); return false
      }
      finally { setBusy(false) }
    }
    const editHost = (entry?: LanHost): void => {
      setEditing(entry); setName(entry?.name ?? ''); setHost(entry?.host ?? '')
      setPort(entry === undefined ? '' : String(entry.port)); setToken(entry?.accessToken ?? '')
      setError(undefined); setNotice(false)
    }
    const submitHost = async (connect = false): Promise<void> => {
      if (view === undefined) return
      const address = host.trim()
      if (!address || /[\s/?#@]/.test(address) || address.includes('://')) { setError(t('lanInvalidAddress')); return }
      if (!validPort(port)) { setError(t('lanInvalidPort')); return }
      if (token !== '' && token.trim().length < 16) { setError(t('lanTokenTooShort')); return }
      const entry: LanHost = { id: editing?.id ?? crypto.randomUUID(), name: name.trim() || address, host: address, port: Number(port), ...(token === '' ? {} : { accessToken: token }) }
      if (await save({ hosts: editing === undefined ? [...view.config.hosts, entry] : view.config.hosts.map(item => item.id === entry.id ? entry : item) })) {
        setEditing(undefined); setName(''); setHost(''); setPort(''); setToken('')
        if (connect) { try { await props.onConnect?.(entry.id) } catch (reason) { setError(messageOf(reason)) } }
      }
    }
    const importUrl = async (connect: boolean): Promise<void> => {
      if (view === undefined) return
      let endpoint
      try { endpoint = parseLanConnectionUrl(connectionUrl) }
      catch { setError(t('lanInvalidUrl')); return }
      const existing = view.config.hosts.find(item => item.host === endpoint.host && item.port === endpoint.port)
      const entry: LanHost = { ...endpoint, id: existing?.id ?? crypto.randomUUID(), name: name.trim() || existing?.name || endpoint.host }
      if (await save({ hosts: existing ? view.config.hosts.map(item => item.id === existing.id ? entry : item) : [...view.config.hosts, entry] })) {
        setConnectionUrl('')
        if (connect) { try { await props.onConnect?.(entry.id) } catch (reason) { setError(messageOf(reason)) } }
      }
    }
    const generateUrls = async (): Promise<void> => {
      if (view === undefined) return
      setBusy(true); setError(undefined); invalidateShare()
      try {
        // Always fetch the committed Host settings, never advertise an unsaved token/port.
        const saved = await props.control<LanSettingsView>('lan.settings.get')
        if (!saved.config.enabled || !saved.config.accessToken || saved.error || saved.listener?.listening === false) {
          setView(previous => previous ? { ...saved, config: previous.config } : saved)
          setError(t('lanUrlNeedsListener')); return
        }
        const addresses = saved.config.bindAddress === '0.0.0.0' || saved.config.bindAddress === '::'
          ? (saved.interfaces ?? []).filter(item => !item.internal && item.family === 'IPv4').map(item => item.address)
          : [saved.config.bindAddress]
        const urls = [...new Set(addresses)].map(host => formatLanConnectionUrl({host, port: saved.config.port, accessToken: saved.config.accessToken}))
        if (urls.length === 0) { setError(t('lanNoShareAddress')); return }
        setShareUrls(urls)
      } catch { setError(t('lanGenerateUrlFailed')) }
      finally { setBusy(false) }
    }
    const field = (label: string, value: string, change: (value: string) => void, type = 'text'): unknown => React.createElement('label', null,
      React.createElement('span', null, label), React.createElement('input', {
        type, value, disabled: busy || !view?.writable, autoComplete: 'off',
        onChange: (event: Event) => change((event.target as HTMLInputElement).value),
      }))
    if (view === undefined) return React.createElement('div', { className: 'dshLanSettings' },
      error === undefined ? React.createElement('span', { role: 'progressbar', 'aria-label': t('loadingSettings') }) : React.createElement('div', null,
        React.createElement('p', { role: 'alert' }, error), React.createElement('button', { type: 'button', onClick: () => void load() }, t('refreshRemoteShort'))))
    const config = view.config
    const update = (patch: Partial<LanSettingsView['config']>): void => {
      invalidateShare(); setNotice(false)
      setView(previous => previous ? { ...previous, config: { ...previous.config, ...patch } } : previous)
    }
    const bindOptions: { address: string; label: string; disabled?: boolean }[] = [
      { address: '0.0.0.0', label: t('lanAllIpv4') },
      ...(view.interfaces ?? [])
        .filter(item => item.family === 'IPv4' && !item.internal && !item.address.startsWith('127.'))
        .map(item => ({ address: item.address, label: `${item.name} · ${item.address} · ${item.family}` })),
    ]
    if (!bindOptions.some(item => item.address === config.bindAddress)) {
      bindOptions.push({ address: config.bindAddress, label: `${config.bindAddress} · ${t('lanUnavailableAddress')}`, disabled: true })
    }
    return React.createElement('section', { className: 'dshLanSettings' },
      React.createElement('style', null, lanStyles),
      React.createElement('p', null, t('lanDirectHint')),
      React.createElement('form', { onSubmit: (event: Event) => { event.preventDefault(); void importUrl(props.onConnect !== undefined) } },
        field(t('lanConnectionUrl'), connectionUrl, setConnectionUrl, 'password'),
        React.createElement('p', null, t('lanUrlHint')),
        React.createElement('button', { type: 'submit', disabled: busy || !view.writable || !connectionUrl.trim() }, t(props.onConnect ? 'lanConnectUrl' : 'lanImportUrl'))),
      React.createElement('ul', null, config.hosts.map(entry => React.createElement('li', { className: 'dshLanRow', key: entry.id },
        React.createElement('span', null, React.createElement('strong', null, entry.name), ' · ', `${entry.host}:${entry.port}`),
        deleting === entry.id ? React.createElement('div', { className: 'dshLanActions' },
          React.createElement('span', null, t('lanDeleteConfirm', { name: entry.name })),
          React.createElement('button', { type: 'button', disabled: busy || !view.writable, onClick: () => void save({ hosts: config.hosts.filter(item => item.id !== entry.id) }).then(ok => { if (ok) setDeleting(undefined) }) }, t('lanDeleteHost')),
          React.createElement('button', { type: 'button', disabled: busy, onClick: () => setDeleting(undefined) }, t('lanCancel')))
          : React.createElement('div', { className: 'dshLanActions' },
            React.createElement('button', { type: 'button', disabled: busy || !view.writable, onClick: () => editHost(entry) }, t('lanEditHost')),
            React.createElement('button', { type: 'button', disabled: busy || !view.writable, onClick: () => setDeleting(entry.id) }, t('lanDeleteHost')))))),
      React.createElement('form', { onSubmit: (event: Event) => { event.preventDefault(); void submitHost() } },
        React.createElement('strong', null, t(editing === undefined ? 'lanAddHost' : 'lanEditHost')),
        field(t('lanHostName'), name, setName),
        React.createElement('div', { className: 'dshLanFields' }, field(t('lanHostAddress'), host, setHost), field(t('lanPort'), port, setPort, 'number')),
        field(t('lanOptionalToken'), token, setToken, 'password'),
        React.createElement('div', { className: 'dshLanActions' },
          React.createElement('button', { type: 'submit', disabled: busy || !view.writable || host.trim() === '' }, t(busy ? 'saving' : 'save')),
          props.onConnect === undefined ? null : React.createElement('button', { type: 'button', disabled: busy || !view.writable || host.trim() === '', onClick: () => void submitHost(true) }, t('lanConnect')),
          editing === undefined ? null : React.createElement('button', { type: 'button', disabled: busy, onClick: () => editHost() }, t('lanCancel')))),
      React.createElement('details', null, React.createElement('summary', null, t('lanListener')),
        React.createElement('div', { className: 'dshLanListener' },
          React.createElement('p', null, t('lanListenHint')),
          React.createElement('p', { role: 'status' }, t(view.listener === undefined ? 'lanListenerUnknown' : view.listener.listening ? 'lanListenerRunning' : 'lanListenerStopped'),
            view.listener?.listening && view.listener.address ? ` ${view.listener.address}:${view.listener.port}` : ''),
          view.error ? React.createElement('p', { className: 'dshRemoteError', role: 'alert' }, t('lanApplyFailed')) : null,
          React.createElement('label', null, t('lanListener'), React.createElement('input', { type: 'checkbox', role: 'switch', 'aria-checked': config.enabled, checked: config.enabled, disabled: busy || !view.writable, onChange: (event: Event) => update({ enabled: (event.target as HTMLInputElement).checked }) })),
          React.createElement('div', { className: 'dshLanFields' },
            React.createElement('label', null, React.createElement('span', null, t('lanBindAddress')),
              React.createElement('select', { value: config.bindAddress, disabled: busy || !view.writable,
                onChange: (event: Event) => update({ bindAddress: (event.target as HTMLSelectElement).value }) },
              ...bindOptions.map((item, index) => React.createElement('option', { key: `${index}:${item.address}`, value: item.address, disabled: item.disabled }, item.label)))),
            field(t('lanPort'), String(config.port), value => update({ port: Number(value) }), 'number')),
          React.createElement('p', null, t('lanAddressSelectionHint')),
          field(t('lanAccessToken'), config.accessToken, value => update({ accessToken: value }), listenerTokenVisible ? 'text' : 'password'),
          React.createElement('div', { className: 'dshLanActions' },
            React.createElement('button', { type: 'button', 'aria-pressed': listenerTokenVisible, onClick: () => setListenerTokenVisible(current => !current) }, t(listenerTokenVisible ? 'lanHideToken' : 'lanShowToken'))),
          React.createElement('p', null, t('lanListenerTokenHint')),
          React.createElement('div', { className: 'dshLanActions' },
            React.createElement('button', { type: 'button', disabled: busy || !view.writable, onClick: () => void generateUrls() }, t('lanGenerateUrl')),
            shareUrls.length ? React.createElement('button', { type: 'button', onClick: invalidateShare }, t('lanHideUrls')) : null),
          ...shareUrls.map(url => React.createElement('label', { key: url.slice(0, url.indexOf('#')) },
            React.createElement('span', null, t('lanConnectionUrl')),
            React.createElement('input', { readOnly: true, value: url, autoComplete: 'off', spellCheck: false, onFocus: (event: Event) => (event.target as HTMLInputElement).select() }),
            React.createElement('button', { type: 'button', onClick: () => {
              if (!navigator.clipboard?.writeText) { setError(t('lanCopyUrlFailed')); return }
              void navigator.clipboard.writeText(url).then(() => setCopied(true), () => setError(t('lanCopyUrlFailed')))
            } }, t('lanCopyUrl')))),
          copied ? React.createElement('p', { role: 'status' }, t('lanUrlCopied')) : null,
          shareUrls.length ? React.createElement('p', null, t('lanShareUrlWarning')) : null,
          React.createElement('button', { type: 'button', disabled: busy || !view.writable, onClick: () => {
            if (!validPort(String(config.port))) { setError(t('lanInvalidPort')); return }
            if (config.accessToken !== '' && config.accessToken.trim().length < 16) { setError(t('lanTokenTooShort')); return }
            void save({ enabled: config.enabled, bindAddress: config.bindAddress.trim(), port: config.port, accessToken: config.accessToken })
          } }, t('lanSaveListener')))),
      !view.writable ? React.createElement('p', null, t('readOnly')) : null,
      React.createElement('p', { className: error === undefined ? 'dshRemoteNotice' : 'dshRemoteError', role: error === undefined ? 'status' : 'alert', 'aria-live': 'polite' }, error ?? (notice ? t('lanSaved') : '')))
  }
}
