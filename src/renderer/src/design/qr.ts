/* QR code geometry (pure; drawn by components/QrCode.tsx, unit-tested by decoding). */
import qrcode from 'qrcode-generator'

/** The QR code for `text` as a square matrix (true = dark module), error
 *  correction level M, smallest version that fits. */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, 'M')
  qr.addData(text, 'Byte')
  qr.make()
  const n = qr.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)))
}

/** SVG path data for the dark modules (one unit per module, runs merged),
 *  shifted by a `quiet` zone of light modules on every side. */
export function qrPath(m: boolean[][], quiet = 4): string {
  const parts: string[] = []
  m.forEach((row, r) => {
    let c = 0
    while (c < row.length) {
      if (!row[c]) {
        c++
        continue
      }
      const start = c
      while (c < row.length && row[c]) c++
      parts.push(`M${start + quiet} ${r + quiet}h${c - start}v1h${start - c}z`)
    }
  })
  return parts.join('')
}
