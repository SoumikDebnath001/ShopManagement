import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { PhoneField } from '@/components/phone-field';
import { SheetModal } from '@/components/sheet-modal';
import { TextField } from '@/components/text-field';
import { colors } from '@/constants/theme';
import { employeeApi } from '@/lib/api';
import { isValidPhone, PHONE_ERROR, toPhoneDigits } from '@/lib/phone';
import type { Employee } from '@/types/auth';

type Props = {
  visible: boolean;
  user: Employee;
  onClose: () => void;
  onSaved: (user: Employee) => void;
};

// Employee edits their own profile: username and phone only.
export function EditProfileModal({ visible, user, onClose, onSaved }: Props) {
  const [username, setUsername] = useState(user.username);
  const [phone, setPhone] = useState(toPhoneDigits(user.phone));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setUsername(user.username);
    setPhone(toPhoneDigits(user.phone));
    setError(null);
  }, [visible, user]);

  const close = () => {
    if (!saving) onClose();
  };

  const onSave = async () => {
    const cleanUsername = username.trim();
    const cleanPhone = phone;
    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(cleanUsername))
      return setError('Username must be 3-30 characters: letters, numbers, _ . -');
    if (!isValidPhone(cleanPhone)) return setError(PHONE_ERROR);

    // Send only what changed.
    const changes: { username?: string; phone?: string } = {};
    if (cleanUsername.toLowerCase() !== user.username) changes.username = cleanUsername;
    if (cleanPhone !== user.phone) changes.phone = cleanPhone;
    if (!Object.keys(changes).length) return onClose();

    setError(null);
    setSaving(true);
    try {
      const res = await employeeApi.updateMe(changes);
      onSaved(res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update your profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      visible={visible}
      title="Edit Profile"
      intro="You can change your username and phone number. To change your password or email, ask the admin."
      onClose={close}>
      <TextField
        label="Username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        hint="You will use this new username the next time you log in."
      />
      <PhoneField label="Phone" value={phone} onChangeText={setPhone} />
      <Text style={{ fontSize: 13, color: colors.textMuted }}>Email: {user.email}</Text>
      <ErrorBanner message={error} />
      <Button title="Save changes" onPress={onSave} loading={saving} />
    </SheetModal>
  );
}
