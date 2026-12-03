# P13 — Project Review

| Field | Value |
|---|---|
| Project | Meno |
| Document status | Final project review for university demonstration |
| Repository | `cyberEagleOne/meno` |
| Verified HEAD | `581abf4` (`fix: resolve tsc and expo lint errors for CI`) |
| Branch | `master` |
| Review basis | Git history, GitHub Issues/PRs, repository tests, and committed evidence |

> Scope note: this review records only defects and features that are supported by the repository or GitHub records. It does not invent user acceptance testing, participant feedback, issue numbers, dates, or test results.

## A. Finding bugs

| No. | Bug | Symptom and user impact | Evidence |
|---|---|---|---|
| #3 | Notification permission denial kept the pre-prompt `canAskAgain` value | After the user denied notification permission, the app could show stale permission guidance instead of the post-prompt state. This could confuse users about whether they could ask again. | Issue #3, fixed in `882ae88` |
| #4 | Goal form load effect caused a lint-blocking synchronous state update | The goal form set state synchronously from an effect, triggering `react-hooks/set-state-in-effect` and causing `npm run lint` to fail. This blocked a clean static verification gate. | Issue #4, fixed in `871548b` |
| #16 | Daily Verse did not normalize external Bible book IDs before navigation | A Daily Verse response using an external ID such as `JHN` could navigate to a book the reader could not resolve. Missing IDs could previously fall back to a guessed reference. The main impact was a broken “Baca Pasal Lengkap” action. | Issue #16, fixed in `db4063f`; regression tests in `dailyVerse.test.ts` and `DailyVerseCard.test.tsx` |
| #17 | Reading Goal validation accepted fractional targets and overlong notes | Inputs such as `3.5` or `2 chapters` could be interpreted as a valid integer, and notes over the documented 200-character limit could be accepted. This weakened form validation and data quality. | Issue #17, fixed in `db4063f`; regression tests in `settingsValidation.test.ts` |
| #13 | Android launch failed with a local SQLite bootstrap error on x86_64 | The release APK advertised multiple ABIs but packaged `libexpo-sqlite.so` only for ARM64. On an x86_64 emulator the app showed “Gagal memuat data” and retry did not recover. The build was later constrained to ARM64, but full x86_64 support is not verified. | Issue #13 remains **open**; mitigation in `54619fd` |
| — | TypeScript and Expo lint errors blocked CI | CI failed on type/lint errors after the December feature work. | Fixed in `581abf4`; latest CI run passed |

Issue #13 is the important unresolved runtime/packaging finding. The ARM64-only build avoids the missing-library problem on an ARM64 phone, but it does not prove x86_64 support and it excludes 32-bit devices.

## B. Fixing bugs

| Fix | Actual solution | Verification |
|---|---|---|
| Notification permission state | `requestNotificationPermission()` now returns the status and `canAskAgain` from the post-prompt response instead of the earlier permission query. | `src/services/__tests__/notificationService.test.ts`; Issue #3 closed |
| Goal form lint failure | Removed the redundant synchronous state update from the form load effect while keeping loading, error, and success states. | `ReadingGoalForm.test.tsx`; lint passed; Issue #4 closed |
| Daily Verse navigation | Added canonical book-ID mapping/reference handling and withheld navigation when the destination could not be validated. | `db4063f`; `dailyVerse.test.ts`; `DailyVerseCard.test.tsx`; Issue #16 closed as historical |
| Reading Goal validation | Replaced loose parsing with strict positive-integer validation (1–50) and enforced a 5–200 character trimmed note. | `db4063f`; `settingsValidation.test.ts`; Issue #17 closed as historical |
| Android SQLite diagnosis and ABI | Added structured bootstrap error logging in `8a28073`; constrained the release build to `arm64-v8a` in `54619fd` so the packaged Expo SQLite library matches the target ABI. | Issue #13 remains open; ARM64 startup evidence exists on a physical RMX2103 device |
| CI type/lint failure | Corrected TypeScript and ESLint errors in the onboarding/home code. | `581abf4`; GitHub Actions run `47151681354` succeeded |

### Fixed vs. unresolved

**Fixed:**

- #3 — closed
- #4 — closed
- #16 — closed, historical record of a fixed defect
- #17 — closed, historical record of a fixed defect
- CI type/lint failure — fixed in `581abf4`

**Unresolved:**

- #13 — open on GitHub. ARM64-only mitigation exists; x86_64 support is not verified.

## C. Small features added

| Feature | What was added or fixed | Why it was necessary | How it improves the application |
|---|---|---|---|
| Local accounts | Local sign-up, login, logout, and session persistence using the `users` table and `AccountProvider`/`AuthScreen`. Passwords are stored as salted SHA-256 hashes. | The project needed a personal entry point without adding a backend. | Gives each demo session a named local profile while keeping all data on-device. This is not cloud authentication. |
| Verse highlights | Tap a verse to mark it as read/highlighted; stored in `verse_highlights`. | Readers needed a lightweight way to track verse-level progress. | Adds visible reading feedback and supports “resume at last marked verse.” |
| Favorites | Starred verses stored in `verse_favorites`. | Readers may want to return to meaningful verses. | Adds a simple personal collection without a separate note-taking system. |
| Daily reading goal | Goal form in Settings and active goal card on Home; stored in `reading_goal`. | The app needed a concrete daily commitment beyond long-term progress. | Shows today’s completed chapters against a personal target and supports a reflection note. |
| Spotlight onboarding | Two-phase guided tour on Home and Progress, persisted with `meno_tour_completed`. | New users needed orientation without a separate manual. | Introduces main areas and features in context; can be skipped. |
| Offline Daily Verse | Date-keyed deterministic verse loaded from the local ILT3 database. | The earlier API-dependent approach did not fit the offline-first goal. | Daily Verse works without internet or a remote Bible service. |
| Custom reminder | Daily repeating local notification with a user-selected time, saved in `app_settings`. | Users needed a configurable reading prompt. | Supports a personal reminder while cancelling previous Meno reminders to avoid duplicates. |
| Random Chapter and shake | Random canon selection plus Accelerometer shake detection with debounce; chapter availability is checked before display. | The project needed a low-friction way to discover a chapter. | Supports both a visible button and a physical shake gesture, with safety checks. |
| App Lock and grace period | Device authentication, cold-start lock, 10-minute background grace period, PIN/device-credential fallback, and recovery disable. | Reading progress and local account data may be personal. | Adds a privacy layer without storing a separate PIN. |
| Badge and Progress improvements | Nine badges, six habit-tree stages, milestone path, testament progress, and progress summaries. | Long-term reading needed gentle motivation. | Makes progress understandable and rewarding without competitive or social features. |
| Haptic/Vibration feedback | Short `Vibration.vibrate(50)` when a chapter is newly completed. | Completion needed lightweight physical feedback. | Reinforces success feedback. This uses React Native Vibration, not a separate haptics library. |

## D. GitHub Issues and pull requests

Verified through the GitHub API on 2026-12-04:

- **13 Issues**, excluding pull requests.
- **5 Issues labeled `bug`:** #3, #4, #13, #16, #17.
- **4 pull-request entries** in the Issues API; #14 and #15 are merged feature PRs. #1 and #2 are also separate PR records.
- Open issues: #5, #6, #7, #8, #9, #10, #11, #12, #13.

| Issue | Topic | Status |
|---|---|---|
| #3 | Notification permission state | Closed |
| #4 | Goal-form lint failure | Closed |
| #5 | Bible translation/licensing decision | Open |
| #6 | SQLite CRUD persistence across Android restart | Open |
| #7 | Android notification permission/scheduling acceptance | Open |
| #8 | Shake sensor lifecycle/cooldown acceptance | Open |
| #9 | Biometric/PIN lock acceptance | Open |
| #10 | UI, keyboard, accessibility evidence | Open |
| #11 | GitHub Actions artifact action upgrade | Open |
| #12 | npm audit advisory remediation | Open |
| #13 | x86_64 SQLite bootstrap failure | Open |
| #16 | Daily Verse external-ID defect | Closed historical |
| #17 | Reading Goal validation defect | Closed historical |

## E. Testing evidence

### Automated testing

- The repository contains **34 Jest test files** at the audited HEAD.
- The last captured full local run in committed evidence is **26 suites / 316 tests passed / 0 failed / 0 skipped**, dated 2026-11-26 in `docs/evidence/P11/unit-tests-restored.txt`.
- That captured run predates the latest test files and must not be presented as the current exact count.
- Tests cover domain rules, SQLite repositories, React contexts, reader completion/navigation, random chapter, settings/reminder, app lock, authentication, notifications, sensors, badges, and formatting.
- Test database access uses an injected in-memory driver or Node disk SQLite; this does not by itself prove native Android SQLite behavior.

### CI

Latest verified GitHub Actions run:

- Run: **47151681354**
- Commit: `581abf4`
- Result: **success**
- Unit tests, TypeScript, and lint passed.
- Android export, native project generation, JDK setup, APK build, and artifact upload were **skipped** because `assets/database/ilt3.sqlite` is absent from the public GitHub checkout.

CI therefore validates the JavaScript/TypeScript quality gates but did **not** build an APK for the latest commit.

### Developer manual testing

Committed evidence records:

- An Expo Go Android emulator smoke test covering Home, chapter opening, completion/undo, Progress, and persistence after force-stop/relaunch.
- Installation and startup of an earlier ARM64 release APK on a physical Android test device (RMX2103, Android 11/API 30), with native SQLite initialization and no app crash in the captured startup log.
- Screenshots of Home, reader, random chapter, library, progress, settings, and the x86_64 SQLite failure.
- Historical physical startup evidence is startup-level; it does not prove every feature on the latest build.

### User acceptance testing

No formal UAT sessions, external participants, participant counts, or questionnaire results are documented in the repository. UAT must be marked **“belum terdokumentasi”** unless the student collects it separately.

## F. Outstanding issues and limitations

1. **Issue #13:** x86_64 Android support is not verified. Demonstrate on an ARM64 physical device.
2. **Issue #5:** redistribution rights for the ILT3 database are not established by the repository.
3. **Issues #6–#10:** native-device acceptance remains incomplete for SQLite restart persistence, notifications, shake, biometrics, and accessibility/keyboard evidence.
4. **Issue #12:** dependency advisories remain; no forced upgrade was performed.
5. **Web:** the localStorage driver supports only progress-related tables. Accounts, goals, highlights, and favorites are incomplete on web.
6. **Local accounts are not user-scoped:** progress, goals, highlights, and favorites are not partitioned by `user_id`. Do not claim multi-user data isolation.
7. **Signing:** the recorded Android release build uses a debug certificate; it is not production signing.
8. **Latest APK:** the APK in `artifacts/android/` is older than HEAD. Verify that the installed demo build matches the source being presented.
9. **No formal UAT:** automated and developer manual testing exist, but external user acceptance is not documented.
