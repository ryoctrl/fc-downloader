/* The current connection (which PC, the app version there, disconnect) and the
 * "tell me when a download finishes" setting. */
import { useEffect, useState } from 'react'
import { Btn, Toggle } from '@renderer/design/primitives'
import type { Dict } from '@renderer/design/types'
import type { RemotePing } from '@shared/remote'
import { notifyPermission, requestNotifyPermission } from '../notify'
import { Message, Panel, Row, Screen, useConfirm } from '../ui'

export function ConnectionScreen({
  L,
  baseUrl,
  ping,
  notify,
  onNotifyChange,
  onDisconnect
}: {
  L: Dict
  baseUrl: string
  ping: RemotePing
  notify: boolean
  onNotifyChange: (on: boolean) => void
  onDisconnect: () => void
}) {
  const [dialog, ask] = useConfirm(L)
  // Notifications turned on here but refused by the phone.
  const [denied, setDenied] = useState(false)
  useEffect(() => {
    if (!notify) return setDenied(false)
    let alive = true
    void notifyPermission().then((p) => alive && setDenied(p === 'denied'))
    return () => {
      alive = false
    }
  }, [notify])
  const toggleNotify = (): void => {
    const on = !notify
    onNotifyChange(on)
    if (on) void requestNotifyPermission().then((ok) => setDenied(!ok))
  }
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
        <Panel>
          <Row label={L.mNotifyDone} hint={L.mNotifyDoneHint} last>
            <Toggle on={notify} onClick={toggleNotify} />
          </Row>
          {notify && denied && (
            <div style={{ marginTop: 8 }}>
              <Message tone="error">{L.mNotifyDenied}</Message>
            </div>
          )}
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
