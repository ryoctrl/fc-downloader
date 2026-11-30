import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { THUMBNAIL_WIDTH } from '@shared/constants'
import { bridge } from '../bridge'
import { ImageLightbox } from '../components/ImageLightbox'
import { useApp } from '../design/context'
import { FC } from '../design/data'
import { Icon } from '../design/icons'
import type { ViewPost } from '../design/library'
import {
  collectImages,
  forgetFailedScans,
  imageId,
  postsToScan,
  rememberScans,
  scanLibraryImages,
  type LibraryImage,
  type ScanCache
} from '../design/libraryImages'
import { ServiceMark } from '../design/primitives'

const PAGE = 60
const FLUSH_MS = 120

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/**
 * A video's tile: a still frame from the file plus a play mark. The `<video>`
 * exists only while the tile is near the visible part of the gallery, so a
 * long scroll through hundreds of videos never holds hundreds of decoders.
 */
function VideoThumb({
  image,
  scrollRoot
}: {
  image: LibraryImage
  scrollRoot: RefObject<HTMLDivElement>
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const [failed, setFailed] = useState(false)
  const [duration, setDuration] = useState<number | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: scrollRoot.current,
      rootMargin: '300px'
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [scrollRoot])
  return (
    // Laid over the tile: an in-flow <video> would size the 4:3 tile by its
    // own frame (a tall clip stretched the row).
    <div ref={ref} style={{ position: 'absolute', inset: 0 }}>
      {near && !failed && (
        <video
          // Half a second in: many clips open on a black frame.
          src={`${image.url}#t=0.5`}
          muted
          preload="metadata"
          disablePictureInPicture
          onLoadedMetadata={(e) =>
            Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)
          }
          onError={() => setFailed(true)}
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            pointerEvents: 'none'
          }}
        />
      )}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          display: 'grid',
          placeItems: 'center',
          width: 42,
          height: 42,
          borderRadius: 99,
          background: 'rgba(0,0,0,.55)',
          color: '#fff'
        }}
      >
        <Icon name="play" size={18} style={{ marginLeft: 2 }} />
      </span>
      {duration != null && (
        <span
          style={{
            position: 'absolute',
            right: 7,
            bottom: 7,
            padding: '2px 6px',
            borderRadius: 6,
            background: 'rgba(0,0,0,.62)',
            color: '#fff',
            fontFamily: 'var(--mono)',
            fontSize: 10.5
          }}
        >
          {formatDuration(duration)}
        </span>
      )}
    </div>
  )
}

function ImageCell({
  image,
  onOpen,
  scrollRoot
}: {
  image: LibraryImage
  onOpen: () => void
  scrollRoot: RefObject<HTMLDivElement>
}) {
  const app = useApp()
  const [failed, setFailed] = useState(false)
  const post = image.post
  return (
    <div
      className="fc-card"
      style={{
        borderRadius: 13,
        overflow: 'hidden',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-sm)'
      }}
    >
      <button
        type="button"
        onClick={onOpen}
        title={`${post.title} · ${image.name}`}
        aria-label={`${post.creatorName} · ${post.title} · ${image.name}`}
        style={{
          position: 'relative',
          display: 'grid',
          placeItems: 'center',
          width: '100%',
          aspectRatio: '4 / 3',
          padding: 0,
          border: 'none',
          cursor: 'zoom-in',
          background: 'var(--surface-2)',
          color: 'var(--text-3)'
        }}
      >
        {image.kind === 'video' ? (
          <VideoThumb image={image} scrollRoot={scrollRoot} />
        ) : failed ? (
          <Icon name="image" size={26} />
        ) : (
          <img
            src={`${image.url}?w=${THUMBNAIL_WIDTH}`}
            alt={image.name}
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
            style={{ width: '100%', height: '100%', minHeight: 0, objectFit: 'contain' }}
          />
        )}
      </button>
      <div style={{ padding: '9px 11px', display: 'flex', alignItems: 'center', gap: 7 }}>
        <ServiceMark svc={FC.serviceById(post.service)} size={17} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            title={image.name}
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--text)'
            }}
          >
            {image.name}
          </div>
          <div
            title={`${post.creatorName} · ${post.title}`}
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              marginTop: 3,
              fontSize: 11,
              color: 'var(--text-3)'
            }}
          >
            {post.creatorName} · {post.title}
          </div>
        </div>
        <button
          type="button"
          className="fc-btn-ghost"
          title={app.L.viewPost}
          aria-label={`${app.L.viewPost}: ${post.title}`}
          onClick={() => app.go({ screen: 'post', postKey: post.key, from: 'library' })}
          style={{
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
            width: 28,
            height: 28,
            padding: 0,
            border: 'none',
            borderRadius: 7,
            background: 'transparent',
            color: 'var(--text-3)',
            cursor: 'pointer'
          }}
        >
          <Icon name="chevR" size={15} />
        </button>
      </div>
    </div>
  )
}

/** A projection of the library's already-filtered and sorted posts. It stays in
 * the library route so closing a full-size image preserves filters and scroll.
 * The library remounts it (via `key`) when the filters change; within one
 * mount a new `posts` array is a reload of the same selection — e.g. every few
 * seconds while a download runs — so the grid, its scroll position and an open
 * image are kept and only new or changed posts are read. */
export function LibraryImages({ posts }: { posts: ViewPost[] }) {
  const app = useApp()
  const L = app.L
  const cacheRef = useRef<ScanCache>(new Map())
  // Bumped (at most every FLUSH_MS) when new scan results are in the cache.
  const [version, setVersion] = useState(0)
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [visible, setVisible] = useState(PAGE)
  const [openId, setOpenId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const { images, pending, failed } = useMemo(
    () => collectImages(posts, cacheRef.current),
    // `version` stands for the cache's contents, which a ref cannot signal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [posts, version]
  )
  const videoCount = useMemo(() => images.filter((i) => i.kind === 'video').length, [images])
  const processed = posts.length - pending
  const loading = pending > 0
  useEffect(() => {
    const toScan = postsToScan(posts, cacheRef.current)
    if (toScan.length === 0) return
    const controller = new AbortController()
    void scanLibraryImages(
      toScan,
      bridge.listFiles,
      (batch) => {
        rememberScans(cacheRef.current, batch.posts)
        // Coalesce re-renders: one per batch of four folders would rebuild a
        // large gallery thousands of times during the first scan.
        flushTimer.current ??= setTimeout(() => {
          flushTimer.current = null
          setVersion((v) => v + 1)
        }, FLUSH_MS)
      },
      controller.signal
    )
    return () => controller.abort()
  }, [posts, attempt])
  useEffect(
    () => () => {
      if (flushTimer.current) clearTimeout(flushTimer.current)
    },
    []
  )

  // Also works when the first page does not fill the viewport. Re-observe when
  // another batch arrives so empty/mixed-media posts cannot stall the gallery.
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || visible >= images.length) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible((v) => v + PAGE)
      },
      { root: scrollRef.current, rootMargin: '700px' }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [visible, images.length])

  // Follow the open image by identity: a reload may insert newly downloaded
  // posts before it, which would shift a plain index onto another image.
  const index = openId == null ? -1 : images.findIndex((image) => imageId(image) === openId)
  const current = index < 0 ? undefined : images[index]
  useEffect(() => {
    // The open image's post was removed from the selection (or its file is gone).
    if (openId != null && index < 0) setOpenId(null)
  }, [openId, index])
  return (
    <div
      ref={scrollRef}
      style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '16px 20px 28px' }}
    >
      <div
        role="status"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
          marginBottom: 14,
          fontSize: 12,
          color: 'var(--text-3)'
        }}
      >
        <Icon name="image" size={14} />
        <span>{L.libraryImagesHint}</span>
        <span style={{ fontFamily: 'var(--mono)' }}>
          · {images.length - videoCount} {L.images}
        </span>
        {videoCount > 0 && (
          <span style={{ fontFamily: 'var(--mono)' }}>
            · {videoCount} {L.videos}
          </span>
        )}
        {loading && (
          <span>
            · {L.loading} {processed}/{posts.length}
          </span>
        )}
        {failed > 0 && (
          <>
            <span style={{ color: 'var(--warn)' }}>
              {L.imageScanFailed.replace('{n}', String(failed))}
            </span>
            <button
              type="button"
              className="fc-btn fc-btn-ghost"
              disabled={loading}
              onClick={() => {
                forgetFailedScans(cacheRef.current)
                setAttempt((n) => n + 1)
              }}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 7,
                background: 'transparent',
                padding: '3px 8px',
                color: 'var(--text-2)',
                cursor: loading ? 'default' : 'pointer',
                font: 'inherit'
              }}
            >
              {L.refresh}
            </button>
          </>
        )}
      </div>
      {images.length === 0 ? (
        <div style={{ padding: '70px 20px', textAlign: 'center', color: 'var(--text-3)' }}>
          <Icon name="image" size={34} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
          {loading ? L.loading : L.noLibraryImages}
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fill, minmax(${app.t.density === 'compact' ? 168 : 210}px, 1fr))`,
            gap: app.t.density === 'compact' ? 12 : 16
          }}
        >
          {images.slice(0, visible).map((image) => (
            <ImageCell
              key={imageId(image)}
              image={image}
              onOpen={() => setOpenId(imageId(image))}
              scrollRoot={scrollRef}
            />
          ))}
        </div>
      )}
      <div ref={sentinelRef} aria-hidden="true" style={{ height: 1 }} />
      {current && (
        <ImageLightbox
          L={L}
          images={images}
          index={index}
          loading={loading}
          onClose={() => setOpenId(null)}
          onNav={(delta) =>
            setOpenId(imageId(images[(index + delta + images.length) % images.length]))
          }
          caption={
            <>
              <span
                title={current.name}
                style={{
                  maxWidth: '70vw',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {current.name}
              </span>
              <span
                title={`${current.post.creatorName} · ${current.post.title}`}
                style={{
                  maxWidth: '70vw',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  opacity: 0.7
                }}
              >
                {current.post.creatorName} · {current.post.title}
              </span>
            </>
          }
        />
      )}
    </div>
  )
}
