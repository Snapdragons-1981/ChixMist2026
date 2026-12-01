import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../utils/supabase';
import { useAuth } from './AuthContext';

const TruckContext = createContext(null);

const TRUCK_COLUMNS =
  'id, code, plate_number, name, driver_id, zones, last_seen_at, created_at';
const PROFILE_COLUMNS =
  'id, full_name, email, role, employee_id, contact_number, address, age, id_number, created_at';
const READING_COLUMNS =
  'id, truck_id, trip_id, zone, temperature_c, humidity_pct, thi, thi_class, recorded_at';
const EVENT_COLUMNS =
  'id, truck_id, trip_id, type, level, zones_count, payload, recorded_at, is_read';
const TRIP_COLUMNS =
  'id, truck_id, driver_id, start_time, end_time, departure_point, destination, num_chickens, departure_weight_kg, arrival_weight_kg, status, notes, created_by, created_at';

function mapReading(row) {
  return {
    id: row.id,
    truck_id: row.truck_id,
    trip_id: row.trip_id,
    zone: row.zone,
    temp: Number(row.temperature_c),
    humidity: Number(row.humidity_pct),
    THI: Number(row.thi),
    thi_class: row.thi_class,
    timestamp: row.recorded_at,
    recorded_at: row.recorded_at,
  };
}

function mapProfile(row, trucks) {
  const assigned = trucks.find((t) => t.driver_id === row.id);
  return {
    id: row.id,
    user_id: row.id,
    name: row.full_name || row.email || 'Driver',
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    employee_id: row.employee_id,
    contact: row.contact_number,
    phone: row.contact_number,
    contact_number: row.contact_number,
    address: row.address,
    age: row.age,
    id_no: row.id_number,
    id_number: row.id_number,
    assigned_truck_id: assigned?.id || null,
    created_at: row.created_at,
  };
}

function mapTrip(row) {
  const status =
    row.status === 'in_progress'
      ? 'active'
      : row.status === 'completed'
      ? 'completed'
      : 'idle';
  return {
    id: row.id,
    truck_id: row.truck_id,
    driver_id: row.driver_id,
    start_time: row.start_time,
    end_time: row.end_time,
    farm_start: row.departure_point,
    departure_point: row.departure_point,
    destination: row.destination,
    chicken_count: row.num_chickens,
    num_chickens: row.num_chickens,
    departure_weight: row.departure_weight_kg,
    departure_weight_kg: row.departure_weight_kg,
    arrival_weight: row.arrival_weight_kg,
    arrival_weight_kg: row.arrival_weight_kg,
    status,
    raw_status: row.status,
    notes: row.notes,
    created_by: row.created_by,
    created_at: row.created_at,
  };
}

function mapEvent(row) {
  const payload = row.payload || {};
  return {
    id: row.id,
    truck_id: row.truck_id,
    trip_id: row.trip_id,
    type: row.type,
    level: (row.level || '').toLowerCase() || null,
    zones_count: row.zones_count,
    zones_affected: payload.zones != null ? [payload.zones] : [],
    percentage: payload.pct ?? payload.percentage ?? null,
    duration_seconds: payload.duration_s ?? payload.duration ?? null,
    action: payload.action ?? null,
    payload,
    timestamp: row.recorded_at,
    recorded_at: row.recorded_at,
    is_read: row.is_read,
  };
}

const SELECTED_TRUCK_KEY = 'chixmist-selected-truck-id';

export function TruckProvider({ children }) {
  const { currentUser, userProfile } = useAuth();
  const [trucks, setTrucks] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [readings, setReadings] = useState([]);
  const [events, setEvents] = useState([]);
  const [trips, setTrips] = useState([]);
  const [deviceStatus, setDeviceStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [selectedTruckId, setSelectedTruckIdState] = useState(null);
  const [truckSelectionReady, setTruckSelectionReady] = useState(false);

  const refresh = useCallback(() => {
    setRefreshToken((n) => n + 1);
  }, []);

  useEffect(() => {
    let alive = true;
    setTruckSelectionReady(false);
    AsyncStorage.getItem(SELECTED_TRUCK_KEY)
      .then((value) => {
        if (alive) setSelectedTruckIdState(value || null);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setTruckSelectionReady(true);
      });
    return () => {
      alive = false;
    };
  }, [currentUser?.uid]);

  const setSelectedTruckId = useCallback((truckId) => {
    setSelectedTruckIdState(truckId || null);
    if (truckId) AsyncStorage.setItem(SELECTED_TRUCK_KEY, truckId).catch(() => {});
    else AsyncStorage.removeItem(SELECTED_TRUCK_KEY).catch(() => {});
  }, []);

  const truck = useMemo(() => {
    if (!trucks.length) return null;
    const assigned = trucks.find((t) => t.driver_id === currentUser?.uid);
    const selected = selectedTruckId
      ? trucks.find((t) => t.id === selectedTruckId)
      : null;
    return selected || assigned || trucks[0] || null;
  }, [trucks, currentUser?.uid, selectedTruckId]);
  const primaryTruckId = truck?.id || null;

  useEffect(() => {
    if (!currentUser) {
      setTrucks([]);
      setProfiles([]);
      setReadings([]);
      setEvents([]);
      setTrips([]);
      setDeviceStatus(null);
      setLoading(false);
      return undefined;
    }
    if (!truckSelectionReady) return undefined;

    let alive = true;
    setLoading(true);

    (async () => {
      const [{ data: truckRows, error: truckErr }, { data: profileRows, error: profileErr }] =
        await Promise.all([
          supabase
            .from('trucks')
            .select(TRUCK_COLUMNS)
            .order('created_at', { ascending: true }),
          supabase
            .from('profiles')
            .select(PROFILE_COLUMNS)
            .order('full_name', { ascending: true }),
        ]);

      if (!alive) return;
      if (truckErr) console.warn('[trucks] load error:', truckErr.message);
      if (profileErr) console.warn('[profiles] load error:', profileErr.message);

      const nextTrucks = truckRows ?? [];
      setTrucks(nextTrucks);
      setProfiles(profileRows ?? []);

      const assigned = nextTrucks.find((t) => t.driver_id === currentUser.uid);
      const selected =
        (selectedTruckId && nextTrucks.find((t) => t.id === selectedTruckId)) ||
        assigned ||
        nextTrucks[0] ||
        null;
      if (!selected) {
        setReadings([]);
        setEvents([]);
        setTrips([]);
        setDeviceStatus(null);
        setLoading(false);
        return;
      }

      const eventSince = new Date(
        Date.now() - 7 * 24 * 60 * 60 * 1000
      ).toISOString();
      const readingSince = new Date(
        Date.now() - 24 * 60 * 60 * 1000
      ).toISOString();

      const [
        { data: readingRows, error: readingErr },
        { data: eventRows, error: eventErr },
        { data: tripRows, error: tripErr },
        { data: deviceRow, error: deviceErr },
      ] = await Promise.all([
        supabase
          .from('readings')
          .select(READING_COLUMNS)
          .eq('truck_id', selected.id)
          .gte('recorded_at', readingSince)
          .order('recorded_at', { ascending: false })
          .limit(5000),
        supabase
          .from('events')
          .select(EVENT_COLUMNS)
          .eq('truck_id', selected.id)
          .gte('recorded_at', eventSince)
          .order('recorded_at', { ascending: false })
          .limit(200),
        supabase
          .from('trips')
          .select(TRIP_COLUMNS)
          .eq('truck_id', selected.id)
          .order('start_time', { ascending: false })
          .limit(50),
        supabase
          .from('device_status')
          .select('*')
          .eq('truck_id', selected.id)
          .maybeSingle(),
      ]);

      if (!alive) return;
      if (readingErr) console.warn('[readings] load error:', readingErr.message);
      if (eventErr) console.warn('[events] load error:', eventErr.message);
      if (tripErr) console.warn('[trips] load error:', tripErr.message);
      if (deviceErr) console.warn('[device_status] load error:', deviceErr.message);

      setReadings(
        (readingRows ?? [])
          .map(mapReading)
          .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      );
      setEvents((eventRows ?? []).map(mapEvent));
      setTrips((tripRows ?? []).map(mapTrip));
      setDeviceStatus(deviceRow ?? null);
      setLoading(false);
    })().catch((err) => {
      if (alive) {
        console.warn('[truck data] load failed:', err.message);
        setLoading(false);
      }
    });

    return () => {
      alive = false;
    };
  }, [currentUser?.uid, refreshToken, selectedTruckId, truckSelectionReady]);

  useEffect(() => {
    if (!currentUser || !primaryTruckId) return undefined;

    const channel = supabase
      .channel(`truck-live-${primaryTruckId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'readings',
          filter: `truck_id=eq.${primaryTruckId}`,
        },
        (payload) => {
          const row = mapReading(payload.new);
          setReadings((prev) => {
            if (prev.some((r) => r.id === row.id)) return prev;
            return [...prev, row]
              .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
              .slice(-5000);
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'events',
          filter: `truck_id=eq.${primaryTruckId}`,
        },
        (payload) => {
          const row = mapEvent(payload.new);
          setEvents((prev) =>
            [row, ...prev.filter((e) => e.id !== row.id)]
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
              .slice(0, 200)
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'events',
          filter: `truck_id=eq.${primaryTruckId}`,
        },
        (payload) => {
          const row = mapEvent(payload.new);
          setEvents((prev) =>
            prev.map((e) => (e.id === row.id ? row : e))
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'trips',
          filter: `truck_id=eq.${primaryTruckId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const id = payload.old?.id;
            if (id) setTrips((prev) => prev.filter((t) => t.id !== id));
            return;
          }
          if (!payload.new) return;
          const row = mapTrip(payload.new);
          setTrips((prev) =>
            [row, ...prev.filter((t) => t.id !== row.id)]
              .sort((a, b) => b.start_time.localeCompare(a.start_time))
              .slice(0, 50)
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'device_status',
          filter: `truck_id=eq.${primaryTruckId}`,
        },
        (payload) => {
          if (payload.new) setDeviceStatus(payload.new);
        }
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR') {
          console.warn('[realtime] channel error for truck', primaryTruckId);
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.uid, primaryTruckId]);

  const drivers = useMemo(
    () =>
      profiles
        .filter((p) => p.role === 'driver')
        .map((p) => mapProfile(p, trucks)),
    [profiles, trucks]
  );

  const myProfile =
    profiles.find((p) => p.id === currentUser?.uid) || userProfile || null;
  const myDriver = myProfile ? mapProfile(myProfile, trucks) : null;

  const driverProfile = truck?.driver_id
    ? profiles.find((p) => p.id === truck.driver_id)
    : myProfile?.role === 'driver'
    ? myProfile
    : null;
  const driver = driverProfile ? mapProfile(driverProfile, trucks) : null;

  const zoneLatest = useMemo(() => {
    const latest = {};
    for (const r of readings) {
      if (!latest[r.zone] || r.timestamp > latest[r.zone].timestamp) {
        latest[r.zone] = r;
      }
    }
    return latest;
  }, [readings]);

  const zones = useMemo(
    () => Object.values(zoneLatest).sort((a, b) => a.zone - b.zone),
    [zoneLatest]
  );

  const avgTHI = zones.length
    ? zones.reduce((s, z) => s + z.THI, 0) / zones.length
    : 0;
  const avgTemp = zones.length
    ? zones.reduce((s, z) => s + z.temp, 0) / zones.length
    : 0;
  const avgHum = zones.length
    ? zones.reduce((s, z) => s + z.humidity, 0) / zones.length
    : 0;

  const warnings = useMemo(
    () => events.filter((e) => e.type === 'warning'),
    [events]
  );
  const nonWarningEvents = useMemo(
    () => events.filter((e) => e.type !== 'warning'),
    [events]
  );

  const deviceOnline = !!(
    deviceStatus?.last_seen_at &&
    Date.now() - new Date(deviceStatus.last_seen_at).getTime() <= 60 * 1000
  );

  const value = {
    truck,
    trucks,
    selectedTruckId: primaryTruckId,
    setSelectedTruckId,
    driver,
    drivers,
    myDriver,
    primaryTruckId,
    readings,
    truckReadings: readings,
    zones,
    zoneLatest,
    avgTHI,
    avgTemp,
    avgHum,
    warnings,
    events: nonWarningEvents,
    allEvents: events,
    trips,
    deviceStatus,
    deviceOnline,
    loading,
    refresh,
  };

  return (
    <TruckContext.Provider value={value}>{children}</TruckContext.Provider>
  );
}

export function useTruck() {
  return useContext(TruckContext);
}
