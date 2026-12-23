# Code signing policy / コード署名ポリシー

[English](#english) | [日本語](#日本語)

## English

This policy covers the Windows builds of fc-downloader.

**Status:** the Windows builds are not signed yet. We are applying to SignPath Foundation. Once the
application is approved, this applies: Free code signing provided by [SignPath.io](https://signpath.io),
certificate by [SignPath Foundation](https://signpath.org).

### Team roles

| Role | Members |
|---|---|
| Committers and reviewers | [ryoctrl](https://github.com/ryoctrl) |
| Approvers | [ryoctrl](https://github.com/ryoctrl) |

- Changes proposed by anyone else are reviewed by a reviewer before they are merged.
- An approver approves every signing request by hand, one release at a time.

### What is signed

- Only files built from the source code in [this repository](https://github.com/ryoctrl/fc-downloader) by its
  GitHub Actions [release workflow](../.github/workflows/release.yml) are signed.
- Third-party files shipped with the app, such as Electron's libraries, are not signed with this certificate.
- Files are published only on the [releases page](https://github.com/ryoctrl/fc-downloader/releases).

### Privacy policy

fc-downloader sends no information about you to the developer. The
[privacy policy](https://ryoctrl.github.io/fc-downloader/desktop/privacy.html#en) lists every service the app
communicates with.

### Uninstalling

- Installer version: Windows Settings → Apps → Installed apps → fc-downloader → Uninstall.
- Portable version: delete the `.exe`.

### Reporting a problem

If a signed file looks tampered with or breaks this policy, report it privately as described in
[SECURITY.md](../SECURITY.md).

## 日本語

このポリシーは fc-downloader の Windows 版を対象とします。

**状況**: Windows 版にはまだ署名がありません。SignPath Foundation に申請する準備を進めています。承認後は、
[SignPath.io](https://signpath.io) が無料のコード署名を、[SignPath Foundation](https://signpath.org) が証明書を提供します。

### 役割

| 役割 | 担当 |
|---|---|
| コミッターとレビュアー | [ryoctrl](https://github.com/ryoctrl) |
| 署名の承認者 | [ryoctrl](https://github.com/ryoctrl) |

- ほかの人が提案した変更は、レビュアーが確認してからマージします。
- 署名は、リリースごとに承認者が手動で承認します。

### 署名の対象

- 署名するのは、[このリポジトリ](https://github.com/ryoctrl/fc-downloader)のソースコードから GitHub Actions の
  [リリース用 workflow](../.github/workflows/release.yml) でビルドしたファイルだけです。
- Electron のライブラリなど、アプリに同梱する第三者のファイルには、この証明書で署名しません。
- 配布場所は[リリースページ](https://github.com/ryoctrl/fc-downloader/releases)だけです。

### プライバシーポリシー

fc-downloader は利用者の情報を開発者に送りません。アプリが通信する相手は
[プライバシーポリシー](https://ryoctrl.github.io/fc-downloader/desktop/privacy.html)にすべて書いています。

### アンインストール

- インストーラ版: Windows の「設定」→「アプリ」→「インストールされているアプリ」で fc-downloader をアンインストールします。
- ポータブル版: `.exe` を削除します。

### 問題の報告

署名したファイルに改ざんやこのポリシーへの違反が疑われるときは、[SECURITY.md](../SECURITY.md) の方法で非公開で報告してください。
