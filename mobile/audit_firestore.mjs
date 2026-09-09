import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, createUserWithEmailAndPassword, deleteUser } from 'firebase/auth';
import {
  getFirestore,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  doc,
  getDoc,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyBKTxZcDwxe0aDPR5pfsnwAlvzV4JP3NmI',
  authDomain: 'chixmist.firebaseapp.com',
  projectId: 'chixmist',
  storageBucket: 'chixmist.firebasestorage.app',
  messagingSenderId: '158994829893',
  appId: '1:158994829893:web:d34ff070c8ba1447c5c92c',
};

const app = initializeApp(firebaseConfig, 'chixmist-audit');
const db = getFirestore(app);
const auth = getAuth(app);

const results = [];

async function test(name, fn) {
  try {
    await fn();
    results.push(`PASS  ${name}`);
  } catch (e) {
    results.push(`FAIL  ${name}  => [${e.code}] ${e.message.split('\n')[0]}`);
  }
}

let usedThrowaway = false;
let throwawayEmail = null;

try {
  await signInAnonymously(auth);
} catch (e) {
  if (e.code === 'auth/admin-restricted-operation') {
    console.log('NOTE: anonymous auth is DISABLED in the console — falling back to email/password user for the audit.');
    throwawayEmail = `audit-${Date.now()}@chixmist.local`;
    usedThrowaway = true;
    const cred = await createUserWithEmailAndPassword(auth, throwawayEmail, 'AuditCheck123!');
    console.log(`created throwaway audit user: ${throwawayEmail}`);
  } else {
    results.push(`FATAL auth setup failed: [${e.code}] ${e.message}`);
  }
}

const days = 24 * 60 * 60 * 1000;

if (auth.currentUser) {
  const uid = auth.currentUser.uid;

  await test('users/{own uid} single get', () => getDoc(doc(db, 'users', uid)));
  await test('trucks where deleted==false', () =>
    getDocs(query(collection(db, 'trucks'), where('deleted', '==', false), limit(1))));
  await test('drivers where deleted==false', () =>
    getDocs(query(collection(db, 'drivers'), where('deleted', '==', false), limit(1))));
  await test('sensor_readings ts>=dayAgo orderBy ts asc', () =>
    getDocs(
      query(
        collection(db, 'sensor_readings'),
        where('timestamp', '>=', new Date(Date.now() - days)),
        orderBy('timestamp', 'asc'),
        limit(1)
      )
    ));
  await test('trips orderBy created_at desc', () =>
    getDocs(query(collection(db, 'trips'), orderBy('created_at', 'desc'), limit(1))));
  await test('warnings orderBy timestamp desc', () =>
    getDocs(query(collection(db, 'warnings'), orderBy('timestamp', 'desc'), limit(1))));
  await test('events orderBy timestamp desc', () =>
    getDocs(query(collection(db, 'events'), orderBy('timestamp', 'desc'), limit(1))));
  await test('sensors (read all)', () =>
    getDocs(query(collection(db, 'sensors'), limit(1))));
  await test('settings (read all)', () =>
    getDocs(query(collection(db, 'settings'), limit(1))));

  let truckId = null;
  try {
    const trucks = await getDocs(query(collection(db, 'trucks'), where('deleted', '==', false), limit(1)));
    truckId = trucks.docs[0]?.id || null;
  } catch {}

  if (truckId) {
    console.log(`\n--- filtered queries (using truck: ${truckId}) ---`);
    await test('trips where truck_id==X orderBy created_at desc', () =>
      getDocs(
        query(collection(db, 'trips'), where('truck_id', '==', truckId), orderBy('created_at', 'desc'), limit(1))
      ));
    await test('warnings where truck_id==X orderBy timestamp desc', () =>
      getDocs(
        query(collection(db, 'warnings'), where('truck_id', '==', truckId), orderBy('timestamp', 'desc'), limit(1))
      ));
    await test('events where truck_id==X orderBy timestamp desc', () =>
      getDocs(
        query(collection(db, 'events'), where('truck_id', '==', truckId), orderBy('timestamp', 'desc'), limit(1))
      ));
    await test('trips where status==active and truck_id==X', () =>
      getDocs(
        query(collection(db, 'trips'), where('status', '==', 'active'), where('truck_id', '==', truckId), limit(1))
      ));
  } else {
    console.log('\n--- no trucks found; skipped filtered queries ---');
  }
}

console.log('\n===== AUDIT RESULTS =====');
for (const r of results) console.log(r);

const failed = results.filter((r) => r.startsWith('FAIL') || r.startsWith('FATAL'));
console.log(`\n${failed.length} failure(s)`);

if (usedThrowaway && auth.currentUser) {
  try {
    await deleteUser(auth.currentUser);
    console.log(`cleanup: deleted throwaway audit user ${throwawayEmail}`);
  } catch (e) {
    console.log(`cleanup: could not delete audit user automatically ([${e.code}]) — remove manually in Auth console if desired`);
  }
}

process.exit(failed.length ? 1 : 0);