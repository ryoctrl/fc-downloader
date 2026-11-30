/* The current connection: which PC, the app version there, and disconnect. */
import type { Dict } from '@renderer/design/types'
import type { RemotePing } from '@shared/remote'
import { BigButton, Card, Screen } from '../ui'

export function ConnectionScreen({
  L,
  baseUrl,
  ping,
  onDisconnect
}: {
  L: Dict
  baseUrl: string
  ping: RemotePing
  onDisconnect: () => void
}) {
  return (
    <Screen title={L.mConnected}>
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--ok)' }} />
            <span style={{ fontSize: 14, fontWeight: 600 }}>{L.mConnected}</span>
          </div>
          <div
            style={{
              fontFamily: 'var(--mono)',
              fontSize: 12.5,
              marginTop: 10,
              wordBreak: 'break-all',
              color: 'var(--text-2)'
            }}
          >
            {baseUrl}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 8 }}>
            {L.mPcVersion.replace('{version}', () => ping.version)}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 2 }}>
            {L.mDevice.replace('{device}', () => ping.device)}
          </div>
        </Card>
        <BigButton
          variant="danger"
          onClick={() => {
            if (window.confirm(L.mDisconnectConfirm)) onDisconnect()
          }}
        >
          {L.mDisconnect}
        </BigButton>
      </div>
    </Screen>
  )
}
