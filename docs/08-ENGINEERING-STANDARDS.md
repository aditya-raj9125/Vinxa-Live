# 08 · Engineering standards (written for reviewers at Google/Meta-grade teams)

## 1. Error handling (mandatory patterns)
1. **Boundary rule:** every I/O call (fetch, WebSocket, Supabase, Chrome API, getUserMedia, FileReader, JSON.parse) is inside `try/catch` or a helper that returns `Result`.
   Convert to `AppError` with a stable `code`; attach `cause`; never rethrow raw `Error`.
2. **No empty catch.** A catch block must: log (logger), convert/propagate, or handle with documented fallback. Comment WHY when intentionally ignoring.
3. **Server:** `withApi({auth, schema})(handler)` does: request id, auth check, zod parse (→ 400 VALIDATION), try/catch → JSON error, timing log, never leaks stack/cause to client.
4. **Client:** `useAsyncAction()` hook → `{run, pending, error}`; show user-safe message via toast; retry affordance if `retryable`. React Error Boundaries at layout + route `error.tsx`.
5. **Extension:** every `chrome.runtime.onMessage` handler wrapped by `safeHandler` (try/catch, always responds, `return true` for async). `chrome.runtime.lastError` is checked in callbacks.
6. **Promises:** no floating promises (`@typescript-eslint/no-floating-promises` on). Use `void` + `.catch(logger.error)` for fire-and-forget.
7. **Timeouts:** all network calls have `AbortSignal.timeout(ms)`; retries only for idempotent operations, with backoff + jitter.
8. **Optimistic UI** (rename, checkbox, speaker rename): apply immediately, rollback + toast on failure.
9. **Validation:** zod at every trust boundary (API body, env, runtime messages, LLM output, Deepgram messages, DB RPC JSON).
10. **Invariants:** `assertNever` in switch over unions; `invariant(cond,msg)` for programmer errors (throws `AppError('INTERNAL')`).

## 2. Logging
`createLogger(scope)` → `{debug,info,warn,error}`; JSON lines on server (`ts, level, scope, msg, requestId, code`); prefix-only in browser; level via `LOG_LEVEL`.
**Redaction:** never pass transcript text, audio, emails, tokens, API keys. Helper `redact(obj)` strips keys matching `/token|key|secret|authorization|password|text|email/i`.
Client errors → `/api/client-errors` (sampled 1/1 for errors, size ≤ 2 KB).

## 3. TypeScript & lint
`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` (relax only with justification), `noImplicitOverride`. ESLint: `@typescript-eslint/recommended-type-checked`, `no-explicit-any`, `no-floating-promises`,
`consistent-type-imports`, `import/no-cycle`. Prettier. Conventional Commits. Path aliases via tsconfig (`@vinxa/*`). No default exports except Next.js pages/layouts.
No file > 400 lines; no function > 60 lines without reason; pure logic separated from I/O so it's unit-testable.

## 4. Testing
Vitest. Required unit tests: `buildSegments`, `SegmentAssembler` (boundaries, speaker change, pause), echo suppression, `StreamingTranscriber` reconnect + offset math (fake WebSocket + fake timers),
Outbox (retry/backoff/dedupe with fake-indexeddb), zod schemas, `remapSegmentIds`, notes ref-mapping, export formatters, time formatting, SSRF guard, webhook signing, AppError mapping.
Route handler tests with mocked Supabase/Deepgram (happy path + each error path). Manual QA checklist in docs/04 §11 and docs/11. CI: GitHub Actions `pnpm i --frozen-lockfile && typecheck && lint && test && build`.

## 5. Security
RLS verified by a SQL test script (`supabase/tests/rls.sql` or documented manual check with two users). No secrets in client bundles (grep the build output for `service_role`/`DEEPGRAM`).
Security headers (`next.config`): CSP (self + Supabase + Deepgram + fonts), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy: microphone=(self), display-capture=(self)`.
Cookies httpOnly via @supabase/ssr. Rate limit token route. Validate `Origin` for CORS. Webhook SSRF guard. `noindex` on `/s/*` and `/app/*`. Dependencies pinned; run `pnpm audit --prod` once.

## 6. Performance
Web: RSC for static parts, client components only where needed, virtualized transcript list (`@tanstack/react-virtual`) above 300 rows, memoized rows, throttle partial updates to 150 ms,
`requestAnimationFrame` batching for meters. Extension: no React in the service worker; popup < 150 KB gz target.

## 7. Documentation approach
`README.md` (what/why, quickstart, architecture image, env, scripts, deploy, troubleshooting) · `docs/` (this kit, kept in sync) · `docs/PROGRESS.md` · TSDoc on public functions of packages · ADRs in docs/02 ·
`CHANGELOG` via conventional commits · inline comments explain *why*, not *what*.

## 8. Reviewer checklist (run before each phase commit)
[ ] No `any`/ts-ignore [ ] every external call guarded [ ] no PII in logs [ ] loading/empty/error states [ ] both themes [ ] keyboard path [ ] tests for new logic [ ] contracts doc updated [ ] no unused deps [ ] secrets absent from client bundle
