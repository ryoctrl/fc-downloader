/* Start / stop downloads on the PC and watch their progress (polled). */
import { useEffect, useState, type ReactNode } from 'react'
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
import { BigButton, Card, Message, Screen } from '../ui'

const POLL_MS = 2000
const PREFS_KEY = 'fc_mobile_download_prefs'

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

function Check({
  checked,
  onChange,
  children
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
}) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 38, fontSize: 14 }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ width: 20, height: 20, accentColor: 'var(--accent)', flexShrink: 0 }}
      />
      <span
        style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
      >
        {children}
      </span>
    </label>
  )
}

function ProgressCard({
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
      <Card>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{L.noActiveDownload}</div>
        {last && result && (
          <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 6 }}>
            {L.mLastRun
              .replace('{result}', () => result)
              .replace('{completed}', String(last.completed))
              .replace('{failed}', String(last.failed))}
          </div>
        )}
        {last?.notLoggedIn && (
          <div style={{ marginTop: 6 }}>
            <Message tone="error">{L.mLoggedOutHint}</Message>
          </div>
        )}
      </Card>
    )
  }
  const a = view.activity
  const activity = a
    ? [
        a.phase === 'counting'
          ? L.activityCounting
          : a.phase === 'scanning'
            ? L.activityScanning
            : a.phase === 'waiting'
              ? L.activityWaiting
              : L.activityDownloading,
        a.postTitle ?? a.creatorName
      ]
        .filter(Boolean)
        .join(' · ')
    : null
  return (
    <Card>
      <div style={{ fontSize: 14, fontWeight: 700 }}>
        {L.mRunning.replace('{service}', () => (view.active ? nameOf(view.active) : ''))}
      </div>
      <div
        style={{
          height: 6,
          borderRadius: 3,
          background: 'var(--surface-2)',
          marginTop: 10,
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            height: '100%',
            width: view.ratio === null ? '30%' : `${Math.round(view.ratio * 100)}%`,
            background: 'var(--accent)',
            opacity: view.ratio === null ? 0.5 : 1,
            transition: 'width .4s'
          }}
        />
      </div>
      <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 8 }}>
        {view.postsTotal > 0
          ? L.mPostsProgress
              .replace('{done}', String(view.postsDone))
              .replace('{total}', String(view.postsTotal))
          : L.mPostsDone.replace('{done}', String(view.postsDone))}
        {' · '}
        {formatBytes(view.bytes)}
      </div>
      <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 2 }}>
        {L.mFilesProgress
          .replace('{completed}', String(view.completed))
          .replace('{skipped}', String(view.skipped))
          .replace('{failed}', String(view.failed))}
      </div>
      {activity && (
        <div
          style={{
            fontSize: 12,
            color: 'var(--text-3)',
            marginTop: 2,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {activity}
        </div>
      )}
      {view.queued.length > 0 && (
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 6 }}>
          {L.mQueued.replace('{services}', () => view.queued.map(nameOf).join('、'))}
        </div>
      )}
      <div style={{ marginTop: 12 }}>
        <BigButton variant="danger" onClick={onStop}>
          {L.mStop}
        </BigButton>
      </div>
    </Card>
  )
}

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
  const toggleCreator = (id: string, on: boolean): void => {
    const set = new Set(picked ?? (creators ?? []).map((c) => c.creatorId))
    if (on) set.add(id)
    else set.delete(id)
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

  return (
    <div style={{ padding: '4px 2px 6px' }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-2)', marginTop: 8 }}>
        {L.mCreators}
      </div>
      {!creators && !error && <Message tone="info">{L.mLoading}</Message>}
      {creators && (
        <div style={{ maxHeight: 240, overflowY: 'auto' }}>
          <Check checked={picked === null} onChange={(v) => setPicked(v ? null : new Set())}>
            {L.mAllCreatorsCount.replace('{count}', String(creators.length))}
          </Check>
          {creators.map((c) => (
            <Check
              key={c.creatorId}
              checked={picked === null || picked.has(c.creatorId)}
              onChange={(v) => toggleCreator(c.creatorId, v)}
            >
              {c.name}
            </Check>
          ))}
        </div>
      )}
      <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-2)', marginTop: 10 }}>
        {L.mKinds}
      </div>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <Check checked={prefs.image} onChange={(v) => setPref({ image: v })}>
          {L.mImages}
        </Check>
        <Check checked={prefs.video} onChange={(v) => setPref({ video: v })}>
          {L.mVideos}
        </Check>
        <Check checked={prefs.file} onChange={(v) => setPref({ file: v })}>
          {L.mKindFiles}
        </Check>
      </div>
      <Check checked={prefs.skipDup} onChange={(v) => setPref({ skipDup: v })}>
        {L.mSkipDup}
      </Check>
      <Check checked={prefs.sinceLastSync} onChange={(v) => setPref({ sinceLastSync: v })}>
        {`${L.mPeriod}: ${L.mPeriodSince}`}
      </Check>
      {error && <Message tone="error">{error}</Message>}
      <div style={{ marginTop: 10 }}>
        <BigButton onClick={() => void start()} disabled={busy || !creators}>
          {L.mStart}
        </BigButton>
      </div>
    </div>
  )
}

export function DownloadsScreen({
  L,
  client,
  visible
}: {
  L: Dict
  client: RemoteClient
  visible: boolean
}) {
  const [snapshot, setSnapshot] = useState<DownloadSnapshot | null>(null)
  const [services, setServices] = useState<ServiceDescriptor[]>([])
  const [auth, setAuth] = useState<Partial<Record<ServiceId, boolean>>>({})
  const [open, setOpen] = useState<ServiceId | null>(null)
  const [error, setError] = useState<string>()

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

  const nameOf = (id: ServiceId): string => services.find((s) => s.id === id)?.name ?? id
  const view = snapshot ? progressView(snapshot) : null
  const stop = (): void => {
    if (!window.confirm(L.mStopConfirm)) return
    void client.call('download:cancel').then(
      () => refresh(),
      (err) => setError(errorText(err, L))
    )
  }

  return (
    <Screen title={L.mTabDownloads}>
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && <Message tone="error">{error}</Message>}
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-2)', marginBottom: 8 }}>
            {L.mPcStatus}
          </div>
          {view ? (
            <ProgressCard L={L} view={view} nameOf={nameOf} onStop={stop} />
          ) : (
            !error && <Message tone="info">{L.mLoading}</Message>
          )}
        </div>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-2)', marginBottom: 8 }}>
            {L.mServices}
          </div>
          <Card style={{ padding: '4px 14px' }}>
            {services.map((s, i) => {
              const ok = auth[s.id]
              return (
                <div
                  key={s.id}
                  style={{
                    borderTop: i === 0 ? 'none' : '1px solid var(--border)',
                    padding: '10px 0'
                  }}
                >
                  <button
                    onClick={() => ok && setOpen(open === s.id ? null : s.id)}
                    disabled={!ok}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: 0,
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text)',
                      textAlign: 'left'
                    }}
                  >
                    <span style={{ fontSize: 14.5, fontWeight: 600 }}>{s.name}</span>
                    <span
                      style={{
                        fontSize: 12,
                        color:
                          ok === undefined ? 'var(--text-3)' : ok ? 'var(--ok)' : 'var(--text-3)'
                      }}
                    >
                      {ok === undefined
                        ? L.mChecking
                        : ok
                          ? `${L.mLoggedIn} ${open === s.id ? '▲' : '▼'}`
                          : ''}
                    </span>
                  </button>
                  {ok === false && (
                    <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 4 }}>
                      {L.mLoggedOutService}
                    </div>
                  )}
                  {ok && open === s.id && (
                    <ServiceOptions
                      L={L}
                      client={client}
                      serviceId={s.id}
                      onStarted={() => {
                        setOpen(null)
                        void refresh()
                      }}
                    />
                  )}
                </div>
              )
            })}
          </Card>
        </div>
      </div>
    </Screen>
  )
}
