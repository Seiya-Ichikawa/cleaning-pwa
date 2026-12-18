# 掃除管理アプリ

<img width="400" height="210" alt="アプリ画面" src="https://github.com/user-attachments/assets/4f24a68f-1798-476f-9bce-569ccf74d21e" />

**公開URL:** https://cleaning-pwa-nine.vercel.app

掃除周期管理PWAです。前回の掃除日と周期から清潔度を計算し、掃除が必要なタスクを上に出します。iPhone の Safari からホーム画面に追加して使えます。Supabase を設定しているときは、合言葉で共有リストを共同編集できます。

ソースコードは [GitHub のリポジトリ](https://github.com/Seiya-Ichikawa/cleaning-pwa) で公開しています。

## 主な機能

- 掃除タスクの追加・編集・削除
- 掃除する周期設定。日・週・ヵ月・年（1〜99）
- 清潔度は保存せず、ブラウザのローカル日付から計算する（67%以上が余裕、34%以上がもうすぐ、それ未満は掃除予定。今日が期限・超過・未実施は別に扱う）
- 並び順は未実施、清潔度の低い順、超過日数の多い順
- タスクは個人用・共有とも50件まで

## 共有

Supabase を設定しているときだけ、「共有」から使えます。LocalStorage だけのときは共有機能を出しません。

- 個人タスクをコピーして共有を始めるか、空の共有スペースを作る。コピーしても個人用データは残る
- 自動生成の合言葉、または共有URL（`#code=...`）で参加する。URLを開いたときは確認してから参加する
- 参加メンバーは、共有リストの追加・完了・編集・削除ができる
- 表示は「個人用」か「共有中」のどちらか一方。共有中でも個人用に戻れる
- 参加中は合言葉の再発行（古い合言葉は使えなくなる）と、共有から抜けることができる
- 同時に参加できる共有スペースは1つ。別の合言葉で参加するときは、確認のうえ切り替える

## 技術スタック

- Next.js 16（App Router）
- React 19
- TypeScript
- Tailwind CSS 4
- Supabase（PostgreSQL / Anonymous Auth / RLS）
- Vitest
- Vercel

## 設計

セキュリティを優先し、ログインなしで自分のタスクだけを読み書きできるようにしています。

- 利用者の区別はSupabaseの匿名サインインで行い、アカウントは作らず、ブラウザに残るセッションがその人の範囲になる。一覧を見ただけではユーザーを作らず、追加・編集・削除・完了、または共有の作成・参加のときにサインインする。
- 個人用データは `public.tasks` に置き、RLS で `auth.uid()` と一致する行だけを読み書きできる。行の所有者は保存時にサーバーが決め、別のユーザーへ付け替えられない。アプリが持つ鍵は公開のanon keyだけである。
- 共有スペースは `shared_spaces` / `space_members` / `space_tasks` に分ける。合言葉は平文保存せず SHA-256 ハッシュだけを置く。スペース一覧の直接 SELECT は許可せず、作成・参加・再発行・退出は RPC で行う。`space_tasks` は、そのスペースのメンバーだけが読み書きできる。
- 無効な合言葉での参加失敗は記録する。15分以内に8回失敗すると、その利用者はしばらく参加できない。
- 接続先を設定していないときはLocalStorage（`cleaning-pwa:v1`）にだけ保存し、サーバーへは送らない。通信に失敗したときは手元の内容を表示し、つながるまで変更は保存しない。
- 共有中の同期は画面表示時・操作完了時・更新ボタンでの再取得とし、Realtime は使わない。

## セットアップ

Node.js と npm を使う。依存関係は `package-lock.json` から入れる。

```bash
npm ci
```

Supabase に保存する場合は、`.env.example` を参考に `.env.local` へ公開URLと anon key を書く。`service_role` は置かない。値を変えたあとは開発サーバーを再起動する。

```bash
npm run dev
```

## データベース

Supabase の SQL Editor で、次の順に実行する。

1. [`supabase/migrations/001_tasks.sql`](supabase/migrations/001_tasks.sql)
2. [`supabase/migrations/002_shared_spaces.sql`](supabase/migrations/002_shared_spaces.sql)
3. [`supabase/migrations/003_join_rate_limit.sql`](supabase/migrations/003_join_rate_limit.sql)

`tasks` が既にある場合、`001` は再実行しない。`002` を適用するまで、共有の作成や参加は失敗する。`003` は、無効な合言葉の失敗回数を残し、試しすぎた参加を止める。適用済みの SQL は再実行しない。

## 開発

```bash
npm run dev
npm run lint
npm test
npm run build
```
