/* Downloaded posts on the PC (the library tab, or only the favorites): filter
 * by service / creator / text, newest first. Cards follow the desktop
 * library's PostCard. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { FC, fmtSize } from '@renderer/design/data'
import { Icon } from '@renderer/design/icons'
import { libraryTotals, type ViewPost } from '@renderer/design/library'
import { FilterChip, ServiceMark, StatusBadge, Thumb } from '@renderer/design/primitives'
import type { Dict } from '@renderer/design/types'
import { ALL, creatorsIn, filterPosts, servicesIn, withWidth, type LibraryFilter } from '../library'
import { EmptyState, iconButton, Message, Screen } from '../ui'

/** Cards rendered per step of infinite scrolling (large libraries). */
const PAGE = 40

export function typeIcon(type: ViewPost['type']): string {
  return type === 'video' || type === 'audio' ? 'play' : type === 'file' ? 'file' : 'image'
}

function PostCard({
  post,
  fav,
  L,
  onOpen
}: {
  post: ViewPost
  fav: boolean
  L: Dict
  onOpen: () => void
}) {
  return (
    <button
      onClick={onOpen}
      style={{
        display: 'flex',
        flexDirection: 'column',
        padding: 0,
        textAlign: 'left',
        borderRadius: 13,
        overflow: 'hidden',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-sm)',
        color: 'var(--text)',
        cursor: 'pointer'
      }}
    >
      <div style={{ position: 'relative', width: '100%' }}>
        {post.coverUrl ? (
          <img
            src={withWidth(post.coverUrl, 360)}
            alt=""
            loading="lazy"
            decoding="async"
            style={{
              width: '100%',
              aspectRatio: '4 / 3',
              objectFit: 'cover',
              display: 'block',
              background: 'var(--surface-2)'
            }}
          />
        ) : (
          <Thumb hue={post.hue} type={post.type} radius={0} ratio="4 / 3" />
        )}
        <span
          style={{
            position: 'absolute',
            top: 7,
            right: 7,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '2px 7px',
            borderRadius: 99,
            background: 'rgba(20,20,28,.62)',
            color: '#fff',
            fontSize: 10.5,
            fontFamily: 'var(--mono)',
            backdropFilter: 'blur(4px)'
          }}
        >
          <Icon name={typeIcon(post.type)} size={11} />
          {post.files}
        </span>
        {fav && (
          <span
            aria-label={L.favorited}
            style={{
              position: 'absolute',
              top: 7,
              left: 7,
              display: 'grid',
              placeItems: 'center',
              width: 24,
              height: 24,
              borderRadius: 99,
              background: 'rgba(20,20,28,.62)',
              color: 'var(--fav)',
              backdropFilter: 'blur(4px)'
            }}
          >
            <Icon name="heart" size={13} fill />
          </span>
        )}
        <div style={{ position: 'absolute', left: 7, bottom: 7 }}>
          <StatusBadge status={post.status} L={L} />
        </div>
      </div>
      <div style={{ padding: '9px 10px 10px', width: '100%', boxSizing: 'border-box' }}>
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}
        >
          {post.title}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 5 }}>
          <ServiceMark svc={FC.serviceById(post.service)} size={15} />
          <span
            style={{
              fontSize: 11.5,
              color: 'var(--text-2)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              flex: 1
            }}
          >
            {post.creatorName}
          </span>
        </div>
        <div
          style={{
            fontSize: 10.5,
            color: 'var(--text-3)',
            fontFamily: 'var(--mono)',
            marginTop: 4
          }}
        >
          {post.date.replace(/-/g, '/')}
        </div>
      </div>
    </button>
  )
}

const chipRow = { display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 2 } as const

export function LibraryScreen({
  L,
  title,
  posts,
  favs,
  error,
  empty,
  onReload,
  onOpen
}: {
  L: Dict
  title: string
  /** Null while loading. */
  posts: ViewPost[] | null
  favs: Set<string>
  error?: string
  /** What to show when there are no posts at all. */
  empty: { icon: string; text: string }
  onReload: () => void
  onOpen: (post: ViewPost) => void
}) {
  const [filter, setFilter] = useState<LibraryFilter>(ALL)
  const [shown, setShown] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)

  const visible = useMemo(() => (posts ? filterPosts(posts, filter) : []), [posts, filter])
  useEffect(() => setShown(PAGE), [filter])
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setShown((n) => n + PAGE)
    })
    io.observe(el)
    return () => io.disconnect()
  }, [visible])

  const services = posts ? servicesIn(posts) : []
  const creators = posts && filter.service !== 'all' ? creatorsIn(posts, filter.service) : []
  const totals = libraryTotals(visible)

  return (
    <Screen
      title={title}
      sub={posts ? `${totals.posts} ${L.postsUnit} · ${fmtSize(totals.sizeMB)}` : undefined}
      actions={
        <button aria-label={L.mRefresh} onClick={onReload} style={iconButton}>
          <Icon name="refresh" size={17} />
        </button>
      }
    >
      <div style={{ padding: '12px 14px 4px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '0 12px',
            borderRadius: 10,
            border: '1px solid var(--border)',
            background: 'var(--surface-2)',
            color: 'var(--text-3)'
          }}
        >
          <Icon name="search" size={16} />
          <input
            type="search"
            placeholder={L.mSearch}
            value={filter.query}
            onChange={(e) => setFilter({ ...filter, query: e.target.value })}
            style={{
              flex: 1,
              minWidth: 0,
              padding: '10px 0',
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: 'var(--text)',
              fontFamily: 'inherit',
              fontSize: 16
            }}
          />
        </label>
        <div style={chipRow}>
          <FilterChip
            active={filter.service === 'all'}
            onClick={() => setFilter({ ...filter, service: 'all', creator: 'all' })}
          >
            {L.allServices}
          </FilterChip>
          {services.map((s) => (
            <FilterChip
              key={s.id}
              active={filter.service === s.id}
              onClick={() => setFilter({ ...filter, service: s.id, creator: 'all' })}
            >
              <ServiceMark svc={FC.serviceById(s.id)} size={15} />
              {FC.serviceById(s.id).name}
              <span style={{ fontFamily: 'var(--mono)', opacity: 0.75 }}>{s.count}</span>
            </FilterChip>
          ))}
        </div>
        {creators.length > 1 && (
          <div style={chipRow}>
            <FilterChip
              active={filter.creator === 'all'}
              onClick={() => setFilter({ ...filter, creator: 'all' })}
            >
              {L.mAllCreators}
            </FilterChip>
            {creators.map((c) => (
              <FilterChip
                key={c.id}
                active={filter.creator === c.id}
                onClick={() => setFilter({ ...filter, creator: c.id })}
              >
                {c.name}
                <span style={{ fontFamily: 'var(--mono)', opacity: 0.75 }}>{c.count}</span>
              </FilterChip>
            ))}
          </div>
        )}
      </div>

      <div style={{ padding: '8px 14px 18px' }}>
        {error && <Message tone="error">{error}</Message>}
        {!error && !posts && <Message tone="info">{L.mLoading}</Message>}
        {!error && posts && posts.length === 0 && (
          <EmptyState icon={empty.icon}>{empty.text}</EmptyState>
        )}
        {posts && posts.length > 0 && visible.length === 0 && (
          <EmptyState icon="filter">{L.mNoMatch}</EmptyState>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 11 }}>
          {visible.slice(0, shown).map((p) => (
            <PostCard key={p.key} post={p} fav={favs.has(p.key)} L={L} onOpen={() => onOpen(p)} />
          ))}
        </div>
        {shown < visible.length && <div ref={sentinel} style={{ height: 1 }} />}
      </div>
    </Screen>
  )
}
