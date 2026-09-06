// ============================================
// Seed Script — ChixMist Dashboard
// Run: npm run seed
// ============================================

import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { initializeApp } from 'firebase/app'
import { getFirestore, collection, doc, setDoc, serverTimestamp } from 'firebase/firestore'

// Load .env from project root
const __dirname = dirname(fileURLToPath(import.meta.url))
const envPath = join(__dirname, '..', '.env')
const envFile = readFileSync(envPath, 'utf-8')
const env = {}
for (const line of envFile.split('\n')) {
  const trimmed = line.trim()
  if (!trimmed || trimmed.startsWith('#')) continue
  const [key, ...val] = trimmed.split('=')
  env[key.trim()] = val.join('=').trim()
}

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

console.log(`Connecting to project: ${firebaseConfig.projectId}`)

const app = initializeApp(firebaseConfig)
const db = getFirestore(app)

const TRUCKS = [
  { id: 'TRK-0587', plate_number: 'TRK-0587', name: 'Eagle 1' },
  { id: 'TRK-0123', plate_number: 'TRK-0123', name: 'Eagle 2' },
  { id: 'TRK-0456', plate_number: 'TRK-0456', name: 'Eagle 3' },
  { id: 'TRK-0789', plate_number: 'TRK-0789', name: 'Eagle 4' },
  { id: 'TRK-0341', plate_number: 'TRK-0341', name: 'Falcon 1' },
]

const DRIVERS = [
  { id: 'DRV-001', name: 'Juan Dela Cruz', employee_id: 'DRV-001', assigned_truck_id: 'TRK-0587' },
  { id: 'DRV-002', name: 'Maria Santos', employee_id: 'DRV-002', assigned_truck_id: 'TRK-0123' },
  { id: 'DRV-003', name: 'Mark Reyes', employee_id: 'DRV-003', assigned_truck_id: 'TRK-0456' },
  { id: 'DRV-004', name: 'Pedro Santos', employee_id: 'DRV-004', assigned_truck_id: 'TRK-0789' },
  { id: 'DRV-005', name: 'Christian Bautista', employee_id: 'DRV-005', assigned_truck_id: 'TRK-0341' },
]

const SENSORS = []
for (const truck of TRUCKS) {
  for (let zone = 1; zone <= 4; zone++) {
    SENSORS.push({
      id: `${truck.id}-S${zone}`,
      sensor_status: 'active',
      assigned_truck_id: truck.id,
      zone,
    })
  }
}

function randomBetween(min, max) { return Math.random() * (max - min) + min }

function generateReadings() {
  const readings = []
  const now = Date.now()
  for (const truck of TRUCKS) {
    for (let zone = 1; zone <= 4; zone++) {
      // Generate readings every 15 seconds for the last 2 hours
      for (let i = 0; i < 480; i++) {
        const temp = randomBetween(25, 38)
        const humidity = randomBetween(40, 85)
        readings.push({
          id: `${truck.id}-Z${zone}-R${i}`,
          sensor_id: `${truck.id}-S${zone}`,
          truck_id: truck.id,
          zone,
          temp: Math.round(temp * 10) / 10,
          humidity: Math.round(humidity * 10) / 10,
          timestamp: new Date(now - (480 - i) * 15000),
        })
      }
    }
  }
  return readings
}

function generateWarnings() {
  const warnings = []
  const now = Date.now()
  const levels = ['optimal', 'caution', 'extreme']
  for (let i = 0; i < 20; i++) {
    const truck = TRUCKS[Math.floor(Math.random() * TRUCKS.length)]
    const level = levels[Math.floor(Math.random() * levels.length)]
    warnings.push({
      id: `WRN-${i}`,
      trip_id: '',
      truck_id: truck.id,
      sensor_id: `${truck.id}-S${Math.ceil(Math.random() * 4)}`,
      level,
      zones_affected: [Math.ceil(Math.random() * 4)],
      percentage: Math.round(randomBetween(10, 100)),
      timestamp: new Date(now - Math.random() * 86400000),
    })
  }
  return warnings
}

function generateTrips() {
  const trips = []
  const statuses = ['active', 'completed', 'completed', 'completed', 'idle']
  const farm = ['Farm A', 'Farm B', 'Farm C', 'Farm D']
  const destination = ['Processing Plant', 'Market', 'Slaughterhouse']
  const origin = ['Hatchery', 'Grow-out Farm', 'Farm B', '']
  const now = Date.now()
  for (let i = 0; i < 8; i++) {
    const truck = TRUCKS[i % TRUCKS.length]
    const driver = DRIVERS[i % DRIVERS.length]
    trips.push({
      id: `TRIP-${i}`,
      truck_id: truck.id,
      driver_id: driver.id,
      start_time: new Date(now - Math.random() * 86400000 * 3),
      end_time: Math.random() > 0.3 ? new Date(now - Math.random() * 86400000) : null,
      chicken_count: Math.floor(randomBetween(500, 2000)),
      departure_weight: Math.round(randomBetween(1000, 3000)),
      arrival_weight: Math.round(randomBetween(900, 2800)),
      farm_start: farm[i % farm.length],
      destination: destination[i % destination.length],
      previous_origin: origin[i % origin.length],
      created_by: 'admin-001',
      created_by_name: 'Ronaldo Palos',
      status: statuses[i % statuses.length],
      offline_data_synced: true,
    })
  }
  return trips
}

async function seed() {
  console.log('Seeding trucks...')
  for (const t of TRUCKS) {
    await setDoc(doc(db, 'trucks', t.id), {
      plate_number: t.plate_number,
      name: t.name,
      assigned_sensors: SENSORS.filter(s => s.assigned_truck_id === t.id).map(s => s.id),
      monitored: t.id === 'TRK-0587',
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
      deleted: false,
    })
  }

  console.log('Seeding drivers...')
  for (const d of DRIVERS) {
    await setDoc(doc(db, 'drivers', d.id), {
      name: d.name,
      employee_id: d.employee_id,
      assigned_truck_id: d.assigned_truck_id,
      user_id: '',
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
      deleted: false,
    })
  }

  console.log('Seeding sensors...')
  for (const s of SENSORS) {
    await setDoc(doc(db, 'sensors', s.id), {
      sensor_status: s.sensor_status,
      assigned_truck_id: s.assigned_truck_id,
      zone: s.zone,
      installation_date: serverTimestamp(),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
      deleted: false,
    })
  }

  console.log('Generating sensor readings (this may take a moment)...')
  const readings = generateReadings()
  // Batch writes — Firestore supports max 500 per batch
  for (let i = 0; i < readings.length; i += 500) {
    const batch = readings.slice(i, i + 500)
    await Promise.all(batch.map(r =>
      setDoc(doc(db, 'sensor_readings', r.id), {
        sensor_id: r.sensor_id,
        truck_id: r.truck_id,
        zone: r.zone,
        temp: r.temp,
        humidity: r.humidity,
        timestamp: r.timestamp,
        created_at: serverTimestamp(),
      })
    ))
    process.stdout.write(`  Wrote ${Math.min(i + 500, readings.length)}/${readings.length} readings\r`)
  }
  console.log('\nDone with readings.')

  console.log('Seeding warnings...')
  for (const w of generateWarnings()) {
    await setDoc(doc(db, 'warnings', w.id), {
      trip_id: w.trip_id,
      truck_id: w.truck_id,
      sensor_id: w.sensor_id,
      level: w.level,
      zones_affected: w.zones_affected,
      percentage: w.percentage,
      timestamp: w.timestamp,
      created_at: serverTimestamp(),
    })
  }

  console.log('Seeding trips...')
  for (const t of generateTrips()) {
    await setDoc(doc(db, 'trips', t.id), {
      truck_id: t.truck_id,
      driver_id: t.driver_id,
      start_time: t.start_time,
      end_time: t.end_time,
      chicken_count: t.chicken_count,
      departure_weight: t.departure_weight,
      arrival_weight: t.arrival_weight,
      farm_start: t.farm_start,
      destination: t.destination,
      previous_origin: t.previous_origin,
      created_by: t.created_by,
      created_by_name: t.created_by_name,
      status: t.status,
      offline_data_synced: t.offline_data_synced,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
      deleted: false,
    })
  }

  console.log('Seeding admin user...')
  await setDoc(doc(db, 'users', 'admin-001'), {
    username: 'admin@chixmist.com',
    first_name: 'Ronaldo',
    last_name: 'Palos',
    contact_number: '09061234567',
    role: 'admin',
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
    deleted: false,
  })

  console.log('✅ Seed complete!')
  console.log(`   ${TRUCKS.length} trucks, ${DRIVERS.length} drivers, ${SENSORS.length} sensors`)
  console.log(`   ${readings.length} sensor readings, 20 warnings, 8 trips`)
}

seed().catch(console.error)
