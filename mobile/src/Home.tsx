/* The connected app: bottom tabs (library, downloads, connection) and the post screen. */
import { useState } from 'react'
import { Icon } from '@renderer/design/icons'
import type { ViewPost } from '@renderer/design/library'
import type { Dict } from '@renderer/design/types'
import type { RemotePing } from '@shared/remote'
import type { RemoteClient } from './remote'
import { ConnectionScreen } from './screens/ConnectionScreen'
import { DownloadsScreen } from './screens/DownloadsScreen'
import { LibraryScreen } from './screens/LibraryScreen'
import { PostScreen } from './screens/PostScreen'

export type Tab = 'library' | 'downloads' | 'connection'

function TabBar({ L, tab, onChange }: { L: Dict; tab: Tab; onChange: (t: Tab) => void }) {
  const items: [Tab, string, string][] = [
    ['library', 'library', L.mTabLibrary],
    ['downloads', 'download', L.mTabDownloads],
    ['connection', 'link', L.mTabConnection]
  ]
  return (
    <nav
      style={{
        display: 'flex',
        borderTop: '1px solid var(--border)',
        background: 'var(--surface)',
        paddingBottom: 'env(safe-area-inset-bottom)'
      }}
    >
      {items.map(([id, icon, label]) => (
        <button
          key={id}
          onClick={() => onChange(id)}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 3,
            padding: '8px 0 7px',
            border: 'none',
            background: 'transparent',
            color: tab === id ? 'var(--accent)' : 'var(--text-3)',
            fontSize: 11,
            fontWeight: 600
          }}
        >
          <Icon name={icon} size={21} />
          {label}
        </button>
      ))}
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

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        {/* Kept mounted so the list keeps its filter and scroll position. */}
        <div style={{ height: '100%', display: tab === 'library' && !post ? 'block' : 'none' }}>
          <LibraryScreen L={L} client={client} onOpen={setPost} />
        </div>
        {tab === 'library' && post && (
          <PostScreen L={L} client={client} post={post} onBack={() => setPost(null)} />
        )}
        {/* Mounted while connected; it polls the PC only while visible. */}
        <div style={{ height: '100%', display: tab === 'downloads' ? 'block' : 'none' }}>
          <DownloadsScreen L={L} client={client} visible={tab === 'downloads'} />
        </div>
        {tab === 'connection' && (
          <ConnectionScreen
            L={L}
            baseUrl={client.connection.baseUrl}
            ping={ping}
            onDisconnect={onDisconnect}
          />
        )}
      </div>
      {!post && <TabBar L={L} tab={tab} onChange={setTab} />}
    </div>
  )
}
