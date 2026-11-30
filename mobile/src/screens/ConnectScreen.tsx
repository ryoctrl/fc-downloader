/* Enter the PC URL and the device token, check them with a ping, then save. */
import { useState } from 'react'
import type { Dict } from '@renderer/design/types'
import type { RemotePing } from '@shared/remote'
import { errorText } from '../errors'
import { defaultBaseUrl, getFetch } from '../platform'
import { normalizeBaseUrl, RemoteClient, type Connection } from '../remote'
import { fieldStyle, Message, Panel, PrimaryButton, Screen } from '../ui'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'block', marginTop: 14 }}>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>
        {label}
      </div>
      {children}
    </label>
  )
}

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
      <div style={{ padding: 14 }}>
        <Panel title={L.mConnectTitle} desc={L.mConnectDesc}>
          <Field label={L.mUrl}>
            <input
              type="url"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="https://fc-downloader.example.ts.net"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              style={{ ...fieldStyle, fontFamily: 'var(--mono)', fontSize: 16 }}
            />
          </Field>
          <Field label={L.mToken}>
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
              style={{ ...fieldStyle, fontFamily: 'var(--mono)' }}
            />
          </Field>
          {error && (
            <div style={{ marginTop: 12 }}>
              <Message tone="error">{error}</Message>
            </div>
          )}
          <div style={{ marginTop: 16 }}>
            <PrimaryButton
              icon="link"
              onClick={() => void connect()}
              disabled={busy || !url.trim() || !token.trim()}
            >
              {busy ? L.mConnecting : L.mConnect}
            </PrimaryButton>
          </div>
        </Panel>
      </div>
    </Screen>
  )
}
