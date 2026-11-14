# ChixMist 2026

Real-time Temperature-Humidity Index (THI) monitoring for poultry transport
trucks: an ESP32 sensor gateway, a web dashboard, a driver mobile app, and a
small admin token-renewal site — all backed by Google Firebase.

## Architecture

```
[SHT30/SHT31 x1..8] -> [TCA9548A mux] -> [ESP32]
                                             |
                                             | anonymous auth + Firestore write
                                             v
                                   [Firebase Firestore]
                                   project: chixmist
                                             |
                    onSnapshot() (real time) |
             +-------------------+-----------+-------------------+
             |                   |                               |
             v                   v                               v
     [Web dashboard]       [Mobile app]                 [Token renewal]
```

The device never talks to the web or mobile app directly. Every client reads
the same Firestore collections in real time. Full contract:
[`docs/API.md`](docs/API.md).

## Repository layout

| Path | What it is |
|---|---|
| `src/` | Web dashboard (React 18 + Vite + Tailwind + Recharts) |
| `mobile/` | Driver mobile app (React Native / Expo SDK 51) |
| `token-renewal/` | Admin access-token renewal site (Vite) |
| `firmware/` | ESP32 sketch + wiring notes |
| `scripts/` | Firestore seed scripts |
| `docs/` | API contract, IoT guide, project overview |
| `legacy-dashboard/` | Original static HTML/CSS/JS dashboard (not deployed) |
| `firestore.rules`, `firestore.indexes.json`, `storage.rules` | Backend security + indexes |

## Tech stack

- **Web:** React 18, Vite 5, Tailwind 3, React Router 6, Recharts, Firebase 10
- **Mobile:** React Native 0.74, Expo 51, React Navigation 6, Firebase 10
- **Backend:** Firebase Auth, Firestore, Cloud Storage, security rules
- **Device:** ESP32, TCA9548A, SHT30/SHT31, ArduinoJson
- **Hosting:** Vercel (two projects: `chixmist` and `token-renewal`)

## Quick start

### Web dashboard

```bash
npm install
cp .env.example .env      # then fill in the 6 VITE_FIREBASE_* values
npm run dev               # http://localhost:5173
npm run build
```

### Mobile app

```bash
cd mobile
npm install
npx expo start            # open with Expo Go (SDK 51)
# If you need the native Android project: npx expo prebuild
```

### Token renewal site

```bash
cd token-renewal
npm install
cp .env.example .env      # same 6 VITE_FIREBASE_* values
npm run dev
```

### Firestore rules, indexes, storage

```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules,firestore:indexes,storage
```

### Seed demo data (optional)

```bash
npm run seed              # trucks, drivers, sensors, readings, trips
npm run seed:admins       # admin accounts (set ADMIN_DEFAULT_PASSWORD first)
```

### Device

See [`firmware/README.md`](firmware/README.md). You need Anonymous sign-in
enabled in Firebase Authentication.

### Verify data access

```bash
node mobile/audit_firestore.mjs
```

## Environment variables

All web clients use the same Firebase web config:

```
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
```

`.env` files are gitignored. Set these in both Vercel projects (Production).

## Deployment

- **Web** → Vercel project `chixmist` (root = repository root).
- **Token renewal** → Vercel project `token-renewal` (root = `token-renewal/`).
- **Rules/indexes** → `firebase deploy --only firestore:rules,firestore:indexes,storage`.
- **Mobile** → build with EAS or `npx expo run:android`.

## Security

- Never commit `.env`, `secrets.h`, keystores, or service-account JSON.
- The Firebase web API key is a **public client key**; access control comes from
  `firestore.rules`. Restrict the key in Google Cloud Console and consider App
  Check.
- `admin_tokens` stores a password used for instant sign-in. This is a known
  risk; prefer redeeming tokens through a Cloud Function. Collection listing is
  disabled.
- Change the seeded admin password after first login.

## Documentation

- [`docs/API.md`](docs/API.md) — collections, fields, rules, THI
- [`docs/Chixmist_Detailed_Overview1.0.txt`](docs/Chixmist_Detailed_Overview1.0.txt) — project overview
- [`docs/CHIXMIST_IOT_CONNECTION_GUIDE_v1.0.txt`](docs/CHIXMIST_IOT_CONNECTION_GUIDE_v1.0.txt) — hardware + firmware guide
