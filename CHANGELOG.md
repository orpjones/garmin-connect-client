# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.1.0] - 2026-12-07

### Added
- `resolveHost` login option (`LoginOptions`, `HostResolver` types) controlling DNS resolution for the libcurl SSO login. By default, SSO hostnames are now resolved with Node's `dns.lookup` and pinned into curl via `CURLOPT_RESOLVE`, bypassing libcurl's bundled c-ares resolver. This fixes `curl error 6: Could not resolve hostname` in containers using Docker's embedded DNS (e.g. Azure App Service Linux). Pass a function to supply your own resolver, or `false` to let curl resolve hosts itself.
- `login(pending, mfaCode, options?)` accepts `LoginOptions` when resuming an MFA login
- `SessionExpiredError` (extends `NotAuthenticatedError`), thrown when an automatic token refresh is rejected by Garmin (400/401) because the refresh token expired or was revoked. Exposes `statusCode` and `responseData`. Callers should prompt for a fresh login.

### Changed
- Token refresh failures no longer escape as raw `AxiosError`s: a rejected refresh token throws `SessionExpiredError`, and other refresh failures (5xx, network) throw `HttpError`
- `NotAuthenticatedError` default message now refers to `login()` instead of the removed `create()`

## [2.0.0] - 2026-04-16

### Added
- `client.onSessionUpdate(callback)` — registers an async-safe callback invoked after every automatic token refresh, so consumers can re-persist the updated session

### Changed
- Authentication now uses Garmin's SSO embed login form + device-identity OAuth2 (`diauth.garmin.com`) instead of the deprecated OAuth1 flow via `services.garmin.com`
- **Breaking:** `PersistedSession` shape changed — `oauth1Token` replaced by `oauth2Token: OAuth2Token` and `diClientId: string`; existing persisted sessions must be discarded and users must re-authenticate
- **Breaking:** `GarminConnectClient` interface now includes `onSessionUpdate()` — any custom implementations must add this method

### Removed
- OAuth1 token support and all related types (`OAuth1Token`, `OAuth1AppIdentity`)

## [1.2.0] - 2026-03-13

### Added
- Session persistence: `client.getSession()` returns serializable session data; `createFromSession(session)` restores a client without re-authenticating

## [1.1.0] - 2026-02-15

### Added
- Sleep API: `client.sleep.getDailySleepData(date?, nonSleepBufferMinutes?)` and `client.sleep.getSleepStats(from, to)` with types `DailySleepData`, `SleepStats`, and related enums/schemas

## [1.0.6] - 2026-02-15

### Added
- `par` on each item in `GolfRound.perHoleScore` – optional per-hole par from course snapshot when available

## [1.0.5] - 2026-02-15

### Removed
- `distance` on `GolfRound` – not provided by the scorecard detail API
- `distanceMeters` on `GolfCourseSummary` – not present in Garmin API responses

## [1.0.4] - 2026-02-15

### Added
- `courseId` on `GolfRound` – Garmin course global ID (from scorecard `courseGlobalId`)

### Changed
- Loosen golf schema requirements for practice and incomplete rounds: scorecard holes and detail fields (e.g. `strokes`, `teeBox`, `teeBoxRating`) and course tee `holeHandicaps` are now optional when the API omits them
- Use ESM Vitest config to resolve Vite CJS deprecation warning

### Breaking
- **`GolfRound`**: `courseRating`, `courseSlope`, `coursePar`, and `tees` are now optional (may be `undefined` when the API omits them, e.g. practice or incomplete rounds).

## [1.0.3] - 2026-02-15

### Changed
- Updated schema and tests for golf scorecards
- Prevent concurrent publish attempts

## [1.0.2] - 2026-01-29

### Changed
- **BREAKING**: Renamed `getRecentGolfRounds()` to `getGolfRounds()` for consistency and clarity

### Added
- `startTime` field to `GolfRound` interface - ISO 8601 timestamp of when the round started
- Documentation for `getGolfRounds()` explaining it's a convenience method that combines `getGolfActivities()` and `getGolfScorecardDetail()`

## [1.0.1] - 2026-01-28

### Added
- Expanded `ActivityTypeKey` enum with all 150+ activity types from Garmin Connect
- Expanded `EventTypeKey` enum with new event types.

## [1.0.0] - 2026-01-28

### Changed
- **BREAKING**: Refactored golf API surface for better separation of concerns
  - `getGolfActivities()` now returns raw `GolfActivitiesPage` without course enrichment
  - Removed automatic course summary enrichment from `getGolfActivities()`
  - Methods `getGolfCourses()` and `getGolfCourseSummaries()` have been removed or refactored
  - **Migration**: Use `getGolfScorecardDetail()` to get detailed scorecard information with course snapshots, or use `getRecentGolfRounds()` for combined round data

### Added
- `getGolfScorecardDetail(scorecardId, locale)` - New method to fetch detailed scorecard information with course snapshot
- `getRecentGolfRounds(page, perPage, locale)` - New method that combines golf activities and scorecard details for complete round information
- New types: `GolfScorecardDetailWithSnapshot`, `GolfRound`, `GolfRoundsPage`
- `ActivityTypeKey.MOUNTAINEERING` - Added mountaineering activity type key
- `EventTypeKey.RECREATION` - Added recreation event type key
- CHANGELOG.md to track all future changes
- Proper semantic versioning scripts (patch, minor, major)

## [0.1.13] - Previous Release

Previous versions (0.1.1 - 0.1.12) were published during initial development.

