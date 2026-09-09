import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
} from 'firebase/firestore';
import { db } from '../utils/firebase';
import { computeTHI } from '../utils/thi';
import { useAuth } from './AuthContext';

const TruckContext = createContext();

export function TruckProvider({ children }) {
  const { currentUser } = useAuth();
  const [trucks, setTrucks] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [readings, setReadings] = useState([]);

  useEffect(() => {
    const unsubTrucks = onSnapshot(
      query(collection(db, 'trucks'), where('deleted', '==', false)),
      (snap) => setTrucks(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.warn('[trucks] listener error:', err.code, err.message)
    );

    const unsubDrivers = onSnapshot(
      query(collection(db, 'drivers'), where('deleted', '==', false)),
      (snap) => setDrivers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.warn('[drivers] listener error:', err.code, err.message)
    );

    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const unsubReadings = onSnapshot(
      query(
        collection(db, 'sensor_readings'),
        where('timestamp', '>=', dayAgo),
        orderBy('timestamp', 'asc')
      ),
      (snap) => {
        setReadings(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ...data,
              THI: computeTHI(data.temp, data.humidity),
            };
          })
        );
      },
      (err) => console.warn('[sensor_readings] listener error:', err.code, err.message)
    );

    return () => {
      unsubTrucks();
      unsubDrivers();
      unsubReadings();
    };
  }, []);

  // Driver-first: show the logged-in driver's assigned truck.
  // Fall back to the monitored truck for non-driver test accounts.
  const myDriver = currentUser
    ? drivers.find((d) => d.user_id === currentUser.uid) || null
    : null;
  const myAssignedTruckId = myDriver?.assigned_truck_id || null;
  const truck =
    (myAssignedTruckId
      ? trucks.find((t) => t.id === myAssignedTruckId)
      : null) ||
    trucks.find((t) => t.monitored) ||
    trucks[0] ||
    null;
  const primaryTruckId = truck?.id || null;
  const driver =
    myDriver ||
    (truck ? drivers.find((d) => d.assigned_truck_id === truck.id) || null : null);

  const truckReadings = primaryTruckId
    ? readings.filter((r) => r.truck_id === primaryTruckId)
    : [];

  const zoneLatest = {};
  for (const r of truckReadings) {
    if (!zoneLatest[r.zone] || r.timestamp > zoneLatest[r.zone].timestamp) {
      zoneLatest[r.zone] = r;
    }
  }
  const zones = Object.values(zoneLatest);
  const avgTHI =
    zones.length > 0
      ? zones.reduce((s, z) => s + z.THI, 0) / zones.length
      : 0;
  const avgTemp =
    zones.length > 0
      ? zones.reduce((s, z) => s + z.temp, 0) / zones.length
      : 0;
  const avgHum =
    zones.length > 0
      ? zones.reduce((s, z) => s + z.humidity, 0) / zones.length
      : 0;

  return (
    <TruckContext.Provider
      value={{
        truck,
        trucks,
        driver,
        drivers,
        primaryTruckId,
        readings,
        truckReadings,
        zones,
        zoneLatest,
        avgTHI,
        avgTemp,
        avgHum,
      }}
    >
      {children}
    </TruckContext.Provider>
  );
}

export function useTruck() {
  return useContext(TruckContext);
}
