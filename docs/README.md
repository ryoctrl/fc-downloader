# fc-downloader ドキュメント

設計の source of truth はここ（`docs/`）。コードと食い違ったらまずここを直す。

## 仕様 (spec/)

- [overview.md](spec/overview.md) — プロダクト概要・スコープ
- [requirements.md](spec/requirements.md) — 機能 / 非機能要件
- [architecture.md](spec/architecture.md) — プロセス構成・データフロー
- [service-abstraction.md](spec/service-abstraction.md) — Service 抽象と新規サイト追加手順
- [storage-and-dedup.md](spec/storage-and-dedup.md) — 保存レイアウトと重複検知
- [ipc-contract.md](spec/ipc-contract.md) — main↔renderer の IPC 契約
- [ui-design.md](spec/ui-design.md) — 画面構成・表示言語
- [security-and-legal.md](spec/security-and-legal.md) — セキュリティと利用前提
- [remote-api.md](spec/remote-api.md) — スマホアプリ向けのリモート API（Tailscale 経由）
- [macos-signing.md](spec/macos-signing.md) — macOS 版の署名と公証（証明書・secrets の準備）

## 意思決定記録 (adr/)

- [0001-desktop-framework.md](adr/0001-desktop-framework.md) — Electron 採用
- [0002-ui-stack.md](adr/0002-ui-stack.md) — React + TS + Vite 採用
- [0003-metadata-store.md](adr/0003-metadata-store.md) — 台帳は JSON ストア（SQLite は将来の選択肢）
- [0004-remote-access.md](adr/0004-remote-access.md) — スマホからの利用は Electron のまま HTTP API を足し、アプリ自身を Tailscale の端末として参加させる

## 利用者向け文書の言語

README と CONTRIBUTING は日本語（原文）・英語・简体中文の 3 言語
（`README.md` / `README.en.md` / `README.zh-CN.md`、`CONTRIBUTING` も同じ）。内容を変えるときは 3 つとも直す。
`docs/` 以下の設計文書は日本語のみ。

- [code-signing-policy.md](code-signing-policy.md) — Windows 版のコード署名ポリシー（英語・日本語。SignPath Foundation の申請条件）
- [../site/desktop/privacy.html](../site/desktop/privacy.html) — PC 版のプライバシーポリシー（日本語・英語）。通信先を増やしたら直す

## 依存パッケージ

- [dependencies.md](dependencies.md) — ツールチェーンのバージョン表・互換性の制約・更新履歴

## 計画

- [roadmap.md](roadmap.md) — 実装順のタスクリスト（自動開発の起点）

## デザイン

- [design-handoff/](design-handoff/) — Claude Design のプロトタイプ原本（UI の視覚仕様）。
  実装は [spec/ui-design.md](spec/ui-design.md) を参照。
