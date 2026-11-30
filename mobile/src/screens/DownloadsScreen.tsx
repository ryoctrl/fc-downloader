/* Start / stop downloads on the PC and watch their progress (polled).
 * The options mirror the desktop download panel (ServiceScreen). */
import { useEffect, useState } from 'react'
import { FC } from '@renderer/design/data'
import { Icon } from '@renderer/design/icons'
import { Btn, CheckBox, SectionLabel, Seg, ServiceMark, Toggle } from '@renderer/design/primitives'
import type { Dict } from '@renderer/design/types'
import type { DownloadSnapshot } from '@shared/remote'
import type { Creator, ServiceDescriptor, ServiceId } from '@shared/types'
import {
  buildOptions,
  DEFAULT_PREFS,
  progressView,
  type MobileDownloadPrefs,
  type ProgressView
} from '../downloads'
import { errorText } from '../errors'
import { formatBytes } from '../library'
import type { RemoteClient } from '../remote'
import { EmptyState, Message, Panel, PrimaryButton, Screen, useConfirm } from '../ui'

const POLL_MS = 2000
const PREFS_KEY = 'fc_mobile_download_prefs'
const ellipsis = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const

function loadPrefs(): MobileDownloadPrefs {
  try {
    return {
      ...DEFAULT_PREFS,
      ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<MobileDownloadPrefs>)
    }
  } catch {
    return DEFAULT_PREFS
  }
}

function Stat({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <span style={{ width: 6, height: 6, borderRadius: 99, background: color }} />
      <span style={{ color: 'var(--text-3)' }}>{label}</span>
      <span style={{ fontFamily: 'var(--mono)', color: 'var(--text-2)' }}>{value}</span>
    </span>
  )
}

function ProgressPanel({
  L,
  view,
  nameOf,
  onStop
}: {
  L: Dict
  view: ProgressView
  nameOf: (id: ServiceId) => string
  onStop: () => void
}) {
  if (!view.running) {
    const last = view.last
    const result = last
      ? last.notLoggedIn
        ? L.downloadNotLoggedIn
        : last.incomplete
          ? L.downloadIncomplete
          : L.downloadComplete
      : null
    return (
      <Panel>
        <EmptyState icon="download">{L.noActiveDownload}</EmptyState>
        {last && result && (
          <div style={{ fontSize: 12, color: 'var(--text-3)', textAlign: 'center', marginTop: -8 }}>
            {L.mLastRun
              .replace('{result}', () => result)
              .replace('{completed}', String(last.completed))
              .replace('{failed}', String(last.failed))}
          </div>
        )}
        {last?.notLoggedIn && (
          <div style={{ marginTop: 8, textAlign: 'center' }}>
            <Message tone="error">{L.mLoggedOutHint}</Message>
          </div>
        )}
      </Panel>
    )
  }
  const a = view.activity
  const phase = a
    ? a.phase === 'counting'
      ? L.activityCounting
      : a.phase === 'scanning'
        ? L.activityScanning
        : a.phase === 'waiting'
          ? L.activityWaiting
          : L.activityDownloading
    : null
  const pct = view.ratio === null ? null : Math.round(view.ratio * 100)
  return (
    <Panel>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        {view.active && <ServiceMark svc={FC.serviceById(view.active)} size={24} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, ...ellipsis }}>
            {view.active ? nameOf(view.active) : ''}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>
            {L.downloading}
          </div>
        </div>
        {pct !== null && (
          <span
            style={{
              fontFamily: 'var(--mono)',
              fontSize: 15,
              fontWeight: 600,
              color: 'var(--text)'
            }}
          >
            {pct}%
          </span>
        )}
      </div>
      <div
        style={{
          height: 6,
          borderRadius: 99,
          background: 'var(--surface-2)',
          marginTop: 12,
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            height: '100%',
            width: pct === null ? '30%' : `${pct}%`,
            borderRadius: 99,
            background: 'var(--accent)',
            opacity: pct === null ? 0.5 : 1,
            transition: 'width .4s'
          }}
        />
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 11.5,
          fontFamily: 'var(--mono)',
          color: 'var(--text-2)',
          marginTop: 8
        }}
      >
        <span>
          {view.postsTotal > 0
            ? L.mPostsProgress
                .replace('{done}', String(view.postsDone))
                .replace('{total}', String(view.postsTotal))
            : L.mPostsDone.replace('{done}', String(view.postsDone))}
        </span>
        <span>{formatBytes(view.bytes)}</span>
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11.5, marginTop: 8 }}>
        <Stat color="var(--ok)" label={L.mStatDone} value={view.completed} />
        <Stat color="var(--text-3)" label={L.mStatSkipped} value={view.skipped} />
        <Stat color="var(--danger)" label={L.mStatFailed} value={view.failed} />
      </div>
      {phase && (
        <div
          style={{
            display: 'flex',
            gap: 6,
            fontSize: 11.5,
            marginTop: 10,
            padding: '8px 10px',
            borderRadius: 9,
            background: 'var(--surface-2)'
          }}
        >
          <span style={{ color: 'var(--text-3)', flexShrink: 0 }}>{L.activityNow}</span>
          <span style={{ color: 'var(--text-2)', ...ellipsis }}>
            {phase}
            {a?.postTitle || a?.creatorName ? ` · ${a.postTitle ?? a.creatorName}` : ''}
          </span>
        </div>
      )}
      {view.queued.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11.5,
            color: 'var(--text-3)',
            marginTop: 8
          }}
        >
          <Icon name="clock" size={13} />
          {L.mQueued.replace('{services}', () => view.queued.map(nameOf).join('、'))}
        </div>
      )}
      <div style={{ marginTop: 12 }}>
        <Btn variant="danger" icon="pause" onClick={onStop} style={{ width: '100%' }}>
          {L.mStop}
        </Btn>
      </div>
    </Panel>
  )
}

/** Download options for one service: the desktop panel's sections. */
function ServiceOptions({
  L,
  client,
  serviceId,
  onStarted
}: {
  L: Dict
  client: RemoteClient
  serviceId: ServiceId
  onStarted: () => void
}) {
  const [creators, setCreators] = useState<Creator[] | null>(null)
  /** null = all creators. */
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [prefs, setPrefs] = useState<MobileDownloadPrefs>(loadPrefs)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    client.call('creators:list', serviceId).then(
      (c) => alive && setCreators(c),
      (err) => alive && setError(errorText(err, L))
    )
    return () => {
      alive = false
    }
  }, [client, serviceId, L])

  const setPref = (patch: Partial<MobileDownloadPrefs>): void => {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    localStorage.setItem(PREFS_KEY, JSON.stringify(next))
  }
  const isOn = (id: string): boolean => picked === null || picked.has(id)
  const toggleCreator = (id: string): void => {
    const set = new Set(picked ?? (creators ?? []).map((c) => c.creatorId))
    if (set.has(id)) set.delete(id)
    else set.add(id)
    setPicked(creators && set.size === creators.length ? null : set)
  }
  const start = async (): Promise<void> => {
    const options = buildOptions(prefs, picked ? [...picked] : null)
    if (!options) {
      setError(L.mNothingSelected)
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      await client.call('download:start', serviceId, options)
      onStarted()
    } catch (err) {
      setError(errorText(err, L))
    } finally {
      setBusy(false)
    }
  }
  const types: [keyof MobileDownloadPrefs, string, string][] = [
    ['image', L.images, 'image'],
    ['video', L.videos, 'play'],
    ['file', L.filesType, 'file']
  ]
  const selected = creators ? (picked === null ? creators.length : picked.size) : 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '12px 0 4px' }}>
      <div>
        <SectionLabel
          action={
            creators && (
              <button
                onClick={() => setPicked(picked === null ? new Set() : null)}
                style={{
                  border: 'none',
                  background: 'none',
                  color: 'var(--accent)',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {L.selectAll}
              </button>
            )
          }
        >
          {L.creators}{' '}
          {creators && (
            <span style={{ fontFamily: 'var(--mono)' }}>
              · {selected}/{creators.length}
            </span>
          )}
        </SectionLabel>
        {!creators && !error && <Message tone="info">{L.mLoading}</Message>}
        {creators && (
          <div
            style={{
              maxHeight: 260,
              overflowY: 'auto',
              border: '1px solid var(--border)',
              borderRadius: 10,
              padding: '2px 10px'
            }}
          >
            {creators.map((c) => (
              <div
                key={c.creatorId}
                onClick={() => toggleCreator(c.creatorId)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '9px 0',
                  cursor: 'pointer'
                }}
              >
                <CheckBox on={isOn(c.creatorId)} onToggle={() => undefined} size={19} />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 13.5, ...ellipsis }}>{c.name}</span>
                  <span
                    style={{
                      fontSize: 10.5,
                      color: 'var(--text-3)',
                      fontFamily: 'var(--mono)',
                      ...ellipsis
                    }}
                  >
                    {c.creatorId}
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <SectionLabel>{L.fileTypes}</SectionLabel>
        <div style={{ display: 'flex', gap: 8 }}>
          {types.map(([k, label, icon]) => {
            const on = prefs[k]
            return (
              <div
                key={k}
                onClick={() => setPref({ [k]: !on })}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                  padding: '12px 6px',
                  borderRadius: 10,
                  cursor: 'pointer',
                  border: '1px solid ' + (on ? 'var(--accent)' : 'var(--border)'),
                  background: on ? 'var(--accent-tint)' : 'transparent',
                  color: on ? 'var(--accent)' : 'var(--text-3)'
                }}
              >
                <Icon name={icon} size={19} />
                <span style={{ fontSize: 12, fontWeight: 600 }}>{label}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div>
        <SectionLabel>{L.options}</SectionLabel>
        <div
          onClick={() => setPref({ skipDup: !prefs.skipDup })}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 11,
            padding: '6px 2px',
            cursor: 'pointer'
          }}
        >
          <Icon
            name="refresh"
            size={16}
            style={{ color: prefs.skipDup ? 'var(--accent)' : 'var(--text-3)' }}
          />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{L.skipDuplicates}</div>
            <div style={{ fontSize: 11, color: 'var(--text-3)', fontFamily: 'var(--mono)' }}>
              {L.skipDupHint}
            </div>
          </div>
          <Toggle on={prefs.skipDup} onClick={() => undefined} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '10px 2px 2px' }}>
          <Icon
            name="clock"
            size={16}
            style={{ color: prefs.sinceLastSync ? 'var(--accent)' : 'var(--text-3)' }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 500 }}>{L.period}</div>
            <div style={{ fontSize: 11, color: 'var(--text-3)', fontFamily: 'var(--mono)' }}>
              {L.periodHint}
            </div>
          </div>
          <Seg
            value={prefs.sinceLastSync ? 'since' : 'all'}
            options={[
              ['all', L.periodAll],
              ['since', L.periodSinceSync]
            ]}
            onChange={(v) => setPref({ sinceLastSync: v === 'since' })}
          />
        </div>
      </div>

      {error && <Message tone="error">{error}</Message>}
      <PrimaryButton icon="download" onClick={() => void start()} disabled={busy || !creators}>
        {L.mStart}
      </PrimaryButton>
    </div>
  )
}

export function DownloadsScreen({
  L,
  client,
  visible,
  onStarted
}: {
  L: Dict
  client: RemoteClient
  visible: boolean
  /** A run was started from this phone (asks for notification permission). */
  onStarted?: () => void
}) {
  const [snapshot, setSnapshot] = useState<DownloadSnapshot | null>(null)
  const [services, setServices] = useState<ServiceDescriptor[]>([])
  const [auth, setAuth] = useState<Partial<Record<ServiceId, boolean>>>({})
  const [open, setOpen] = useState<ServiceId | null>(null)
  const [error, setError] = useState<string>()
  const [dialog, ask] = useConfirm(L)

  const refresh = async (): Promise<void> => {
    try {
      setSnapshot(await client.snapshot())
      setError(undefined)
    } catch (err) {
      setError(errorText(err, L))
    }
  }

  // Poll the PC only while this tab is on screen.
  useEffect(() => {
    if (!visible) return
    void refresh()
    const timer = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, client])

  // Services and their login state on the PC, each time the tab is opened.
  useEffect(() => {
    if (!visible) return
    let alive = true
    client.call('services:list').then(
      (list) => {
        if (!alive) return
        setServices(list)
        setAuth({})
        for (const s of list) {
          client.call('services:checkAuth', s.id).then(
            (ok) => alive && setAuth((a) => ({ ...a, [s.id]: ok })),
            () => alive && setAuth((a) => ({ ...a, [s.id]: false }))
          )
        }
      },
      (err) => alive && setError(errorText(err, L))
    )
    return () => {
      alive = false
    }
  }, [visible, client, L])

  const nameOf = (id: ServiceId): string =>
    services.find((s) => s.id === id)?.name ?? FC.serviceById(id).name
  const view = snapshot ? progressView(snapshot) : null
  const stop = (): void => {
    void ask(L.mStopConfirm, L.mStop).then((ok) => {
      if (ok)
        void client.call('download:cancel').then(
          () => refresh(),
          (err) => setError(errorText(err, L))
        )
    })
  }

  return (
    <Screen
      title={L.mTabDownloads}
      sub={view?.running && view.active ? nameOf(view.active) : undefined}
    >
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {error && <Message tone="error">{error}</Message>}
        <div>
          <SectionLabel>{L.mPcStatus}</SectionLabel>
          {view ? (
            <ProgressPanel L={L} view={view} nameOf={nameOf} onStop={stop} />
          ) : (
            !error && <Message tone="info">{L.mLoading}</Message>
          )}
        </div>
        <div>
          <SectionLabel>{L.mServices}</SectionLabel>
          <Panel style={{ padding: '2px 14px' }}>
            {services.map((s, i) => {
              const ok = auth[s.id]
              const expanded = ok && open === s.id
              return (
                <div
                  key={s.id}
                  style={{
                    borderTop: i === 0 ? 'none' : '1px solid var(--border)',
                    padding: '11px 0'
                  }}
                >
                  <div
                    onClick={() => ok && setOpen(expanded ? null : s.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      cursor: ok ? 'pointer' : 'default'
                    }}
                  >
                    <ServiceMark svc={FC.serviceById(s.id)} size={28} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{s.name}</div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: 11.5,
                          marginTop: 2
                        }}
                      >
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 99,
                            background: ok ? 'var(--ok)' : 'var(--text-3)'
                          }}
                        />
                        <span style={{ color: ok ? 'var(--ok)' : 'var(--text-3)' }}>
                          {ok === undefined ? L.mChecking : ok ? L.loggedIn : L.notLoggedIn}
                        </span>
                      </div>
                    </div>
                    {ok && (
                      <Icon
                        name="chevronRight"
                        size={17}
                        style={{
                          color: 'var(--text-3)',
                          transform: expanded ? 'rotate(90deg)' : 'none',
                          transition: 'transform .15s'
                        }}
                      />
                    )}
                  </div>
                  {ok === false && (
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text-3)',
                        marginTop: 6,
                        paddingLeft: 38
                      }}
                    >
                      {L.mLoggedOutHintShort}
                    </div>
                  )}
                  {expanded && (
                    <ServiceOptions
                      L={L}
                      client={client}
                      serviceId={s.id}
                      onStarted={() => {
                        setOpen(null)
                        void refresh()
                        onStarted?.()
                      }}
                    />
                  )}
                </div>
              )
            })}
          </Panel>
        </div>
      </div>
      {dialog}
    </Screen>
  )
}
