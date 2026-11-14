// ============================================
// Firebase Configuration — ChixMist Dashboard
// ============================================
//
// Replace the placeholder values below with your actual Firebase project credentials.
// Get these from: Firebase Console → Project Settings → General → Your apps → SDK config
//
// Firestore Schema (Section 3.7 — Entity Relationship Diagram, NoSQL):
//
//   drivers/{employee_id}       { name, assigned_truck, created_at, updated_at, deleted }
//   trucks/{truck_id}           { plate_number, current_trip_id, created_at, updated_at, deleted }
//   trips/{trip_id}             { driver_id, truck_id, start_time, end_time, chicken_count,
//                                 departure_weight, arrival_weight, status, created_at, updated_at, deleted }
//   sensors/{truck_id}          { current: { zone1: {temperature, humidity, THI, timestamp},
//                                 zone2: {...}, zone3: {...}, zone4: {...} } }
//   sensors_history/{reading_id}{ zone, temperature, humidity, THI, timestamp, created_at }
//   events/{event_id}           { trip_id, type, duration_seconds, zones_affected, timestamp, created_at }
//   warnings/{warning_id}       { trip_id, level, zones_affected, percentage, timestamp, created_at }
//

export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};
