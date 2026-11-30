/*
 * Tell the user when a download finishes on the PC, while this app is open:
 * poll the PC's snapshot (every few seconds, only while the app is in front),
 * then show a banner in the app and a phone notification.
 */
import { useEffect, useRef, useState } from 'react'
import { FC } from '@renderer/design/data'
import { Icon } from '@renderer/design/icons'
import type { Dict } from '@renderer/design/types'
import { checkDone, noticeText, type DoneNotice } from './doneWatch'
import { showNotification } from './notify'
import type { RemoteClient } from './remote'

const POLL_MS = 5000
const BANNER_MS = 8000

export function useDoneWatch(
  client: RemoteClient,
  L: Dict,
  enabled: boolean
): { notice: DoneNotice | null; dismiss: () => void } {
  const [notice, setNotice] = useState<DoneNotice | null>(null)
  const seen = useRef<number | null>(null)
  const lang = useRef(L)
  lang.current = L

  useEffect(() => {
    if (!enabled) return
    let timer: ReturnType<typeof setInterval> | null = null
    const poll = async (): Promise<void> => {
      try {
        const r = checkDone(seen.current, await client.snapshot())
        seen.current = r.seen
        if (!r.notice) return
        setNotice(r.notice)
        const t = noticeText(r.notice, lang.current, (id) => FC.serviceById(id).name)
        void showNotification(t.title, t.body)
      } catch {
        /* offline / PC asleep: try again on the next tick */
      }
    }
    const start = (): void => {
      if (timer || document.visibilityState !== 'visible') return
      void poll()
      timer = setInterval(() => void poll(), POLL_MS)
    }
    const stop = (): void => {
      if (timer) clearInterval(timer)
      timer = null
    }
    const onVisibility = (): void => (document.visibilityState === 'visible' ? start() : stop())
    start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [client, enabled])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), BANNER_MS)
    return () => clearTimeout(t)
  }, [notice])

  return { notice, dismiss: () => setNotice(null) }
}

/** The in-app banner for a finished download (tap to open the downloads tab). */
export function DoneBanner({
  L,
  notice,
  onOpen,
  onClose
}: {
  L: Dict
  notice: DoneNotice
  onOpen: () => void
  onClose: () => void
}) {
  const t = noticeText(notice, L, (id) => FC.serviceById(id).name)
  const color =
    notice.kind === 'complete'
      ? 'var(--ok)'
      : notice.kind === 'incomplete'
        ? 'var(--warn)'
        : 'var(--danger)'
  return (
    <div
      role="status"
      style={{
        position: 'absolute',
        top: 'calc(env(safe-area-inset-top) + 8px)',
        left: 10,
        right: 10,
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '11px 12px',
        borderRadius: 13,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-lg, 0 8px 28px rgba(0,0,0,.28))'
      }}
    >
      <button
        onClick={onOpen}
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: 0,
          border: 'none',
          background: 'none',
          textAlign: 'left',
          color: 'var(--text)',
          cursor: 'pointer'
        }}
      >
        <span
          style={{
            display: 'grid',
            placeItems: 'center',
            width: 32,
            height: 32,
            flexShrink: 0,
            borderRadius: 10,
            background: 'var(--surface-2)',
            color
          }}
        >
          <Icon name={notice.kind === 'complete' ? 'check' : 'download'} size={17} />
        </span>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700 }}>{t.title}</span>
          <span
            style={{
              display: 'block',
              fontSize: 12,
              color: 'var(--text-2)',
              marginTop: 2,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {t.body}
          </span>
        </span>
      </button>
      <button
        aria-label={L.close}
        onClick={onClose}
        style={{
          border: 'none',
          background: 'none',
          color: 'var(--text-3)',
          padding: 4,
          cursor: 'pointer'
        }}
      >
        <Icon name="x" size={16} />
      </button>
    </div>
  )
}
