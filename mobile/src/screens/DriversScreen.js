import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { useTruck } from '../contexts/TruckContext';
import { COLORS, FONT, SPACING, SHADOW } from '../utils/theme';

function DriverCard({ driver, truck }) {
  const fullName = driver?.name || '--';
  const initials = fullName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials === '' ? 'D' : initials}</Text>
        </View>
        <View style={styles.headerInfo}>
          <Text style={styles.name}>{fullName}</Text>
          <Text style={styles.subtle}>Employee ID: {driver?.employee_id || '--'}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: driver?.assigned_truck_id ? COLORS.optimal + '22' : COLORS.textMuted + '22' }]}>
          <Text style={[styles.statusText, { color: driver?.assigned_truck_id ? COLORS.optimal : COLORS.textMuted }]}>
            {driver?.assigned_truck_id ? 'On trip' : 'At base'}
          </Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Driver Information</Text>
      <View style={styles.infoGrid}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Address</Text>
          <Text style={styles.infoValue}>{driver?.address || '--'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Contact Number</Text>
          <Text style={styles.infoValue}>{driver?.contact || driver?.phone || '--'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Age</Text>
          <Text style={styles.infoValue}>{driver?.age || '--'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>ID Number</Text>
          <Text style={styles.infoValue}>{driver?.id_no || '--'}</Text>
        </View>
        <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
          <Text style={styles.infoLabel}>Email</Text>
          <Text style={styles.infoValue}>{driver?.email || '--'}</Text>
        </View>
      </View>

      <Text style={[styles.sectionTitle, { marginTop: SPACING.lg }]}>Assigned Truck</Text>
      <View style={styles.infoGrid}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Plate Number</Text>
          <Text style={styles.infoValue}>{truck?.plate_number || truck?.id || '--'}</Text>
        </View>
        <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
          <Text style={styles.infoLabel}>Truck Name</Text>
          <Text style={styles.infoValue}>{truck?.name || '--'}</Text>
        </View>
      </View>
    </View>
  );
}

export default function DriversScreen() {
  const { drivers, truck, driver } = useTruck();

  const displayDriver = driver || drivers[0] || null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Drivers</Text>
      {displayDriver ? (
        <DriverCard driver={displayDriver} truck={truck} />
      ) : (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyIcon}>👤</Text>
          <Text style={styles.emptyTitle}>No driver assigned</Text>
          <Text style={styles.emptyText}>No driver data found for the monitored truck.</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, paddingBottom: 40 },
  pageTitle: { fontSize: FONT.xl, fontWeight: FONT.bold, color: COLORS.text, marginBottom: SPACING.lg },
  card: { backgroundColor: COLORS.card, borderRadius: 12, padding: SPACING.lg, ...SHADOW },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, marginBottom: SPACING.lg },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: FONT.bold, color: COLORS.textSecondary },
  headerInfo: { flex: 1 },
  name: { fontSize: FONT.lg, fontWeight: FONT.bold, color: COLORS.text },
  subtle: { fontSize: FONT.xs, color: COLORS.textSecondary, marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  statusText: { fontSize: FONT.xs, fontWeight: FONT.semi },
  sectionTitle: { fontSize: FONT.sm, fontWeight: FONT.semi, color: COLORS.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: SPACING.sm },
  infoGrid: { backgroundColor: COLORS.background, borderRadius: 10, overflow: 'hidden' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  infoLabel: { fontSize: FONT.sm, color: COLORS.textSecondary },
  infoValue: { fontSize: FONT.sm, fontWeight: FONT.semi, color: COLORS.text, textAlign: 'right', flex: 1, marginLeft: SPACING.md },
  emptyCard: { backgroundColor: COLORS.card, borderRadius: 12, padding: SPACING.xxl, alignItems: 'center', ...SHADOW },
  emptyIcon: { fontSize: 40, marginBottom: SPACING.md },
  emptyTitle: { fontSize: FONT.lg, fontWeight: FONT.bold, color: COLORS.text, marginBottom: SPACING.xs },
  emptyText: { fontSize: FONT.sm, color: COLORS.textSecondary, textAlign: 'center' },
});
