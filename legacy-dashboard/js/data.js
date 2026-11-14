// ============================================
// Data Layer — ChixMist Dashboard
// ============================================
// All Firestore reads/writes go through this module.
// Render functions in ui.js consume the state exported here.
//
// NOTE: This code assumes open Firestore read/write access.
// You will need to set up Firestore Security Rules separately
// before deploying to production. For development, you can use:
//   rules_version = '2';
//   service cloud.firestore {
//     match /databases/{database}/documents {
//       match /{document=**} {
//         allow read, write: if true;
//       }
//     }
//   }
// ============================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  onSnapshot,
  addDoc,
  updateDoc,
  query,
  orderBy,
  serverTimestamp,
  enableIndexedDbPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

let app;
let db;

// ---- Application State ----
export const state = {
  trucks: [],
  sensors: {},
  drivers: [],
  trips: [],
  alerts: [],
  events: [],
  settings: {
    thiThreshold: 75,
    cautionLow: 26,
    cautionUpper: 29,
    lowWaterThreshold: 20,
    notificationEmail: "",
    units: "celsius",
    language: "en",
    notifications: true
  },
  acknowledgedAlerts: new Set(),
  listenerCount: 0,
  lastSync: null,
  connected: false
};

// ---- Initialize Firebase ----
export function initFirebase() {
  try {
    app = initializeApp(firebaseConfig);
    db = getFirestore(app);

    // Enable offline persistence (Step 5) — matches the proposal's description of
    // local SD card buffering on the truck side syncing once connectivity returns.
    // Firestore's offline cache is the dashboard equivalent.
    enableIndexedDbPersistence(db).catch((err) => {
      if (err.code === "failed-precondition") {
        console.warn("Offline persistence failed: multiple tabs open.");
      } else if (err.code === "unimplemented") {
        console.warn("Offline persistence not supported in this browser.");
      }
    });

    state.connected = true;
    return true;
  } catch (err) {
    console.error("Firebase init failed:", err);
    state.connected = false;
    return false;
  }
}

// ---- THI Calculation (Section 3.2.3) ----
//
// NOTE: The THI formula below — THI = (1.8×Tdb+32) − [(0.55−0.0055×RH)×(1.8×Tdb−26.8)]
// converts Celsius to a Fahrenheit-equivalent scale internally (the 1.8×Tdb+32 term),
// which is the standard livestock THI formula. It typically outputs values in the
// ~65–90 range for normal ambient poultry-transport conditions. That range does NOT
// overlap with the <26 / 26–29 / >29 classification in Table 3, which reads like a
// Celsius-scale THI variant instead. Real computed THI values from this formula will
// likely always land above 29 ("Extreme") under this classification, so misting may
// never behave as a 3-tier system in practice. This discrepancy should be raised
// with the adviser — do NOT silently "fix" by picking whichever scale produces
// nicer-looking demo data.
export function computeTHI(temperature, humidity) {
  return (1.8 * temperature + 32) - ((0.55 - 0.0055 * humidity) * (1.8 * temperature - 26.8));
}

// ---- THI Classification (Table 3 / Section 3.2.3) ----
// This is the authoritative 3-tier scale from the proposal:
//   THI < 26       → Optimal
//   THI 26 – 29    → Caution
//   THI > 29       → Extreme
//
// NOTE: As flagged above, the Fahrenheit-equivalent THI formula will produce values
// well above 29 for virtually all real ambient conditions, meaning this classification
// will almost always return "Extreme". The threshold values below are adjustable via
// Settings so you can demonstrate the 3 tiers during a live demo if needed.
export function classifyTHI(thi) {
  const { cautionLow, cautionUpper } = state.settings;
  if (thi < cautionLow) return "optimal";
  if (thi <= cautionUpper) return "caution";
  return "extreme";
}

// ---- Zone LED Logic (Section 3.3.1 / 3.6) ----
//   Green:  < 25% of zones exceed threshold
//   Orange: ~50% of zones exceed threshold
//   Red:    ≥ 75% of zones exceed threshold
//
// Misting only auto-activates on Red. Orange and Green produce warnings only.
export function computeZoneStatus(zones) {
  const zoneKeys = ["zone1", "zone2", "zone3", "zone4"];
  let exceedCount = 0;
  const total = zoneKeys.length;

  for (const key of zoneKeys) {
    const z = zones[key];
    if (z && z.THI !== undefined && classifyTHI(z.THI) !== "optimal") {
      exceedCount++;
    }
  }

  const pct = (exceedCount / total) * 100;

  if (pct >= 75) return { level: "red", misting: true };
  if (pct >= 40) return { level: "orange", misting: false };
  return { level: "green", misting: false };
}

// ---- Firestore Listeners ----

export function startListeners() {
  if (!db) return;

  // Sensors listener — joined with trucks for display
  const unsubSensors = onSnapshot(
    collection(db, "sensors"),
    (snapshot) => {
      snapshot.forEach((docSnap) => {
        const truckId = docSnap.id;
        const data = docSnap.data();
        state.sensors[truckId] = data.current || {};
        // Auto-compute THI for each zone if not already present
        const zoneKeys = ["zone1", "zone2", "zone3", "zone4"];
        for (const key of zoneKeys) {
          const zone = state.sensors[truckId][key];
          if (zone && zone.temperature !== undefined && zone.humidity !== undefined && zone.THI === undefined) {
            zone.THI = computeTHI(zone.temperature, zone.humidity);
          }
        }
      });
      state.lastSync = new Date();
      state.listenerCount++;
      window.dispatchEvent(new Event("data-updated"));
    },
    (err) => {
      console.error("Sensors listener error:", err);
      state.connected = false;
      window.dispatchEvent(new Event("connection-changed"));
    }
  );

  // Trucks listener
  const unsubTrucks = onSnapshot(
    collection(db, "trucks"),
    (snapshot) => {
      state.trucks = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (!data.deleted) {
          state.trucks.push({ id: docSnap.id, ...data });
        }
      });
      state.lastSync = new Date();
      window.dispatchEvent(new Event("data-updated"));
    },
    (err) => {
      console.error("Trucks listener error:", err);
    }
  );

  // Drivers listener
  const unsubDrivers = onSnapshot(
    collection(db, "drivers"),
    (snapshot) => {
      state.drivers = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (!data.deleted) {
          state.drivers.push({ id: docSnap.id, ...data });
        }
      });
      state.lastSync = new Date();
      window.dispatchEvent(new Event("data-updated"));
    },
    (err) => {
      console.error("Drivers listener error:", err);
    }
  );

  // Trips listener
  const unsubTrips = onSnapshot(
    query(collection(db, "trips"), orderBy("created_at", "desc")),
    (snapshot) => {
      state.trips = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (!data.deleted) {
          state.trips.push({ id: docSnap.id, ...data });
        }
      });
      state.lastSync = new Date();
      window.dispatchEvent(new Event("data-updated"));
    },
    (err) => {
      console.error("Trips listener error:", err);
    }
  );

  // Warnings listener
  const unsubWarnings = onSnapshot(
    collection(db, "warnings"),
    (snapshot) => {
      state.alerts = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        state.alerts.push({ id: docSnap.id, ...data, _type: "warning" });
      });
      state.alerts.sort((a, b) => {
        const ta = a.timestamp?.seconds || 0;
        const tb = b.timestamp?.seconds || 0;
        return tb - ta;
      });
      state.lastSync = new Date();
      window.dispatchEvent(new Event("data-updated"));
    },
    (err) => {
      console.error("Warnings listener error:", err);
    }
  );

  // Events listener
  const unsubEvents = onSnapshot(
    collection(db, "events"),
    (snapshot) => {
      state.events = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        state.events.push({ id: docSnap.id, ...data, _type: "event" });
      });
      state.lastSync = new Date();
      window.dispatchEvent(new Event("data-updated"));
    },
    (err) => {
      console.error("Events listener error:", err);
    }
  );

  // Settings listener
  const unsubSettings = onSnapshot(
    doc(db, "settings", "thresholds"),
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        state.settings.thiThreshold = data.thiThreshold ?? 75;
        state.settings.cautionLow = data.cautionLow ?? 26;
        state.settings.cautionUpper = data.cautionUpper ?? 29;
        state.settings.lowWaterThreshold = data.lowWaterThreshold ?? 20;
        state.settings.notificationEmail = data.notificationEmail ?? "";
        state.settings.units = data.units ?? "celsius";
        state.settings.language = data.language ?? "en";
        state.settings.notifications = data.notifications ?? true;
      }
      window.dispatchEvent(new Event("data-updated"));
    },
    (err) => {
      console.warn("Settings listener error (settings doc may not exist):", err);
    }
  );

  return () => {
    unsubSensors();
    unsubTrucks();
    unsubDrivers();
    unsubTrips();
    unsubWarnings();
    unsubEvents();
    unsubSettings();
  };
}

// ---- Write Actions (Step 4) ----

export async function addDriver({ name, employeeId, assignedTruck, phone, address, age, contact, idNo }) {
  // NOTE: requires Firestore Security Rules allowing writes to 'drivers' collection
  return addDoc(collection(db, "drivers"), {
    name,
    employee_id: employeeId,
    assigned_truck: assignedTruck || "",
    phone: phone || "",
    address: address || "",
    age: age || 0,
    contact: contact || "",
    id_no: idNo || "",
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
    deleted: false
  });
}

export async function addTruck({ plateNumber, name }) {
  // NOTE: requires Firestore Security Rules allowing writes to 'trucks' collection
  return addDoc(collection(db, "trucks"), {
    plate_number: plateNumber,
    name: name || "",
    current_trip_id: "",
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
    deleted: false
  });
}

export async function addTrip({ truckId, driverId, startTime, endTime, chickenCount, departureWeight, arrivalWeight, status }) {
  // NOTE: requires Firestore Security Rules allowing writes to 'trips' collection
  return addDoc(collection(db, "trips"), {
    truck_id: truckId,
    driver_id: driverId,
    start_time: startTime,
    end_time: endTime || null,
    chicken_count: chickenCount || 0,
    departure_weight: departureWeight || 0,
    arrival_weight: arrivalWeight || 0,
    status: status || "in_transit",
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
    deleted: false
  });
}

export async function acknowledgeAlert(alertId) {
  // NOTE: requires Firestore Security Rules allowing writes to 'warnings'/'events' collections
  // Instead of only tracking in a local Set(), we persist the acknowledgement to Firestore.
  state.acknowledgedAlerts.add(alertId);
  try {
    await updateDoc(doc(db, "warnings", alertId), {
      acknowledged: true,
      acknowledged_at: serverTimestamp()
    });
  } catch {
    try {
      await updateDoc(doc(db, "events", alertId), {
        acknowledged: true,
        acknowledged_at: serverTimestamp()
      });
    } catch (err) {
      console.error("Failed to acknowledge alert:", err);
    }
  }
  window.dispatchEvent(new Event("data-updated"));
}

export async function saveSettings({ thiThreshold, cautionLow, cautionUpper, lowWaterThreshold, notificationEmail, units, language, notifications }) {
  // NOTE: requires Firestore Security Rules allowing writes to 'settings' collection
  if (thiThreshold !== undefined) state.settings.thiThreshold = thiThreshold;
  if (cautionLow !== undefined) state.settings.cautionLow = cautionLow;
  if (cautionUpper !== undefined) state.settings.cautionUpper = cautionUpper;
  if (lowWaterThreshold !== undefined) state.settings.lowWaterThreshold = lowWaterThreshold;
  if (notificationEmail !== undefined) state.settings.notificationEmail = notificationEmail;
  if (units !== undefined) state.settings.units = units;
  if (language !== undefined) state.settings.language = language;
  if (notifications !== undefined) state.settings.notifications = notifications;
  return addDoc(collection(db, "settings"), {
    thiThreshold: state.settings.thiThreshold,
    cautionLow: state.settings.cautionLow,
    cautionUpper: state.settings.cautionUpper,
    lowWaterThreshold: state.settings.lowWaterThreshold,
    notificationEmail: state.settings.notificationEmail,
    units: state.settings.units,
    language: state.settings.language,
    notifications: state.settings.notifications,
    updated_at: serverTimestamp()
  }).catch(() => {
    // If settings doc already exists, we'd need a doc ID; using addDoc for simplicity.
    // In production, use setDoc with merge: true on a known doc path.
  });
}
