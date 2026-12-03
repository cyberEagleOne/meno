# Meno

Meno is an Android-first, offline-first Bible reading and reading-progress app built with Expo, React Native, TypeScript, Expo Router, and Expo SQLite. It has no Meno backend, no cloud database, and no cloud synchronization. Bible content and user data are stored locally on the device.

Meno is designed for readers who want to resume a reading habit with a calm interface and low-pressure progress feedback. Its original MVP was a Bible reader plus persistent reading progress. The current implementation also includes a date-keyed offline Daily Verse, random-chapter navigation, a daily reminder, haptic feedback, app lock, local accounts, verse highlights and favorites, a daily reading goal, a spotlight onboarding tour, and badges/progress polish.

## Current project facts

- App/package version: `1.0.0` (`package.json` / `app.json`).
- Default branch: `master`.
- Verified HEAD for this documentation update: `581abf4` (`fix: resolve tsc and expo lint errors for CI`).
- Only the `master` and `feat/assignment-completion` branches are present; no release tags or `v1.0` release exist.
- Repository test files: **34** Jest test files at the verified HEAD.
- Last captured full local test result: **26 suites / 316 tests passed / 0 failed / 0 skipped**, dated 2026-11-26 in `docs/evidence/P11/unit-tests-restored.txt`. That captured run predates the latest test files and is not claimed as the current exact count.
- Latest verified GitHub Actions run: [47151681354](https://github.com/cyberEagleOne/meno/actions/runs/47151681354) on `581abf4`, conclusion **success**. Unit tests, TypeScript, and lint passed. Android export, native prebuild, APK build, and artifact upload were skipped because the ILT3 database is absent from the public GitHub checkout.
- GitHub Issue tracker: 13 Issues, five labeled `bug`. Issues #3, #4, #16, and #17 are closed; #16 and #17 are historical records of defects fixed in `db4063f`. Issue #13 (x86_64 SQLite packaging/runtime failure) remains open.

## Features implemented

- Browse the 66 Bible books and 1,189 chapters and read chapter text from a local ILT3 SQLite asset.
- Resume the last-read location, including saved scroll position, and track completed chapters and distinct reading days in local SQLite.
- Show a date-keyed Daily Verse selected entirely from the local ILT3 database; this is an offline feature and does not require a REST API or internet connection.
- Open a random chapter from the Home card, the dedicated screen, or a supported shake gesture.
- Configure a daily local reminder with a user-selected time.
- Mark individual verses as read/highlighted and save favorite verses locally.
- Set a daily reading goal with a reflection note; Home shows the active goal and today’s progress.
- Use a guided spotlight onboarding tour on Home and Progress.
- Optionally protect the app with device authentication and a 10-minute background grace period.
- Review reading progress, habit-tree milestones, testament progress, and collectible badges.
- Create a local account with sign-up, login, and logout. Accounts are stored only in the app’s local SQLite database; no server account or cloud sync exists.

Implementation does not by itself mean every feature has passed full device acceptance. The [MVP checklist](checklist_mvp.md), [Android demo guide](docs/ANDROID_DEMO_GUIDE.md), and [P13 project review](docs/P13_PROJECT_REVIEW.md) distinguish automated coverage, developer manual testing, and outstanding verification.

## Architecture

Meno uses a practical layered structure:

```text
Screen → Context → Repository → SQLite Driver → Database
```

- `src/app/` — Expo Router screens and navigation.
- `src/components/ui/` — reusable UI components, cards, forms, modals, icons, and mascot.
- `src/data/` — React contexts, repositories, SQLite drivers, database setup, and Bible metadata.
- `src/domain/` — pure business rules, validation, progress calculations, badges, and types.
- `src/services/` — device and application services such as notifications, device authentication, sensors, vibration, and logging.
- `src/theme/` — colours, fonts, spacing, and design tokens.
- `src/utils/` — small helper functions.
- `assets/` — database asset, images, icons, splash assets, mascot artwork, and branding.

Full details are in [P12 Code Architecture](docs/P12_CODE_ARCHITECTURE.md).

## Local databases

Meno uses two SQLite databases:

1. **`ilt3`** — a read-only Bible database imported from `assets/database/ilt3.sqlite`. It stores book metadata, translation metadata, and verse text. The app validates 66 books and 1,189 chapters at startup.
2. **`meno.db`** — the writable application database. It stores reading progress, reading days, the reading goal, app settings, local accounts, verse highlights, favorites, and chapter verse totals.

There is no cloud database and no Meno-owned backend API.

## Device integrations

| Integration | Package / API | Use |
|---|---|---|
| Device authentication | `expo-local-authentication` | App Lock with biometrics or device PIN/pattern/password |
| Local notifications | `expo-notifications` | Daily reading reminder and test notification |
| Motion sensor | `expo-sensors` Accelerometer | Shake gesture for random chapter selection |
| Vibration | React Native `Vibration` | Short feedback when a chapter is newly completed |
| App lifecycle | React Native `AppState` | Re-lock after the grace period and refresh Daily Verse after resume |
| Android back handling | React Native `BackHandler` | Return from the reader to chapter selection |
| Accessibility | React Native `AccessibilityInfo` | Reduce-motion handling |

## Stack

| Layer | Implementation |
|---|---|
| Framework | Expo SDK 57 / React Native 0.86 |
| Language | TypeScript |
| Navigation | Expo Router |
| Local persistence | Expo SQLite; two local databases as described above |
| Tests | Jest with `jest-expo` |

Cloud accounts/sync, a Meno backend, social features, audio, monetization, and user-facing translation switching are outside the current MVP scope.

## ILT3 database prerequisite

The app expects an authorized local copy of `assets/database/ilt3.sqlite`. The tracked `.gitignore` excludes `assets/database/*.sqlite`; the file is not present in a fresh public clone or the GitHub Actions runner.

- The Bible reader and offline Daily Verse need that asset to initialize.
- Do not create a substitute database or commit/upload the ILT3 file.
- The repository does not establish redistribution rights. Confirm those rights before distributing an app bundle containing the database.
- Verify the file is ignored with `git check-ignore assets/database/ilt3.sqlite` before staging files.

## Run locally

Prerequisites: Node.js 22, npm, and an authorized local ILT3 database at the path above.

```bash
npm ci
npx expo start
```

Use Expo Go on a compatible device, or start an Android emulator and press `a` in the Expo terminal. For a native Android build, Android SDK tooling and JDK 17 are also required:

```bash
npm run android
```

Other available scripts:

```bash
npm run ios    # iOS native build, if the local environment supports it
npm run web    # web preview; not a full feature-equivalent target
```

Detailed setup and database prerequisites are in [HowToRun.md](HowToRun.md).

## Verify

```bash
npm test -- --runInBand
npx tsc --noEmit
npm run lint
git diff --check
```

CI uses Node 22; match that version locally for reproducibility. The last captured full run recorded 26 suites / 316 tests, but the repository now contains 34 test files; do not present the old count as the current exact result without running the current suite. The database-dependent tests use injected or disk-backed SQLite drivers and do not by themselves prove native Android SQLite behavior.

## Known limitations and demo notes

- **Issue #13 remains open.** The verified release build is ARM64-only. Use an ARM64 Android phone for the demonstration; x86_64 emulator support is not verified.
- **Do not demo the web build as feature-equivalent.** `src/data/sqliteDriver.web.ts` is a partial localStorage fallback for progress data only. Local accounts, goals, highlights, favorites, and app settings are incomplete on web.
- **Local accounts are not cloud accounts.** Progress, goals, highlights, and favorites are not partitioned per `user_id`; do not claim multi-user data isolation.
- **Creating a new local account clears previous reading data.** `signUpAccount()` calls `resetUserReadingData()`. Use the prepared demo account during the presentation.
- **Verify the installed APK matches the presented source.** The APK in `artifacts/android/` is older than the verified HEAD. Do not rebuild during the demo; confirm the installed build beforehand.
- **Pre-check native features:** notification permission, app-lock biometric/PIN, and shake sensor. Issues #6–#10 remain open for fuller device acceptance.
- **Do not distribute the ILT3 database publicly.** Redistribution rights are unresolved (Issue #5).
- **The recorded Android release build uses a debug certificate**, not production signing.

## CI

The workflow in `.github/workflows/android-ci.yml` runs on selected pushes and pull requests.

- It runs `npm test`, TypeScript, and lint on Node 22.
- It checks for `assets/database/ilt3.sqlite`.
- Android export, native project generation, Gradle ARM64 APK build, and artifact upload run only when the database is present.
- No deployment or publication step is configured.
- The latest verified run `47151681354` passed tests, TypeScript, and lint, but skipped the Android build steps because the public runner did not have the ILT3 asset.

A successful CI conclusion therefore does not always mean an APK was built.

## Project documentation

- [How to run](HowToRun.md)
- [MVP acceptance checklist](checklist_mvp.md)
- [P12 Code Architecture](docs/P12_CODE_ARCHITECTURE.md)
- [P13 Project Review](docs/P13_PROJECT_REVIEW.md)
- [P14 Final Presentation](docs/P14_FINAL_PRESENTATION.md)
- [Architecture notes](docs/ARCHITECTURE.md)
- [Testing evidence](docs/TESTING.md)
- [P11 audit and Issue inventory](docs/P11_AUDIT_REPORT.md)
- [P12 security risk report](docs/P12_SECURITY_RISK_REPORT.md)
- [P11/P12 evidence guide](docs/P11_P12_EVIDENCE_GUIDE.md)
- [CI/CD](docs/CI_CD.md)
- [Android demo guide](docs/ANDROID_DEMO_GUIDE.md)
- [Issue tracker](docs/ISSUE_TRACKER.md)
- [Security audit](docs/SECURITY_AUDIT.md)
- [Development progress](docs/DEVELOPMENT_PROGRESS.md)
- [V1.1 roadmap](docs/V1_1_ROADMAP.md) (planning document, not a release)
