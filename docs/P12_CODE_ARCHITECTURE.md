# P12 — Code Architecture

| Field | Value |
|---|---|
| Project | Meno |
| Document status | Final documentation for university demonstration |
| Verified HEAD | `581abf4` (`fix: resolve tsc and expo lint errors for CI`) |
| Stack | Expo SDK 57, React Native 0.86, TypeScript, Expo Router, Expo SQLite |

> This document describes the implementation that exists in the repository. It does not propose a new architecture and does not claim a backend, cloud database, or cloud account system.

## 1. Architecture overview

Meno is an offline-first Android application. Screens are built with Expo Router and React Native. Persistent data is stored locally with Expo SQLite. There is no Meno-owned backend API and no cloud synchronization.

The code is organised by responsibility:

| Folder | Responsibility |
|---|---|
| `src/app/` | Expo Router routes, screen layouts, navigation, and screen-level composition |
| `src/components/ui/` | Reusable visual components, modals, cards, icons, mascot, form controls |
| `src/data/` | React contexts, repositories, SQLite drivers, database setup, canon/Bible metadata |
| `src/domain/` | Pure business rules, validation, progress calculations, badges, types |
| `src/services/` | Device and application services: notifications, device authentication, sensors, vibration, logging |
| `src/theme/` | Colours, fonts, spacing, radii, and shared design tokens |
| `src/utils/` | Small pure helpers such as number and percentage formatting |
| `assets/` | Bible database asset, images, icons, splash assets, mascot artwork, and branding |

This is a practical layered structure, not a claim that the project implements full Clean Architecture.

## 2. Simplified folder tree

```text
src/
├─ app/
│  ├─ _layout.tsx                    Root Stack and startup gates
│  ├─ (tabs)/
│  │  ├─ _layout.tsx                 Bottom tabs and tour provider
│  │  ├─ index.tsx                   Home
│  │  ├─ progress.tsx                Progress and badges
│  │  ├─ library.tsx                 Book selection
│  │  └─ chapters/[book].tsx         Chapter selection
│  ├─ reader/[book]/[chapter].tsx    Bible reader
│  ├─ random-chapter.tsx             Random chapter screen
│  └─ settings.tsx                   Goal, reminder, app lock, account
├─ components/ui/                    Reusable UI and modal components
├─ data/
│  ├─ *Context.tsx                   React state providers
│  ├─ *Repository.ts                 Persistence and Bible queries
│  ├─ sqlDriver.ts                   SQL boundary used by app data
│  ├─ sqliteDriver.ts                Native expo-sqlite implementation
│  ├─ sqliteDriver.web.ts            Partial localStorage fallback
│  ├─ db.ts                          Schema and user-data SQL
│  ├─ canonicalBooks.ts              Canonical book metadata
│  └─ canonicalBible.ts              Metadata-only Bible used for navigation
├─ domain/                           Pure rules and validation
├─ services/                         Device and application services
├─ theme/colors.ts                   Design tokens
└─ utils/formatters.ts               Formatting helpers
```

## 3. Mermaid architecture diagram

```mermaid
flowchart TD
    User[User] --> Screens[Screens and navigation<br/>src/app]
    Screens --> UI[Reusable UI<br/>src/components/ui]
    Screens --> Contexts[React contexts<br/>src/data]
    Screens --> Services[Application and device services<br/>src/services]

    Contexts --> Domain[Pure domain rules<br/>src/domain]
    Contexts --> Repositories[Repositories<br/>src/data]
    Repositories --> Domain
    Repositories --> Driver[SQL driver boundary<br/>src/data/sqlDriver.ts]
    Driver --> AppDB[(meno.db<br/>writable application data)]

    Repositories --> BibleRepo[Bible repository<br/>src/data/bibleRepository.ts]
    BibleRepo --> BibleDB[(ilt3<br/>read-only Bible asset)]

    Services --> Device[Device APIs<br/>biometrics, notifications,<br/>accelerometer, vibration, AppState]
    Screens --> Theme[Theme tokens<br/>src/theme]
```

## 4. Data flow

The normal application data flow is:

```text
Screen → Context → Repository → SQLite Driver → Database
```

Example: completing a chapter.

1. The reader screen calls `setCompleted()` from `ProgressContext`.
2. `ProgressContext` calls `markCompleted()` in `src/data/db.ts`.
3. `db.ts` executes parameterised SQL through the installed `SqlDriver`.
4. The native driver uses `expo-sqlite` to write to `meno.db`.
5. The context updates in-memory React state so the UI reflects the change.

The Bible reader follows a related path:

```text
Reader screen → BibleContext → bibleRepository → expo-sqlite → ilt3 database
```

The Bible repository uses `expo-sqlite` directly because importing and opening a bundled database asset is SQLite-specific. User data uses the `SqlDriver` boundary so tests can inject an in-memory fake.

Pure calculations, such as progress totals, milestone logic, badge rules, app-lock timing, and form validation, live in `src/domain/`. This keeps them independent of React and SQLite.

## 5. The two SQLite databases

### 5.1 `ilt3` — read-only Bible database

- Imported from `assets/database/ilt3.sqlite`.
- Opened by `src/data/bibleRepository.ts`.
- Validated at startup: 66 books and 1,189 chapters.
- Stores book metadata, translation metadata, and verse text.
- Used by the Bible reader and the offline Daily Verse.
- The asset is excluded from Git by `.gitignore` and is not present in a fresh public GitHub checkout.

### 5.2 `meno.db` — writable application database

- Created and migrated by `initProgressDb()` in `src/data/db.ts`.
- Used for:
  - last read location and scroll position
  - completed chapters and reading days
  - reading goal
  - application settings, including app lock and tour completion
  - local user accounts
  - verse highlights and favorites
  - chapter verse totals
- Accessed through the `SqlDriver` abstraction in `src/data/sqlDriver.ts`.

## 6. Startup and provider initialization

`src/app/_layout.tsx` initialises the application in a fixed order:

1. Custom fonts load through `expo-font`.
2. `ProgressProvider` installs the native SQLite driver and initialises the `meno.db` schema.
3. `ProgressGate` shows loading, ready, or a retryable error screen.
4. `BibleProvider` imports/opens the ILT3 asset and validates its metadata.
5. `BibleGate` blocks the app until Bible metadata is ready.
6. `AppLockProvider` reads the saved app-lock setting and device-auth capability.
7. `AppLockGate` shows the lock screen when required.
8. `AccountProvider` loads the current local account.
9. `AccountGate` shows the local sign-in/sign-up screen when no account is signed in.
10. The root `Stack` renders the tabs, reader, random chapter, and settings screens.

This order is deliberate: database and Bible content must be ready before screens depend on them; app lock is checked before account UI; account state is available to the rest of the app.

## 7. Navigation architecture

Expo Router provides file-based navigation.

- Root `Stack`:
  - `(tabs)` — main tabbed application
  - `reader/[book]/[chapter]` — chapter reader
  - `random-chapter` — random chapter flow
  - `settings` — goals, reminders, app lock, account
- Tab navigator:
  - `index` — Home
  - `progress` — Progress
  - `library` — hidden route used for book selection
  - `chapters/[book]` — hidden route used for chapter selection

The visible tab bar has two entries: **Baca** and **Kemajuan**. Library and chapter selection are reached from Home and Progress.

## 8. Device integrations

| Integration | Package / API | Use |
|---|---|---|
| Device authentication | `expo-local-authentication` | App Lock using biometrics or the device PIN/pattern/password |
| Local notifications | `expo-notifications` | Daily reading reminder and test notification |
| Motion sensor | `expo-sensors` Accelerometer | Shake gesture for random chapter selection |
| Vibration | React Native `Vibration` | Short feedback when a chapter is newly completed |
| App lifecycle | React Native `AppState` | Re-lock after the grace period and refresh Daily Verse after resume |
| Android back handling | React Native `BackHandler` | Return from the reader to chapter selection |
| Accessibility | React Native `AccessibilityInfo` | Reduce-motion handling in completion animation |

Meno does not use a backend API, cloud authentication, cloud database, or remote Bible service.

## 9. Why this architecture was selected

- **Separation of concerns:** screens, UI components, state, persistence, pure rules, and device services have distinct locations.
- **Maintainability:** SQL and validation rules are isolated from JSX, making changes easier to locate.
- **Reusability:** buttons, cards, chips, headers, progress rings, badges, and mascot components are shared across screens.
- **Testability:** pure domain rules and the `SqlDriver` boundary allow Jest tests without a device. The production driver uses Expo SQLite; tests use an in-memory or disk-backed driver.
- **Simplicity:** the project avoids a backend, ORM, Redux, and additional architectural layers that are not needed for a student application of this size.
- **Offline suitability:** Bible content and user data remain on the device, matching the project goal of offline reading.

## 10. Web storage limitation

`src/data/sqliteDriver.web.ts` is a compatibility fallback for web preview, not a full database implementation. It stores only progress-related data in browser local storage:

- last read location
- completed chapters
- reading days

It does **not** implement local accounts, application settings, reading goals, highlights, favorites, or chapter verse totals. Therefore:

- web preview is useful for limited layout checks;
- Android is the supported demonstration target;
- web behavior must not be presented as equivalent to the Android application.

## 11. Related documents

- [README](../README.md)
- [P13 Project Review](P13_PROJECT_REVIEW.md)
- [P14 Final Presentation](P14_FINAL_PRESENTATION.md)
- [Architecture notes](ARCHITECTURE.md)
- [P12 Security Risk Report](P12_SECURITY_RISK_REPORT.md)
- [Testing](TESTING.md)
