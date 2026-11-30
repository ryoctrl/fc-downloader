/* Enter the PC URL and the device token, check them with a ping, then save. */
import { useState } from 'react'
import type { Dict } from '@renderer/design/types'
import type { RemotePing } from '@shared/remote'
import { errorText } from '../errors'
import { defaultBaseUrl, getFetch } from '../platform'
import { normalizeBaseUrl, RemoteClient, type Connection } from '../remote'
import { BigButton, Card, inputStyle, Message, Screen } from '../ui'

export function ConnectScreen({
  L,
  initial,
  initialError,
  onConnected
}: {
  L: Dict
  initial: Connection | null
  initialError?: string
  onConnected: (client: RemoteClient, ping: RemotePing) => void
}) {
  const [url, setUrl] = useState(initial?.baseUrl ?? defaultBaseUrl())
  const [token, setToken] = useState(initial?.token ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(initialError)

  const connect = async (): Promise<void> => {
    const baseUrl = normalizeBaseUrl(url)
    if (!baseUrl) {
      setError(L.mErrUrl)
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      const client = new RemoteClient({ baseUrl, token: token.trim() }, await getFetch())
      const ping = await client.ping()
      onConnected(client, ping)
    } catch (err) {
      setError(errorText(err, L))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen title="fc-downloader">
      <div style={{ padding: 16 }}>
        <Card>
          <div style={{ fontSize: 17, fontWeight: 700 }}>{L.mConnectTitle}</div>
          <div style={{ fontSize: 13, color: 'var(--text-3)', lineHeight: 1.55, marginTop: 6 }}>
            {L.mConnectDesc}
          </div>
          <label style={{ display: 'block', marginTop: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{L.mUrl}</div>
            <input
              type="url"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="https://fc-downloader.example.ts.net"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              style={inputStyle}
            />
          </label>
          <label style={{ display: 'block', marginTop: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{L.mToken}</div>
            <input
              type="password"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !busy) void connect()
              }}
              style={{ ...inputStyle, fontFamily: 'var(--mono)' }}
            />
          </label>
          {error && (
            <div style={{ marginTop: 12 }}>
              <Message tone="error">{error}</Message>
            </div>
          )}
          <div style={{ marginTop: 16 }}>
            <BigButton
              onClick={() => void connect()}
              disabled={busy || !url.trim() || !token.trim()}
            >
              {busy ? L.mConnecting : L.mConnect}
            </BigButton>
          </div>
        </Card>
      </div>
    </Screen>
  )
}
