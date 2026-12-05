# pi-polanox

Pi Coding Agent の TUI を自分用にカスタマイズする Extension です。
[pi-slate](https://pi.dev/packages/pi-slate) **v0.4.3** を移植元として、必要な UI を移植・改造しています。

pi-slate の全機能を提供するものではなく、個人利用向けの構成です。

## 主な機能

- カスタムヘッダー・フッター・Composer（入力エリア）
- プロジェクト名、Git ブランチ、モデル、Thinking レベルの表示
- コンテキスト使用状況、セッションコスト、Skill・MCP 数の表示
- コンテキスト表示のクリックによる Usage（利用状況）ダイアログ
- ツール実行結果のカード表示・グループ化
- シンタックスハイライト付きの差分表示
- Composer の画像プレースホルダー
- `/exit` コマンドによる Pi の終了

## 構成

```text
pi-polanox/
├── package.json          # パッケージ情報・依存関係・Pi の読み込み設定
├── package-lock.json     # 依存バージョンの固定
├── index.ts              # Extension のエントリーポイント
├── commands/             # カスタムコマンド
└── ui/
    ├── header/           # ヘッダー
    ├── footer/           # フッター
    ├── composer/         # Composer・ステータス表示
    ├── usage/            # 利用状況の集計・ダイアログ
    └── tools/       # ツールカード・差分表示
```

依存関係はルートの `package.json` で一括管理します。`ui/tools/` で個別に `npm install` する必要はありません。

`diff` と `shiki` はこのパッケージの依存関係としてインストールし、`@earendil-works/pi-coding-agent` と `@earendil-works/pi-tui` は Pi 本体が提供するものを使用します。

## 命名と互換性

- **Composer**：入力エリアと、その枠・ラベル・ステータス表示。Pi の `CustomEditor` を継承するクラスは `ComposerEditor` としています。
- **Usage**：コンテキスト使用量・トークン・コスト・生成速度を確認するダイアログ。既存の `/session` コマンドとは別の UI です。
- **Polanox**：この Extension 固有のヘッダー・フッター・テーマなどに使用する名前です。

内部の型・関数名は `Slate` から `Polanox` に変更しています。テーマの名前解決は `polanox-` と従来の `slate-` の両方に対応し、既存のテーマファイルや設定を書き換える必要はありません。

新たな書き込みツールの差分情報は `details.polanoxDiff` に保存します。保存済みの `details.slateDiff` も引き続き読み込めます。

## 開発時の確認

```bash
npm run typecheck
```

開発・検証環境は Node.js 24 です。

## 移植元

- **プロジェクト:** [pi-slate](https://github.com/GaganSD/coding-agent-toolkit/tree/main/pi-slate)
- **移植元バージョン:** 0.4.3
- **作者:** Gagan Devagiri
- **移植元ライセンス:** MIT

移植元のバージョンと、このパッケージ自身のバージョンは別に管理しています。
