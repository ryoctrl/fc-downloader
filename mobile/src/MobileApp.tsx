/* fc-downloader phone app: connects to the PC's remote API over Tailscale. */
import { useEffect, useState, type CSSProperties } from 'react'
import { LANG } from '@renderer/design/i18n'
import { resolveLanguage } from '@renderer/design/language'
import type { RemotePing } from '@shared/remote'
import { errorText } from './errors'
import {
  clearConnection,
  getFetch,
  listenPairLinks,
  loadConnection,
  saveConnection
} from './platform'
import { RemoteClient, RemoteError } from './remote'
import { ConnectScreen } from './screens/ConnectScreen'
import { Home } from './Home'
import { Icon } from '@renderer/design/icons'
import { Btn, SectionLabel } from '@renderer/design/primitives'
import type { Dict } from '@renderer/design/types'
import { EmptyState, Message, Panel, PrimaryButton, Screen } from './ui'

const ACCENT = '#2f6df0'

function useSystemTheme(): 'light' | 'dark' {
  const query = '(prefers-color-scheme: dark)'
  const [dark, setDark] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = (): void => setDark(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return dark ? 'dark' : 'light'
}

type State =
  | { kind: 'checking' }
  | { kind: 'connect'; error?: string; link?: { baseUrl: string; code: string } }
  /** `unreachable`: the request didn't reach the PC (asleep, app closed, Tailscale off). */
  | { kind: 'offline'; error: string; unreachable: boolean }
  | { kind: 'ready'; client: RemoteClient; ping: RemotePing }

/** What to check when the PC can't be reached. */
function OfflineChecks({ L }: { L: Dict }) {
  const items: [string, string][] = [
    ['globe', L.mCheckTailscale],
    ['hdd', L.mCheckPcAwake],
    ['download', L.mCheckAppRunning],
    ['gear', L.mCheckRemoteOn]
  ]
  return (
    <div style={{ marginBottom: 14 }}>
      <SectionLabel>{L.mOfflineChecks}</SectionLabel>
      {items.map(([icon, text]) => (
        <div
          key={text}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 9,
            padding: '7px 0',
            fontSize: 12.5,
            lineHeight: 1.5,
            color: 'var(--text-2)'
          }}
        >
          <Icon
            name={icon}
            size={15}
            style={{ color: 'var(--text-3)', marginTop: 2, flexShrink: 0 }}
          />
          {text}
        </div>
      ))}
    </div>
  )
}

export function MobileApp() {
  const L = LANG[resolveLanguage(null, navigator.languages)]
  const theme = useSystemTheme()
  const [state, setState] = useState<State>(() =>
    loadConnection() ? { kind: 'checking' } : { kind: 'connect' }
  )

  // Re-check a saved connection on launch (and on "try again"). The result
  // only applies while still checking (a pairing link may have taken over).
  const check = async (): Promise<void> => {
    const saved = loadConnection()
    if (!saved) {
      setState({ kind: 'connect' })
      return
    }
    setState({ kind: 'checking' })
    const settle = (next: State): void =>
      setState((prev) => (prev.kind === 'checking' ? next : prev))
    try {
      const client = new RemoteClient(saved, await getFetch())
      settle({ kind: 'ready', client, ping: await client.ping() })
    } catch (err) {
      const message = errorText(err, L)
      // A rejected token needs pairing again; anything else may be temporary.
      if (err instanceof RemoteError && err.kind === 'unauthorized') {
        settle({ kind: 'connect', error: message })
      } else {
        settle({
          kind: 'offline',
          error: message,
          unreachable: err instanceof RemoteError && err.kind === 'network'
        })
      }
    }
  }
  useEffect(() => {
    if (state.kind === 'checking') void check()
    // Only on launch; later checks are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Couldn't reach the PC: try again by itself when the app comes back to the
  // front (the user may have woken the PC or turned Tailscale on meanwhile).
  useEffect(() => {
    if (state.kind !== 'offline') return
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') void check()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.kind])

  // Opened from a pairing link (QR scanned with the iPhone camera): pair now,
  // replacing any saved connection once it succeeds.
  useEffect(() => listenPairLinks((link) => setState({ kind: 'connect', link })), [])

  const rootStyle = {
    '--accent': ACCENT,
    '--accent-tint': `color-mix(in srgb, ${ACCENT} 13%, transparent)`,
    '--accent-shadow': `color-mix(in srgb, ${ACCENT} 34%, transparent)`,
    '--accent-hue': 256,
    colorScheme: theme,
    height: '100%',
    background: 'var(--bg)',
    color: 'var(--text)'
  } as CSSProperties

  const body = (() => {
    switch (state.kind) {
      case 'checking':
        return (
          <Screen title="fc-downloader">
            <div style={{ padding: 24 }}>
              <Message tone="info">{L.mConnecting}</Message>
            </div>
          </Screen>
        )
      case 'connect':
        return (
          <ConnectScreen
            L={L}
            key={state.link ? `${state.link.baseUrl} ${state.link.code}` : 'manual'}
            initialUrl={loadConnection()?.baseUrl}
            initialError={state.error}
            link={state.link}
            onConnected={(client, ping) => {
              saveConnection(client.connection)
              setState({ kind: 'ready', client, ping })
            }}
          />
        )
      case 'offline':
        return (
          <Screen title="fc-downloader">
            <div style={{ padding: 14 }}>
              <Panel>
                <EmptyState icon="globe">
                  <Message tone="error">{state.unreachable ? L.mUnreachable : state.error}</Message>
                </EmptyState>
                {state.unreachable && <OfflineChecks L={L} />}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <PrimaryButton icon="refresh" onClick={() => void check()}>
                    {L.mRetry}
                  </PrimaryButton>
                  <Btn
                    variant="ghost"
                    size="lg"
                    icon="link"
                    style={{ width: '100%' }}
                    onClick={() => setState({ kind: 'connect' })}
                  >
                    {L.mConnectTitle}
                  </Btn>
                </div>
              </Panel>
            </div>
          </Screen>
        )
      case 'ready':
        return (
          <Home
            L={L}
            client={state.client}
            ping={state.ping}
            onDisconnect={() => {
              clearConnection()
              setState({ kind: 'connect' })
            }}
          />
        )
    }
  })()

  return (
    <div data-theme={theme} style={rootStyle}>
      {body}
    </div>
  )
}
