# Meno

**Meno** is an Android-first Bible reading and habit-tracking app built with **Expo (SDK 57), React Native, TypeScript, Expo Router, Expo SQLite, and Supabase REST API**. Bible content and reading progress work offline-first via local SQLite, while **Reading Notes (`reading_notes`)** and **Account Sign Up / Login (`users`)** sync online to Supabase with local SQLite cache fallback.

## Key Features

- **Offline Bible Reader (ILT3):** Browse 66 books and 1,189 chapters from a local SQLite database, with adjustable font sizes and automatic scroll-position resume.
- **Verse Tracking & Favorites:** Tap verses to mark them as read, or star (`★`) favorite verses.
- **Daily Verse & Random Chapter:** Offline date-keyed Daily Verse (jumps directly to the verse) and a Random Chapter picker with shake-gesture support.
- **Progress, Habit Tree & Badges:** Track completed chapters, reading days, 6 Habit Tree growth stages, and 9 collectible badges.
- **Online Reflection Notes (Supabase CRUD):** Create (`POST`), Read (`GET`), Update (`PATCH`), and Delete (`DELETE`) Bible reading notes synced to Supabase PostgreSQL, with local SQLite cache fallback when offline.
- **Online Account & Local Session:** Sign Up and Login synced to Supabase (`users` table) with offline fallback for previously signed-in accounts.
- **Daily Goals, Reminders & App Lock:** Set daily chapter goals with commitment notes (shown on Home), schedule local daily notifications, and protect access with device biometrics/PIN.
- **Guided Onboarding:** Interactive spotlight tour across Home and Progress for new users.

## Tech Stack & Architecture

```text
Screen (src/app) → Context (src/data) → Repository & Domain (src/data, src/domain) → SQLite (ilt3 + meno.db)
```

- **`src/app/`** — Expo Router screens (Home, Library, Progress, Reader, Settings, Random Chapter).
- **`src/components/ui/`** — Reusable UI components, cards, modals, mascot, and spotlight tour.
- **`src/data/`** — React contexts, SQLite drivers (`expo-sqlite`), repositories, and Bible metadata.
- **`src/domain/`** — Pure business rules, input validation, progress calculations, and badge logic.
- **`src/services/`** — Device integrations: biometrics (`expo-local-authentication`), notifications (`expo-notifications`), shake sensor (`expo-sensors`), vibration, and logging.

### Local Databases

1. **`ilt3` (`assets/database/ilt3.sqlite`)** — Read-only bundled Bible database (excluded from git; must be placed locally before running or building).
2. **`meno.db`** — Writable local SQLite database for reading progress, goals, highlights, favorites, local accounts, and settings.

- **Online Backend:** **Supabase** (`reading_notes` & `users` tables via PostgREST — schema in `supabase/schema.sql`, credentials in `.env` from `.env.example`).

## Run Locally

Prerequisites: **Node.js 22**, **npm**, an authorized local copy of `assets/database/ilt3.sqlite`, and a `.env` file (copied from `.env.example`) with your Supabase URL and publishable/anon key.

```bash
npm ci
npx expo start
```

For a native Android build (requires Android SDK & JDK 17):

```bash
npm run android
```

## Verify

```bash
npm test -- --runInBand   # 36 test suites / 350 tests passing
npx tsc --noEmit          # TypeScript check
npm run lint              # ESLint (expo lint)
```

## Notes & Documentation

- **Platform target:** Android ARM64 (emulator `x86_64` SQLite issue is tracked in Issue #13; web build is a partial preview only).
- **Presentation & Reports:** [Final Presentation (MD)](docs/P14_FINAL_PRESENTATION.md) · [Presentation Slides (PDF)](docs/evidence/Meno%20%E2%80%94%20Presentasi%20Akhir%20(Lengkap).pdf) · [Architecture](docs/P12_CODE_ARCHITECTURE.md) · [How to Run](HowToRun.md) · [Testing](docs/TESTING.md)
