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
import { Btn } from '@renderer/design/primitives'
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
  | { kind: 'offline'; error: string }
  | { kind: 'ready'; client: RemoteClient; ping: RemotePing }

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
        settle({ kind: 'offline', error: message })
      }
    }
  }
  useEffect(() => {
    if (state.kind === 'checking') void check()
    // Only on launch; later checks are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
                  <Message tone="error">{state.error}</Message>
                </EmptyState>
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
