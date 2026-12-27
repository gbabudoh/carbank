# CarBank

A video-first used-car marketplace for Nigeria. Every listing requires a
VIN and two guided walkaround videos, and buyers can start a live video
inspection with the seller — the aim being to remove the photo-doctoring
and ghost-listing problems that dominate the market.

## Stack

- **mobile/** — React Native (Expo SDK 52, Expo Router, TypeScript)
- **backend/** — Node + Express + TypeScript, PostgreSQL via Prisma
- **Media** — MinIO / S3-compatible storage, presigned uploads
- **Calls** — LiveKit
- **Payments** — Paystack and Flutterwave

## Features

- Vertical browse feed, ranked by a weighted score (freshness, trust,
  engagement, seller tier) multiplied by buyer proximity
- VIN validation, hashing and duplicate-listing prevention
- Two-video listings: exterior/engine and interior/AC
- Live video inspection calls with LiveKit access tokens
- Structured message drops between buyer and seller
- Tokunbo / Nigerian-used / Brand-new and Custom Duty Paid filters
- Full Nigerian location hierarchy: 37 states, 774 LGAs, free-text area

## Getting started

### Backend

```bash
cd backend
npm install
cp .env.example .env     # fill in your own values
npx prisma db push
npm run db:seed          # optional demo data
npm run dev
```

### Admin dashboard

A private website for staff, served by the backend at `/admin`.

```bash
cd backend
npm run admin:build
npm run admin:owner -- you@example.com "Your Name"   # prints a temporary password
```

Then open <http://localhost:3000/admin>. Staff accounts are separate from app
accounts, and signing in needs a code from an authenticator app. The source is
in `backend/admin/` (pages) and `backend/src/admin/` (server).

### Mobile

```bash
cd mobile
npm install
cp .env.example .env     # optional; sensible local defaults otherwise
npx expo start
```

Press `w` for web, `a` for Android, `i` for iOS.

To put it online and build the app for a phone, see [DEPLOY.md](DEPLOY.md).

## Configuration

Secrets live in `backend/.env` (never committed — see `.env.example` for
the required keys): database URL, JWT secret, LiveKit API key/secret,
Paystack and Flutterwave secret keys, and S3/MinIO credentials.

`mobile/.env` holds only `EXPO_PUBLIC_*` values. These are inlined into
the client bundle, so they must be publishable keys and host names only —
never secret keys.

## Notes

- The LGA dataset in `mobile/constants/nigeria.ts` was transcribed from
  general knowledge. Counts are verified (37 states / 774 LGAs) but
  spellings vary between sources — verify against INEC or NBS before
  relying on it officially.
- Listings stay inactive until payment is confirmed by webhook. The seed
  script sets `isActive` directly so the demo feed is populated.
