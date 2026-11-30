# スマホアプリ（iOS）

PC の fc-downloader に Tailscale 経由でつなぎ、ライブラリの閲覧とダウンロードの開始・停止を行う iPhone アプリ。
方式の決定は [ADR 0004](../adr/0004-remote-access.md)、PC 側の API は [remote-api.md](remote-api.md)。

## 構成

- `mobile/`: スマホ用の画面（Vite + React + TypeScript）。ルートの依存パッケージ（React など）をそのまま使う。
  - デスクトップの部品を流用する: `src/renderer/src/design/`（アイコン・ボタン・サービスのロゴ・文言・投稿データの変換）、
    `src/renderer/src/theme.css`（色や余白の定義）、`src/shared/`（型と API の約束事）。
    画面そのものはスマホの幅と指での操作に合わせて `mobile/src/screens/` に作る。
  - 文言はデスクトップと同じ表（`design/i18n.ts`・`design/locales/zh-CN.ts`）に `m` で始まるキーで入れる。
- `mobile/src-tauri/`: iOS アプリの殻（Tauri 2）。画面は `mobile/dist`（開発中は `npm run mobile:dev`）を読む。
  - プラグイン: HTTP（送信先は `https://*.ts.net` だけ。`capabilities/default.json`）、独自 URL `fcdl://`（deep-link）、
    通知、QR の読み取り（barcode-scanner。iOS / Android だけ。`capabilities/mobile.json`）。
  - PC の URL と端末の合言葉は iOS のキーチェーンに保存する（`src/connection.rs`、`keyring` クレート）。
    画面側は起動時に読み込み（`platform.ts` の `initConnectionStore`）、以前の版が WebView に保存したものはキーチェーンへ移す。
  - カメラの利用目的は `Info.ios.plist`、アプリのアイコンは `icons/`（`build/icon.png` から `tauri icon` で作成）。
  - Xcode のプロジェクト（`gen/apple`）とビルドは Mac で行う（下の「Mac で行うこと」）。Windows では
    `cargo check`（`mobile/src-tauri` で）と、デスクトップ向けの試しのビルド（`npm run tauri -- build --debug --no-bundle`）まではできる。

## 画面

- 接続（`ConnectScreen` / `ConnectionScreen`）: 「QR を読み取る」で PC の設定画面の QR を読み、登録コードを PC で
  合言葉と交換して保存する（`fcdl://pair?…` のリンクでアプリが開いたときも同じ処理を自動で行う）。読み取れないときは
  PC の URL と登録コードを手入力する。接続中の PC と登録名を表示し、解除できる。
  ブラウザでの開発中はカメラが無いので、`http://localhost:5174/?pair=<fcdl のリンクを URL エンコードしたもの>` で
  リンクからの起動を試せる。
- PC に届かないとき（起動時の確認で通信できない）: スマホの Tailscale、PC の電源とスリープ、PC のアプリの起動
  （「閉じてもトレイに常駐」の案内つき）、PC のリモート接続の設定を、確かめることとして並べる。アプリが前面に戻ったら自動で確かめ直す。
- ライブラリ（`LibraryScreen`）: `posts:list` を新しい順に 2 列で並べる。タイトル・クリエイター名で検索し、サービスとクリエイターで絞り込む。
  表紙は PC の縮小版（`?w=360`）を読む。件数が多いときはスクロールに合わせて 40 件ずつ描く。お気に入りの投稿にはハートの印を付ける。
- お気に入り: ライブラリと同じ画面で、お気に入りの投稿だけを出す。お気に入りは PC に保存され（`favorites:list` /
  `favorites:set`）、デスクトップと共有する。タブを開いたときと、アプリが前面に戻ったときに読み直す。
- 投稿（`PostScreen`）: `posts:files` を種類で分け、画像は縮小版の一覧からタップで全画面（デスクトップと同じ `ImageLightbox`）、
  動画と音声はその場で再生する（PC が Range 要求に応じるので途中から再生できる）。その他のファイルは名前と大きさだけ出す。
  右上のハートでお気に入りに追加・解除する。
- ダウンロード（`DownloadsScreen`）: 表示中だけ 2 秒ごとに `GET /api/v1/download/snapshot` を取り、PC で実行中のサービス・
  投稿とファイルの進み具合・いまの作業・待機中のサービスを出す。停止（`download:cancel`）できる。止まっているときは前回の結果。
  サービスごとに PC でのログイン状態（`services:checkAuth`）を出し、ログイン済みのサービスはクリエイター・ファイルの種類・
  取得済みのスキップ・「前回以降」を選んで `download:start` する（既定はデスクトップと同じ）。
- 下のタブ: ライブラリ / お気に入り / ダウンロード / 接続。
- 完了の通知（2026-11-30 の依頼者の判断: アプリを開いている間だけ）: アプリが前面にある間、5 秒ごとに
  `GET /api/v1/download/snapshot` を取り、`doneCount` が増えたら、アプリ内の表示（タップでダウンロードのタブ）と
  スマホの通知（`@tauri-apps/plugin-notification`）で知らせる。開いた時点で終わっていた実行と、利用者が止めた実行は知らせない。
  通知の許可は、スマホからダウンロードを始めたときか、接続のタブで「ダウンロードが終わったら知らせる」をオンにしたときに求める。
  アプリが裏にある間は iPhone が処理を止めるので知らせない（外部の通知サーバーは使わない）。
- 見た目はデスクトップ版に合わせる（2026-11-30 の依頼者の判断）。デスクトップ版の部品（`design/primitives.tsx` の
  `Btn`・`Toggle`・`Seg`・`FilterChip`・`SectionLabel`・`CheckBox`・`ServiceMark`・`StatusBadge`・`Thumb`）と、設定カード・
  ダウンロード設定パネル・ライブラリのカード・左ナビの見た目を、スマホの幅に合わせて使う。OS の確認ダイアログは使わず、
  アプリ内の確認（下から出る画面）にする。動画の再生部品だけは OS 標準のまま。

## 通信

- `mobile/src/remote.ts` の `RemoteClient` が PC の API を呼ぶ。毎回、端末の合言葉を `Authorization` に付ける。
  結果の中の `/media/...` は、PC の URL を前に付けた絶対 URL に直す（`<img>` / `<video>` がそのまま読める）。
- アプリの中では Tauri の HTTP プラグイン（`@tauri-apps/plugin-http`）で送る。通信がアプリ本体側から出るので、
  WebView の別オリジン制限（CORS）を受けない。画像と動画は WebView が PC から直接読む。
- 接続情報（PC の URL と合言葉）は、アプリでは iOS のキーチェーンに保存する（`mobile/src/platform.ts` の
  `initConnectionStore`、`mobile/src-tauri/src/connection.rs`）。ブラウザでの開発中は `localStorage` に保存する。
  VERIFY: 実機でのキーチェーンの読み書き（Windows の試しのビルドでは Windows の資格情報マネージャーで確かめた）。

## 開発（ブラウザで確かめる）

1. PC 側の開発版を起動し、設定の「スマホから使う（Tailscale）」でリモート接続をオンにして、「端末を登録」で登録コードを出す。
2. リポジトリ直下に `.env.local`（git の管理対象外）を置く。

   ```
   FC_REMOTE_TARGET=http://127.0.0.1:47823   # PC 側の API（設定のポート）
   FC_DEV_LOGIN=dev@example.invalid          # 補助プログラムが付けるはずの Tailscale のログイン名
   ```

3. `npm run mobile:dev` で `http://localhost:5174` を開く。開発サーバーが `/api` と `/media` を PC 側へ中継し、
   そのとき `Tailscale-User-Login` に `FC_DEV_LOGIN` を付ける。ブラウザの開発者ツールでスマホの幅にして確かめる。
4. 接続画面の「コードを入力」で、PC の URL は開発サーバー自身（`http://localhost:5174`）のまま、登録コードは手順 1 で
   PC の設定画面に出たものを入れる。

`npm run mobile:build` で `mobile/dist/` に画面一式を作る（CI でも実行する）。`npm run typecheck` は `mobile/` も含む。

## Mac で行うこと

殻のファイル（`mobile/src-tauri/`）はそろっている。Mac では Xcode のプロジェクトを作って実機で確かめる。
入れるものは [Tauri の前提条件](https://v2.tauri.app/start/prerequisites/)（iOS の項）に合わせている。

1. 次を入れる。
   - Xcode（App Store の本体。Command Line Tools だけでは足りない）。入れたら一度起動して初期設定を済ませる。
   - Rust と iOS 向けのターゲット: `rustup target add aarch64-apple-ios x86_64-apple-ios aarch64-apple-ios-sim`
   - CocoaPods: `brew install cocoapods`（Homebrew が要る）
   - Node.js（CI と同じ 24）。リポジトリで `npm install`
2. `npm run tauri -- ios init` で `mobile/src-tauri/gen/apple`（Xcode のプロジェクト）を作り、コミットする。
3. 署名に使う Apple ID のチームを `tauri.conf.json` の `bundle.iOS.developmentTeam`（または環境変数
   `APPLE_DEVELOPMENT_TEAM`）に設定する（無料の Apple ID では 7 日ごとに入れ直し）。
4. iPhone を USB で Mac につなぎ、「このコンピュータを信頼」する。iPhone の「設定 → プライバシーとセキュリティ →
   デベロッパモード」をオンにする（iOS 16 以降で開発版を動かすのに要る。オンにすると再起動する。項目が無いときは、
   Mac につないだ状態で Xcode を開くと出る）。
5. 試す前に、PC 側でリモート接続を「接続中」にし（設定の「準備の手順」）、iPhone に Tailscale アプリを入れて
   PC と同じ Tailscale アカウントでログインしておく。
6. `npm run tauri -- ios dev`（実機）で起動して確かめる。開発サーバーは `TAURI_DEV_HOST`（Mac のアドレス）で待ち受ける。
   - QR の読み取り（初回にカメラの許可を求め、`Info.ios.plist` の文言が出る）と、iPhone 標準のカメラからの `fcdl://` リンク
   - PC（`https://<端末名>.<tailnet>.ts.net`）への接続、画像・動画の表示
   - キーチェーンへの保存（アプリを入れ直さずに再起動しても接続が残る、「接続を解除」で消える）
   - 完了の通知（アプリが前面にあるときに iOS がバナーを出すか。出なくてもアプリ内の表示は出る）
7. `npm run tauri -- ios build` で配布用のビルドを作る。
