# Agent Instructions

This repository is a TypeScript Garmin Connect client. Before changing auth behavior, read the current code paths in [src/authentication-service.ts](./src/authentication-service.ts), [src/oauth2-exchanger.ts](./src/oauth2-exchanger.ts), [src/curl-client.ts](./src/curl-client.ts), [src/http-client.ts](./src/http-client.ts), and [src/index.ts](./src/index.ts). The protocol itself is documented in [docs/authentication.md](./docs/authentication.md).

## Current Auth Reality

- Login drives Garmin's SSO embed form (`sso.garmin.com/sso/embed` → signin → credentials → optional MFA) to obtain a CAS service ticket.
- SSO requests go through `CurlClient` (libcurl with Chrome TLS impersonation via `node-libcurl-ja3`) because Garmin's SSO sits behind Cloudflare, which rejects non-browser TLS fingerprints. Plain axios will not work for these steps.
- `CurlClient` does not rely on libcurl's bundled c-ares resolver (it fails under Docker's embedded DNS). By default the auth service resolves `GarminUrls.SSO_FLOW_HOSTS()` with Node's `dns.lookup` and pins them via `CURLOPT_RESOLVE` (`src/host-resolution.ts`). Consumers can override this with `LoginOptions.resolveHost`, or disable it with `false`. Never call `.bind` on a curly function: curly treats `bind` as the HTTP BIND method.
- The service ticket is exchanged directly for an OAuth2 bearer token at the device-identity endpoint (`diauth.garmin.com`). There is no OAuth1 step.
- Device-identity client IDs (`DI_CLIENT_IDS` in `src/oauth-utils.ts`) rotate quarterly. The exchange tries each in order; the first that succeeds is stored as `diClientId` and reused for refresh.
- Session persistence is `PersistedSession = { cookies?, oauth2Token, diClientId }`.
- The public entry points are `login(config)`, `login(pending, mfaCode)`, and `fromSession(session)` in `src/index.ts`.
  - `login(config)` returns a `LoginResult`: either `{ mfaRequired: false, client }` or an `MfaPending` value `{ mfaRequired: true, cookies }`.
  - `login(pending, mfaCode, options?)` resumes an MFA-pending login and returns the client. `MfaPending` is plain serializable data, so `LoginOptions` such as `resolveHost` must be passed again here.
  - `fromSession(session)` restores a client from persisted state with no network calls.

## Preferred Approach

When debugging or extending auth:

1. Start from the SSO embed → service ticket → device-identity OAuth2 flow in `AuthenticationService`.
2. Keep changes narrow across `AuthenticationService`, `oauth2-exchanger`, `HttpClient`, and the exported functions in `index.ts`.
3. Preserve the `LoginResult` / `MfaPending` shapes and the `PersistedSession` contract unless an API change is intentional.
4. Validate behavior against the existing tests and build before assuming Garmin's auth contract changed. If the token exchange starts failing for every client ID, check first whether Garmin has rotated to a new device-identity client ID.

## Auth Flow Notes

- `AuthenticationService.startAuthentication(urls, username, password)` runs the SSO steps over `CurlClient` and returns an internal `AuthContext` union: `{ mfaRequired: false, cookies, ticket }` or `{ mfaRequired: true, cookies }`.
- `AuthenticationService.completeAuthentication(urls, context, mfaCode?)` posts the MFA code first when `context.mfaRequired` (re-scraping the rotating CSRF token with the saved cookies), then calls `exchangeDiToken` and returns an authenticated `HttpClient`.
- SSO HTML responses are parsed by `auth-html-parser.ts` (`parseCsrfToken`, `parseSsoPostResponse`), which classifies results as success, MFA required, locked, invalid, or error.
- `HttpClient` (axios + cookie jar) adds the bearer token to every request. On a 401 it refreshes once via `refreshDiToken` using the stored `diClientId`, retries the request, and then awaits the `onSessionUpdate` callback so consumers can re-persist the new session. Concurrent refreshes share one promise. If diauth rejects the refresh token (400/401), `refreshDiToken` throws `SessionExpiredError` (a `NotAuthenticatedError`); other refresh failures become `HttpError`. Never let a raw `AxiosError` escape the refresh path.
- `GarminConnectClientImpl.fromHttpClient()` / `fromSession()` wrap an `HttpClient` in the public client.

## Editing Guidance

- Preserve existing public API names unless the change explicitly requires an API change.
- Keep auth changes narrow and testable.
- Preserve session persistence behavior in `getSession()` / `fromSession()` / `onSessionUpdate()` unless the change requires a format migration.
- If auth behavior changes, update implementation comments, `docs/authentication.md`, and this file together.

## Useful Commands

```bash
npm run build
npm run test:run
npm run lint
```

## Validation

At minimum, run:

```bash
npm run build
```

If the change touches authentication or session persistence, also run:

```bash
npm run test:run
```

Testing notes:

- `src/client.test.ts` hits live Garmin and needs credentials in `.env` (`GARMIN_USERNAME`/`GARMIN_PASSWORD`, plus `GARMIN_MFA_USERNAME`/`GARMIN_MFA_PASSWORD` for the MFA suite). `TOKEN_FILE` / `MFA_TOKEN_FILE` optionally cache sessions.
- The MFA suite is interactive: it opens a temp file in your editor and waits for the code. Without input it times out after 30s. It is skipped when `CI=true`. To run only the non-interactive suite: `npx vitest run src/client.test.ts -t "Basic Login"`.
- Vitest uses `pool: 'forks'` because the libcurl native binding breaks under worker threads. Don't change it.
