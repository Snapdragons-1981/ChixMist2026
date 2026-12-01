import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { useTruck } from '../contexts/TruckContext';
import { classifyTHI, classifyTruck, THI_CAUTION_MIN } from '../utils/thi';
import { timeAgo } from '../utils/helpers';
import { COLORS, FONT, SPACING, SHADOW } from '../utils/theme';

function KPICard({ label, value, sub, borderColor }) {
  return (
    <View style={[styles.kpiCard, borderColor && { borderLeftColor: borderColor, borderLeftWidth: 4 }]}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>{value}</Text>
      {sub ? <Text style={styles.kpiSub}>{sub}</Text> : null}
    </View>
  );
}

function ZoneRow({ zone }) {
  const status = classifyTHI(zone.THI);
  const statusColor =
    status === 'extreme' ? COLORS.extreme : status === 'caution' ? COLORS.caution : COLORS.optimal;

  return (
    <View style={styles.zoneRow}>
      <View style={styles.zoneLeft}>
        <Text style={styles.zoneLabel}>Zone {zone.zone}</Text>
        <Text style={styles.zoneTime}>{timeAgo(zone.timestamp)}</Text>
      </View>
      <View style={styles.zoneCenter}>
        <Text style={styles.zoneValue}>{zone.THI?.toFixed(1) || '--'}</Text>
        <Text style={styles.zoneSmall}>THI</Text>
      </View>
      <View style={styles.zoneCenter}>
        <Text style={styles.zoneValue}>{zone.temp?.toFixed(1) || '--'}</Text>
        <Text style={styles.zoneSmall}>°C</Text>
      </View>
      <View style={styles.zoneCenter}>
        <Text style={styles.zoneValue}>{zone.humidity ? Math.round(zone.humidity) : '--'}</Text>
        <Text style={styles.zoneSmall}>%</Text>
      </View>
      <View style={[styles.badge, { backgroundColor: statusColor + '22' }]}>
        <Text style={[styles.badgeText, { color: statusColor }]}>
          {status.charAt(0).toUpperCase() + status.slice(1)}
        </Text>
      </View>
    </View>
  );
}

export default function FleetMonitoringScreen() {
  const { truck, trucks, selectedTruckId, setSelectedTruckId, zones, zoneLatest, avgTHI, refresh } = useTruck();
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = React.useCallback(() => {
    setRefreshing(true);
    refresh();
    setTimeout(() => setRefreshing(false), 800);
  }, [refresh]);

  const zoneVals = Object.values(zoneLatest || {}).filter((z) => typeof z.THI === 'number');
  const highestReading = zoneVals.reduce((a, b) => (a.THI > b.THI ? a : b), { THI: 0 });

  const plate = truck?.plate_number || truck?.code || truck?.id || '--';

  const hotZones = zones.filter((z) => z.THI >= THI_CAUTION_MIN).length;
  const truckStatus = classifyTruck(hotZones);
  const mistingStatus =
    truckStatus === 'extreme'
      ? { text: 'ACTIVE — Severe heat stress detected', color: COLORS.extreme }
      : truckStatus === 'caution'
      ? { text: 'STANDBY — Caution range, misting may trigger', color: COLORS.caution }
      : { text: 'OFF — Conditions optimal', color: COLORS.optimal };

  if (!truck) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}>🚚</Text>
        <Text style={styles.emptyTitle}>No truck configured yet</Text>
        <Text style={styles.emptyText}>
          Contact your administrator to assign a truck.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.truckHeader}>
        <View>
          <Text style={styles.plate}>{plate}</Text>
          <Text style={styles.subtle}>{zones.length}/{truck?.zones || 4} zones reporting</Text>
        </View>
      </View>

      {trucks.length > 1 && (
        <View style={styles.truckPicker}>
          <Text style={styles.truckPickerLabel}>Truck</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {trucks.map((t) => {
              const active = t.id === selectedTruckId;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.truckChip, active && styles.truckChipActive]}
                  onPress={() => setSelectedTruckId(t.id)}
                >
                  <Text style={[styles.truckChipText, active && styles.truckChipTextActive]}>
                    {t.code || t.plate_number || t.id}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      <View style={styles.kpiGrid}>
        <KPICard
          label="Average THI"
          value={avgTHI > 0 ? Math.round(avgTHI) : '--'}
          sub={zones.length > 0 ? `${truckStatus} · ${hotZones} hot zone(s)` : 'No data'}
        />
        <KPICard
          label="Highest THI Recorded"
          value={highestReading.THI > 0 ? highestReading.THI.toFixed(1) : '--'}
          sub={highestReading.THI > 0 ? `Zone ${highestReading.zone}` : ''}
        />
        <KPICard
          label="Zones In Caution/Extreme"
          value={zones.filter((z) => classifyTHI(z.THI) !== 'optimal').length}
          sub={`of ${zones.length} reporting zones`}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>THI Classification (Table 3)</Text>
        <Text style={styles.cardText}>
          The system computes the Temperature-Humidity Index (THI). THI serves as the primary basis for determining poultry heat-stress conditions during transportation.
        </Text>
        <Text style={styles.formula}>THI = (1.8 * Tdb + 32) - ((0.55 - 0.0055 * RH) * (1.8 * Tdb - 26.8))</Text>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.optimal }]} />
            <Text style={styles.legendText}>Optimal (&lt; 26)</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.caution }]} />
            <Text style={styles.legendText}>Caution (26 – 29)</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: COLORS.extreme }]} />
            <Text style={styles.legendText}>Extreme (&gt; 29)</Text>
          </View>
        </View>
        <View style={styles.mistingRow}>
          <Text style={styles.mistingLabel}>💧 Misting/Intervention Status:</Text>
          <Text style={[styles.mistingText, { color: mistingStatus.color }]}>{mistingStatus.text}</Text>
        </View>
      </View>

      <View style={styles.tableCard}>
        <Text style={styles.tableTitle}>Sensor Table — {plate}</Text>
        <View style={styles.tableHeader}>
          <Text style={[styles.thCell, { flex: 1.2 }]}>Zone</Text>
          <Text style={[styles.thCell, { flex: 1 }]}>Current THI</Text>
          <Text style={[styles.thCell, { flex: 1 }]}>Temp (°C)</Text>
          <Text style={[styles.thCell, { flex: 1 }]}>Humidity (%)</Text>
          <Text style={[styles.thCell, { flex: 1.4 }]}>THI Status</Text>
        </View>
        {zones.length === 0 ? (
          <Text style={styles.emptyTableText}>No sensor data</Text>
        ) : (
          zones.map((z, i) => <ZoneRow key={z.zone || i} zone={z} />)
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, paddingBottom: 40 },
  emptyContainer: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', padding: SPACING.xxl },
  emptyIcon: { fontSize: 48, marginBottom: SPACING.lg },
  emptyTitle: { fontSize: FONT.xl, fontWeight: FONT.bold, color: COLORS.text, marginBottom: SPACING.sm },
  emptyText: { fontSize: FONT.sm, color: COLORS.textSecondary, textAlign: 'center' },
  truckHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.lg },
  plate: { fontSize: FONT.xl, fontWeight: FONT.bold, color: COLORS.text },
  subtle: { fontSize: FONT.sm, color: COLORS.textSecondary, marginTop: 2 },
  truckPicker: { marginBottom: SPACING.lg },
  truckPickerLabel: { fontSize: FONT.xs, color: COLORS.textMuted, marginBottom: SPACING.xs, fontWeight: FONT.semi, textTransform: 'uppercase' },
  truckChip: { paddingHorizontal: SPACING.md, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, marginRight: SPACING.sm },
  truckChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  truckChipText: { color: COLORS.textSecondary, fontSize: FONT.xs, fontWeight: FONT.semi },
  truckChipTextActive: { color: COLORS.white },
  kpiGrid: { gap: SPACING.md, marginBottom: SPACING.lg },
  kpiCard: { backgroundColor: COLORS.card, borderRadius: 12, padding: SPACING.lg, ...SHADOW },
  kpiLabel: { fontSize: FONT.xs, fontWeight: FONT.semi, color: COLORS.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  kpiValue: { fontSize: 28, fontWeight: FONT.bold, color: COLORS.text, marginTop: 2 },
  kpiSub: { fontSize: FONT.xs, color: COLORS.textSecondary, marginTop: 2 },
  card: { backgroundColor: COLORS.card, borderRadius: 12, padding: SPACING.lg, marginBottom: SPACING.lg, ...SHADOW },
  cardTitle: { fontSize: FONT.sm, fontWeight: FONT.semi, color: COLORS.text, marginBottom: SPACING.xs },
  cardText: { fontSize: FONT.xs, color: COLORS.textSecondary, marginBottom: SPACING.sm },
  formula: { fontSize: FONT.xs - 1, color: COLORS.textMuted, fontFamily: 'monospace', marginBottom: SPACING.sm },
  legendRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: SPACING.sm, marginBottom: SPACING.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: FONT.xs, color: COLORS.textSecondary },
  mistingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', padding: SPACING.sm, backgroundColor: COLORS.background, borderRadius: 8 },
  mistingLabel: { fontSize: FONT.xs, color: COLORS.text },
  mistingText: { fontSize: FONT.xs, fontWeight: FONT.semi },
  tableCard: { backgroundColor: COLORS.card, borderRadius: 12, padding: SPACING.lg, ...SHADOW },
  tableTitle: { fontSize: FONT.sm, fontWeight: FONT.semi, color: COLORS.text, marginBottom: SPACING.md },
  tableHeader: { flexDirection: 'row', paddingBottom: SPACING.sm, borderBottomWidth: 1, borderBottomColor: COLORS.border, marginBottom: SPACING.xs },
  thCell: { fontSize: FONT.xs, fontWeight: FONT.semi, color: COLORS.textMuted, textTransform: 'uppercase' },
  zoneRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: SPACING.sm, borderBottomWidth: 1, borderBottomColor: COLORS.background },
  zoneLeft: { flex: 1.2 },
  zoneLabel: { fontSize: FONT.sm, fontWeight: FONT.semi, color: COLORS.text },
  zoneTime: { fontSize: FONT.xs, color: COLORS.textMuted },
  zoneCenter: { flex: 1, alignItems: 'center' },
  zoneValue: { fontSize: FONT.sm, fontWeight: FONT.bold, color: COLORS.text },
  zoneSmall: { fontSize: FONT.xs - 2, color: COLORS.textMuted },
  badge: { flex: 1.4, alignItems: 'center', paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: FONT.xs - 1, fontWeight: FONT.semi },
  emptyTableText: { textAlign: 'center', color: COLORS.textMuted, fontSize: FONT.sm, paddingVertical: SPACING.xxl },
});
