import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  StyleSheet,
} from 'react-native';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../utils/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useTruck } from '../contexts/TruckContext';
import { COLORS, FONT, SPACING, SHADOW } from '../utils/theme';

export default function ProfileScreen() {
  const { currentUser, userProfile, signOut } = useAuth();
  const { truck, driver, drivers } = useTruck();

  const myDriver =
    currentUser && driver?.user_id === currentUser.uid
      ? driver
      : currentUser
      ? drivers.find((d) => d.user_id === currentUser.uid) || null
      : null;
  const canEdit = !!myDriver;

  const plate = truck?.plate_number || truck?.id || '--';
  const fullName =
    `${userProfile?.first_name || userProfile?.firstName || ''} ${
      userProfile?.last_name || userProfile?.lastName || ''
    }`.trim() ||
    myDriver?.name ||
    'Operator';
  const email = userProfile?.username || myDriver?.email || currentUser?.email || '--';

  const initials = fullName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    age: '',
    id_no: '',
  });

  function openEdit() {
    if (!myDriver) return;
    setForm({
      name: myDriver?.name || '',
      phone: myDriver?.contact || myDriver?.phone || '',
      address: myDriver?.address || '',
      age: myDriver?.age ? String(myDriver.age) : '',
      id_no: myDriver?.id_no || '',
    });
    setEditing(true);
  }

  async function handleSave() {
    if (!form.name.trim()) {
      Alert.alert('Error', 'Name is required.');
      return;
    }
    try {
      await updateDoc(doc(db, 'drivers', myDriver.id), {
        name: form.name.trim(),
        phone: form.phone.trim(),
        contact: form.phone.trim(),
        address: form.address.trim(),
        age: parseInt(form.age, 10) || 0,
        id_no: form.id_no.trim(),
        updated_at: serverTimestamp(),
      });
      setEditing(false);
      Alert.alert('Success', 'Profile updated.');
    } catch (err) {
      Alert.alert('Update Failed', err.message || 'Could not update profile.');
    }
  }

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
        <Text style={styles.email}>{email}</Text>
          <View style={styles.roleRow}>
            <View style={[styles.roleBadge, { backgroundColor: COLORS.infoBg }]}>
              <Text style={[styles.roleText, { color: COLORS.info }]}>
                {userProfile?.role === 'admin' || userProfile?.role === 'bf_staff' ? 'Admin' : 'Operator'}
              </Text>
            </View>
            {canEdit && (
              <TouchableOpacity style={styles.editBtn} onPress={openEdit}>
                <Text style={styles.editBtnText}>Edit Driver Profile</Text>
              </TouchableOpacity>
            )}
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
            <Text style={styles.infoLabel}>Employee ID</Text>
            <Text style={styles.infoValue}>{myDriver?.employee_id || '--'}</Text>
          </View>
        </View>
      </View>

      {/* Driver Details */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Driver Information</Text>
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Contact Number</Text>
            <Text style={styles.infoValue}>
              {myDriver?.contact || myDriver?.phone || '--'}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Address</Text>
            <Text style={styles.infoValue}>{myDriver?.address || '--'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Age</Text>
            <Text style={styles.infoValue}>{myDriver?.age || '--'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>ID Number</Text>
            <Text style={styles.infoValue}>{myDriver?.id_no || '--'}</Text>
          </View>
          <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
            <Text style={styles.infoLabel}>Email</Text>
            <Text style={styles.infoValue}>{email}</Text>
          </View>
        </View>
      </View>

      {/* Logout */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <Text style={styles.logoutText}>Log Out</Text>
      </TouchableOpacity>

      <Text style={styles.version}>ChixMist Operator v1.0</Text>

      {/* Edit Profile Modal */}
      <Modal
        visible={editing}
        transparent
        animationType="slide"
        onRequestClose={() => setEditing(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit Profile</Text>
            <Text style={styles.modalSub}>These details show on the ChixMist dashboard.</Text>

            <Text style={styles.label}>Full Name *</Text>
            <TextInput
              style={styles.input}
              value={form.name}
              onChangeText={(v) => setForm({ ...form, name: v })}
              placeholder="Juan Dela Cruz"
              placeholderTextColor={COLORS.textMuted}
            />

            <Text style={styles.label}>Contact Number</Text>
            <TextInput
              style={styles.input}
              value={form.phone}
              onChangeText={(v) => setForm({ ...form, phone: v })}
              placeholder="09XX XXX XXXX"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="phone-pad"
            />

            <Text style={styles.label}>Address</Text>
            <TextInput
              style={styles.input}
              value={form.address}
              onChangeText={(v) => setForm({ ...form, address: v })}
              placeholder="Province, City"
              placeholderTextColor={COLORS.textMuted}
            />

            <View style={styles.row}>
              <View style={styles.halfField}>
                <Text style={styles.label}>Age</Text>
                <TextInput
                  style={styles.input}
                  value={form.age}
                  onChangeText={(v) => setForm({ ...form, age: v })}
                  placeholder="30"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="number-pad"
                />
              </View>
              <View style={styles.halfField}>
                <Text style={styles.label}>ID Number</Text>
                <TextInput
                  style={styles.input}
                  value={form.id_no}
                  onChangeText={(v) => setForm({ ...form, id_no: v })}
                  placeholder="Gov. issued ID"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setEditing(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
                <Text style={styles.saveBtnText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    textAlign: 'center',
  },
  email: {
    fontSize: FONT.sm,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
  roleBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  roleText: {
    fontSize: FONT.xs,
    fontWeight: FONT.semi,
  },
  editBtn: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
  },
  editBtnText: {
    fontSize: FONT.xs,
    fontWeight: FONT.semi,
    color: COLORS.white,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: SPACING.xxl,
    paddingBottom: 40,
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: FONT.xl,
    fontWeight: FONT.bold,
    color: COLORS.text,
  },
  modalSub: {
    fontSize: FONT.xs,
    color: COLORS.textMuted,
    marginTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  label: {
    fontSize: FONT.sm,
    fontWeight: FONT.semi,
    color: COLORS.text,
    marginBottom: SPACING.xs,
    marginTop: SPACING.sm,
  },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 13,
    fontSize: FONT.md,
    color: COLORS.text,
    marginBottom: SPACING.xs,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  halfField: {
    flex: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.lg,
  },
  cancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: COLORS.textSecondary,
    fontSize: FONT.md,
    fontWeight: FONT.semi,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: {
    color: COLORS.white,
    fontSize: FONT.md,
    fontWeight: FONT.bold,
  },
});