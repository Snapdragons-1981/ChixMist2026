import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,

  Alert,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useTruck } from '../contexts/TruckContext';
import { COLORS, FONT, SPACING, SHADOW } from '../utils/theme';

function roleLabel(role) {
  if (role === 'admin') return 'Admin';
  if (role === 'operator') return 'Operator';
  if (role === 'driver') return 'Driver';
  return 'Operator';
}

export default function SettingsScreen() {
  const { userProfile, signOut } = useAuth();
  const { truck, deviceStatus, deviceOnline } = useTruck();

  const fullName = userProfile?.full_name || '--';
  const role = roleLabel(userProfile?.role);

  function handleLogout() {
    Alert.alert('Logout', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: signOut },
    ]);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Settings</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>App</Text>
        <View style={styles.card}>
          <View style={[styles.row, { borderBottomWidth: 1, borderBottomColor: COLORS.border }]}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Theme</Text>
              <Text style={styles.rowSub}>Light (mobile default)</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Notifications</Text>
              <Text style={styles.rowSub}>Managed by device/app build configuration</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Preferences</Text>
        <View style={styles.card}>
          <View
            style={[
              styles.row,
              { borderBottomWidth: 1, borderBottomColor: COLORS.border },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Temperature Units</Text>
              <Text style={styles.rowSub}>Celsius (°C)</Text>
            </View>
          </View>
          <View
            style={[
              styles.row,
              { borderBottomWidth: 1, borderBottomColor: COLORS.border },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Language</Text>
              <Text style={styles.rowSub}>English</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Data Source</Text>
              <Text style={styles.rowSub}>Supabase (same project as web dashboard)</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Alert Thresholds</Text>
        <View style={styles.card}>
          <View
            style={[
              styles.row,
              { borderBottomWidth: 1, borderBottomColor: COLORS.border },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>THI Threshold</Text>
              <Text style={styles.rowSub}>26</Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Low Water Level</Text>
              <Text style={styles.rowSub}>15%</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Device</Text>
        <View style={styles.card}>
          <View
            style={[
              styles.row,
              { borderBottomWidth: 1, borderBottomColor: COLORS.border },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Controller Status</Text>
              <Text style={styles.rowSub}>
                {deviceStatus
                  ? deviceOnline
                    ? 'Online'
                    : 'Offline'
                  : 'No device data'}
              </Text>
            </View>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: deviceOnline
                    ? COLORS.optimal
                    : COLORS.textMuted,
                },
              ]}
            />
          </View>
          <View
            style={[
              styles.row,
              { borderBottomWidth: 1, borderBottomColor: COLORS.border },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>4G Signal</Text>
              <Text style={styles.rowSub}>
                {deviceStatus?.signal != null
                  ? `${deviceStatus.signal}/31`
                  : '--'}
              </Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Misting</Text>
              <Text style={styles.rowSub}>
                {deviceStatus?.misting ? 'Active' : 'Idle'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.card}>
          <View
            style={[
              styles.row,
              { borderBottomWidth: 1, borderBottomColor: COLORS.border },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>{fullName}</Text>
              <Text style={styles.rowSub}>
                {userProfile?.email || '--'} · {role}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.row,
              { borderBottomWidth: 1, borderBottomColor: COLORS.border },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Contact Number</Text>
              <Text style={styles.rowSub}>
                {userProfile?.contact_number || '--'}
              </Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Password</Text>
              <Text style={styles.rowSub}>Change password in web dashboard/profile flow</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Monitored Truck</Text>
        <View style={styles.card}>
          <View
            style={[
              styles.row,
              { borderBottomWidth: 1, borderBottomColor: COLORS.border },
            ]}
          >
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Plate Number</Text>
              <Text style={styles.rowSub}>
                {truck?.plate_number || truck?.code || '--'}
              </Text>
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>Truck Name</Text>
              <Text style={styles.rowSub}>{truck?.name || '--'}</Text>
            </View>
          </View>
        </View>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>

      <Text style={styles.version}>ChixMist Operator</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.lg, paddingBottom: 60 },
  pageTitle: {
    fontSize: FONT.xl,
    fontWeight: FONT.bold,
    color: COLORS.text,
    marginBottom: SPACING.lg,
  },
  section: { marginBottom: SPACING.xl },
  sectionTitle: {
    fontSize: FONT.sm,
    fontWeight: FONT.semi,
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: SPACING.sm,
  },
  card: { backgroundColor: COLORS.card, borderRadius: 12, ...SHADOW },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: SPACING.lg,
  },
  rowText: { flex: 1 },
  rowLabel: {
    fontSize: FONT.md,
    color: COLORS.text,
    fontWeight: FONT.semi,
  },
  rowSub: {
    fontSize: FONT.xs,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  logoutBtn: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.extreme,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: SPACING.lg,
  },
  logoutText: {
    color: COLORS.extreme,
    fontSize: FONT.md,
    fontWeight: FONT.semi,
  },
  version: {
    textAlign: 'center',
    color: COLORS.textMuted,
    fontSize: FONT.xs,
    marginTop: SPACING.xxl,
  },
});
