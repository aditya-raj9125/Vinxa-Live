# 08 · Engineering Standards

## 1. Error Handling

1. **Boundary rule**: Every I/O boundary (`fetch`, WebSocket, Supabase, Chrome APIs, `getUserMedia`, `JSON.parse`) is wrapped in `try/catch` or returns a `Result`, normalizing failures to `AppError` with a stable `ErrorCode` and `cause`.
2. **No empty catches**: Catch blocks must log via `createLogger`, convert/propagate `AppError`, or document any intentional ignore.
3. **Server routes**: Wrap Next.js route handlers with `withApi({ auth, query, schema })` for request ID correlation, JWT/session validation, Zod parsing (`400 VALIDATION`), timing logs, and safe error serialization.
4. **Client UI**: Optimistic updates (title rename, action item completion, speaker rename) revert cleanly with toast feedback on failure. Route-level error boundaries (`error.tsx`) handle unexpected render failures.
5. **Extension runtime**: Every `chrome.runtime.onMessage` handler uses `safeHandler()` with Zod validation, explicit `chrome.runtime.lastError` handling, and structured responses.
6. **Promises & timeouts**: No floating promises (`@typescript-eslint/no-floating-promises`). Network calls use timeouts and bounded retries with exponential backoff + jitter only for idempotent operations.
7. **Validation**: Zod validation at every trust boundary (API request bodies, env config, extension runtime messages, LLM JSON outputs, Deepgram payloads).

---

## 2. Logging & Redaction

- Use `createLogger(scope)` emitting structured JSON lines server-side (`ts`, `level`, `scope`, `msg`, `requestId`, `code`) controlled by `LOG_LEVEL`.
- **PII / Secret Redaction**: Never log transcript text, audio buffers, emails, tokens, or API keys. Keys matching `/token|key|secret|authorization|password|text|email/i` are stripped automatically.

---

## 3. TypeScript & Code Style

- Strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`).
- ESLint `@typescript-eslint/recommended-type-checked`, `no-explicit-any`, `consistent-type-imports`, `import/no-cycle`.
- Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, etc.).
- Separate pure logic (segmentation, echo suppression, grounding, markdown/PDF formatting, webhook signing) from I/O for isolated unit testing.

---

## 4. Testing & Security

- **Vitest** suites cover `@vinxa/shared`, `@vinxa/capture-core`, `@vinxa/extension`, and `@vinxa/web` (with mocked network/Chrome APIs).
- **CI** (`.github/workflows/ci.yml`) enforces `pnpm install --frozen-lockfile`, `typecheck`, `lint`, `test`, and production build.
- **RLS Verification**: Two-user database isolation script (`apps/web/scripts/check-db.ts` + [`supabase/tests/rls-check.md`](../supabase/tests/rls-check.md)).
- **Security Headers & Cookies**: CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, httpOnly SSR session cookies, SSRF IP filtering for webhooks, and `noindex` on `/s/*` and `/app/*`.
