<p align="center">
  <img src="build/icon.png" alt="" width="112">
</p>

<h1 align="center">fc-downloader</h1>

<p align="center">
  Fantia・pixiv FANBOX・Patreon・ci-en で支援しているクリエイターの投稿を、<br>
  まとめて自分の PC に保存して見るためのアプリです。
</p>

<p align="center">
  日本語 | <a href="README.en.md">English</a> | <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/ryoctrl/fc-downloader/releases/latest"><img src="docs/images/download-desktop-ja.svg" alt="Windows / macOS 版をダウンロード" height="48"></a>
</p>

<p align="center">
  <a href="https://apps.apple.com/app/fc-downloader/id6841430901"><img src="site/app-store/badge-ja.svg" alt="App Store からダウンロード" width="131"></a>
</p>

<p align="center">
  <img src="docs/images/library.png" alt="ライブラリ画面" width="860"><br>
  <sub>画面はサンプル（モック）データです。</sub>
</p>

## しくみ

各サイトには、アプリの中のブラウザでいつもどおりログインします。fc-downloader はそのログイン状態を使って支援中のクリエイターの投稿を読み込み、画像・動画・音声・添付ファイルを PC に保存します。保存したファイルを外部のサーバーへ送ることはありません。

保存済みの投稿は、次のダウンロードでは取得し直しません。途中で失敗したファイルは、自動でやり直します。

PC 版は Windows と macOS で動き、無料で使えます。iPhone 版を入れると、PC に保存したライブラリを iPhone から見られます。

## 対応サイト

| サイト | 保存できるもの |
| --- | --- |
| pixiv FANBOX | 支援中の投稿 |
| Fantia | 支援中の投稿と、ショップで購入した商品のファイル |
| ci-en | 支援中の投稿 |
| Patreon | ログインと支援先の一覧（有料・無料メンバーシップ）までは動作を確認済みです。投稿の保存は、有料で支援中のアカウントではまだ確かめていません |

## インストール

PC 版は[リリースページ](https://github.com/ryoctrl/fc-downloader/releases/latest)から、お使いの OS に合うファイルをダウンロードします。

### Windows

通常はインストーラ版（`fc-downloader-x.x.x-x64.exe`）を使います。

1. ダウンロードした `.exe` を実行します。
2. 「Windows によって PC が保護されました」と表示されたら、「詳細情報」を押してから「実行」を押します。
3. インストールが終わると、以後は警告なしで起動します。

インストールせずに使うときは、ポータブル版（`fc-downloader-x.x.x-portable.zip`）を使います。

1. zip を右クリックして「プロパティ」を開き、「許可する」にチェックを入れて OK を押します。
2. zip を展開し、中の `.exe` を実行します。

この警告は、ウイルスが見つかったという意味ではありません。配布しているファイルにコード署名をしていないために表示されます。ファイルは、このリポジトリのリリースページからダウンロードしたものを使ってください。

### macOS

1. `fc-downloader-x.x.x-universal.dmg` を開き、`fc-downloader` を「アプリケーション」フォルダへドラッグします。
2. 「開けません」と表示されたら、`fc-downloader` を右クリックして「開く」を選びます。

新しいバージョンが出ると、起動時に画面の上部でお知らせします。新しいファイルは、リリースページから手動でダウンロードしてください。

### iPhone

iPhone 版は App Store で入手可能です（無料、iOS 18 以降）。PC でこのページを見ているときは、この QR コードを iPhone のカメラで読み取ると App Store のページが開きます。

<p><img src="site/app-store/qr.svg" alt="App Store の fc-downloader のページを開く QR コード" width="128"></p>

iPhone 版は、PC で動いている fc-downloader に Tailscale でつないで使うアプリで、iPhone 版だけでは使えません。先に PC 版を入れてから、「[iPhone から使う](#iphone-から使う)」の手順で iPhone を登録してください。

## 使い方

### 投稿を保存する

左の一覧からサイトを選び、アプリの中のブラウザでログインします。続いて、保存したいクリエイターとファイルの種類を選んで「一斉ダウンロード開始」を押します。ダウンロード中は、進み具合・速度・残り時間と、いま処理している内容が表示されます。

<p align="center">
  <img src="docs/images/progress.png" alt="ダウンロード画面" width="820">
</p>

期間は「すべて」「直近 N 日」「期間指定」「前回以降」から選べます。「前回以降」を選ぶと、クリエイターごとに、最後まで完了した前回のダウンロードより後の投稿だけを保存します。

pixiv FANBOX と ci-en では、まだ保存していない新しい投稿があるクリエイターに「New」が付きます。Patreon の一覧に出てこないクリエイターは、そのクリエイターのページを開いて「表示中のクリエイターを追加」を押すと一覧に加わります。

保存先は、最初は「ドキュメント / fc-downloader」です。保存先と、保存するフォルダの名前のパターン（クリエイター名や投稿タイトルの組み合わせ）は、設定で変えられます。

### 保存した投稿を見る

保存した投稿は「ライブラリ」に並びます。サムネイルから投稿を開くと、画像・動画・音声をアプリの中で表示・再生できます。気に入った投稿はお気に入りに登録できます。

zip は「解凍」で展開できます。パスワード付きの zip も展開でき、入力したパスワードは投稿ごとに記憶されます。PSD は「PSDを開く」で、レイヤーごとに表示を切り替えたり、画像として書き出したりできます。

「グリッド／リスト」の隣にある画像ボタンを押すと、絞り込んだ投稿に含まれる画像と動画をまとめて表示します。左右キーで投稿をまたいで切り替えられ、動画はその場で再生されます。Esc で閉じると、一覧の絞り込みとスクロール位置は元のままです。ダウンロード中に開いていても、新しく保存された投稿が追加されるだけで、表示はリセットされません。

### 自動でダウンロードする

設定では、全サイトをまとめてダウンロードする操作と、毎日決まった時刻の自動ダウンロードを使えます。自動ダウンロードは、アプリが起動している間だけ動きます。PC の起動時にアプリを自動で立ち上げることもできます。

「閉じてもトレイに常駐」をオンにすると、ウィンドウを閉じてもアプリはタスクトレイに残り、ダウンロードと毎日の自動ダウンロードを続けます。ウィンドウはトレイのアイコンから開き直せます。アプリを終了するときは、トレイのメニューから「終了」を選びます。

### iPhone から使う

[Tailscale](https://tailscale.com/) でつないだ自分の iPhone から、PC のライブラリを見たり、ダウンロードを始めたり止めたりできます。お気に入りは PC と iPhone で共有されます。iPhone のアプリを開いている間は、ダウンロードが終わると通知が届きます。この機能は初期状態ではオフで、オンにしてもインターネットには公開されません。

1. iPhone に [fc-downloader](https://apps.apple.com/app/fc-downloader/id6841430901) と [Tailscale](https://apps.apple.com/app/tailscale/id1470499037) を入れ、Tailscale にログインします。PC に Tailscale を入れる必要はありません。
2. PC の設定の「スマホから使う（Tailscale）」で、「リモート接続を有効にする」をオンにします。
3. 「ブラウザで承認」を押し、開いたページで iPhone と同じアカウントにログインして、端末「fc-downloader」の追加を承認します。「MagicDNS と HTTPS 証明書を有効にしてください」と表示されたら、「管理画面を開く」から DNS のページで両方を有効にします。
4. 「端末を登録」を押すと QR コードが表示されます。iPhone の fc-downloader で「QR を読み取る」を押すか、iPhone のカメラで読み取ると登録が終わります。QR コードは 5 分間、1 回だけ使えます。

HTTPS 証明書を取得すると、端末名「fc-downloader」が公開の証明書記録に載ります。使わなくなった iPhone は「登録を解除」で接続できなくなります。アプリ自体を Tailscale から外すときは「Tailscale から切断」を押します。

## 困ったとき

### アプリの中でログインできない

Fantia・pixiv FANBOX・Patreon では、通常のブラウザでログインしたときの Cookie の値を貼り付けてログインできます。設定の「アカウント / Cookie」から「Cookie を貼り付け」を開いてください。貼り付けた値は、そのサイトのログイン情報としてだけ保存されます。

### iPhone からつながらない

次の 3 点を確かめてください。

- iPhone の Tailscale がオンになっている
- PC の電源が入っていて、スリープしていない
- PC で fc-downloader が起動している（「閉じてもトレイに常駐」をオンにしておくと、ウィンドウを閉じても使えます）

ほかの確認点は [iPhone 版のサポートページ](https://ryoctrl.github.io/fc-downloader/ios/support.html)にあります。

### 表示言語を変えたい

設定の「一般」→「言語」で、日本語・English・简体中文から選べます。

### 不具合を報告したい

[GitHub の Issues](https://github.com/ryoctrl/fc-downloader/issues) に書いてください。公開の場所なので、個人の情報、アカウント、作品の名前は書かないでください。

## 免責事項

- 本アプリは、自分が支援しているコンテンツを、個人的にバックアップ・閲覧する目的のツールです。
  各サイトの利用規約を守り、ダウンロードしたコンテンツの再配布・共有・転載は行わないでください。
- 本アプリは現状有姿（AS IS）で提供されます。動作の正確性・完全性・特定目的への適合性について、
  明示・黙示を問わずいかなる保証もありません。
- **本アプリの利用、または利用できないことによって生じたいかなる損害・損失についても、
  作者は一切の責任を負いません。** これには、データの消失・破損、アカウントの制限や停止、
  対象サイトの仕様変更による不具合、その他直接・間接の損害を含みますが、これらに限りません。
- 本アプリの利用、および利用にともなう各サイトの規約・法令の遵守は、すべて利用者ご自身の責任で
  行ってください。

## ライセンス

本アプリのソースコードは [MIT License](LICENSE) で公開しています。MIT License が適用されるのはこのアプリのコードだけです。アプリでダウンロードしたコンテンツの権利は、各クリエイター／サービスに帰属します。このライセンスは、それらの再配布・利用を許諾するものではありません（「免責事項」を参照）。

配布物に含まれる第三者のソフトウェア（ライブラリ・書体・Tailscale の補助プログラムの Go の部品・Electron）の著作権表示と許諾条件は、アプリに同梱の `THIRD_PARTY_NOTICES.txt` にあります。設定の「このアプリについて」→「サードパーティのライセンス」から開けます。

---

<sub>
iPhone 版: <a href="https://ryoctrl.github.io/fc-downloader/ios/support.html">サポート</a> ・ <a href="https://ryoctrl.github.io/fc-downloader/ios/privacy.html">プライバシーポリシー</a><br>
開発への参加方法は <a href="CONTRIBUTING.md">CONTRIBUTING.md</a>、脆弱性の報告は <a href="SECURITY.md">SECURITY.md</a> にあります。開発者向けの情報（セットアップ・設計）は <a href="CLAUDE.md">CLAUDE.md</a> と <a href="docs/">docs/</a> にあります。<br>
README の画面はモックデータで、<a href="scripts/gen-mock-screenshots.cjs"><code>scripts/gen-mock-screenshots.cjs</code></a> で生成しています。<br>
Apple、Apple のロゴ、iPhone は、米国およびその他の国で登録された Apple Inc. の商標です。App Store は、米国およびその他の国で登録された Apple Inc. のサービスマークです。
</sub>
