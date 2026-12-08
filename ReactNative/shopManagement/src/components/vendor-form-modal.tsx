import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { PhoneField } from '@/components/phone-field';
import { SheetModal } from '@/components/sheet-modal';
import { TextField } from '@/components/text-field';
import { vendorsApi } from '@/lib/api';
import { isValidPhone, PHONE_ERROR, toPhoneDigits } from '@/lib/phone';
import type { Vendor } from '@/types/vendors';

type Props = {
  visible: boolean;
  /** Set = edit this vendor; otherwise add a new one. */
  vendor?: Vendor | null;
  onClose: () => void;
  onSaved: (v: Vendor) => void;
};

// Add a vendor (name, phone, opening due) or edit name / phone.
// The due of an existing vendor changes only with Add payment / Add due.
export function VendorFormModal({ visible, vendor, onClose, onSaved }: Props) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [due, setDue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(vendor?.name ?? '');
    setPhone(toPhoneDigits(vendor?.phone ?? ''));
    setDue('');
    setError(null);
  }, [visible, vendor]);

  const save = async () => {
    if (!name.trim()) return setError('Enter the vendor name.');
    if (phone && !isValidPhone(phone)) return setError(PHONE_ERROR);
    const d = due.trim() ? Number(due) : 0;
    if (!Number.isFinite(d) || d < 0) return setError('Due must be 0 or more.');
    setSaving(true);
    setError(null);
    try {
      const { vendor: saved } = vendor
        ? await vendorsApi.update(vendor._id, { name: name.trim(), phone: phone || null })
        : await vendorsApi.create({ name: name.trim(), ...(phone && { phone }), ...(d > 0 && { due: d }) });
      onSaved(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the vendor.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal visible={visible} title={vendor ? 'Edit vendor' : 'Add vendor'} onClose={() => !saving && onClose()}>
      <TextField label="Vendor name" value={name} onChangeText={setName} placeholder="e.g. Raj Traders" maxLength={80} />
      <PhoneField label="Phone (optional)" value={phone} onChangeText={setPhone} />
      {vendor ? null : (
        <TextField
          label="Due money (₹, optional)"
          value={due}
          onChangeText={(t) => setDue(t.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="0"
          hint="What the shop owes this vendor right now."
        />
      )}
      <ErrorBanner message={error} />
      <Button title={vendor ? 'Save changes' : 'Add vendor'} onPress={save} loading={saving} />
    </SheetModal>
  );
}
