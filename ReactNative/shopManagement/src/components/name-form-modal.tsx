import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { SheetModal } from '@/components/sheet-modal';
import { TextField } from '@/components/text-field';

type Props = {
  visible: boolean;
  title: string;
  label: string;
  intro?: string;
  initialName?: string;
  submitLabel: string;
  onClose: () => void;
  /** Throw to show the error in the form. */
  onSubmit: (name: string) => Promise<void>;
};

// One-field pop-up used to add or rename a category or sub-category.
export function NameFormModal({ visible, title, label, intro, initialName = '', submitLabel, onClose, onSubmit }: Props) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(initialName);
    setError(null);
  }, [visible, initialName]);

  const submit = async () => {
    const clean = name.trim();
    if (!clean) return setError(`${label} is required.`);
    if (clean.length > 60) return setError(`${label} must be at most 60 characters.`);
    setSaving(true);
    try {
      await onSubmit(clean);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal visible={visible} title={title} intro={intro} onClose={() => !saving && onClose()}>
      <TextField label={label} value={name} onChangeText={setName} autoFocus maxLength={60} returnKeyType="done" onSubmitEditing={submit} />
      <ErrorBanner message={error} />
      <Button title={submitLabel} onPress={submit} loading={saving} />
    </SheetModal>
  );
}
