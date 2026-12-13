# リモート API（スマホアプリ向け）

PC の fc-downloader を、スマホから Tailscale 経由で使うための HTTP API。方式の決定は
[ADR 0004](../adr/0004-remote-access.md)。実装は `src/main/remote/`。

## 公開のしかた

- 設定 `AppSettings.remoteAccess`（`{ enabled, port }`、既定はオフ、既定ポート 47823）が有効のときだけ、
  **127.0.0.1:<port>** で待ち受ける。
- 同時に、同梱の補助プログラム `fc-tsnet`（`sidecar/tsnet/`、Go、`tailscale.com/tsnet`）を起動する。
  補助プログラムは利用者の tailnet に端末「fc-downloader」として参加し、tailnet からの HTTPS（443）だけを
  受けて `127.0.0.1:<port>` へ中継する。PC に Tailscale を入れる必要はない。
  - 初回は承認が必要。補助プログラムが承認 URL（`https://login.tailscale.com/...`）を報告し、設定画面の
    「ブラウザで承認」で開く。端末の鍵は userData の `tailscale/` に保存され、次回からは承認なしで参加する。
  - tailnet で MagicDNS と HTTPS 証明書が有効でないと HTTPS を受けられない。その間は設定画面に案内を出す。
  - HTTPS 証明書は、補助プログラムが待ち受けを始めた直後に取得し、取れてから「接続中」（URL と登録の QR を表示できる状態）を
    報告する。tsnet は何もしないと最初の接続の途中で証明書を取りに行き、その間（数十秒かかることがある）に接続の期限
    （15 秒）が切れて、スマホの最初の登録が失敗していた。取得に失敗したときは 30 秒ごとに再試行する。
  - 中継時に、クライアントが送った `Tailscale-*` ヘッダーをすべて捨て、接続元を Tailscale に問い合わせた
    結果（WhoIs）のログイン名を `Tailscale-User-Login` に入れる。タグ付きの端末（人ではないサーバー）は 401。
  - スマホで使う URL は `https://<端末の MagicDNS 名>`（例: `https://fc-downloader.<tailnet 名>.ts.net`）。
    設定画面に表示する。
- 設定画面の上部に、準備の手順（リモート接続を有効にする → ブラウザで承認 → MagicDNS と HTTPS → スマホを登録）を
  並べ、済んだものと次にやるものを示す（`design/remoteSetup.ts`）。
- 補助プログラムと main の間は標準入出力の JSON 行でやり取りする（状態の報告、`login` / `logout` の指示）。
  main が終了して入力が閉じると、補助プログラムも終了する。
- `Host` ヘッダーは `127.0.0.1` / `localhost` / `*.ts.net` だけを受け付ける（それ以外は 421）。

## 認証

| 対象 | 条件 |
|---|---|
| `/api/v1/*` | `Authorization: Bearer <端末の合言葉>` と `Tailscale-User-Login` の両方。合言葉は登録済みで失効していないこと。利用者は端末の初回利用時の値に固定され、以後は一致が必要 |
| `/media/*` | URL に入った署名が正しく期限内であること（`<img>` / `<video>` は Authorization を付けられないため）。加えて `Tailscale-User-Login` があること |
| すべて（`/api/v1/pair` を含む） | `Tailscale-User-Login` が、アプリの Tailscale 端末を承認したアカウント（持ち主）と一致すること（大文字小文字は区別しない）。違えば 403 `{"error":"account not allowed"}`。補助プログラムも中継前に同じ判定をする。持ち主が分からないあいだ（端末が未接続で、要求はこの PC の中からしか来られない）は判定しない |

失敗時は 401（`/media` の署名不正・期限切れは 403）。合言葉は PC に SHA-256 のハッシュだけを保存する
（userData の `remote-devices.json`）。端末の登録と解除は PC の設定画面（「スマホから使う（Tailscale）」）
からだけ始められる。合言葉は利用者に見せない。

### 端末の登録（QR）

1. PC の設定画面で「端末を登録」→ main が一度きりの登録コード（16 文字、5 分有効、メモリにだけハッシュを保持）を作り、
   QR を表示する。QR の中身は `fcdl://pair?u=<PC の URL>&c=<登録コード>`（アプリ自身の Tailscale 端末が接続済みのときだけ
   URL が分かるので、未接続のあいだはコードだけを表示する）。
2. スマホのアプリ内のカメラ、または iPhone 標準のカメラ（アプリが `fcdl` を登録）で読み取る。読み取れないときは、
   アプリの「コードを入力」に PC の URL と登録コードを入れる。
3. スマホが `POST /api/v1/pair` に登録コードを送る。PC は端末を作り、そのリクエストの `Tailscale-User-Login` に固定した
   合言葉を返す。スマホはそれを保存し、以後のリクエストに使う。コードは一度使うと無効。

## パスと URL の扱い

- PC 上の絶対パスは外に出さない。結果の `dirPath` / `path` / `extractedDir` はダウンロード先フォルダからの
  相対パス（`/` 区切り）に変え、フォルダ外のものは項目ごと落とす。
- 引数のパスも相対パスで受け取り、`realpath` でリンクをたどった先がフォルダ内であることを確かめる
  （Windows では大文字小文字を区別しない）。`..`・絶対パス・ドライブ指定は 400。
- 結果の `fcfile://` URL は署名付きのメディア URL（`/media/...`、PC の URL からの相対）に置き換える。
  スマホ側は自分が接続している PC の URL を前に付けて使う。

## API Endpoint

### 端末の登録

- Method: `POST`
- Path: `/api/v1/pair`（合言葉は不要。`Tailscale-User-Login` は必要）

#### Request Parameters

| パラメータ名 | 型 | 必須 | 説明 |
|---|---|---|---|
| `code` | string | ○ | QR の登録コード（`-` や空白、大文字小文字の違いは無視） |

#### Response

- 200

```json
{ "token": "<この端末の合言葉>", "device": "iPhone" }
```

- 403（コードが違う・使用済み・期限切れ）/ 429（失敗が 1 分に 20 回を超えた）/ 401（`Tailscale-User-Login` が無い）

```json
{ "error": "invalid or expired code" }
```

### 接続確認

- Method: `GET`
- Path: `/api/v1/ping`

#### Response

- 200

```json
{ "app": "fc-downloader", "version": "1.0.63", "device": "iPhone", "features": ["downloadPrefs", "videoThumbnails"] }
```

`features` はこの PC が持つ追加の機能。スマホは、ここにある機能だけを使う（無い、または `features` 自体が無い古い PC では今までどおりに動く）。

| 値 | 意味 |
|---|---|
| `downloadPrefs` | ダウンロードの選択（`downloadPrefs:*`）をデスクトップと共有できる |
| `videoThumbnails` | 動画のメディア URL に `?w=` を付けると静止画（JPEG）を返す。Windows と macOS の PC だけ（OS のサムネイル機能を使うため） |

- 401

```json
{ "error": "unauthorized" }
```

### ダウンロード状況

- Method: `GET`
- Path: `/api/v1/download/snapshot`

スマホは進捗画面を開いている間（2 秒ごと）と、アプリが前面にある間（完了の通知のため 5 秒ごと）にこれを取りに行く（常時接続はしない）。

#### Response

- 200

```json
{
  "queue": { "active": "fanbox", "queued": ["fantia"] },
  "progress": { "total": 120, "completed": 30, "skipped": 10, "failed": 0, "inFlight": 2, "postsCompleted": 5, "postsTotal": 40, "bytesDownloaded": 1048576, "bytesTotal": 0 },
  "done": null,
  "doneService": null,
  "doneCount": 0,
  "updatedAt": "2026-11-30T12:00:00.000Z"
}
```

`progress` / `done` は `DownloadProgress`（`src/shared/types.ts`）。まだ何も無いときは `null`。利用者が止めた実行の `done` には
`"canceled": true` が付く。`doneService` は最後に終わった実行のサービス、`doneCount` は PC のアプリの起動後に終わった実行の数
（スマホはこれが増えたら完了を知らせる）。

### 処理の呼び出し

- Method: `POST`
- Path: `/api/v1/call/<channel>`
- Content-Type: `application/json`（本文は最大 256 KiB）

#### Request Parameters

| パラメータ名 | 型 | 必須 | 説明 |
|---|---|---|---|
| `args` | array | ○ | `<channel>` の引数（[ipc-contract.md](ipc-contract.md) と同じ並び）。下表の変換・検証を受ける |

呼べるチャネル（これ以外は 403、存在しない名前は 404）:

| チャネル | 引数 | 備考 |
|---|---|---|
| `services:list` | なし | |
| `services:checkAuth` | `serviceId` | |
| `creators:list` | `serviceId` | |
| `creators:checkNew` | `serviceId` | |
| `posts:list` | なし | `dirPath` は相対パス、`coverUrl` / `creatorIconUrl` / `videoCoverUrl` はメディア URL。`videoCoverUrl` は画像の無い投稿の最初の動画で、`?w=` を付けて静止画として読む（`videoThumbnails` のある PC だけ。付けずに読むと動画そのものになる） |
| `posts:files` | `dirPath`（相対） | `url` / `thumbUrl` はメディア URL |
| `viewer:tree` | なし | `path` は相対パス |
| `favorites:list` | なし | お気に入りの投稿キー（`serviceId/creatorId/postId`）の一覧。デスクトップと共有 |
| `favorites:set` | `key`, `on` | `key` は 3 つ以上の空でない部分を `/` でつないだ 512 文字以内の文字列（制御文字なし）、`on` は真偽値。結果の一覧を返す |
| `downloadPrefs:get` | なし | ダウンロードの選択 `{ prefs, creatorSel }`（下記）。デスクトップのダウンロード画面と共有し、毎日の自動ダウンロードもこれを使う |
| `downloadPrefs:set` | `patch` | `prefs` の一部（`image` / `video` / `file` / `skipDup` は真偽値、`period` は下記の形）。知らない項目や型の違いは 400。結果を返す |
| `downloadPrefs:setCreators` | `serviceId`, `creatorIds` | そのサービスでチェックするクリエイターを、この一覧ちょうどにする（安全な ID のみ、5000 件まで、重複は除く）。結果を返す |
| `download:start` | `serviceId`, `options` | `options` は既知の項目だけを検証して作り直す（`creatorIds` は安全な ID のみ、`concurrency` は 1〜8 の整数、`includeKinds` は既知の種類のみ、`period` は日時文字列） |
| `download:cancel` | なし | |
| `download:status` | なし | |

外に出さないもの: お気に入りとダウンロードの選択の取り込み（`favorites:import` / `downloadPrefs:import`。デスクトップの旧データの移行専用）、削除（`posts:deleteFile`）、展開（`archive:*`）、設定（`settings:*`。`settings:get` は
zip のパスワードを含む）、クリエイターの追加と削除、ログイン情報の操作、OS のダイアログやシェルを開くもの、
`psd:read`（大きなバイナリ。スマホはメディア URL から読む）。

ダウンロードの選択（`downloadPrefs:*` の結果。`src/shared/downloadPrefs.ts`）:

```json
{
  "prefs": {
    "image": true, "video": true, "file": false, "skipDup": true,
    "period": { "mode": "recent", "days": 30, "from": "", "to": "" }
  },
  "creatorSel": { "fanbox": ["creator-1", "creator-2"] }
}
```

- `file` は「その他のファイルと音声」。`period` が無いときは「すべて」。
- `period.mode` は `all`（すべて）/ `recent`（直近 `days` 日、1〜3650）/ `range`（`from`〜`to`。`YYYY-MM-DD` か空。両方空では始めない）/ `sinceSync`（クリエイターごとに前回の完了以降）。`days` / `from` / `to` は使わないモードでも保持する。
- `creatorSel` にサービスが無いときは全員（新しいクリエイターも含む）。あるときはその一覧ちょうど（一覧に無くなった ID は無視し、新しいクリエイターはチェックしない）。デスクトップは、一度でもチェックを変えたサービスは一覧として保存する。
- 実行の `options` は、これから作る（`period` は `range` / `recent` を開始時刻で日時に直したもの、`sinceSync` は `sinceLastSync: true`）。

#### Response

- 200

```json
{ "result": [ { "postId": "post-1", "dirPath": "fanbox/creator-1/2026/01/post-1", "coverUrl": "/media/1764500000000/<署名>/fanbox/creator-1/2026/01/post-1/1.jpg" } ] }
```

- 400（引数・パス・JSON の不正）

```json
{ "error": "invalid path" }
```

- 403 / 404 / 405 / 413 / 415 / 500（500 は内部の詳細を返さない）

```json
{ "error": "not allowed remotely" }
```

### メディア

- Method: `GET`（`HEAD` も可）
- Path: `/media/<期限 ms>/<署名>/<相対パス>`

署名は `HMAC-SHA256(期限 + "\n" + 相対パス)`（base64url）。鍵はアプリの起動ごとに作り直すので、
有効期限（10 分）か PC アプリの再起動のどちらか早い方で無効になる。署名を URL のパスに入れているのは、
画面が `?w=<幅>` を付けてサムネイルを取るため。

#### Request Parameters

| パラメータ名 | 型 | 必須 | 説明 |
|---|---|---|---|
| `w` | number | - | 画像の縮小版の幅（最大 4096）。動画は、`videoThumbnails` のある PC では静止画（JPEG）を返し、作れないときは 404（動画そのものは返さない）。それ以外は無視 |
| `Range` ヘッダー | string | - | `bytes=<開始>-<終了>`。動画の途中再生用 |

#### Response

- 200 / 206（Range 指定時）: ファイル本体。`Cache-Control: private, max-age=86400, immutable`
- 401（利用者ヘッダーなし）/ 403（署名不正・期限切れ）/ 404（無い、またはフォルダ外）
