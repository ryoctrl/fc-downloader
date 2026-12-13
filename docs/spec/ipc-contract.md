# IPC 契約

main↔renderer の通信は `src/shared/ipc.ts` の型で一元管理する。型を契約とし、
ハンドラ・プリロードは型から導出する（`any` を手書きしない）。下の表は要約で、正は `ipc.ts`。

保存済みファイルを読み書きするチャネル（`posts:files` / `posts:deleteFile` / `psd:read` /
`psd:saveThumb` / `archive:extract`）は、main 側で**保存先ルート配下のパスだけ**を受け付ける。

## invoke/handle チャネル（`IpcApi`）

### サービス / クリエイター

| チャネル | 引数 | 戻り | 説明 |
| --- | --- | --- | --- |
| `services:list` | — | `ServiceDescriptor[]` | 登録サービス一覧 |
| `services:openLogin` | `serviceId` | `void` | ログイン意図の通知（実体は WebView） |
| `services:checkAuth` | `serviceId` | `boolean` | ログイン判定 |
| `services:clearSession` | `serviceId` | `void` | セッション破棄 |
| `services:importSessionCookie` | `serviceId, value` | `ImportSessionCookieResult` | 貼り付けた Cookie の値を保存し `checkAuth` で確認 |
| `creators:list` | `serviceId` | `Creator[]` | 支援中クリエイター |
| `creators:checkNew` | `serviceId` | `string[]` | 未取得の新着投稿があるクリエイター ID |
| `creators:add` | `serviceId, pageUrl` | `AddCreatorResult` | 表示中ページのクリエイターを一覧に追加 |
| `creators:remove` | `serviceId, creatorId` | `void` | `creators:add` で追加したものを外す |

### ダウンロード

| チャネル | 引数 | 戻り | 説明 |
| --- | --- | --- | --- |
| `download:start` | `serviceId, options` | `void` | ダウンロード開始（実行中ならキューに積む） |
| `download:cancel` | — | `void` | 実行中のキャンセル |
| `download:status` | — | `DownloadItem[]` | 直近の結果一覧 |

### ライブラリ / ファイル

| チャネル | 引数 | 戻り | 説明 |
| --- | --- | --- | --- |
| `posts:list` | — | `LibraryPost[]` | 台帳の投稿一覧 |
| `posts:files` | `dirPath` | `LibraryFile[]` | 投稿フォルダ内のファイル |
| `posts:deleteFile` | `dirPath, fileName` | `boolean` | 利用者が作ったファイル（PSD の書き出し等）の削除。ダウンロード済みファイルは拒否 |
| `library:backfillAvatars` | — | `number` | アイコンの無いクリエイターのアイコン取得 |
| `library:reconcile` | — | `{ removedPosts, updatedPosts, removedFiles }` | 台帳とディスクの照合 |
| `viewer:tree` | — | `ViewerNode[]` | ディスク走査のツリー |
| `favorites:list` | — | `string[]` | お気に入りの投稿キー（`serviceId/creatorId/postId`）。PC の `favorites.json` に保存し、スマホと共有 |
| `favorites:set` | `key, on` | `string[]` | お気に入りの追加（`on`）・解除。結果の一覧を返し、`favorites:changed` を出す |
| `favorites:import` | `keys` | `string[]` | まとめて追加（デスクトップが以前 localStorage に持っていたお気に入りの移行用。起動時に 1 回） |
| `downloadPrefs:get` | — | `DownloadPrefsState` | ダウンロード画面の選択（種類・取得済みを飛ばす・期間・サービスごとのチェックしたクリエイター）。PC の `download-prefs.json` に保存し、スマホと共有 |
| `downloadPrefs:set` | `patch` | `DownloadPrefsState` | 種類・取得済みを飛ばす・期間の一部を変える。結果を返し、`downloadPrefs:changed` を出す |
| `downloadPrefs:setCreators` | `serviceId, creatorIds` | `DownloadPrefsState` | そのサービスでチェックするクリエイターをこの一覧にする。結果を返し、`downloadPrefs:changed` を出す |
| `downloadPrefs:import` | `prefs, creatorSel` | `DownloadPrefsState` | デスクトップが以前 localStorage（`fc_dl_prefs` / `fc_creator_sel`）に持っていた選択の移行用。PC にまだ保存が無いときだけ取り込む（起動時に 1 回） |
| `viewer:openPath` | `path` | `void` | OS ファイラで開く |
| `archive:extract` | `dirPath, fileName, password?` | `ExtractResult` | zip を解凍 |
| `archive:hasZipPassword` | `dirPath` | `boolean` | 投稿のパスワードを記憶済みか |
| `archive:clearZipPassword` | `dirPath` | `void` | 記憶したパスワードを削除 |
| `psd:read` | `dirPath, fileName` | `Uint8Array \| null` | PSD の読み込み |
| `psd:exportImage` | `suggestedPath, data` | `string \| null` | 保存ダイアログで画像を書き出し |
| `psd:saveThumb` | `dirPath, psdFileName, data` | `string \| null` | PSD のサムネイルを保存 |

### 設定 / アプリ

| チャネル | 引数 | 戻り | 説明 |
| --- | --- | --- | --- |
| `settings:get` | — | `AppSettings` | 設定取得 |
| `settings:update` | `patch` | `AppSettings` | 設定更新 |
| `settings:pickDownloadRoot` | — | `string \| null` | 保存先選択ダイアログ |
| `app:checkUpdate` | — | `UpdateInfo \| null` | GitHub の最新リリースと比較 |
| `app:getStartupEnabled` | — | `boolean` | ログイン時の自動起動の状態 |
| `app:setStartupEnabled` | `enabled` | `boolean` | 自動起動の切り替え |
| `app:setTrayLabels` | `labels` | `void` | トレイのメニュー文言を現在の表示言語で渡す（受け取るまでトレイは作らない） |
| `app:copyText` | `text` | `void` | クリップボードへコピー（スマホに入力する URL、端末の合言葉） |
| `remote:status` | — | `RemoteStatus` | リモート API の状態（実行中の開始・停止が終わってから返す） |
| `remote:listDevices` | — | `RemoteDeviceInfo[]` | 登録した端末（合言葉は含まない） |
| `remote:createPairing` | `name` | `RemotePairing \| null` | スマホ登録用の一度きりのコード（5 分）と QR のリンクを発行（Tailscale 未接続ならリンクは null） |
| `remote:cancelPairing` | `code` | `void` | 使わなかった登録コードを取り消す |
| `remote:revokeDevice` | `id` | `boolean` | 端末の登録を解除 |
| `remote:tailscaleLogin` | — | `boolean` | Tailscale の承認ページをブラウザで開く（承認 URL が無ければ取り直して `false`） |
| `remote:tailscaleLogout` | — | `void` | アプリの Tailscale 端末をログアウト |

`remote:*` と `app:copyText` はアプリのウィンドウからだけ呼べる。リモート API から呼べるチャネルは
[remote-api.md](remote-api.md) の許可リストに限る。
| `shell:openExternal` | `url` | `void` | http(s) URL を既定のブラウザで開く |
| `window:pinBounds` | — | `void` | WebView 表示前のウィンドウ位置を記録（スナップ解除の復元用） |

## push イベント（`IpcEvents`、main → renderer）

| イベント | ペイロード | 説明 |
| --- | --- | --- |
| `download:progress` | `DownloadProgress` | 集計進捗 |
| `download:item` | `DownloadItem` | ファイル単位の結果 |
| `download:done` | `DownloadProgress` | 実行の終了（完了・失敗・キャンセル）で 1 回 |
| `download:queue` | `{ active, queued }` | 実行中と待機中のサービス |
| `services:authChanged` | `{ serviceId, loggedIn }` | 認証状態変化 |
| `creators:progress` | `{ serviceId, done, total }` | クリエイター一覧の取得進捗 |
| `favorites:changed` | `string[]` | お気に入りが変わった（スマホからの変更もウィンドウにすぐ反映する） |
| `downloadPrefs:changed` | `DownloadPrefsState` | ダウンロード画面の選択が変わった（スマホからの変更もウィンドウにすぐ反映する） |
| `remote:status` | `RemoteStatus` | リモート API と Tailscale 端末の状態が変わった（設定画面の表示更新） |

renderer では `window.api.on(event, listener)` で購読し、戻り値の関数で解除する。

## チャネル追加手順

1. `IpcApi`（または `IpcEvents`）に型を追加。
2. invoke チャネルなら `src/shared/ipc.ts` の `IPC_CHANNELS` にも名前を追加（漏れると型チェックが失敗する）。
   preload はこの配列をそのまま公開するので、preload 側の変更は不要。
3. `src/main/ipc/handlers.ts` の `createMainApi` に `handle('<channel>', …)` を追加
   （無いまま起動すると `registerIpcHandlers` が例外を出し、`handlers.test.ts` も失敗する）。

型が通れば renderer から `window.api['<channel>'](...)` で呼べる。

## main 側の構成

- `createMainApi` がチャネル名→処理の表（`MainApi`）を作り、`registerIpcHandlers` がそれを `ipcMain.handle` に登録する。
  同じ表を IPC 以外の呼び出し元（今後のリモート用 HTTP API）にも渡せるようにするため、処理は表に 1 つだけ置く。
  `window:pinBounds` だけはウィンドウの状態を扱うので `src/main/index.ts` が直接登録する。
- push イベントは処理からウィンドウへ直接送らず、`src/main/ipc/events.ts` の `emitMainEvent` で配信する。
  ウィンドウへの転送は `forwardEventsToWindow` が購読して行う。購読者は複数持てる。
