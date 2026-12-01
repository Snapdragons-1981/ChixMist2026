import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { useTruck } from '../contexts/TruckContext';
import { formatTime } from '../utils/helpers';
import { COLORS, FONT, SPACING, SHADOW } from '../utils/theme';

function eventLevel(e) {
  if (e.level) return e.level;
  if (e.type === 'auto' || e.type === 'manual') return 'caution';
  if (e.type === 'mist' && e.action === 'start') return 'caution';
  return 'optimal';
}

function alertDetail(a) {
  if (a._src === 'warning') {
    const zones = a.zones_count ?? a.payload?.zones;
    return `Zones: ${zones ?? '--'}${
      a.percentage != null ? ` · ${a.percentage}%` : ''
    }`;
  }
  switch (a.type) {
    case 'mist':
    case 'auto':
    case 'manual': {
      const parts = [];
      if (a.action) parts.push(`Action: ${a.action}`);
      if (a.payload?.output != null) parts.push(`Pump ${a.payload.output + 1}`);
      return parts.join(' · ') || 'Misting event';
    }
    case 'boot':
      return `Boot #${a.payload?.boot ?? '--'} · ${
        a.payload?.zones ?? '--'
      } zones`;
    case 'node':
      return `Zone ${a.payload?.zone ?? '--'} ${a.payload?.state || ''}`.trim();
    case 'settings':
      return 'Settings updated';
    case 'system':
      return a.payload?.message || 'System event';
    default:
      return 'System event';
  }
}

export default function AlertsScreen() {
  const { warnings, events, loading, refresh } = useTruck();
  const [filter, setFilter] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const allAlerts = [
    ...warnings.map((w) => ({ ...w, _src: 'warning' })),
    ...events.map((e) => ({ ...e, level: eventLevel(e), _src: 'event' })),
  ].sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

  const filtered = filter
    ? allAlerts.filter((a) => a.level === filter)
    : allAlerts;

  const critical = allAlerts.filter((a) => a.level === 'extreme').length;
  const warningCount = allAlerts.filter((a) => a.level === 'caution').length;
  const info = allAlerts.filter((a) => a.level === 'optimal').length;

  const onRefresh = () => {
    setRefreshing(true);
    refresh();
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
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterRow}
      >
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
            <Text
              style={[
                styles.pillText,
                filter === f.key && styles.pillTextActive,
              ]}
            >
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.kpiRow}>
        <View style={[styles.miniKpi, { borderLeftColor: COLORS.extreme }]}>
          <Text style={[styles.miniKpiValue, { color: COLORS.extreme }]}>
            {critical}
          </Text>
          <Text style={styles.miniKpiLabel}>Critical</Text>
        </View>
        <View style={[styles.miniKpi, { borderLeftColor: COLORS.caution }]}>
          <Text style={[styles.miniKpiValue, { color: COLORS.caution }]}>
            {warningCount}
          </Text>
          <Text style={styles.miniKpiLabel}>Warning</Text>
        </View>
        <View style={[styles.miniKpi, { borderLeftColor: COLORS.info }]}>
          <Text style={[styles.miniKpiValue, { color: COLORS.info }]}>
            {info}
          </Text>
          <Text style={styles.miniKpiLabel}>Info</Text>
        </View>
      </View>

      <Text style={styles.summary}>
        Showing {filtered.length} alerts · {critical} Critical · {warningCount}{' '}
        Warning
      </Text>

      <View style={styles.feedCard}>
        <Text style={styles.feedTitle}>Alerts Feed</Text>
        {filtered.length === 0 ? (
          <Text style={styles.emptyText}>
            {loading ? 'Loading alerts...' : 'No alerts'}
          </Text>
        ) : (
          filtered.map((a) => (
            <View key={`${a._src}-${a.id}`} style={styles.alertItem}>
              <Text style={styles.alertIcon}>{getAlertIcon(a.level)}</Text>
              <View style={styles.alertContent}>
                <View style={styles.alertRow}>
                  <Text style={styles.alertType}>
                    {a._src === 'warning' ? 'Heat Stress Warning' : a.type}
                  </Text>
                  <View
                    style={[
                      styles.miniBadge,
                      { backgroundColor: getAlertBg(a.level) },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniBadgeText,
                        { color: getAlertColor(a.level) },
                      ]}
                    >
                      {(a.level || '').charAt(0).toUpperCase() +
                        (a.level || '').slice(1)}
                    </Text>
                  </View>
                </View>
                <Text style={styles.alertDetail}>{alertDetail(a)}</Text>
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
    textTransform: 'capitalize',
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
