/* The connected app: bottom tabs (library, favorites, downloads, connection)
 * and the post screen. */
import { useMemo, useState } from 'react'
import { Icon } from '@renderer/design/icons'
import type { ViewPost } from '@renderer/design/library'
import type { Dict } from '@renderer/design/types'
import type { RemotePing } from '@shared/remote'
import type { RemoteClient } from './remote'
import { ConnectionScreen } from './screens/ConnectionScreen'
import { DownloadsScreen } from './screens/DownloadsScreen'
import { LibraryScreen } from './screens/LibraryScreen'
import { PostScreen } from './screens/PostScreen'
import { loadNotifyPref, requestNotifyPermission, saveNotifyPref } from './notify'
import { DoneBanner, useDoneWatch } from './useDoneWatch'
import { useLibrary } from './useLibrary'

export type Tab = 'library' | 'favorites' | 'downloads' | 'connection'

function TabBar({ L, tab, onChange }: { L: Dict; tab: Tab; onChange: (t: Tab) => void }) {
  const items: [Tab, string, string][] = [
    ['library', 'library', L.mTabLibrary],
    ['favorites', 'heart', L.favorites],
    ['downloads', 'download', L.mTabDownloads],
    ['connection', 'link', L.mTabConnection]
  ]
  // The desktop rail's items (icon in a tinted square, small label, an accent
  // bar marking the active one), laid out along the bottom edge.
  return (
    <nav
      style={{
        display: 'flex',
        padding: '6px 10px calc(env(safe-area-inset-bottom) + 4px)',
        borderTop: '1px solid var(--border)',
        background: 'var(--surface)'
      }}
    >
      {items.map(([id, icon, label]) => {
        const active = tab === id
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            style={{
              position: 'relative',
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 3,
              padding: '4px 0',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              color: active ? 'var(--text)' : 'var(--text-3)'
            }}
          >
            {active && (
              <span
                style={{
                  position: 'absolute',
                  top: -6,
                  width: 22,
                  height: 3.5,
                  borderRadius: 99,
                  background: 'var(--accent)'
                }}
              />
            )}
            <span
              style={{
                display: 'grid',
                placeItems: 'center',
                width: 38,
                height: 32,
                borderRadius: 11,
                background: active ? 'var(--accent-tint)' : 'transparent',
                color: active ? 'var(--accent)' : 'inherit',
                transition: 'background .15s'
              }}
            >
              <Icon name={icon} size={20} />
            </span>
            <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: '.01em' }}>{label}</span>
          </button>
        )
      })}
    </nav>
  )
}

export function Home({
  L,
  client,
  ping,
  onDisconnect
}: {
  L: Dict
  client: RemoteClient
  ping: RemotePing
  onDisconnect: () => void
}) {
  const [tab, setTab] = useState<Tab>('library')
  const [post, setPost] = useState<ViewPost | null>(null)
  const lib = useLibrary(client, L)
  const [notify, setNotify] = useState(loadNotifyPref)
  const done = useDoneWatch(client, L, notify)
  const favPosts = useMemo(
    () => (lib.posts ? lib.posts.filter((p) => lib.favs.has(p.key)) : null),
    [lib.posts, lib.favs]
  )
  const listTab = tab === 'library' || tab === 'favorites'

  const changeTab = (t: Tab): void => {
    // Pick up favorites changed on the PC since the list was loaded.
    if (t === 'favorites') void lib.reloadFavs()
    setTab(t)
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {/* Kept mounted so each list keeps its filter and scroll position. */}
        <div style={{ height: '100%', display: tab === 'library' && !post ? 'block' : 'none' }}>
          <LibraryScreen
            L={L}
            title={L.mTabLibrary}
            posts={lib.posts}
            favs={lib.favs}
            error={lib.error}
            empty={{ icon: 'library', text: L.mEmptyLibrary }}
            onReload={() => void lib.reload()}
            onOpen={setPost}
          />
        </div>
        <div style={{ height: '100%', display: tab === 'favorites' && !post ? 'block' : 'none' }}>
          <LibraryScreen
            L={L}
            title={L.favorites}
            posts={favPosts}
            favs={lib.favs}
            error={lib.error}
            empty={{ icon: 'heart', text: L.mEmptyFavorites }}
            onReload={() => void lib.reload()}
            onOpen={setPost}
          />
        </div>
        {listTab && post && (
          <PostScreen
            L={L}
            client={client}
            post={post}
            fav={lib.favs.has(post.key)}
            onToggleFav={() => lib.toggleFav(post.key)}
            onBack={() => setPost(null)}
          />
        )}
        {/* Mounted while connected; it polls the PC only while visible. */}
        <div style={{ height: '100%', display: tab === 'downloads' ? 'block' : 'none' }}>
          <DownloadsScreen
            L={L}
            client={client}
            visible={tab === 'downloads'}
            onStarted={() => {
              // Ask for notification permission where it makes sense: right
              // after starting a run the user may want to hear about.
              if (notify) void requestNotifyPermission()
            }}
          />
        </div>
        {tab === 'connection' && (
          <ConnectionScreen
            L={L}
            baseUrl={client.connection.baseUrl}
            ping={ping}
            notify={notify}
            onNotifyChange={(on) => {
              saveNotifyPref(on)
              setNotify(on)
            }}
            onDisconnect={onDisconnect}
          />
        )}
        {done.notice && (
          <DoneBanner
            L={L}
            notice={done.notice}
            onOpen={() => {
              done.dismiss()
              setPost(null)
              setTab('downloads')
            }}
            onClose={done.dismiss}
          />
        )}
      </div>
      {!post && <TabBar L={L} tab={tab} onChange={changeTab} />}
    </div>
  )
}
