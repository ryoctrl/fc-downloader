/* Downloaded posts on the PC: filter by service / creator / text, newest first. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FC } from '@renderer/design/data'
import { Icon } from '@renderer/design/icons'
import type { ViewPost } from '@renderer/design/library'
import { Thumb } from '@renderer/design/primitives'
import type { Dict } from '@renderer/design/types'
import { errorText } from '../errors'
import {
  ALL,
  creatorsIn,
  filterPosts,
  servicesIn,
  toSortedViewPosts,
  withWidth,
  type LibraryFilter
} from '../library'
import type { RemoteClient } from '../remote'
import { inputStyle, Message, Screen } from '../ui'

/** Cards rendered per step of infinite scrolling (large libraries). */
const PAGE = 40

function Chip({
  active,
  onClick,
  children
}: {
  active: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      onClick={onClick}
      style={{
        flexShrink: 0,
        padding: '6px 12px',
        borderRadius: 999,
        fontSize: 13,
        fontWeight: 600,
        border: '1px solid ' + (active ? 'transparent' : 'var(--border)'),
        background: active ? 'var(--accent)' : 'var(--surface)',
        color: active ? 'white' : 'var(--text-2)'
      }}
    >
      {children}
    </button>
  )
}

export function LibraryScreen({
  L,
  client,
  onOpen
}: {
  L: Dict
  client: RemoteClient
  onOpen: (post: ViewPost) => void
}) {
  const [posts, setPosts] = useState<ViewPost[] | null>(null)
  const [error, setError] = useState<string>()
  const [filter, setFilter] = useState<LibraryFilter>(ALL)
  const [shown, setShown] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    setError(undefined)
    try {
      setPosts(toSortedViewPosts(await client.call('posts:list')))
    } catch (err) {
      setError(errorText(err, L))
    }
  }, [client, L])
  useEffect(() => {
    void load()
  }, [load])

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

  return (
    <Screen
      title={L.mTabLibrary}
      right={
        <button aria-label={L.mRefresh} onClick={() => void load()} style={iconButton}>
          <Icon name="refresh" size={19} />
        </button>
      }
    >
      <div style={{ padding: '12px 14px 4px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input
          type="search"
          placeholder={L.mSearch}
          value={filter.query}
          onChange={(e) => setFilter({ ...filter, query: e.target.value })}
          style={{ ...inputStyle, padding: '9px 12px' }}
        />
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
          <Chip
            active={filter.service === 'all'}
            onClick={() => setFilter({ ...filter, service: 'all', creator: 'all' })}
          >
            {L.mAll}
          </Chip>
          {services.map((s) => (
            <Chip
              key={s.id}
              active={filter.service === s.id}
              onClick={() => setFilter({ ...filter, service: s.id, creator: 'all' })}
            >
              {`${FC.serviceById(s.id).name} ${s.count}`}
            </Chip>
          ))}
        </div>
        {creators.length > 1 && (
          <select
            value={filter.creator}
            onChange={(e) => setFilter({ ...filter, creator: e.target.value })}
            style={{ ...inputStyle, padding: '9px 12px' }}
          >
            <option value="all">{L.mAllCreators}</option>
            {creators.map((c) => (
              <option key={c.id} value={c.id}>
                {`${c.name} (${c.count})`}
              </option>
            ))}
          </select>
        )}
      </div>

      <div style={{ padding: '6px 14px 16px' }}>
        {error && <Message tone="error">{error}</Message>}
        {!error && !posts && <Message tone="info">{L.mLoading}</Message>}
        {posts && posts.length === 0 && <Message tone="info">{L.mEmptyLibrary}</Message>}
        {posts && posts.length > 0 && visible.length === 0 && (
          <Message tone="info">{L.mNoMatch}</Message>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          {visible.slice(0, shown).map((p) => (
            <button
              key={p.key}
              onClick={() => onOpen(p)}
              style={{
                textAlign: 'left',
                padding: 0,
                border: '1px solid var(--border)',
                borderRadius: 12,
                overflow: 'hidden',
                background: 'var(--surface)',
                color: 'var(--text)'
              }}
            >
              {p.coverUrl ? (
                <img
                  src={withWidth(p.coverUrl, 360)}
                  alt=""
                  loading="lazy"
                  style={{
                    display: 'block',
                    width: '100%',
                    aspectRatio: '1 / 1',
                    objectFit: 'cover',
                    background: 'var(--surface-2)'
                  }}
                />
              ) : (
                <Thumb hue={p.hue} type={p.type} radius={0} ratio="1 / 1" />
              )}
              <div style={{ padding: '8px 9px 10px' }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    lineHeight: 1.35,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden'
                  }}
                >
                  {p.title}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: 'var(--text-3)',
                    marginTop: 4,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {p.creatorName} · {p.date}
                </div>
              </div>
            </button>
          ))}
        </div>
        {shown < visible.length && <div ref={sentinel} style={{ height: 1 }} />}
      </div>
    </Screen>
  )
}

export const iconButton = {
  width: 34,
  height: 34,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: 'none',
  borderRadius: 9,
  background: 'transparent',
  color: 'var(--text-2)'
} as const
