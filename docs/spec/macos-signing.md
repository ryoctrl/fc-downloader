# macOS 版の署名と公証

配布する macOS 版（universal dmg）は、Apple Developer Program の **Developer ID Application** 証明書で署名し、
Apple の公証（notarization）を受ける。利用者はターミナルのコマンドなしでアプリを開ける。

## リリース時の流れ

`.github/workflows/release.yml` の macOS のジョブが次の順に行う。

1. `npm run dist:prepare` でアプリ・補助プログラム・ライセンス一覧をビルドする。ここでは署名用の secrets を渡さない。
2. electron-builder が証明書を一時的なキーチェーンに入れてアプリに署名する。`resources/tsnet/` の補助プログラムも一緒に署名される。
3. electron-builder がアプリを Apple に送り、公証の結果（チケット）をアプリに添付してから dmg を作る。
4. `scripts/verify-mac-release.sh` が dmg を開き、証明書の種類・hardened runtime・公証のチケット・Gatekeeper の判定を確認する。

secrets が 1 つでも足りないとき、署名・公証・確認のどれかに失敗したときは、ジョブが失敗し、リリースは作られない。

## 必要な secrets

リポジトリの Settings → Secrets and variables → Actions に登録する。

| 名前 | 内容 |
|---|---|
| `MAC_CSC_LINK` | Developer ID Application 証明書と秘密鍵の `.p12` を base64 にしたもの |
| `MAC_CSC_KEY_PASSWORD` | `.p12` を書き出したときのパスワード |
| `APPLE_API_KEY_P8` | App Store Connect API のチームキー（`.p8`）の中身 |
| `APPLE_API_KEY_ID` | そのキーのキー ID |
| `APPLE_API_ISSUER` | Issuer ID |

`.p12` と `.p8` はリポジトリに置かない（`.gitignore` でも除外している）。

## 準備の手順

### 1. 証明書を作る

作れるのは Apple Developer Program の Account Holder だけで、[1 つのアカウントにつき 5 枚まで](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/)。

1. キーチェーンアクセスの「証明書アシスタント」→「認証局に証明書を要求」で、CSR をディスクに保存する。
2. [証明書の作成ページ](https://developer.apple.com/account/resources/certificates/add)で「Developer ID Application」を選び、
   Sub-CA は「G2 Sub-CA」を選んで CSR を送る。古い Sub-CA の証明書は [2027-02-01 に期限が切れる](https://developer.apple.com/help/account/certificates/replace-developer-id-certificates/)。
3. ダウンロードした `.cer` を開き、ログインキーチェーンに入れる。

### 2. 証明書を登録する

キーチェーンアクセスの「自分の証明書」で `Developer ID Application: …` を選び、パスワードを付けて `.p12` で書き出す。

```bash
base64 -i DeveloperID.p12 | gh secret set MAC_CSC_LINK
gh secret set MAC_CSC_KEY_PASSWORD   # パスワードを聞かれる
```

秘密鍵は再発行できない。`.p12` とパスワードは、パスワードマネージャーなど安全な場所にも保管する。

### 3. 公証用のキーを登録する

App Store Connect の「ユーザとアクセス」→「統合」→「App Store Connect API」→「チームキー」で、
アクセス権を「Developer」にしたキーを CI 専用に作る。個人用キー（Individual Key）は使わない。

```bash
gh secret set APPLE_API_KEY_P8 < AuthKey_XXXXXXXXXX.p8
gh secret set APPLE_API_KEY_ID
gh secret set APPLE_API_ISSUER
```

## 手元でのビルド

`npm run dist` は、Developer ID の証明書がキーチェーンに無くても通る。できる dmg は公証されていないので、配布しない。
証明書がある Mac では自動で署名され、`APPLE_API_KEY`（`.p8` のパス）・`APPLE_API_KEY_ID`・`APPLE_API_ISSUER` を
環境変数に入れると公証も行う。結果は次のコマンドで確認する。

```bash
scripts/verify-mac-release.sh release/fc-downloader-x.y.z-universal.dmg
```
