/* Small layout pieces for the phone screens (design tokens from theme.css). */
import type { CSSProperties, ReactNode } from 'react'

/** A full-height screen with a title bar, respecting the iPhone safe areas. */
export function Screen({
  title,
  left,
  right,
  children,
  footer
}: {
  title: ReactNode
  left?: ReactNode
  right?: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: 'calc(env(safe-area-inset-top) + 10px) 14px 10px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)'
        }}
      >
        <div style={{ minWidth: 32 }}>{left}</div>
        <div
          style={{
            flex: 1,
            textAlign: 'center',
            fontSize: 15.5,
            fontWeight: 700,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {title}
        </div>
        <div style={{ minWidth: 32, display: 'flex', justifyContent: 'flex-end' }}>{right}</div>
      </header>
      <main style={{ flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {children}
      </main>
      {footer}
    </div>
  )
}

export function Card({ children, style }: { children: ReactNode; style?: CSSProperties }) {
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
      {children}
    </div>
  )
}

export const inputStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '11px 12px',
  borderRadius: 10,
  border: '1px solid var(--border)',
  background: 'var(--surface-2)',
  color: 'var(--text)',
  fontSize: 16 // 16px+ keeps iOS from zooming into the field
}

/** A large touch-friendly button. */
export function BigButton({
  children,
  onClick,
  disabled,
  variant = 'solid'
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  variant?: 'solid' | 'ghost' | 'danger'
}) {
  const styles: Record<string, CSSProperties> = {
    solid: { background: 'var(--accent)', color: 'white', border: '1px solid transparent' },
    ghost: {
      background: 'var(--surface-2)',
      color: 'var(--text)',
      border: '1px solid var(--border)'
    },
    danger: { background: 'transparent', color: 'var(--danger)', border: '1px solid var(--border)' }
  }
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        width: '100%',
        padding: '12px 14px',
        borderRadius: 11,
        fontSize: 15,
        fontWeight: 600,
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        ...styles[variant]
      }}
    >
      {children}
    </button>
  )
}

export function Message({ tone, children }: { tone: 'error' | 'info'; children: ReactNode }) {
  return (
    <div
      style={{
        fontSize: 13,
        lineHeight: 1.55,
        color: tone === 'error' ? 'var(--warn)' : 'var(--text-3)'
      }}
    >
      {children}
    </div>
  )
}
