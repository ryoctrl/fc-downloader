/* fc-downloader — shared UI primitives: Thumb, ServiceMark, StatusDot, Btn */
import type { CSSProperties, ReactNode } from 'react'
import type { PostFileKind } from '@shared/types'
import type { DesignService, Dict, PostStatus } from './types'
import { Icon } from './icons'
import { serviceLogo } from './logos'

// ── striped placeholder thumbnail (no hand-drawn art) ──
export function Thumb({
  hue = 220,
  type = 'image',
  label,
  radius = 8,
  ratio
}: {
  hue?: number
  type?: PostFileKind
  label?: string
  radius?: number
  ratio?: string
}) {
  const cap =
    label || (type === 'video' ? 'MOV' : type === 'file' ? 'ZIP' : type === 'audio' ? 'AUD' : 'IMG')
  const stripe = `repeating-linear-gradient(135deg, oklch(0.62 0.10 ${hue} / 0.16) 0 7px, transparent 7px 14px)`
  const base = `linear-gradient(150deg, oklch(0.70 0.09 ${hue} / 0.22), oklch(0.58 0.11 ${hue} / 0.30))`
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: ratio || '4 / 3',
        borderRadius: radius,
        overflow: 'hidden',
        background: base,
        boxShadow: 'inset 0 0 0 1px var(--hairline)'
      }}
    >
      <div style={{ position: 'absolute', inset: 0, background: stripe }} />
      {type === 'video' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            color: 'oklch(0.30 0.05 ' + hue + ')'
          }}
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 99,
              display: 'grid',
              placeItems: 'center',
              background: 'rgba(255,255,255,.7)',
              backdropFilter: 'blur(2px)',
              paddingLeft: 3
            }}
          >
            <Icon name="play" size={16} />
          </div>
        </div>
      )}
      <div
        style={{
          position: 'absolute',
          left: 7,
          bottom: 6,
          fontFamily: 'var(--mono)',
          fontSize: 9.5,
          letterSpacing: '.02em',
          color: 'oklch(0.30 0.06 ' + hue + ')',
          background: 'rgba(255,255,255,.55)',
          padding: '1px 5px',
          borderRadius: 4
        }}
      >
        {cap}
      </div>
    </div>
  )
}

// ── service badge: bundled brand logo if available, else monogram ──
export function ServiceMark({
  svc,
  size = 34,
  active = false,
  logo
}: {
  svc: DesignService
  size?: number
  active?: boolean
  logo?: string | null
}) {
  const src = logo !== undefined ? logo : serviceLogo(svc.id) || null
  const radius = size * 0.28
  if (src) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          flexShrink: 0,
          overflow: 'hidden',
          background: '#fff',
          boxShadow: active
            ? `0 4px 12px oklch(0.58 0.15 ${svc.hue} / 0.4)`
            : 'inset 0 0 0 1px var(--hairline)',
          transition: 'all .18s ease'
        }}
      >
        <img
          src={src}
          alt={svc.name}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      </div>
    )
  }
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
        fontFamily: 'var(--mono)',
        fontWeight: 600,
        fontSize: size * 0.46,
        color: active ? '#fff' : `oklch(0.55 0.13 ${svc.hue})`,
        background: active ? `oklch(0.58 0.15 ${svc.hue})` : `oklch(0.70 0.08 ${svc.hue} / 0.16)`,
        boxShadow: active ? `0 4px 12px oklch(0.58 0.15 ${svc.hue} / 0.4)` : 'none',
        transition: 'all .18s ease'
      }}
    >
      {svc.mark}
    </div>
  )
}

export function StatusDot({ status, size = 7 }: { status: PostStatus; size?: number }) {
  const c = status === 'done' ? 'var(--ok)' : status === 'partial' ? 'var(--warn)' : 'var(--accent)'
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 99,
        background: c,
        flexShrink: 0,
        display: 'inline-block'
      }}
    />
  )
}

export function StatusBadge({ status, L }: { status: PostStatus; L: Dict }) {
  const map: Record<PostStatus, [string, string]> = {
    done: [L.downloaded, 'var(--ok)'],
    partial: [L.partial, 'var(--warn)'],
    new: [L.notDownloaded, 'var(--accent)']
  }
  const [lbl, c] = map[status]
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '2px 8px',
        borderRadius: 99,
        background: 'rgba(255,255,255,.85)',
        fontSize: 10.5,
        fontWeight: 600,
        color: c,
        backdropFilter: 'blur(4px)'
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: 99, background: c }} />
      {lbl}
    </span>
  )
}

type BtnVariant = 'primary' | 'solid' | 'ghost' | 'danger'
type BtnSize = 'sm' | 'md' | 'lg'

export function Btn({
  children,
  onClick,
  variant = 'ghost',
  size = 'md',
  icon,
  active,
  style,
  title
}: {
  children?: ReactNode
  onClick?: () => void
  variant?: BtnVariant
  size?: BtnSize
  icon?: string
  active?: boolean
  style?: CSSProperties
  title?: string
}) {
  const pads = size === 'sm' ? '5px 9px' : size === 'lg' ? '11px 18px' : '7px 13px'
  const fs = size === 'sm' ? 12 : size === 'lg' ? 14.5 : 13
  const base: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 7,
    justifyContent: 'center',
    padding: pads,
    fontSize: fs,
    fontWeight: 500,
    lineHeight: 1,
    cursor: 'pointer',
    borderRadius: 9,
    border: '1px solid transparent',
    fontFamily: 'inherit',
    transition: 'background .15s, border-color .15s, color .15s',
    whiteSpace: 'nowrap',
    userSelect: 'none'
  }
  const variants: Record<BtnVariant, CSSProperties> = {
    primary: {
      background: 'var(--accent)',
      color: '#fff',
      boxShadow: '0 2px 8px var(--accent-shadow)'
    },
    solid: {
      background: 'var(--surface-2)',
      color: 'var(--text)',
      border: '1px solid var(--border)'
    },
    ghost: {
      background: active ? 'var(--surface-2)' : 'transparent',
      color: active ? 'var(--text)' : 'var(--text-2)'
    },
    danger: { background: 'transparent', color: 'var(--danger)', border: '1px solid var(--border)' }
  }
  return (
    <button
      title={title}
      onClick={onClick}
      className={'fc-btn fc-btn-' + variant}
      style={{ ...base, ...variants[variant], ...style }}
    >
      {icon && <Icon name={icon} size={size === 'sm' ? 14 : 16} />}
      {children}
    </button>
  )
}

/** Segmented control: one of a few options (settings, download panel). */
export function Seg({
  value,
  options,
  onChange
}: {
  value: string
  options: [string, string][]
  onChange: (v: string) => void
}) {
  return (
    <div style={{ display: 'flex', background: 'var(--surface-2)', borderRadius: 9, padding: 3 }}>
      {options.map(([v, lbl]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          style={{
            padding: '6px 16px',
            borderRadius: 7,
            border: 'none',
            cursor: 'pointer',
            fontSize: 12.5,
            fontWeight: 600,
            fontFamily: 'inherit',
            background: value === v ? 'var(--surface)' : 'transparent',
            color: value === v ? 'var(--accent)' : 'var(--text-3)',
            boxShadow: value === v ? 'var(--shadow-sm)' : 'none'
          }}
        >
          {lbl}
        </button>
      ))}
    </div>
  )
}

/** On/off switch (settings, download panel). */
export function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <span
      onClick={onClick}
      style={{
        width: 40,
        height: 23,
        borderRadius: 99,
        position: 'relative',
        cursor: 'pointer',
        background: on ? 'var(--accent)' : 'var(--border-2)',
        transition: 'background .15s',
        flexShrink: 0
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 2,
          left: on ? 19 : 2,
          width: 19,
          height: 19,
          borderRadius: 99,
          background: '#fff',
          transition: 'left .15s',
          boxShadow: '0 1px 3px rgba(0,0,0,.25)'
        }}
      />
    </span>
  )
}

/** Pill-shaped filter button, optionally with an icon (library, favorites, progress). */
export function FilterChip({
  active,
  onClick,
  children,
  icon
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
  icon?: string | null
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '5px 11px',
        borderRadius: 99,
        fontSize: 12,
        fontWeight: 500,
        cursor: 'pointer',
        fontFamily: 'inherit',
        whiteSpace: 'nowrap',
        border: '1px solid ' + (active ? 'transparent' : 'var(--border)'),
        background: active ? 'var(--accent)' : 'transparent',
        color: active ? '#fff' : 'var(--text-2)'
      }}
    >
      {icon && <Icon name={icon} size={13} />}
      {children}
    </button>
  )
}

/** Small uppercase heading for a group of controls (download panel). */
export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        margin: '4px 0 9px'
      }}
    >
      <div
        style={{
          fontSize: 10.5,
          fontWeight: 700,
          letterSpacing: '.07em',
          textTransform: 'uppercase',
          color: 'var(--text-3)'
        }}
      >
        {children}
      </div>
      {action}
    </div>
  )
}

/** The checkbox square used in creator lists (download panel). */
export function CheckBox({
  on,
  onToggle,
  size = 17
}: {
  on: boolean
  onToggle: () => void
  size?: number
}) {
  return (
    <span
      onClick={onToggle}
      role="checkbox"
      aria-checked={on}
      style={{
        width: size,
        height: size,
        borderRadius: 5,
        flexShrink: 0,
        cursor: 'pointer',
        border: '1.5px solid ' + (on ? 'var(--accent)' : 'var(--text-3)'),
        background: on ? 'var(--accent)' : 'transparent',
        color: '#fff',
        display: 'grid',
        placeItems: 'center'
      }}
    >
      {on && <Icon name="check" size={Math.round(size * 0.7)} strokeWidth={2.6} />}
    </span>
  )
}
