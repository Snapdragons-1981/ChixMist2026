import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useTruck } from '../contexts/TruckContext';
import { COLORS, FONT, SPACING, SHADOW } from '../utils/theme';

export default function ProfileScreen() {
  const { userProfile, signOut } = useAuth();
  const { truck, driver } = useTruck();

  const plate = truck?.plate_number || truck?.id || '--';
  const fullName =
    userProfile
      ? `${userProfile.first_name || ''} ${userProfile.last_name || ''}`.trim() || 'Driver'
      : 'Driver';

  const initials = fullName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  function handleLogout() {
    Alert.alert('Logout', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await signOut();
          } catch (err) {
            Alert.alert('Error', err.message);
          }
        },
      },
    ]);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Profile Card */}
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <Text style={styles.name}>{fullName}</Text>
        <Text style={styles.email}>{userProfile?.username || '--'}</Text>
        <View style={[styles.roleBadge, { backgroundColor: COLORS.infoBg }]}>
          <Text style={[styles.roleText, { color: COLORS.info }]}>Driver</Text>
        </View>
      </View>

      {/* Assigned Truck */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Assigned Truck</Text>
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Plate Number</Text>
            <Text style={styles.infoValue}>{plate}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Truck Name</Text>
            <Text style={styles.infoValue}>{truck?.name || '--'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Assigned Driver</Text>
            <Text style={styles.infoValue}>{driver?.name || '--'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Employee ID</Text>
            <Text style={styles.infoValue}>{driver?.employee_id || '--'}</Text>
          </View>
        </View>
      </View>

      {/* Driver Details */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Driver Information</Text>
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Contact Number</Text>
            <Text style={styles.infoValue}>{driver?.contact || driver?.phone || '--'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Address</Text>
            <Text style={styles.infoValue}>{driver?.address || '--'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Age</Text>
            <Text style={styles.infoValue}>{driver?.age || '--'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>ID Number</Text>
            <Text style={styles.infoValue}>{driver?.id_no || '--'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Email</Text>
            <Text style={styles.infoValue}>{driver?.email || '--'}</Text>
          </View>
        </View>
      </View>

      {/* Logout */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <Text style={styles.logoutText}>Log Out</Text>
      </TouchableOpacity>

      <Text style={styles.version}>ChixMist Driver v1.0</Text>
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
    paddingBottom: 60,
  },
  profileCard: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: SPACING.xxl,
    alignItems: 'center',
    marginBottom: SPACING.xl,
    ...SHADOW,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: FONT.bold,
    color: COLORS.textSecondary,
  },
  name: {
    fontSize: FONT.xl,
    fontWeight: FONT.bold,
    color: COLORS.text,
  },
  email: {
    fontSize: FONT.sm,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  roleBadge: {
    marginTop: SPACING.sm,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  roleText: {
    fontSize: FONT.xs,
    fontWeight: FONT.semi,
  },
  section: {
    marginBottom: SPACING.xl,
  },
  sectionTitle: {
    fontSize: FONT.sm,
    fontWeight: FONT.semi,
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: SPACING.sm,
  },
  infoCard: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: SPACING.lg,
    ...SHADOW,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
  },
  infoLabel: {
    fontSize: FONT.sm,
    color: COLORS.textSecondary,
  },
  infoValue: {
    fontSize: FONT.sm,
    fontWeight: FONT.semi,
    color: COLORS.text,
    textAlign: 'right',
    flex: 1,
    marginLeft: SPACING.md,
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
