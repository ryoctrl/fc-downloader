/* A QR code as SVG, always dark-on-white (cameras need the contrast, in both themes). */
import { useMemo } from 'react'
import { qrMatrix, qrPath } from '../design/qr'

const QUIET = 4

export function QrCode({
  text,
  size = 200,
  label
}: {
  text: string
  size?: number
  label?: string
}) {
  const { path, n } = useMemo(() => {
    const m = qrMatrix(text)
    return { path: qrPath(m, QUIET), n: m.length + QUIET * 2 }
  }, [text])
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${n} ${n}`}
      shapeRendering="crispEdges"
      style={{ display: 'block', borderRadius: 10, background: '#fff' }}
    >
      <rect width={n} height={n} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}
