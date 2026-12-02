# 掃除管理アプリ

<img width="400" height="210" alt="AppImage" src="https://github.com/user-attachments/assets/4f24a68f-1798-476f-9bce-569ccf74d21e" />

**公開URL:** https://cleaning-pwa-nine.vercel.app/

> [!WARNING]
> **WIP（Work in Progress）**: このリポジトリは現在開発途中です。実装内容や仕様は変更される可能性があります。

iPhoneのSafariからホーム画面に追加して使用できる、個人用の掃除タスク管理PWAです。前回の掃除日と掃除周期から清潔度を算出し、掃除が必要なタスクを優先して表示します。

上記URLで Vercel に公開しています。データは利用者のブラウザ内に保存され、サーバーへは送信されません。環境変数や外部サービスへの接続は不要です。

## 現在実装済みの機能

- タスクの登録・編集・削除
- タスク名、掃除周期、前回の掃除日の管理
- 未実施タスクを優先した一覧表示
- 清潔度の算出とステータス表示
- 「掃除完了」の記録と数秒間の取り消し
- 初回表示時の使い方ガイド
- PWAとしてホーム画面に追加できるマニフェスト
- 入力値・保存データの検証

## 主な仕様

- タスク名はプレーンテキストとして保存し、画面表示時はReactのテキストとして扱う
- 清潔度は保存せず、ブラウザのローカル日付から計算する
- 並び順は、未実施、清潔度の低い順、超過日数の多い順
- データはブラウザ内のLocalStorage（`cleaning-pwa:v1`）に保存する
- ガイドを見たかどうかは `cleaning-pwa:guide-seen` に保存する
- LocalStorageを利用できない場合はメモリモードになり、再読み込み時にデータが消える可能性がある

### 清潔度の目安

| 状態 | 清潔度 |
|---|---:|
| 緑（余裕あり） | 67%以上 |
| 黄（もうすぐ） | 34%以上 |
| オレンジ（掃除予定） | 34%未満 |
| 赤（期限超過・未実施） | 超過または未実施 |

## 今後の予定

第2段階では、保存先をLocalStorageからSupabase（PostgreSQL）へ移行する予定です。

- 保存層を`TaskRepository`経由で切り替える
- 認証とRow Level Security（RLS）でユーザーデータを分離する
- 接続情報は`.env.local`などの環境変数で管理し、リポジトリには含めない

上記は計画段階の内容であり、未実装です。

## 使用技術

- Next.js 16（App Router）
- React 19
- TypeScript
- Tailwind CSS 4
- Vitest
- LocalStorage
- Vercel（公開）

## 開発・テスト

### 必要環境

- Node.js
- npm

### 起動

```bash
npm install
npm run dev
```

ブラウザで http://localhost:3000 を開きます。公開版と同じく、環境変数や外部サービスは不要です。

### テスト

```bash
npm test
```

`lib/` の日付計算、清潔度、表示ラベル、入力検証、LocalStorage 保存を Vitest（Node）で1回実行して終了します。

### Lint

```bash
npm run lint
```

## データの保存について

タスクデータはブラウザ内に保存され、サーバーへ送信されません。公開URLを開いた場合も同様です。ブラウザのデータ削除、端末の変更、ブラウザストレージの制限により、データが消える可能性があります。別のブラウザや端末とはデータは共有されません。

## セキュリティヘッダー

Next.jsの設定で、アプリケーションにはCSP、`X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`を設定しています。現時点では、外部APIや認証は利用していません。

## リポジトリの状態

このリポジトリは個人用PWAの実験・開発段階にあり、現時点では安定版ではありません。利用方法や仕様が今後変更される可能性があります。公開中のアプリは https://cleaning-pwa-nine.vercel.app/ です。
