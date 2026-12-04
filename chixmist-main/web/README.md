# ChixMist Web Dashboard

Next.js website for ChixMist (proposal Section 3.3, screens on pages 46–48), with Supabase as the database.

Pages: **Dashboard**, **THI Monitoring**, **Alerts**, **Trips**, **Drivers**, **Settings**, plus Login.
It updates live through Supabase Realtime, has a dark/light theme, and works on phone screens.

## 1. Create the Supabase database
1. Create a project at https://supabase.com.
2. Open **SQL Editor → New query**, paste everything from `supabase/schema.sql`, and click **Run**.
3. Open **Authentication → Sign In / Providers → Email**. For a class project you can turn **Confirm email** off, so new accounts can sign in straight away.

### Default admin account
In **SQL Editor → New query**, paste everything from `supabase/seed-admin.sql` and click **Run**. This creates:

| Email | Password |
|---|---|
| `admin@chixmist.com` | `ChixMist@2026` |

**Change the password right after your first sign-in** (Settings → Change Password). Anyone who can see this repo can see the default password.
To use a different email or password, edit the two values at the top of `seed-admin.sql` before running it.

## 2. Run it on your PC
```
cd web
copy .env.example .env.local      (then fill in the 3 values from Supabase → Project Settings → API)
npm install
npm run dev
```
Open http://localhost:3000 and sign in with the default admin (see above). In **Settings → Add Truck**, add `TRK-0123`. Click **Device key** to get the upload URL and key for the controller.

## 3. Deploy on Vercel
1. Push the repo to GitHub.
2. In Vercel, click **Add New → Project**, import the repo, and set **Root Directory** to `web`.
3. Add these environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
4. Click **Deploy**. If you skip step 3, the build stops with a "Missing environment variable" message. Add the variables and click **Redeploy**.
5. In Supabase **Authentication → URL Configuration**, set **Site URL** to your Vercel URL.
6. Open the Vercel URL and sign in as `admin@chixmist.com`.

## Roles
| Role | Can do |
|---|---|
| admin | Everything: add trucks, see and rotate device keys, add drivers, assign trucks, change roles |
| operator | See all trucks; add, edit and end trips; mark alerts read |
| driver | See only their assigned truck (read-only) |

New sign-ups start as **driver**. An admin can add accounts from **Drivers → Add Driver**.

## Online status and remote pump control
- The controller checks in every ~15 s. The header and dashboard show **Online** (green) and pop up a notice when it connects or drops off (no check-in for 60 s means Offline).
- **Settings → Pump Controls**: admins can turn each pump on or off (OFF also works while automatic misting is running), or turn everything off. The command reaches the truck on its next check-in, and the button shows *Sending…* until the controller confirms it. Operators and drivers can view device state but can't control pumps.
- Already set up the database before this feature? Run `supabase/schema.sql` again. It's safe to re-run and updates the `device_status` and `commands` tables/policies.

## Device upload API (for the main controller, phase 4)
```
POST https://<your-site>/api/ingest?boot=<boot id>&up=<uptime s>
Authorization: Bearer <truck device key>
Content-Type: text/plain

<lines from /queue.jsonl, unchanged>
```
- It accepts the records the firmware already queues: `reading`, `warning`, `mist`, `auto`, `manual`, `node`, `system`, `boot` and `settings`.
- Re-sending the same lines is safe because duplicates are ignored. Only advance `/queue.idx` after an HTTP 200.
- The response is `{"ok":true,"readings":n,"events":n,"skipped":n,"time":<server unix s>}`. Use `time` to set the clock (`timeSetEpoch`).
- Records with `"ts":0` (clock not set yet) are timed from `boot`/`up` against the query parameters.
- Each reading is linked automatically to the trip that was running at that time.

Quick test without hardware:
```
curl -X POST https://<your-site>/api/ingest -H "Authorization: Bearer <key>" --data-binary "{\"type\":\"reading\",\"ts\":0,\"boot\":1,\"up\":10,\"zone\":1,\"t\":31.5,\"h\":72,\"thi\":30.04,\"class\":\"Extreme\"}"
```

## How the dashboard maps to the proposal
- THI = Tdb − (0.31 − 0.31·RH)(Tdb − 14.4). Optimal < 26, Caution 26–29, Extreme > 29 (Table 3).
- Truck status depends on how many zones have THI ≥ 26: 0–1 is Optimal, 2 is Caution, 3 or more is Extreme (Section 3.3.1).
- Alerts: Critical = Extreme warnings, Warning = Caution warnings, Info = everything else.
- A zone with no reading for 120 s shows as offline. Change this with `ZONE_STALE_S` in `src/lib/thi.ts`.
