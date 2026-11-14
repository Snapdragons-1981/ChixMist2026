// ============================================
// Admin Seeder — ChixMist Dashboard
// Creates the admin email/password accounts (+ admin_tokens for instant login).
// Run: npm run seed:admins
//
// Requires the temporary bootstrap rules first (firestore.rules.bootstrap):
//   1. swap firebase.json rules to "firestore.rules.bootstrap"
//   2. firebase deploy --only firestore:rules
//   3. npm run seed:admins
//   4. swap firebase.json rules back to "firestore.rules"
//   5. firebase deploy --only firestore:rules
// ============================================

import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { randomBytes } from 'crypto'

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

const API_KEY = env.VITE_FIREBASE_API_KEY
const PROJECT = env.VITE_FIREBASE_PROJECT_ID
// Never hardcode credentials. Provide ADMIN_DEFAULT_PASSWORD in the environment
// (e.g. set it in your shell) or a random one is generated for this run.
const DEFAULT_PASSWORD = process.env.ADMIN_DEFAULT_PASSWORD || randomBytes(12).toString('base64url')

const ADMINS = [
  { email: 'vdangazom@gmail.com', first_name: 'Admin', last_name: 'Van' },
  { email: 'avarosancroog@gmail.com', first_name: 'Admin', last_name: 'Avara' },
  { email: 'dessalyncabiladas73@gmail.com', first_name: 'Admin', last_name: 'Dessalyn' },
  { email: 'paler.daphnae7@gmail.com', first_name: 'Admin', last_name: 'Daphnae' },
]

async function signUpUser(email, password) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  const data = await res.json()
  if (res.ok) return { uid: data.localId, idToken: data.idToken }
  if (data.error?.message === 'EMAIL_EXISTS') {
    // Already registered — verify the password matches the default.
    const sRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    })
    const sData = await sRes.json()
    if (sRes.ok) return { uid: sData.localId, idToken: sData.idToken, existed: true }
    return { error: `account exists but password differs (${sData.error?.message || 'UNKNOWN'})` }
  }
  return { error: data.error?.message || `HTTP ${res.status}` }
}

async function writeDoc(collection, docId, fields, idToken) {
  const body = { fields: {} }
  for (const [k, v] of Object.entries(fields)) {
    if (typeof v === 'boolean') body.fields[k] = { booleanValue: v }
    else if (typeof v === 'number') body.fields[k] = { doubleValue: v }
    else if (v instanceof Date) body.fields[k] = { timestampValue: v.toISOString() }
    else body.fields[k] = { stringValue: String(v) }
  }
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${collection}?documentId=${encodeURIComponent(docId)}`
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text()
    return { error: `Firestore ${collection}/${docId}: ${res.status} ${text.slice(0, 300)}` }
  }
  return { ok: true }
}

async function main() {
  console.log(`Project: ${PROJECT}`)
  const results = []

  for (const admin of ADMINS) {
    const u = await signUpUser(admin.email, DEFAULT_PASSWORD)
    if (u.error) {
      console.log(`✗ ${admin.email} — ${u.error}`)
      results.push({ email: admin.email, status: 'FAILED', error: u.error })
      continue
    }

    // Write the users/{uid} profile with role admin
    const usersRes = await writeDoc('users', u.uid, {
      username: admin.email,
      first_name: admin.first_name,
      last_name: admin.last_name,
      contact_number: '',
      role: 'admin',
      created_at: new Date(),
      updated_at: new Date(),
      deleted: false,
    }, u.idToken)

    // Generate + store the instant-login token
    const token = randomBytes(24).toString('hex')
    const tokensRes = await writeDoc('admin_tokens', token, {
      email: admin.email,
      password: DEFAULT_PASSWORD,
      created_at: new Date(),
    }, u.idToken)

    if (usersRes?.error || tokensRes?.error) {
      console.log(`✗ ${admin.email} — ${usersRes?.error || tokensRes?.error}`)
      results.push({ email: admin.email, status: 'FAILED', error: usersRes?.error || tokensRes?.error })
    } else {
      console.log(`✓ ${admin.email}${u.existed ? ' (already existed)' : ''}`)
      results.push({ email: admin.email, status: 'OK', token })
    }
  }

  console.log('\n=========================================')
  console.log('ADMIN ACCESS TOKENS — SAVE THESE')
  console.log('Password for all: ' + DEFAULT_PASSWORD)
  console.log('=========================================')
  for (const r of results) {
    if (r.status === 'OK') console.log(`${r.email}\n\t${r.token}`)
    else console.log(`${r.email}\n\tFAILED: ${r.error}`)
  }
}

main().catch((e) => { console.error(e); process.exit(1) })