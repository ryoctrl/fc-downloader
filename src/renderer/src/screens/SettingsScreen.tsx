/* fc-downloader — settings: cookies/account, storage, general */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  DEFAULT_REMOTE_PORT,
  isValidRemotePort,
  TAILSCALE_ADMIN_DNS_URL,
  type RemoteAccessSettings,
  type RemoteDeviceInfo,
  type RemotePairing,
  type RemoteStatus
} from '@shared/remote'
import {
  DEFAULT_CREATOR_FOLDER_PATTERN,
  DEFAULT_POST_FOLDER_PATTERN,
  creatorFolderName,
  postFolderSegments,
  validateCreatorFolderPattern,
  validatePostFolderPattern,
  type FolderPatternError
} from '@shared/folderPattern'
import { FC, fmtSize } from '../design/data'
import type { ServiceId } from '@shared/types'
import { sessionCookieSpec } from '@shared/sessionCookie'
import { countsForService } from '../design/library'
import { Icon } from '../design/icons'
import { Btn, Seg, ServiceMark, Toggle } from '../design/primitives'
import { useApp } from '../design/context'
import { LANGUAGE_OPTIONS } from '../design/language'
import { bridge } from '../bridge'
import { QrCode } from '../components/QrCode'
import { remoteSetupSteps, type SetupStep } from '../design/remoteSetup'
import type { Dict } from '../design/types'

function SettingsCard({
  title,
  desc,
  children
}: {
  title: string
  desc?: string
  children: ReactNode
}) {
  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: '20px 22px',
        boxShadow: 'var(--shadow-sm)'
      }}
    >
      <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>{title}</div>
      {desc && (
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 3, marginBottom: 4 }}>
          {desc}
        </div>
      )}
      <div style={{ marginTop: 16 }}>{children}</div>
    </div>
  )
}

function Setting({
  label,
  hint,
  children,
  last
}: {
  label: string
  hint?: string
  children: ReactNode
  last?: boolean
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '13px 0',
        borderBottom: last ? 'none' : '1px solid var(--border)'
      }}
    >
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{label}</div>
        {hint && <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 2 }}>{hint}</div>}
      </div>
      {children}
    </div>
  )
}

/**
 * A folder-name pattern field that commits on blur / Enter. An invalid entry is
 * kept for editing (with the reason shown) and not saved; committing the
 * default clears the setting. "Reset" (shown only off the default) clears it
 * too, so the default never has to be retyped — and it types the default in as
 * an ordinary edit, so Ctrl+Z brings the previous pattern back.
 */
function PatternInput({
  value,
  defaultPattern,
  validate,
  errorText,
  resetLabel,
  onCommit
}: {
  value: string | undefined
  defaultPattern: string
  validate: (pattern: string) => FolderPatternError | null
  errorText: (err: FolderPatternError) => string
  resetLabel: string
  onCommit: (pattern: string | undefined) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const shown = draft ?? value ?? defaultPattern
  const error = validate(shown)
  const commit = (): void => {
    if (draft === null || error) return
    setDraft(null)
    const p = draft.trim()
    onCommit(p === defaultPattern ? undefined : p)
  }
  const reset = (): void => {
    // Replace the text through the browser's editing command rather than by
    // setting the value: an edit made that way joins the undo history, so the
    // previous pattern is one Ctrl+Z away (a scripted value change can't be
    // undone). The setting is saved right away, as a commit would.
    // (execCommand is deprecated but still the only way to make an undoable
    // edit; if it does nothing, the reset below still applies.)
    const el = inputRef.current
    if (el) {
      el.focus()
      el.select()
      document.execCommand('insertText', false, defaultPattern)
    }
    setDraft(null)
    onCommit(undefined)
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 260 }}>
      <input
        ref={inputRef}
        type="text"
        spellCheck={false}
        value={shown}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        style={{
          fontFamily: 'var(--mono)',
          fontSize: 12.5,
          padding: '6px 10px',
          borderRadius: 8,
          border: '1px solid ' + (error ? 'var(--warn)' : 'var(--border)'),
          background: 'var(--surface-2)',
          color: 'var(--text)'
        }}
      />
      {(error || shown.trim() !== defaultPattern) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {error && (
            <span style={{ flex: 1, fontSize: 11, color: 'var(--warn)' }}>{errorText(error)}</span>
          )}
          {shown.trim() !== defaultPattern && (
            <span
              role="button"
              // Keep the input's blur from committing a half-typed value first.
              onMouseDown={(e) => e.preventDefault()}
              onClick={reset}
              title={defaultPattern}
              style={{
                marginLeft: 'auto',
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--accent)',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              {resetLabel}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

const monoBox: CSSProperties = {
  flex: 1,
  minWidth: 0,
  boxSizing: 'border-box',
  padding: '7px 10px',
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--surface-2)',
  color: 'var(--text)',
  fontFamily: 'var(--mono)',
  fontSize: 12
}

/** The setup steps for the phone, in order, with where the user is now. */
function SetupSteps({ L, steps }: { L: Dict; steps: SetupStep[] }) {
  const label: Record<SetupStep['key'], string> = {
    enable: L.remoteStepEnable,
    approve: L.remoteStepApprove,
    https: L.remoteStepHttps,
    pair: L.remoteStepPair
  }
  return (
    <div
      style={{
        padding: '10px 12px',
        marginBottom: 4,
        borderRadius: 10,
        background: 'var(--surface-2)'
      }}
    >
      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-3)', marginBottom: 6 }}>
        {L.remoteStepsTitle}
      </div>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {steps.map((s, i) => (
          <li
            key={s.key}
            aria-current={s.state === 'current' ? 'step' : undefined}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              padding: '3px 0',
              fontSize: 12.5,
              fontWeight: s.state === 'current' ? 600 : 400,
              color: s.state === 'todo' ? 'var(--text-3)' : 'var(--text)'
            }}
          >
            <span
              style={{
                display: 'grid',
                placeItems: 'center',
                width: 19,
                height: 19,
                flexShrink: 0,
                borderRadius: 99,
                fontSize: 10.5,
                fontWeight: 700,
                fontFamily: 'var(--mono)',
                ...(s.state === 'done'
                  ? { background: 'var(--ok)', color: '#fff' }
                  : s.state === 'current'
                    ? { background: 'var(--accent)', color: '#fff' }
                    : { border: '1px solid var(--border-2)', color: 'var(--text-3)' })
              }}
            >
              {s.state === 'done' ? <Icon name="check" size={11} /> : i + 1}
            </span>
            {label[s.key]}
          </li>
        ))}
      </ol>
    </div>
  )
}

/**
 * Remote access for the phone app over Tailscale (docs/spec/remote-api.md):
 * on/off and port, the app's own Tailscale device (approve it in the browser,
 * the URL to enter on the phone, disconnect), and pairing / unpairing phones.
 * A new device's token is shown exactly once.
 */
function RemoteAccessCard() {
  const { L } = useApp()
  const [cfg, setCfg] = useState<RemoteAccessSettings>({
    enabled: false,
    port: DEFAULT_REMOTE_PORT
  })
  const [status, setStatus] = useState<RemoteStatus>({
    running: false,
    tailscale: { state: 'off' }
  })
  const [portDraft, setPortDraft] = useState<string | null>(null)
  const [devices, setDevices] = useState<RemoteDeviceInfo[]>([])
  const [newName, setNewName] = useState('')
  /** The pairing in progress: its code / QR, and the devices that existed
   *  before it (a new one appearing means the phone has paired). */
  const [pairing, setPairing] = useState<{
    p: RemotePairing
    name: string
    known: Set<string>
  } | null>(null)
  const [pairedName, setPairedName] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now())
  const [copied, setCopied] = useState<'url' | null>(null)

  const refresh = (): void => {
    void bridge.remoteStatus().then(setStatus)
    void bridge.listRemoteDevices().then(setDevices)
  }
  useEffect(() => {
    void bridge.getSettings().then((s) => {
      if (s?.remoteAccess) setCfg(s.remoteAccess)
    })
    refresh()
    // Tailscale state changes (login approved, HTTPS up) arrive as events;
    // the timer keeps "last used" current while the screen is open.
    const off = bridge.onRemoteStatus(setStatus)
    const timer = setInterval(refresh, 5000)
    return () => {
      off()
      clearInterval(timer)
    }
  }, [])

  const save = (next: RemoteAccessSettings): void => {
    setCfg(next)
    void bridge
      .updateSettings({ remoteAccess: next })
      .then(() => bridge.remoteStatus())
      .then(setStatus)
  }
  const portInvalid = portDraft !== null && !isValidRemotePort(Number(portDraft))
  const commitPort = (): void => {
    if (portDraft === null) return
    const n = Number(portDraft)
    if (!isValidRemotePort(n)) return
    setPortDraft(null)
    if (n !== cfg.port) save({ ...cfg, port: n })
  }
  // While a QR is shown: tick the countdown and watch for the phone pairing.
  useEffect(() => {
    if (!pairing) return
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const poll = setInterval(() => {
      void bridge.listRemoteDevices().then((list) => {
        setDevices(list)
        const added = list.find((d) => !pairing.known.has(d.id))
        if (added) {
          setPairedName(added.name)
          setPairing(null)
        }
      })
    }, 2000)
    return () => {
      clearInterval(tick)
      clearInterval(poll)
    }
  }, [pairing])

  const copy = (text: string, what: 'url'): void => {
    void bridge.copyText(text).then(() => {
      setCopied(what)
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 1500)
    })
  }
  const pair = (name = newName.trim() || 'iPhone'): void => {
    void bridge.createPairing(name).then((p) => {
      if (!p) return
      setNow(Date.now())
      setPairedName(null)
      setPairing({ p, name, known: new Set(devices.map((d) => d.id)) })
      setNewName('')
    })
  }
  const cancelPairing = (): void => {
    if (pairing) void bridge.cancelPairing(pairing.p.code)
    setPairing(null)
  }
  const revoke = (d: RemoteDeviceInfo): void => {
    if (!window.confirm(L.remoteRevokeConfirm.replace('{name}', () => d.name))) return
    void bridge.revokeRemoteDevice(d.id).then(refresh)
  }

  const port = (s: string): string => s.replace('{port}', String(status.port ?? cfg.port))
  const statusText = !cfg.enabled
    ? L.remoteStatusOff
    : status.running
      ? port(L.remoteStatusRunning)
      : status.error === 'portInUse'
        ? port(L.remoteStatusPortInUse)
        : status.error === 'failed'
          ? L.remoteStatusFailed
          : L.remoteStatusStarting
  const statusColor = !cfg.enabled
    ? 'var(--text-3)'
    : status.running
      ? 'var(--ok)'
      : status.error
        ? 'var(--warn)'
        : 'var(--text-3)'

  const ts = status.tailscale
  const phoneUrl = ts.state === 'running' && ts.dnsName ? `https://${ts.dnsName}` : null
  const tsText: Record<typeof ts.state, string> = {
    off: L.tsOff,
    unavailable: L.tsUnavailable,
    starting: L.tsStarting,
    needsLogin: L.tsNeedsLogin,
    needsApproval: L.tsNeedsApproval,
    needsHttps: L.tsNeedsHttps,
    running: L.tsRunning.replace('{name}', () => ts.dnsName ?? ''),
    error: L.tsError
  }
  const tsColor =
    ts.state === 'running'
      ? 'var(--ok)'
      : ts.state === 'off' || ts.state === 'starting'
        ? 'var(--text-3)'
        : 'var(--warn)'
  const disconnect = (): void => {
    if (!window.confirm(L.tsDisconnectConfirm)) return
    void bridge.tailscaleLogout()
  }

  return (
    <SettingsCard title={L.remoteTitle} desc={L.remoteDesc}>
      <SetupSteps L={L} steps={remoteSetupSteps(cfg.enabled, status, devices.length)} />
      <Setting label={L.remoteEnable} hint={L.remoteEnableHint}>
        <Toggle on={cfg.enabled} onClick={() => save({ ...cfg, enabled: !cfg.enabled })} />
      </Setting>
      <Setting label={L.remotePort} hint={portInvalid ? L.remotePortInvalid : L.remotePortHint}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
          <input
            type="text"
            inputMode="numeric"
            value={portDraft ?? String(cfg.port)}
            onChange={(e) => setPortDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 5))}
            onBlur={commitPort}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            style={{
              ...monoBox,
              flex: 'none',
              width: 90,
              borderColor: portInvalid ? 'var(--warn)' : 'var(--border)'
            }}
          />
          <span style={{ fontSize: 11.5, color: statusColor }}>{statusText}</span>
        </div>
      </Setting>
      <div style={{ padding: '13px 0', borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{L.tsTitle}</div>
        <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 2, lineHeight: 1.55 }}>
          {L.tsHint}
        </div>
        <div style={{ fontSize: 12, color: tsColor, marginTop: 8, lineHeight: 1.55 }}>
          {tsText[ts.state]}
        </div>
        {ts.owner && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11.5,
              color: 'var(--text-2)',
              marginTop: 6
            }}
          >
            <Icon name="lock" size={13} />
            {L.tsOwner.replace('{login}', () => ts.owner ?? '')}
          </div>
        )}
        {ts.state === 'needsLogin' && (
          <div style={{ marginTop: 8 }}>
            <Btn
              size="sm"
              variant="solid"
              icon="external"
              onClick={() => void bridge.tailscaleLogin()}
            >
              {L.tsApprove}
            </Btn>
          </div>
        )}
        {ts.state === 'needsHttps' && (
          <div style={{ marginTop: 8 }}>
            <Btn
              size="sm"
              variant="ghost"
              icon="external"
              onClick={() => void bridge.openExternal(TAILSCALE_ADMIN_DNS_URL)}
            >
              {L.tsOpenAdmin}
            </Btn>
          </div>
        )}
        {phoneUrl && (
          <>
            <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 10 }}>
              {L.tsUrlLabel}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <input
                readOnly
                value={phoneUrl}
                onFocus={(e) => e.currentTarget.select()}
                style={monoBox}
              />
              <Btn
                size="sm"
                variant="ghost"
                icon={copied === 'url' ? 'check' : 'file'}
                onClick={() => copy(phoneUrl, 'url')}
              >
                {copied === 'url' ? L.remoteCopied : L.remoteCopy}
              </Btn>
            </div>
          </>
        )}
        {(ts.state === 'running' || ts.state === 'needsHttps' || ts.state === 'needsApproval') && (
          <div style={{ marginTop: 8 }}>
            <Btn size="sm" variant="ghost" icon="x" onClick={disconnect}>
              {L.tsDisconnect}
            </Btn>
          </div>
        )}
      </div>
      <div style={{ padding: '13px 0 2px' }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>
          {L.remoteDevices}
        </div>
        {devices.length === 0 && (
          <div style={{ fontSize: 11.5, color: 'var(--text-3)', padding: '4px 0 8px' }}>
            {L.remoteDevicesEmpty}
          </div>
        )}
        {devices.map((d) => (
          <div
            key={d.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '7px 0',
              borderBottom: '1px solid var(--border)'
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }}>{d.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 1 }}>
                {d.login ?? L.remoteDeviceUnused}
                {ts.owner && d.login && d.login.toLowerCase() !== ts.owner.toLowerCase() && (
                  <span style={{ color: 'var(--warn)' }}> · {L.remoteDeviceOtherAccount}</span>
                )}
                {d.lastUsedAt &&
                  ' · ' +
                    L.remoteDeviceLastUsed.replace('{date}', () =>
                      new Date(d.lastUsedAt!).toLocaleString()
                    )}
              </div>
            </div>
            <Btn size="sm" variant="ghost" icon="trash" onClick={() => revoke(d)}>
              {L.remoteRevoke}
            </Btn>
          </div>
        ))}
        {pairedName && !pairing && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              marginTop: 10,
              fontSize: 12,
              color: 'var(--ok)'
            }}
          >
            <Icon name="check" size={14} />
            {L.remotePairingDone.replace('{name}', () => pairedName)}
          </div>
        )}
        {pairing ? (
          (() => {
            const left = Math.max(0, Date.parse(pairing.p.expiresAt) - now)
            const expired = left === 0
            const mmss = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`
            return (
              <div
                style={{
                  marginTop: 10,
                  padding: 14,
                  background: 'var(--surface-2)',
                  borderRadius: 12,
                  display: 'flex',
                  gap: 16,
                  alignItems: 'center'
                }}
              >
                {pairing.p.link && !expired ? (
                  <QrCode text={pairing.p.link} size={168} label={L.remotePairingTitle} />
                ) : (
                  <div
                    style={{
                      width: 168,
                      height: 168,
                      flexShrink: 0,
                      display: 'grid',
                      placeItems: 'center',
                      padding: 14,
                      boxSizing: 'border-box',
                      borderRadius: 10,
                      border: '1px dashed var(--border-2)',
                      fontSize: 11.5,
                      color: 'var(--text-3)',
                      textAlign: 'center',
                      lineHeight: 1.55
                    }}
                  >
                    {expired ? L.remotePairingExpired : L.remotePairingNoTailscale}
                  </div>
                )}
                <div
                  style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                    {L.remotePairingTitle}
                    <span style={{ fontWeight: 500, color: 'var(--text-3)' }}>
                      {' '}
                      · {pairing.name}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-3)', lineHeight: 1.55 }}>
                    {L.remotePairingHint}
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        letterSpacing: '.07em',
                        color: 'var(--text-3)'
                      }}
                    >
                      {L.remotePairingCode}
                    </div>
                    <div
                      style={{
                        fontFamily: 'var(--mono)',
                        fontSize: 15,
                        fontWeight: 600,
                        letterSpacing: '.04em',
                        marginTop: 2
                      }}
                    >
                      {pairing.p.code}
                    </div>
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: expired ? 'var(--warn)' : 'var(--text-3)',
                      fontFamily: 'var(--mono)'
                    }}
                  >
                    {expired
                      ? L.remotePairingExpired
                      : L.remotePairingExpires.replace('{time}', mmss)}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {expired && (
                      <Btn
                        size="sm"
                        variant="solid"
                        icon="refresh"
                        onClick={() => pair(pairing.name)}
                      >
                        {L.remotePairingRetry}
                      </Btn>
                    )}
                    <Btn size="sm" variant="ghost" onClick={cancelPairing}>
                      {L.cancel}
                    </Btn>
                  </div>
                </div>
              </div>
            )
          })()
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <input
              type="text"
              value={newName}
              maxLength={60}
              placeholder={L.remoteDeviceNamePlaceholder}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') pair()
              }}
              style={{ ...monoBox, fontFamily: 'inherit', fontSize: 12.5 }}
            />
            <Btn size="sm" variant="solid" icon="plus" onClick={() => pair()}>
              {L.remotePair}
            </Btn>
          </div>
        )}
      </div>
    </SettingsCard>
  )
}

/** Sample values for the folder-name preview. */
const PREVIEW_CREATOR = { creatorId: '12345', creatorName: 'Creator' }
const PREVIEW_POST = {
  postId: '67890',
  title: 'Post title',
  postedAt: '2026-01-23T12:00:00.000Z'
}

/** The licenses of the third-party software in the app (THIRD_PARTY_NOTICES.txt). */
function ThirdPartyNotices() {
  const { L } = useApp()
  const [missing, setMissing] = useState(false)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: 'var(--text-3)' }}>{L.thirdPartyNotices}</div>
        <div style={{ fontSize: 11.5, color: missing ? 'var(--danger)' : 'var(--text-3)' }}>
          {missing ? L.thirdPartyNoticesMissing : L.thirdPartyNoticesHint}
        </div>
      </div>
      <Btn
        size="sm"
        variant="ghost"
        icon="external"
        onClick={() => void bridge.openThirdPartyNotices().then((ok) => setMissing(!ok))}
      >
        {L.thirdPartyNoticesOpen}
      </Btn>
    </div>
  )
}

export function SettingsScreen() {
  const app = useApp()
  const L = app.L
  const { state, actions, setTweak, t } = app

  const totalUsed = app.posts.reduce((s, p) => s + p.sizeMB, 0)
  // No real disk-capacity probe yet; show usage relative to a nominal 512 GB.
  const diskTotal = 512 * 1024

  // Services eligible for a bulk run: enabled + logged in.
  const eligibleCount = FC.SERVICES.filter(
    (s) => state.enabledServices[s.id] !== false && state.logins[s.id]
  ).length

  // Folder-name patterns (AppSettings.creatorFolderPattern / postFolderPattern).
  const [patterns, setPatterns] = useState<{ creator?: string; post?: string }>({})
  useEffect(() => {
    void bridge
      .getSettings()
      .then((s) => s && setPatterns({ creator: s.creatorFolderPattern, post: s.postFolderPattern }))
  }, [])
  const setCreatorPattern = (p: string | undefined): void => {
    setPatterns((cur) => ({ ...cur, creator: p }))
    void bridge.updateSettings({ creatorFolderPattern: p })
  }
  const setPostPattern = (p: string | undefined): void => {
    setPatterns((cur) => ({ ...cur, post: p }))
    void bridge.updateSettings({ postFolderPattern: p })
  }
  const patternError = (err: FolderPatternError): string =>
    err === 'empty'
      ? L.folderErrEmpty
      : err === 'missingPostId'
        ? L.folderErrMissingPostId
        : L.folderErrUnknownToken
  const folderPreview = [
    creatorFolderName(patterns.creator, PREVIEW_CREATOR),
    ...postFolderSegments(patterns.post, PREVIEW_POST)
  ].join('/')
  const creatorPatternLacksId = !(patterns.creator ?? DEFAULT_CREATOR_FOLDER_PATTERN).includes(
    '{creatorId}'
  )

  // Manual session-cookie import (see @shared/sessionCookie): the fallback for
  // a sign-in flow the embedded webview cannot finish, e.g. Patreon's Google
  // SSO. The user pastes ONE value; its cookie name and domain are fixed per
  // service. State is per open panel: opening another service's panel starts
  // empty, so a value typed for one service is never sent for another.
  const [importFor, setImportFor] = useState<ServiceId | null>(null)
  const [importText, setImportText] = useState('')
  const [importBusy, setImportBusy] = useState(false)
  const [importMsg, setImportMsg] = useState<string | null>(null)
  /** The service whose import just signed in (its row shows the success). */
  const [importOkFor, setImportOkFor] = useState<ServiceId | null>(null)
  const openImport = (serviceId: ServiceId | null): void => {
    setImportFor(serviceId)
    setImportText('')
    setImportMsg(null)
  }
  const runImport = async (serviceId: ServiceId): Promise<void> => {
    setImportBusy(true)
    setImportMsg(null)
    setImportOkFor(null)
    try {
      const r = await bridge
        .importSessionCookie(serviceId, importText)
        .catch(() => ({ ok: false, reason: 'failed' }) as const)
      if (r.ok && r.loggedIn) {
        setImportOkFor(serviceId)
        openImport(null)
      } else {
        setImportMsg(
          r.ok
            ? L.importCookiesNotLoggedIn
            : r.reason === 'invalid'
              ? L.importCookiesInvalid
              : L.importCookiesFailed
        )
      }
    } finally {
      setImportBusy(false)
    }
  }

  const [verifying, setVerifying] = useState(false)
  const [verifyResult, setVerifyResult] = useState<string | null>(null)
  const runVerify = async (): Promise<void> => {
    setVerifying(true)
    setVerifyResult(null)
    try {
      const r = await bridge.reconcileLibrary()
      actions.reloadPosts()
      setVerifyResult(
        r.removedFiles === 0
          ? L.verifyClean
          : `${L.verifyRepaired}: -${r.removedFiles} ${L.filesUnit} / -${r.removedPosts} ${L.postsUnit}`
      )
    } finally {
      setVerifying(false)
    }
  }

  return (
    <div style={{ height: '100%', overflow: 'auto' }}>
      <div
        style={{
          maxWidth: 760,
          margin: '0 auto',
          padding: '28px 28px 48px',
          display: 'flex',
          flexDirection: 'column',
          gap: 18
        }}
      >
        <div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)' }}>{L.settings}</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 2 }}>
            {L.settingsSub}
          </div>
        </div>

        <SettingsCard title={L.accountsCookies} desc={L.accountsDesc}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {FC.SERVICES.map((svc) => {
              const on = !!state.logins[svc.id]
              const enabled = state.enabledServices[svc.id] !== false
              const cookieSpec = sessionCookieSpec(svc.id)
              const editing = !!cookieSpec && importFor === svc.id
              const cookieHint = cookieSpec
                ? L.importCookiesHint
                    .replace('{host}', () => cookieSpec.host)
                    .replace('{name}', () => cookieSpec.name)
                : ''
              return (
                <div key={svc.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 13, padding: '12px 4px' }}
                  >
                    <ServiceMark svc={svc} size={34} active={on} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>
                        {svc.name}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: on ? 'var(--ok)' : 'var(--text-3)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontFamily: 'var(--mono)'
                        }}
                      >
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 99,
                            background: on ? 'var(--ok)' : 'var(--text-3)'
                          }}
                        />
                        {on
                          ? importOkFor === svc.id
                            ? L.importCookiesOk
                            : L.connected
                          : L.disconnected}
                      </div>
                    </div>
                    <div
                      title={L.serviceEnabledHint}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4
                      }}
                    >
                      <span style={{ fontSize: 10, color: 'var(--text-3)' }}>
                        {L.serviceEnabled}
                      </span>
                      <Toggle
                        on={enabled}
                        onClick={() => actions.setServiceEnabled(svc.id, !enabled)}
                      />
                    </div>
                    {on ? (
                      <Btn
                        size="sm"
                        variant="ghost"
                        icon="trash"
                        onClick={() => actions.clearSession(svc.id)}
                      >
                        {L.clearCookies}
                      </Btn>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {cookieSpec && (
                          <Btn
                            size="sm"
                            variant="ghost"
                            icon="cookie"
                            active={editing}
                            style={importBusy ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
                            onClick={() => {
                              if (!importBusy) openImport(editing ? null : svc.id)
                            }}
                            title={cookieHint}
                          >
                            {L.importCookies}
                          </Btn>
                        )}
                        <Btn
                          size="sm"
                          variant="solid"
                          icon="external"
                          onClick={() => app.go({ screen: 'service', serviceId: svc.id })}
                        >
                          {L.logIn}
                        </Btn>
                      </div>
                    )}
                  </div>
                  {editing && (
                    <div style={{ padding: '2px 4px 14px' }}>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: 'var(--text-3)',
                          lineHeight: 1.55,
                          marginBottom: 8
                        }}
                      >
                        {cookieHint}
                      </div>
                      <input
                        type="password"
                        value={importText}
                        onChange={(e) => setImportText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !importBusy) void runImport(svc.id)
                        }}
                        placeholder={L.importCookiesPlaceholder.replace(
                          '{name}',
                          () => cookieSpec?.name ?? ''
                        )}
                        autoComplete="off"
                        spellCheck={false}
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '8px 11px',
                          borderRadius: 10,
                          border: '1px solid var(--border)',
                          background: 'var(--surface-2)',
                          color: 'var(--text)',
                          fontFamily: 'var(--mono)',
                          fontSize: 11.5
                        }}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                        <Btn
                          size="sm"
                          variant="solid"
                          icon="check"
                          style={importBusy ? { opacity: 0.5, pointerEvents: 'none' } : undefined}
                          onClick={() => {
                            if (!importBusy) void runImport(svc.id)
                          }}
                        >
                          {L.importCookiesRun}
                        </Btn>
                        <Btn size="sm" variant="ghost" onClick={() => openImport(null)}>
                          {L.importCookiesCancel}
                        </Btn>
                        {importMsg && (
                          <span
                            style={{
                              fontSize: 11.5,
                              color: 'var(--warn)',
                              lineHeight: 1.4
                            }}
                          >
                            {importMsg}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </SettingsCard>

        <SettingsCard title={L.bulkDownload} desc={L.bulkDownloadDesc}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, fontSize: 12.5, color: 'var(--text-2)' }}>
              {eligibleCount > 0 ? `${eligibleCount} ${L.servicesTargeted}` : L.bulkNoServices}
            </div>
            <Btn
              variant="primary"
              icon="download"
              onClick={() => {
                if (eligibleCount > 0) actions.startBulkDownload()
              }}
            >
              {L.bulkDownloadRun}
            </Btn>
          </div>
        </SettingsCard>

        <SettingsCard title={L.schedule} desc={L.scheduleDesc}>
          <Setting label={L.scheduleEnabled} hint={L.scheduleEnabledHint}>
            <Toggle
              on={state.schedule.enabled}
              onClick={() => actions.setSchedule({ enabled: !state.schedule.enabled })}
            />
          </Setting>
          <Setting label={L.scheduleTime} hint={L.scheduleTimeHint} last>
            <input
              type="time"
              value={state.schedule.time}
              onChange={(e) => actions.setSchedule({ time: e.target.value })}
              style={{
                fontFamily: 'var(--mono)',
                fontSize: 13,
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                background: 'var(--surface-2)',
                color: 'var(--text)',
                colorScheme: 'inherit'
              }}
            />
          </Setting>
        </SettingsCard>

        <SettingsCard title={L.storage} desc={L.storageDesc}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '11px 13px',
              background: 'var(--surface-2)',
              borderRadius: 10,
              marginBottom: 16
            }}
          >
            <Icon name="hdd" size={16} style={{ color: 'var(--text-3)' }} />
            <span
              style={{ flex: 1, fontFamily: 'var(--mono)', fontSize: 12.5, color: 'var(--text)' }}
            >
              {state.saveDir}
            </span>
            <Btn size="sm" variant="solid" icon="folder" onClick={() => actions.pickSaveDir()}>
              {L.browse}
            </Btn>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 11.5,
              color: 'var(--text-3)',
              marginBottom: 7,
              fontFamily: 'var(--mono)'
            }}
          >
            <span>
              {fmtSize(totalUsed)} {L.used}
            </span>
            <span>512 GB</span>
          </div>
          <div
            style={{
              height: 10,
              borderRadius: 99,
              background: 'var(--surface-2)',
              overflow: 'hidden',
              display: 'flex'
            }}
          >
            {FC.SERVICES.map((svc) => {
              const sz = countsForService(app.posts, svc.id).sizeMB
              return (
                <div
                  key={svc.id}
                  title={svc.name}
                  style={{
                    width: (sz / diskTotal) * 100 + '%',
                    background: `oklch(0.62 0.14 ${svc.hue})`
                  }}
                />
              )
            })}
          </div>
          <div style={{ display: 'flex', gap: 16, marginTop: 12, flexWrap: 'wrap' }}>
            {FC.SERVICES.map((svc) => (
              <div
                key={svc.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11.5,
                  color: 'var(--text-2)'
                }}
              >
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: 3,
                    background: `oklch(0.62 0.14 ${svc.hue})`
                  }}
                />
                {svc.name}{' '}
                <span style={{ fontFamily: 'var(--mono)', color: 'var(--text-3)' }}>
                  {fmtSize(countsForService(app.posts, svc.id).sizeMB)}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              marginTop: 18,
              paddingTop: 16,
              borderTop: '1px solid var(--border)'
            }}
          >
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
                {L.verifyLibrary}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 2 }}>
                {verifyResult ?? L.verifyLibraryHint}
              </div>
            </div>
            <Btn
              size="sm"
              variant="solid"
              icon="refresh"
              onClick={() => {
                if (!verifying) void runVerify()
              }}
            >
              {verifying ? L.verifying : L.verifyRun}
            </Btn>
          </div>
        </SettingsCard>

        <SettingsCard title={L.folderNames} desc={L.folderNamesDesc}>
          <Setting label={L.creatorFolder} hint={L.creatorFolderHint}>
            <PatternInput
              value={patterns.creator}
              defaultPattern={DEFAULT_CREATOR_FOLDER_PATTERN}
              validate={validateCreatorFolderPattern}
              errorText={patternError}
              resetLabel={L.folderReset}
              onCommit={setCreatorPattern}
            />
          </Setting>
          <Setting label={L.postFolder} hint={L.postFolderHint}>
            <PatternInput
              value={patterns.post}
              defaultPattern={DEFAULT_POST_FOLDER_PATTERN}
              validate={validatePostFolderPattern}
              errorText={patternError}
              resetLabel={L.folderReset}
              onCommit={setPostPattern}
            />
          </Setting>
          <div style={{ paddingTop: 13, fontSize: 11.5, color: 'var(--text-3)' }}>
            {L.folderPreview}:{' '}
            <span style={{ fontFamily: 'var(--mono)', color: 'var(--text)' }}>
              …/fanbox/{folderPreview}/
            </span>
            {creatorPatternLacksId && (
              <div style={{ marginTop: 6, color: 'var(--warn)' }}>{L.creatorFolderNoIdWarn}</div>
            )}
          </div>
        </SettingsCard>

        <SettingsCard title={L.general}>
          <Setting label={L.language} hint={L.languageHint}>
            <Seg
              value={t.lang}
              options={LANGUAGE_OPTIONS}
              onChange={(v) => setTweak('lang', v as typeof t.lang)}
            />
          </Setting>
          <Setting label={L.theme} hint={L.themeHint}>
            <Seg
              value={t.theme}
              options={[
                ['system', L.system],
                ['light', L.light],
                ['dark', L.dark]
              ]}
              onChange={(v) => setTweak('theme', v as typeof t.theme)}
            />
          </Setting>
          <Setting label={L.concurrency} hint={L.concurrencyHint}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: 200 }}>
              <input
                type="range"
                min={1}
                max={8}
                value={state.concurrency}
                onChange={(e) => actions.setConcurrency(+e.target.value)}
                style={{ flex: 1, accentColor: 'var(--accent)' }}
              />
              <span
                style={{ fontFamily: 'var(--mono)', fontSize: 13, color: 'var(--text)', width: 16 }}
              >
                {state.concurrency}
              </span>
            </div>
          </Setting>
          <Setting label={L.skipDuplicates} hint={L.skipDupHint}>
            <Toggle
              on={state.downloadPrefs.skipDup}
              onClick={() => actions.setDownloadPrefs({ skipDup: !state.downloadPrefs.skipDup })}
            />
          </Setting>
          <Setting label={L.launchAtStartup} hint={L.launchAtStartupHint}>
            <Toggle
              on={state.launchAtStartup}
              onClick={() => actions.setLaunchAtStartup(!state.launchAtStartup)}
            />
          </Setting>
          <Setting label={L.closeToTray} hint={L.closeToTrayHint} last>
            <Toggle
              on={state.closeToTray}
              onClick={() => actions.setCloseToTray(!state.closeToTray)}
            />
          </Setting>
        </SettingsCard>

        <RemoteAccessCard />

        <SettingsCard title={L.about}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 9,
              fontSize: 12.5,
              color: 'var(--text-2)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-3)' }}>fc-downloader</span>
              <span style={{ fontFamily: 'var(--mono)' }}>v{__APP_VERSION__}</span>
            </div>
            <ThirdPartyNotices />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '11px 13px',
                background: 'var(--surface-2)',
                borderRadius: 9
              }}
            >
              <Icon name="lock" size={15} style={{ color: 'var(--ok)' }} />
              <span style={{ fontSize: 12 }}>{L.localOnly}</span>
            </div>
          </div>
        </SettingsCard>
      </div>
    </div>
  )
}
