# ChixMist API & Data Contract

ChixMist has **no custom REST API server**. The backend is Google Firebase
(project `chixmist`): Firebase Auth for identity, Firestore for data, and
Cloud Storage for profile photos. Clients talk to Firestore directly via the
Firebase SDK using real-time listeners (`onSnapshot`).

```
ESP32  --write-->  Firestore  --real-time read-->  Web dashboard
                          \----real-time read-->  Mobile app
                          \----real-time read-->  Token Renewal site
```

Anything that needs stronger guarantees than security rules (for example
redeeming an admin token without exposing a password) should be implemented as
a Firebase Cloud Function.

## Authentication

| Method | Used by | Notes |
|---|---|---|
| Email + password | Web, mobile, token renewal | Standard Firebase Auth |
| Anonymous | ESP32 device | Enabled in Auth → Sign-in method |

Every request carries a Firebase Auth ID token. `firestore.rules` decides what
a caller may read or write based on whether they are authenticated and their
`users/{uid}.role`.

Roles: `admin`, `bf_staff` (both treated as admin), `driver`.

## Collections

### `users/{uid}`
Document ID **must equal** the Firebase Auth UID.

| Field | Type | Notes |
|---|---|---|
| username | string | Usually the email |
| first_name, last_name | string | |
| contact_number | string | |
| role | string | `admin` \| `bf_staff` \| `driver` |
| created_at, updated_at | timestamp | |
| deleted | boolean | Soft delete |

### `trucks/{truckId}`
Example ID: `TRK-0587`.

| Field | Type | Notes |
|---|---|---|
| plate_number | string | |
| name | string | |
| assigned_sensors | array\<string\> | Sensor document IDs |
| monitored | boolean | At most one truck should be `true` |
| deleted | boolean | |
| created_at, updated_at | timestamp | |

### `drivers/{driverId}`
Example ID: `DRV-001` (mobile sign-up uses the Auth UID).

| Field | Type | Notes |
|---|---|---|
| name, employee_id | string | |
| assigned_truck_id | string | References `trucks/{id}` |
| user_id | string | References the Auth UID |
| phone, address, contact, id_no, email | string | |
| age | number | |
| deleted | boolean | |
| created_at, updated_at | timestamp | |

### `sensors/{sensorId}`
Example ID: `TRK-0587-S1`.

| Field | Type | Notes |
|---|---|---|
| sensor_status | string | e.g. `active` |
| assigned_truck_id | string | |
| zone | number | 1–8 |
| installation_date | timestamp | |
| deleted | boolean | |
| created_at, updated_at | timestamp | |

### `sensor_readings/{readingId}` — main IoT stream
Written by the ESP32, read by web and mobile. The apps compute THI client-side.

| Field | Type | Notes |
|---|---|---|
| truck_id | string | Must match `trucks/{id}` |
| sensor_id | string | e.g. `TRK-0587-S1` |
| zone | number | 1–8 |
| temp | double | Celsius |
| humidity | double | Relative humidity % |
| timestamp | timestamp | Firestore Timestamp; apps only show the last 24h |
| created_at | timestamp | Optional |

Typical client query (requires the `timestamp` index, created automatically):

```js
query(
  collection(db, 'sensor_readings'),
  where('timestamp', '>=', new Date(Date.now() - 24 * 60 * 60 * 1000)),
  orderBy('timestamp', 'asc')
)
```

### `warnings/{warningId}`
Alert feed. Levels follow the THI classification.

| Field | Type | Notes |
|---|---|---|
| truck_id | string | |
| trip_id | string | May be empty |
| sensor_id | string | May be empty |
| level | string | `optimal` \| `caution` \| `extreme` |
| zones_affected | array\<string\> | |
| percentage | double | |
| timestamp | timestamp | |
| created_at | timestamp | Optional |

Composite index: `truck_id ASC, timestamp DESC`.

### `events/{eventId}`
Device/system events such as automatic misting.

| Field | Type | Notes |
|---|---|---|
| truck_id | string | |
| type | string | e.g. `misting_auto` |
| duration_seconds | number | |
| timestamp | timestamp | |

Composite index: `truck_id ASC, timestamp DESC`.

### `trips/{tripId}`

| Field | Type | Notes |
|---|---|---|
| truck_id, driver_id | string | |
| start_time, end_time | timestamp | |
| chicken_count | number | |
| departure_weight, arrival_weight | number | kg |
| status | string | `active` \| `completed` \| `idle` |
| offline_data_synced | boolean | |
| deleted | boolean | |
| created_at, updated_at | timestamp | |

Composite indexes: `truck_id ASC, created_at DESC`,
`status ASC, truck_id ASC`, `truck_id ASC, status ASC`.

### `settings/{settingId}`

| Field | Type | Notes |
|---|---|---|
| thiThreshold | number | |
| lowWaterThreshold | number | |
| units, language | string | |
| notifications | boolean | |
| updated_at | timestamp | |

### `admin_tokens/{tokenId}`
Used by the Token Renewal site for instant admin sign-in. The document ID is a
48-character random hex token.

| Field | Type | Notes |
|---|---|---|
| email | string | Admin email |
| password | string | **Sensitive** — used for token sign-in |
| created_at | timestamp | |

> Security: `allow get` is public so the login screen can fetch a token by its
> unguessable ID, but `allow list` is **false** so the collection cannot be
> enumerated. Storing the password here is a known risk; the recommended
> long-term fix is to redeem tokens through a Cloud Function.

### `offline_queue/{queueId}`
Reserved for ESP32 offline buffering. Admin-only.

## Security rules summary

| Collection | Read | Write |
|---|---|---|
| users | auth, admin or self | create self as `driver`; update self/admin; delete admin |
| admin_tokens | `get` public (no `list`) | admin |
| trucks | auth | admin |
| drivers | auth | admin or self |
| sensors | auth | admin |
| sensor_readings | auth | create auth (device), delete admin |
| trips | auth | admin |
| events | auth | create auth, delete admin |
| warnings | auth | admin |
| settings | auth | admin |
| offline_queue | admin | admin |

Deploy rules and indexes:

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

## THI (Temperature-Humidity Index)

```
THI = (1.8 * T + 32) - ((0.55 - 0.0055 * RH) * (1.8 * T - 26.8))
```

| THI | Classification |
|---|---|
| < 26 | optimal |
| 26 – 29 | caution |
| > 29 | extreme |

Implemented in `src/utils/thi.js` (web) and `mobile/src/utils/thi.js`.

## Devices (ESP32)

The device writes `sensor_readings` via the Firestore REST `:commit` endpoint
using an anonymous Auth ID token. See
[`../firmware/README.md`](../firmware/README.md) and
[`CHIXMIST_IOT_CONNECTION_GUIDE_v1.0.txt`](CHIXMIST_IOT_CONNECTION_GUIDE_v1.0.txt).
