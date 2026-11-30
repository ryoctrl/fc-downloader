import { forwardRef, useState, type CSSProperties, type VideoHTMLAttributes } from 'react'

/** Used until the file's metadata reports its real frame size. */
const FALLBACK_RATIO = 16 / 9

/**
 * A `<video>` shown as large as fits BOTH `maxWidth` and `maxHeight` (CSS
 * lengths) while keeping the frame's aspect ratio: a tall phone video is
 * limited by the height and stays fully on screen, a landscape one fills the
 * width. Small videos are scaled up like before.
 */
export const FitVideo = forwardRef<
  HTMLVideoElement,
  Omit<VideoHTMLAttributes<HTMLVideoElement>, 'style'> & {
    maxWidth: string
    maxHeight: string
    style?: CSSProperties
  }
>(function FitVideo({ maxWidth, maxHeight, style, onLoadedMetadata, ...video }, ref) {
  const [ratio, setRatio] = useState(FALLBACK_RATIO)
  return (
    <video
      ref={ref}
      {...video}
      onLoadedMetadata={(e) => {
        const { videoWidth, videoHeight } = e.currentTarget
        if (videoWidth > 0 && videoHeight > 0) setRatio(videoWidth / videoHeight)
        onLoadedMetadata?.(e)
      }}
      style={{
        display: 'block',
        flexShrink: 0,
        width: `min(${maxWidth}, calc(${maxHeight} * ${ratio}))`,
        height: 'auto',
        aspectRatio: String(ratio),
        objectFit: 'contain',
        background: '#000',
        ...style
      }}
    />
  )
})
