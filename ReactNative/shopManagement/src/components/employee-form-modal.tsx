import { useEffect, useState } from 'react';
import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { PhoneField } from '@/components/phone-field';
import { SheetModal } from '@/components/sheet-modal';
import { TextField } from '@/components/text-field';
import { adminApi } from '@/lib/api';
import { isValidPhone, PHONE_ERROR, toPhoneDigits } from '@/lib/phone';
import type { Employee, EmployeeUpdate, NewEmployee } from '@/types/auth';

const EMPTY: NewEmployee = { username: '', email: '', phone: '', password: '' };

// Mirrors the backend rules so most mistakes are caught before the request.
// When editing, an empty password means "keep the current password".
function validate(f: NewEmployee, editing: boolean): string | null {
  if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(f.username.trim()))
    return 'Username must be 3-30 characters: letters, numbers, _ . -';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) return 'Enter a valid email.';
  if (!isValidPhone(f.phone)) return PHONE_ERROR;
  if ((!editing || f.password) && f.password.length < 12) return 'Password must be at least 12 characters.';
  return null;
}

type Props = {
  visible: boolean;
  /** Pass an employee to edit it; leave out to add a new one. */
  employee?: Employee | null;
  onClose: () => void;
  onSaved: (employee: Employee, created: boolean) => void;
};

// Pop-up form for the admin to add or edit an employee. The title bar is part of
// the pop-up itself, so no navigation header can ever cover the first field.
export function EmployeeFormModal({ visible, employee, onClose, onSaved }: Props) {
  const editing = Boolean(employee);
  const [form, setForm] = useState<NewEmployee>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Prefill when opened for editing; start empty when adding.
  useEffect(() => {
    if (!visible) return;
    setError(null);
    setForm(
      employee
        ? { username: employee.username, email: employee.email, phone: toPhoneDigits(employee.phone), password: '' }
        : EMPTY
    );
  }, [visible, employee]);

  const set = (key: keyof NewEmployee) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const close = () => {
    if (saving) return;
    setForm(EMPTY);
    setError(null);
    onClose();
  };

  const onSave = async () => {
    const problem = validate(form, editing);
    if (problem) return setError(problem);
    setError(null);
    setSaving(true);
    try {
      const data = { ...form, username: form.username.trim(), email: form.email.trim() };
      if (employee) {
        const changes: EmployeeUpdate = { username: data.username, email: data.email, phone: data.phone };
        if (data.password) changes.password = data.password;
        const res = await adminApi.updateEmployee(employee._id, changes);
        onSaved(res.employee, false);
      } else {
        const res = await adminApi.createEmployee(data);
        onSaved(res.employee, true);
      }
      setForm(EMPTY);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create employee.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      visible={visible}
      title={editing ? 'Edit Employee' : 'Add Employee'}
      intro={
        editing
          ? 'Change any details below. Leave the password empty to keep the current one.'
          : "Fill in the new employee's details. They will log in with this username and password."
      }
      onClose={close}>
      <TextField
        label="Username"
        value={form.username}
        onChangeText={set('username')}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="e.g. rahul.k"
      />
      <TextField
        label="Email"
        value={form.email}
        onChangeText={set('email')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        placeholder="name@example.com"
      />
      <PhoneField label="Phone" value={form.phone} onChangeText={set('phone')} />
      <TextField
        label={editing ? 'New password (optional)' : 'Temporary password'}
        value={form.password}
        onChangeText={set('password')}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder={editing ? 'Leave empty to keep current password' : undefined}
        hint={
          editing
            ? 'Setting a new password logs the employee out of all devices.'
            : 'At least 12 characters. Share it with the employee privately.'
        }
      />
      <ErrorBanner message={error} />
      <Button title={editing ? 'Save changes' : 'Create employee'} onPress={onSave} loading={saving} />
    </SheetModal>
  );
}
