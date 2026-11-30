/* One post: images (tap for the full-screen viewer), videos, audio, other files. */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ImageLightbox } from '@renderer/components/ImageLightbox'
import { FC } from '@renderer/design/data'
import { Icon } from '@renderer/design/icons'
import type { ViewPost } from '@renderer/design/library'
import { SectionLabel, ServiceMark, StatusBadge } from '@renderer/design/primitives'
import type { Dict } from '@renderer/design/types'
import type { LibraryFile } from '@shared/types'
import { errorText } from '../errors'
import { formatBytes, splitFiles, withWidth } from '../library'
import type { RemoteClient } from '../remote'
import { iconButton, Message, Panel, Screen } from '../ui'

function Section({
  label,
  count,
  children
}: {
  label: string
  count: number
  children: ReactNode
}) {
  return (
    <section style={{ marginTop: 18 }}>
      <SectionLabel>
        {label} <span style={{ fontFamily: 'var(--mono)' }}>· {count}</span>
      </SectionLabel>
      {children}
    </section>
  )
}

const ellipsis = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const

export function PostScreen({
  L,
  client,
  post,
  fav,
  onToggleFav,
  onBack
}: {
  L: Dict
  client: RemoteClient
  post: ViewPost
  fav: boolean
  /** Resolves to an error message when the PC refused. */
  onToggleFav: () => Promise<string | undefined>
  onBack: () => void
}) {
  const [files, setFiles] = useState<LibraryFile[] | null>(null)
  const [error, setError] = useState<string>()
  const [favError, setFavError] = useState<string>()
  const [viewer, setViewer] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    client.call('posts:files', post.dirPath).then(
      (f) => alive && setFiles(f),
      (err) => alive && setError(errorText(err, L))
    )
    return () => {
      alive = false
    }
  }, [client, post.dirPath, L])

  const media = useMemo(() => splitFiles(files ?? []), [files])
  const svc = FC.serviceById(post.service)

  return (
    <Screen
      title={post.title}
      sub={post.date.replace(/-/g, '/')}
      onBack={onBack}
      actions={
        <button
          aria-label={fav ? L.favorited : L.favorite}
          aria-pressed={fav}
          onClick={() => {
            setFavError(undefined)
            void onToggleFav().then(setFavError)
          }}
          style={{
            ...iconButton,
            ...(fav
              ? {
                  background: 'var(--fav-tint)',
                  color: 'var(--fav)',
                  border: '1px solid transparent'
                }
              : {})
          }}
        >
          <Icon name="heart" size={17} fill={fav} />
        </button>
      }
    >
      <div style={{ padding: '14px 14px 26px' }}>
        {favError && (
          <div style={{ marginBottom: 12 }}>
            <Message tone="error">{favError}</Message>
          </div>
        )}
        <Panel>
          <div style={{ fontSize: 15.5, fontWeight: 700, lineHeight: 1.45 }}>{post.title}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <ServiceMark svc={svc} size={20} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, color: 'var(--text-2)', ...ellipsis }}>
                {post.creatorName}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-3)', fontFamily: 'var(--mono)' }}>
                {svc.name} · {L.mFiles.replace('{count}', String(post.files))}
              </div>
            </div>
            <StatusBadge status={post.status} L={L} />
          </div>
        </Panel>

        {error && (
          <div style={{ marginTop: 16 }}>
            <Message tone="error">{error}</Message>
          </div>
        )}
        {!error && !files && (
          <div style={{ marginTop: 16 }}>
            <Message tone="info">{L.mLoading}</Message>
          </div>
        )}
        {files && files.length === 0 && (
          <div style={{ marginTop: 16 }}>
            <Message tone="info">{L.mNoFiles}</Message>
          </div>
        )}

        {media.images.length > 0 && (
          <Section label={L.images} count={media.images.length}>
            <div
              style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}
            >
              {media.images.map((f, i) => (
                <button
                  key={f.name}
                  onClick={() => setViewer(i)}
                  style={{
                    padding: 0,
                    border: '1px solid var(--border)',
                    background: 'var(--surface-2)',
                    borderRadius: 8,
                    overflow: 'hidden',
                    cursor: 'pointer'
                  }}
                >
                  <img
                    src={withWidth(f.url, 240)}
                    alt={f.name}
                    loading="lazy"
                    style={{
                      display: 'block',
                      width: '100%',
                      aspectRatio: '1 / 1',
                      objectFit: 'cover'
                    }}
                  />
                </button>
              ))}
            </div>
          </Section>
        )}

        {media.videos.length > 0 && (
          <Section label={L.videos} count={media.videos.length}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {media.videos.map((f) => (
                <div
                  key={f.name}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    overflow: 'hidden',
                    background: 'var(--surface)'
                  }}
                >
                  <video
                    src={f.url}
                    controls
                    playsInline
                    preload="metadata"
                    style={{ display: 'block', width: '100%', background: '#000' }}
                  />
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '7px 10px',
                      fontSize: 11.5,
                      color: 'var(--text-3)'
                    }}
                  >
                    <Icon name="play" size={12} />
                    <span style={{ flex: 1, ...ellipsis }}>{f.name}</span>
                    <span style={{ fontFamily: 'var(--mono)' }}>{formatBytes(f.sizeBytes)}</span>
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {media.audio.length > 0 && (
          <Section label={L.mAudio} count={media.audio.length}>
            {media.audio.map((f) => (
              <div key={f.name} style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12.5, marginBottom: 4 }}>{f.name}</div>
                <audio src={f.url} controls preload="none" style={{ width: '100%' }} />
              </div>
            ))}
          </Section>
        )}

        {media.others.length > 0 && (
          <Section label={L.mOtherFiles} count={media.others.length}>
            <Panel style={{ padding: '4px 14px' }}>
              {media.others.map((f, i) => (
                <div
                  key={f.name}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 9,
                    padding: '10px 0',
                    borderTop: i === 0 ? 'none' : '1px solid var(--border)',
                    fontSize: 13
                  }}
                >
                  <Icon name="file" size={15} style={{ color: 'var(--text-3)' }} />
                  <span style={{ flex: 1, minWidth: 0, ...ellipsis }}>{f.name}</span>
                  <span
                    style={{
                      fontSize: 11.5,
                      color: 'var(--text-3)',
                      fontFamily: 'var(--mono)',
                      flexShrink: 0
                    }}
                  >
                    {formatBytes(f.sizeBytes)}
                  </span>
                </div>
              ))}
            </Panel>
            <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 8 }}>
              {L.mOtherFilesHint}
            </div>
          </Section>
        )}
      </div>

      {viewer !== null && media.images.length > 0 && (
        <ImageLightbox
          images={media.images}
          index={viewer}
          L={L}
          onClose={() => setViewer(null)}
          onNav={(d) =>
            setViewer((i) => (i == null ? i : (i + d + media.images.length) % media.images.length))
          }
        />
      )}
    </Screen>
  )
}
