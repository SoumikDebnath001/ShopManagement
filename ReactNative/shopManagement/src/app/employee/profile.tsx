import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { EditProfileModal } from '@/components/edit-profile-modal';
import { InfoRow } from '@/components/info-row';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { formatPhone } from '@/lib/phone';
import type { Employee } from '@/types/auth';

export default function ProfilePage() {
  const { session, updateUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const user = session?.user as Employee | undefined;
  if (!user) return null;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.container}>
      <View style={styles.hero}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{user.username.slice(0, 1).toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{user.username}</Text>
        <Text style={styles.role}>Employee</Text>
      </View>

      <View style={styles.card}>
        <InfoRow label="Username" value={user.username} />
        <InfoRow label="Email" value={user.email} />
        <InfoRow label="Phone" value={formatPhone(user.phone)} />
        <InfoRow label="Joined" value={new Date(user.createdAt).toLocaleDateString()} />
      </View>

      <Button title="Edit profile" variant="outline" onPress={() => setEditing(true)} />
      <Text style={styles.note}>Password and email can only be changed by the admin.</Text>

      <EditProfileModal
        visible={editing}
        user={user}
        onClose={() => setEditing(false)}
        onSaved={(updated) => {
          setEditing(false);
          updateUser(updated);
          Alert.alert('Profile updated', 'Your changes have been saved.');
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg, gap: spacing.xl },
  hero: { alignItems: 'center', gap: spacing.xs },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  avatarText: { color: colors.primary, fontWeight: '700', fontSize: 32 },
  name: { fontSize: 20, fontWeight: '700', color: colors.text },
  role: { color: colors.textMuted },
  note: { textAlign: 'center', fontSize: 13, color: colors.textMuted, marginTop: -spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingHorizontal: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
});
