/*
 * Layout pieces for the phone screens, in the desktop app's visual language
 * (theme.css tokens; the same card, row, input and button styles as the
 * desktop settings / download panel), adapted to a narrow touch screen.
 */
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Icon } from '@renderer/design/icons'
import { Btn } from '@renderer/design/primitives'
import type { Dict } from '@renderer/design/types'

/** A full-height screen: a left-aligned title bar (like the desktop panels'
 *  headers), an optional back button, actions on the right. */
export function Screen({
  title,
  sub,
  onBack,
  actions,
  children
}: {
  title: ReactNode
  sub?: ReactNode
  onBack?: () => void
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: 'calc(env(safe-area-inset-top) + 12px) 14px 12px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg)'
        }}
      >
        {onBack && (
          <button onClick={onBack} aria-label="back" style={iconButton}>
            <Icon name="chevronLeft" size={20} />
          </button>
        )}
        <div style={{ flex: 1, minWidth: 0, paddingLeft: onBack ? 0 : 4 }}>
          <div
            style={{
              fontSize: 16.5,
              fontWeight: 700,
              color: 'var(--text)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {title}
          </div>
          {sub && (
            <div
              style={{
                fontSize: 11.5,
                color: 'var(--text-3)',
                fontFamily: 'var(--mono)',
                marginTop: 2
              }}
            >
              {sub}
            </div>
          )}
        </div>
        {actions}
      </header>
      <main style={{ flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {children}
      </main>
    </div>
  )
}

export const iconButton: CSSProperties = {
  width: 36,
  height: 36,
  flexShrink: 0,
  display: 'grid',
  placeItems: 'center',
  border: '1px solid var(--border)',
  borderRadius: 10,
  background: 'var(--surface)',
  color: 'var(--text-2)',
  cursor: 'pointer'
}

/** The desktop settings card (title, description, body). */
export function Panel({
  title,
  desc,
  children,
  style
}: {
  title?: ReactNode
  desc?: ReactNode
  children: ReactNode
  style?: CSSProperties
}) {
  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: '16px 16px',
        boxShadow: 'var(--shadow-sm)',
        ...style
      }}
    >
      {title && (
        <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>{title}</div>
      )}
      {desc && (
        <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 3, lineHeight: 1.55 }}>
          {desc}
        </div>
      )}
      <div style={{ marginTop: title || desc ? 12 : 0 }}>{children}</div>
    </div>
  )
}

/** A label / value row (desktop settings row). */
export function Row({
  label,
  hint,
  children,
  last
}: {
  label: ReactNode
  hint?: ReactNode
  children?: ReactNode
  last?: boolean
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '11px 0',
        borderBottom: last ? 'none' : '1px solid var(--border)'
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{label}</div>
        {hint && (
          <div
            style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 2, wordBreak: 'break-all' }}
          >
            {hint}
          </div>
        )}
      </div>
      {children}
    </div>
  )
}

export const fieldStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderRadius: 10,
  border: '1px solid var(--border)',
  background: 'var(--surface-2)',
  color: 'var(--text)',
  fontFamily: 'inherit',
  fontSize: 16 // 16px+ keeps iOS from zooming into the field
}

/** The desktop download panel's main button (full width, accent). */
export function PrimaryButton({
  icon,
  children,
  onClick,
  disabled
}: {
  icon?: string
  children: ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        width: '100%',
        padding: 13,
        borderRadius: 11,
        border: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        fontFamily: 'inherit',
        fontSize: 14,
        fontWeight: 700,
        background: disabled ? 'var(--surface-2)' : 'var(--accent)',
        color: disabled ? 'var(--text-3)' : '#fff',
        boxShadow: disabled ? 'none' : '0 4px 14px var(--accent-shadow)'
      }}
    >
      {icon && <Icon name={icon} size={17} />}
      {children}
    </button>
  )
}

export function Message({ tone, children }: { tone: 'error' | 'info'; children: ReactNode }) {
  return (
    <div
      style={{
        fontSize: 12.5,
        lineHeight: 1.55,
        color: tone === 'error' ? 'var(--warn)' : 'var(--text-3)'
      }}
    >
      {children}
    </div>
  )
}

/** A centered empty / status state with an icon in a tinted square. */
export function EmptyState({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 10,
        padding: '28px 12px'
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          display: 'grid',
          placeItems: 'center',
          background: 'var(--accent-tint)',
          color: 'var(--accent)'
        }}
      >
        <Icon name={icon} size={22} />
      </div>
      <div style={{ fontSize: 13, color: 'var(--text-2)', textAlign: 'center' }}>{children}</div>
    </div>
  )
}

/**
 * An in-app confirmation (bottom sheet) instead of the OS dialog. Returns the
 * element to render and `ask(message, confirmLabel)` resolving to true/false.
 */
export function useConfirm(
  L: Dict
): [ReactNode, (message: string, confirmLabel: string) => Promise<boolean>] {
  const [req, setReq] = useState<{
    message: string
    confirmLabel: string
    resolve: (ok: boolean) => void
  } | null>(null)
  const close = (ok: boolean): void => {
    req?.resolve(ok)
    setReq(null)
  }
  const element = req && (
    <div
      onClick={() => close(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        background: 'rgba(8, 10, 16, .55)',
        display: 'flex',
        alignItems: 'flex-end'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          background: 'var(--surface)',
          borderTop: '1px solid var(--border)',
          borderRadius: '16px 16px 0 0',
          padding: '18px 16px calc(env(safe-area-inset-bottom) + 16px)',
          boxShadow: 'var(--shadow-sm)'
        }}
      >
        <div style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.6 }}>{req.message}</div>
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          <Btn variant="ghost" size="lg" onClick={() => close(false)} style={{ flex: 1 }}>
            {L.cancel}
          </Btn>
          <Btn variant="danger" size="lg" onClick={() => close(true)} style={{ flex: 1 }}>
            {req.confirmLabel}
          </Btn>
        </div>
      </div>
    </div>
  )
  const ask = (message: string, confirmLabel: string): Promise<boolean> =>
    new Promise((resolve) => setReq({ message, confirmLabel, resolve }))
  return [element, ask]
}
