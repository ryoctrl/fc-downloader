/* The current connection: which PC, the app version there, and disconnect. */
import { Btn } from '@renderer/design/primitives'
import type { Dict } from '@renderer/design/types'
import type { RemotePing } from '@shared/remote'
import { Panel, Row, Screen, useConfirm } from '../ui'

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
  const [dialog, ask] = useConfirm(L)
  return (
    <Screen title={L.mTabConnection}>
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Panel>
          <Row label={L.mConnected}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: 'var(--ok)'
              }}
            >
              <span style={{ width: 7, height: 7, borderRadius: 99, background: 'var(--ok)' }} />
              {ping.app}
            </span>
          </Row>
          <Row label={L.mUrl} hint={<span style={{ fontFamily: 'var(--mono)' }}>{baseUrl}</span>} />
          <Row
            label={L.mPcVersion.replace('{version}', () => ping.version)}
            hint={L.mDevice.replace('{device}', () => ping.device)}
            last
          />
        </Panel>
        <Btn
          variant="danger"
          size="lg"
          icon="x"
          style={{ width: '100%' }}
          onClick={() => {
            void ask(L.mDisconnectConfirm, L.mDisconnect).then((ok) => ok && onDisconnect())
          }}
        >
          {L.mDisconnect}
        </Btn>
      </div>
      {dialog}
    </Screen>
  )
}
