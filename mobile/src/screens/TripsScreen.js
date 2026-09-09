import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  where,
} from 'firebase/firestore';
import { db } from '../utils/firebase';
import { useTruck } from '../contexts/TruckContext';
import { formatDateTime, toDate } from '../utils/helpers';
import { COLORS, FONT, SPACING, SHADOW } from '../utils/theme';

function StatusBadge({ status }) {
  const colors = {
    active: { bg: COLORS.infoBg, text: COLORS.info },
    completed: { bg: COLORS.optimalBg, text: COLORS.optimal },
    idle: { bg: COLORS.cautionBg, text: COLORS.caution },
  };
  const c = colors[status] || colors.idle;
  const labels = { active: 'In Progress', completed: 'Completed', idle: 'Cancelled' };

  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.text }]}>{labels[status] || status}</Text>
    </View>
  );
}

export default function TripsScreen() {
  const { truck, truckReadings, driver } = useTruck();
  const [trips, setTrips] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let q = query(collection(db, 'trips'), orderBy('created_at', 'desc'));
    if (truck?.id) q = query(q, where('truck_id', '==', truck.id));
    const unsub = onSnapshot(q, (s) =>
      setTrips(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.warn('[trips] listener error:', err.code, err.message)
    );
    return () => unsub();
  }, [truck?.id]);

  const today = new Date().toDateString();
  const todayTrips = trips.filter((t) => {
    const d = toDate(t.start_time);
    return d && d.toDateString() === today;
  });

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 1000);
  };

  const plate = truck?.plate_number || truck?.id || '--';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text style={styles.headerTitle}>Trips — {plate}</Text>
      <Text style={styles.headerSub}>Driver: {driver?.name || '--'}</Text>

      {/* KPI Row */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>{todayTrips.length}</Text>
          <Text style={styles.kpiLabel}>Today</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>
            {todayTrips.filter((t) => t.status === 'active').length}
          </Text>
          <Text style={styles.kpiLabel}>In Progress</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>
            {todayTrips.filter((t) => t.status === 'completed').length}
          </Text>
          <Text style={styles.kpiLabel}>Completed</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>
            {truckReadings.length
              ? new Set(truckReadings.map((r) => r.zone)).size
              : 0}
          </Text>
          <Text style={styles.kpiLabel}>Zones</Text>
        </View>
      </View>

      {/* Trip List */}
      <View style={styles.tripCard}>
        <Text style={styles.tripTitle}>Trip History</Text>
        {trips.length === 0 ? (
          <Text style={styles.emptyText}>No trips recorded</Text>
        ) : (
          trips.map((trip) => (
            <View key={trip.id} style={styles.tripItem}>
              <View style={styles.tripHeader}>
                <Text style={styles.tripRoute}>
                  {trip.farm_start || '?'} → {trip.destination || '?'}
                </Text>
                <StatusBadge status={trip.status} />
              </View>
              <View style={styles.tripDetails}>
                <View style={styles.tripDetail}>
                  <Text style={styles.tripDetailLabel}>Chickens</Text>
                  <Text style={styles.tripDetailValue}>{trip.chicken_count || '--'}</Text>
                </View>
                <View style={styles.tripDetail}>
                  <Text style={styles.tripDetailLabel}>Dep. Weight</Text>
                  <Text style={styles.tripDetailValue}>
                    {trip.departure_weight ? `${trip.departure_weight} kg` : '--'}
                  </Text>
                </View>
                <View style={styles.tripDetail}>
                  <Text style={styles.tripDetailLabel}>Arr. Weight</Text>
                  <Text style={styles.tripDetailValue}>
                    {trip.arrival_weight ? `${trip.arrival_weight} kg` : '--'}
                  </Text>
                </View>
              </View>
              <Text style={styles.tripTime}>
                {formatDateTime(trip.start_time)}
                {trip.end_time ? ` — ${formatDateTime(trip.end_time)}` : ''}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.lg,
    paddingBottom: 40,
  },
  headerTitle: {
    fontSize: FONT.xl,
    fontWeight: FONT.bold,
    color: COLORS.text,
  },
  headerSub: {
    fontSize: FONT.sm,
    color: COLORS.textSecondary,
    marginBottom: SPACING.lg,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.xl,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: SPACING.md,
    alignItems: 'center',
    ...SHADOW,
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: FONT.bold,
    color: COLORS.text,
  },
  kpiLabel: {
    fontSize: FONT.xs - 1,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  tripCard: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: SPACING.lg,
    ...SHADOW,
  },
  tripTitle: {
    fontSize: FONT.sm,
    fontWeight: FONT.semi,
    color: COLORS.text,
    marginBottom: SPACING.md,
  },
  emptyText: {
    textAlign: 'center',
    color: COLORS.textMuted,
    fontSize: FONT.sm,
    paddingVertical: SPACING.xxl,
  },
  tripItem: {
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
  },
  tripHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  tripRoute: {
    fontSize: FONT.md,
    fontWeight: FONT.semi,
    color: COLORS.text,
    flex: 1,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: FONT.xs - 2,
    fontWeight: FONT.semi,
  },
  tripDetails: {
    flexDirection: 'row',
    gap: SPACING.lg,
    marginBottom: SPACING.xs,
  },
  tripDetail: {},
  tripDetailLabel: {
    fontSize: FONT.xs - 2,
    color: COLORS.textMuted,
  },
  tripDetailValue: {
    fontSize: FONT.sm,
    fontWeight: FONT.semi,
    color: COLORS.text,
  },
  tripTime: {
    fontSize: FONT.xs,
    color: COLORS.textMuted,
  },
});
