/*
 * Pair this phone with the PC: scan the QR shown in the PC's settings (or open
 * its link with the iPhone camera), or type the PC URL and the pairing code.
 * The code is exchanged for this phone's own token, which is then saved.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SectionLabel } from '@renderer/design/primitives'
import { Btn } from '@renderer/design/primitives'
import type { Dict } from '@renderer/design/types'
import { parsePairLink, type RemotePing } from '@shared/remote'
import { errorText } from '../errors'
import { canScan, defaultBaseUrl, getFetch, scanQr } from '../platform'
import { normalizeBaseUrl, pairWithCode, RemoteClient } from '../remote'
import { fieldStyle, Message, Panel, PrimaryButton, Screen } from '../ui'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={{ display: 'block', marginTop: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>
        {label}
      </div>
      {children}
    </label>
  )
}

export function ConnectScreen({
  L,
  initialUrl,
  initialError,
  link,
  onConnected
}: {
  L: Dict
  initialUrl?: string
  initialError?: string
  /** A pairing link the app was opened with: pair right away. */
  link?: { baseUrl: string; code: string } | null
  onConnected: (client: RemoteClient, ping: RemotePing) => void
}) {
  const [url, setUrl] = useState(link?.baseUrl ?? initialUrl ?? defaultBaseUrl())
  const [code, setCode] = useState(link?.code ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(initialError)

  const pair = async (rawUrl: string, rawCode: string): Promise<void> => {
    const baseUrl = normalizeBaseUrl(rawUrl)
    if (!baseUrl) {
      setError(L.mErrUrl)
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      const fetchFn = await getFetch()
      const { token } = await pairWithCode(baseUrl, rawCode, fetchFn)
      const client = new RemoteClient({ baseUrl, token }, fetchFn)
      onConnected(client, await client.ping())
    } catch (err) {
      setError(errorText(err, L))
    } finally {
      setBusy(false)
    }
  }

  // Opened from a pairing link: pair once, automatically.
  const autoPaired = useRef(false)
  useEffect(() => {
    if (link && !autoPaired.current) {
      autoPaired.current = true
      void pair(link.baseUrl, link.code)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link])

  const scan = async (): Promise<void> => {
    setError(undefined)
    const text = await scanQr()
    if (!text) return
    const scanned = parsePairLink(text)
    if (!scanned) {
      setError(L.mErrNotPairQr)
      return
    }
    setUrl(scanned.baseUrl)
    setCode(scanned.code)
    void pair(scanned.baseUrl, scanned.code)
  }

  return (
    <Screen title="fc-downloader">
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Panel title={L.mConnectTitle} desc={L.mConnectDesc}>
          <PrimaryButton icon="camera" onClick={() => void scan()} disabled={busy || !canScan()}>
            {busy ? L.mPairing : L.mScanQr}
          </PrimaryButton>
          {!canScan() && (
            <div style={{ marginTop: 8 }}>
              <Message tone="info">{L.mScanUnavailable}</Message>
            </div>
          )}
          {error && (
            <div style={{ marginTop: 10 }}>
              <Message tone="error">{error}</Message>
            </div>
          )}
        </Panel>

        <Panel>
          <SectionLabel>{L.mEnterCode}</SectionLabel>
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
              style={{ ...fieldStyle, fontFamily: 'var(--mono)' }}
            />
          </Field>
          <Field label={L.mPairCode}>
            <input
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              placeholder="ABCD-EFGH-JKLM-NPQR"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !busy) void pair(url, code)
              }}
              style={{ ...fieldStyle, fontFamily: 'var(--mono)', letterSpacing: '.04em' }}
            />
          </Field>
          <div style={{ marginTop: 14 }}>
            <Btn
              variant="ghost"
              size="lg"
              icon="link"
              style={{ width: '100%', opacity: busy || !url.trim() || !code.trim() ? 0.5 : 1 }}
              onClick={() => {
                if (!busy && url.trim() && code.trim()) void pair(url, code)
              }}
            >
              {busy ? L.mPairing : L.mPairButton}
            </Btn>
          </div>
        </Panel>
      </div>
    </Screen>
  )
}
