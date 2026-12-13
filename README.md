# 掃除管理アプリ

<img width="400" height="210" alt="アプリ画面" src="https://github.com/user-attachments/assets/4f24a68f-1798-476f-9bce-569ccf74d21e" />

**公開URL:** https://cleaning-pwa-nine.vercel.app

個人用の掃除周期管理PWAです。前回の掃除日と周期から清潔度を計算し、掃除が必要なタスクを上に出します。iPhone の Safari からホーム画面に追加して使えます。

## 主な機能

- 掃除タスクの追加・編集・削除
- 掃除する周期設定。日・週・ヵ月・年（1〜99）
- 清潔度は保存せず、ブラウザのローカル日付から計算する（67%以上が余裕、34%以上がもうすぐ、それ未満は掃除予定。今日が期限・超過・未実施は別に扱う）
- 並び順は未実施、清潔度の低い順、超過日数の多い順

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

- 利用者の区別はSupabaseの匿名サインインで行い、アカウントは作らず、ブラウザに残るセッションがその人の範囲になる。一覧を見ただけではユーザーを作らず、追加・編集・削除・完了のときにだけサインインする。
- データベースではRLSを有効にし、auth.uid() と一致する行だけを読み書きできる。行の所有者は保存時にサーバーが決め、別のユーザーへ付け替えられない。アプリが持つ鍵は公開のanon keyだけである。
- 接続先を設定していないときはLocalStorage（cleaning-pwa:v1）にだけ保存し、サーバーへは送らない。通信に失敗したときは手元の内容を表示し、つながるまで変更は保存しない。

## 開発

```bash
npm run dev
npm test
npm run build
```
