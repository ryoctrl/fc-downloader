/* One post: images (tap for the full-screen viewer), videos, audio, other files. */
import { useEffect, useMemo, useState } from 'react'
import { ImageLightbox } from '@renderer/components/ImageLightbox'
import { FC } from '@renderer/design/data'
import type { ViewPost } from '@renderer/design/library'
import type { Dict } from '@renderer/design/types'
import type { LibraryFile } from '@shared/types'
import { errorText } from '../errors'
import { formatBytes, splitFiles, withWidth } from '../library'
import type { RemoteClient } from '../remote'
import { Message, Screen } from '../ui'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 18 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-2)', marginBottom: 8 }}>
        {title}
      </div>
      {children}
    </section>
  )
}

export function PostScreen({
  L,
  client,
  post,
  onBack
}: {
  L: Dict
  client: RemoteClient
  post: ViewPost
  onBack: () => void
}) {
  const [files, setFiles] = useState<LibraryFile[] | null>(null)
  const [error, setError] = useState<string>()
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

  return (
    <Screen
      title={post.title}
      left={
        <button
          onClick={onBack}
          style={{
            border: 'none',
            background: 'transparent',
            color: 'var(--accent)',
            fontSize: 15,
            fontWeight: 600,
            padding: 4
          }}
        >
          ‹ {L.mBack}
        </button>
      }
    >
      <div style={{ padding: '14px 14px 24px' }}>
        <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.4 }}>{post.title}</div>
        <div style={{ fontSize: 12.5, color: 'var(--text-3)', marginTop: 6 }}>
          {FC.serviceById(post.service).name} · {post.creatorName} · {post.date}
        </div>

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
          <Section title={`${L.mImages} (${media.images.length})`}>
            <div
              style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4 }}
            >
              {media.images.map((f, i) => (
                <button
                  key={f.name}
                  onClick={() => setViewer(i)}
                  style={{
                    padding: 0,
                    border: 'none',
                    background: 'var(--surface-2)',
                    borderRadius: 6,
                    overflow: 'hidden'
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
          <Section title={`${L.mVideos} (${media.videos.length})`}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {media.videos.map((f) => (
                <div key={f.name}>
                  <video
                    src={f.url}
                    controls
                    playsInline
                    preload="metadata"
                    style={{ width: '100%', borderRadius: 8, background: 'black' }}
                  />
                  <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 4 }}>
                    {f.name}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {media.audio.length > 0 && (
          <Section title={`${L.mAudio} (${media.audio.length})`}>
            {media.audio.map((f) => (
              <div key={f.name} style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12.5, marginBottom: 4 }}>{f.name}</div>
                <audio src={f.url} controls preload="none" style={{ width: '100%' }} />
              </div>
            ))}
          </Section>
        )}

        {media.others.length > 0 && (
          <Section title={`${L.mOtherFiles} (${media.others.length})`}>
            <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>
              {L.mOtherFilesHint}
            </div>
            {media.others.map((f) => (
              <div
                key={f.name}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 0',
                  borderBottom: '1px solid var(--border)',
                  fontSize: 13
                }}
              >
                <span
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {f.name}
                </span>
                <span style={{ color: 'var(--text-3)', flexShrink: 0 }}>
                  {formatBytes(f.sizeBytes)}
                </span>
              </div>
            ))}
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
