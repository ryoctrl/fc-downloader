import type { Dict } from '@renderer/design/types'
import { RemoteError } from './remote'

/** A user-facing message for a failed request. */
export function errorText(err: unknown, L: Dict): string {
  if (err instanceof RemoteError) {
    if (err.kind === 'unauthorized') return L.mErrUnauthorized
    if (err.kind === 'accountNotAllowed') return L.mErrAccount
    if (err.kind === 'badCode') return L.mErrCode
    if (err.kind === 'network') return L.mErrNetwork
  }
  return L.mErrServer
}
