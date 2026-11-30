/*
 * The PC's library and favorites, loaded once for every tab (the library and
 * favorites tabs show the same posts). Favorites are kept on the PC, so a
 * change here shows up on the desktop and the other way round (re-read when
 * the app comes back to the front).
 */
import { useCallback, useEffect, useState } from 'react'
import type { ViewPost } from '@renderer/design/library'
import type { Dict } from '@renderer/design/types'
import { errorText } from './errors'
import { toSortedViewPosts } from './library'
import type { RemoteClient } from './remote'

export interface LibraryData {
  posts: ViewPost[] | null
  favs: Set<string>
  error?: string
  /** Re-read posts and favorites. */
  reload: () => Promise<void>
  /** Re-read favorites only (cheap). */
  reloadFavs: () => Promise<void>
  /** Add or remove a favorite; resolves to an error message when the PC refused. */
  toggleFav: (key: string) => Promise<string | undefined>
}

export function useLibrary(client: RemoteClient, L: Dict): LibraryData {
  const [posts, setPosts] = useState<ViewPost[] | null>(null)
  const [favs, setFavs] = useState<Set<string>>(() => new Set())
  const [error, setError] = useState<string>()

  const reload = useCallback(async () => {
    setError(undefined)
    try {
      const [list, keys] = await Promise.all([
        client.call('posts:list'),
        client.call('favorites:list')
      ])
      setPosts(toSortedViewPosts(list))
      setFavs(new Set(keys))
    } catch (err) {
      setError(errorText(err, L))
    }
  }, [client, L])

  const reloadFavs = useCallback(async () => {
    try {
      setFavs(new Set(await client.call('favorites:list')))
    } catch {
      /* keep what we have; the next full reload reports errors */
    }
  }, [client])

  useEffect(() => {
    void reload()
  }, [reload])

  // Favorites changed on the PC while this app was in the background.
  useEffect(() => {
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') void reloadFavs()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [reloadFavs])

  const toggleFav = useCallback(
    async (key: string): Promise<string | undefined> => {
      const on = !favs.has(key)
      setFavs((s) => {
        const n = new Set(s)
        if (on) n.add(key)
        else n.delete(key)
        return n
      })
      try {
        setFavs(new Set(await client.call('favorites:set', key, on)))
        return undefined
      } catch (err) {
        void reloadFavs()
        return errorText(err, L)
      }
    },
    [client, favs, L, reloadFavs]
  )

  return { posts, favs, error, reload, reloadFavs, toggleFav }
}
