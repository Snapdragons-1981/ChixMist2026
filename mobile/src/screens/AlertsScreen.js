import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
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
import { formatTime, toDate } from '../utils/helpers';
import { COLORS, FONT, SPACING, SHADOW } from '../utils/theme';

export default function AlertsScreen() {
  const { primaryTruckId } = useTruck();
  const [warnings, setWarnings] = useState([]);
  const [events, setEvents] = useState([]);
  const [filter, setFilter] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let qw = query(collection(db, 'warnings'), orderBy('timestamp', 'desc'));
    let qe = query(collection(db, 'events'), orderBy('timestamp', 'desc'));
    if (primaryTruckId) {
      qw = query(qw, where('truck_id', '==', primaryTruckId));
      qe = query(qe, where('truck_id', '==', primaryTruckId));
    }
    const unsubW = onSnapshot(qw, (s) =>
      setWarnings(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.warn('[warnings] listener error:', err.code, err.message)
    );
    const unsubE = onSnapshot(qe, (s) =>
      setEvents(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.warn('[events] listener error:', err.code, err.message)
    );
    return () => {
      unsubW();
      unsubE();
    };
  }, [primaryTruckId]);

  const allAlerts = [
    ...warnings.map((w) => ({ ...w, _src: 'warning' })),
    ...events.map((e) => ({
      ...e,
      _src: 'event',
      level: e.type === 'misting_auto' ? 'caution' : 'extreme',
    })),
  ].sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));

  let filtered = allAlerts;
  if (filter) filtered = filtered.filter((a) => a.level === filter);

  const critical = allAlerts.filter((a) => a.level === 'extreme').length;
  const warningCount = allAlerts.filter((a) => a.level === 'caution').length;
  const info = allAlerts.filter((a) => a.level === 'optimal').length;

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 1000);
  };

  function getAlertIcon(level) {
    if (level === 'extreme') return '🔴';
    if (level === 'caution') return '🟡';
    return '🔵';
  }

  function getAlertColor(level) {
    if (level === 'extreme') return COLORS.extreme;
    if (level === 'caution') return COLORS.caution;
    return COLORS.info;
  }

  function getAlertBg(level) {
    if (level === 'extreme') return COLORS.extremeBg;
    if (level === 'caution') return COLORS.cautionBg;
    return COLORS.infoBg;
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
        {[
          { key: '', label: 'All' },
          { key: 'extreme', label: 'Critical' },
          { key: 'caution', label: 'Warning' },
          { key: 'optimal', label: 'Info' },
        ].map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.pill, filter === f.key && styles.pillActive]}
            onPress={() => setFilter(f.key)}
          >
            <Text style={[styles.pillText, filter === f.key && styles.pillTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* KPI Row */}
      <View style={styles.kpiRow}>
        <View style={[styles.miniKpi, { borderLeftColor: COLORS.extreme }]}>
          <Text style={[styles.miniKpiValue, { color: COLORS.extreme }]}>{critical}</Text>
          <Text style={styles.miniKpiLabel}>Critical</Text>
        </View>
        <View style={[styles.miniKpi, { borderLeftColor: COLORS.caution }]}>
          <Text style={[styles.miniKpiValue, { color: COLORS.caution }]}>{warningCount}</Text>
          <Text style={styles.miniKpiLabel}>Warning</Text>
        </View>
        <View style={[styles.miniKpi, { borderLeftColor: COLORS.info }]}>
          <Text style={[styles.miniKpiValue, { color: COLORS.info }]}>{info}</Text>
          <Text style={styles.miniKpiLabel}>Info</Text>
        </View>
      </View>

      <Text style={styles.summary}>
        Showing {filtered.length} alerts · {critical} Critical · {warningCount} Warning
      </Text>

      {/* Alert Feed */}
      <View style={styles.feedCard}>
        <Text style={styles.feedTitle}>Alerts Feed</Text>
        {filtered.length === 0 ? (
          <Text style={styles.emptyText}>No alerts</Text>
        ) : (
          filtered.map((a) => (
            <View key={a.id} style={styles.alertItem}>
              <Text style={styles.alertIcon}>{getAlertIcon(a.level)}</Text>
              <View style={styles.alertContent}>
                <View style={styles.alertRow}>
                  <Text style={styles.alertType}>{a.type || 'Warning'}</Text>
                  <View style={[styles.miniBadge, { backgroundColor: getAlertBg(a.level) }]}>
                    <Text style={[styles.miniBadgeText, { color: getAlertColor(a.level) }]}>
                      {(a.level || '').charAt(0).toUpperCase() + (a.level || '').slice(1)}
                    </Text>
                  </View>
                </View>
                <Text style={styles.alertDetail}>
                  {a._src === 'warning'
                    ? `Zones: ${(a.zones_affected || []).join(', ')}${
                        a.percentage != null ? ` · ${a.percentage}%` : ''
                      }`
                    : `Duration: ${a.duration_seconds || 0}s`}
                </Text>
                <Text style={styles.alertTime}>{formatTime(a.timestamp)}</Text>
              </View>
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
  filterRow: {
    marginBottom: SPACING.lg,
  },
  pill: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: SPACING.sm,
  },
  pillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  pillText: {
    fontSize: FONT.sm,
    fontWeight: FONT.semi,
    color: COLORS.textSecondary,
  },
  pillTextActive: {
    color: COLORS.white,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  miniKpi: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: SPACING.md,
    borderLeftWidth: 3,
    ...SHADOW,
  },
  miniKpiValue: {
    fontSize: 24,
    fontWeight: FONT.bold,
  },
  miniKpiLabel: {
    fontSize: FONT.xs,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  summary: {
    fontSize: FONT.sm,
    color: COLORS.textSecondary,
    marginBottom: SPACING.lg,
  },
  feedCard: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: SPACING.lg,
    ...SHADOW,
  },
  feedTitle: {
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
  alertItem: {
    flexDirection: 'row',
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
    gap: SPACING.sm,
  },
  alertIcon: {
    fontSize: 18,
    marginTop: 2,
  },
  alertContent: {
    flex: 1,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: 2,
  },
  alertType: {
    fontSize: FONT.sm,
    fontWeight: FONT.semi,
    color: COLORS.text,
  },
  miniBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  miniBadgeText: {
    fontSize: FONT.xs - 2,
    fontWeight: FONT.semi,
  },
  alertDetail: {
    fontSize: FONT.xs,
    color: COLORS.textSecondary,
  },
  alertTime: {
    fontSize: FONT.xs - 1,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
