<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Agent instructions

## Project facts
- Use **npm** (`package-lock.json` is committed). Stack: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, and Vitest. The default data store is browser `localStorage`. When `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are both set and `NEXT_PUBLIC_DATA_SOURCE` is not `local`, the client uses Supabase with anonymous sign-in. Validation is implemented in `lib/validation.ts` and tested with Vitest.
- There is no email/password login and no server-side database client. Supabase stays inactive unless those public env vars are set. Never add a `service_role` key, `NEXT_PUBLIC_` secret, or login screen. The anon key is public by design and must be paired with RLS.
- Main areas: `app/` (routes and layouts), `components/` (UI), `lib/` (domain logic, validation, storage/repository abstractions and tests). Follow the existing `@/*` import alias.

## Safety and security
- Never run destructive or irreversible actions without explicit approval: deleting or overwriting user data, clearing browser storage, destructive database/migration operations, `git reset`, `git clean`, force-push, or rewriting/amending published history. Do not discard existing uncommitted changes.
- Do not change the user's environment, global tools/configuration, deployment settings, or secrets. Do not add, remove, or upgrade dependencies unless the task requires it; ask first if it is not clearly required.
- Never commit, print, or expose secrets. `.env*` files are ignored except `.env.example`; use only placeholder values in examples and do not read or modify real local env files. `NEXT_PUBLIC_*` values are exposed to the browser and must never contain secrets.
- Keep secrets and privileged operations server-only. Do not move sensitive values or server credentials into client components, browser storage, or client bundles. Validate all untrusted form input and persisted `localStorage` data through the existing validation layer before use; preserve task names as plain text and do not introduce unsafe HTML rendering (`dangerouslySetInnerHTML`). Do not weaken the existing security headers in `next.config.ts` without explicit approval.

## Scope and implementation
- Make the smallest change that fulfills the request. Preserve current behavior, storage compatibility, and existing user changes; avoid unrelated refactors, generated-file edits, and speculative features.
- If requirements are ambiguous, affect data format/storage, security boundaries, or require choosing an architecture or behavior not specified, stop and ask for clarification before implementing.
- Follow the installed Next.js documentation and deprecation guidance in `node_modules/next/dist/docs/` before changing Next.js code.
- The marked Next.js block above is generated and maintained by `next dev`. Preserve it by default and avoid hand-editing it; when Next.js itself updates the generated text, retain the current generated version. Make a deliberate manual adjustment only when the task specifically requires it, without removing the block markers or its operational guidance.

## Verification before reporting completion
Run applicable checks from the repository root:

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```

`package.json` defines `dev`, `build`, `start`, `lint`, and `test`; there is no dedicated type-check script. For each check, report whether it passed, failed, or was not run. If it failed or could not be run, state the specific command and the reason, distinguishing a code/test failure from an environment or sandbox limitation. Do not report a check as passing unless it completed successfully. If a check is not applicable, say why.

`npm ci` is appropriate only when dependencies need to be installed from the committed lockfile; do not switch package managers or alter the lockfile incidentally.

## Configuration references
These instructions reflect `package.json`, `package-lock.json`, `README.md`, `.env.example`, `.gitignore`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.mts`, and `next.config.ts`, plus the current `app/`, `components/`, and `lib/` layout.
