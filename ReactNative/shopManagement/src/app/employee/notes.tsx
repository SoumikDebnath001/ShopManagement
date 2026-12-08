import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { ErrorBanner } from '@/components/error-banner';
import { IconButton } from '@/components/icon-button';
import { NoteEditor } from '@/components/note-editor';
import { SheetModal } from '@/components/sheet-modal';
import { colors, radius, spacing } from '@/constants/theme';
import { employeeApi } from '@/lib/api';
import { countWords, MAX_NOTE_WORDS } from '@/lib/words';
import type { Note } from '@/types/auth';

// Pinned notes first, then the most recently changed.
const sortNotes = (notes: Note[]) =>
  [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

const checkText = (text: string) => {
  if (!text.trim()) return 'Note cannot be empty.';
  if (countWords(text) > MAX_NOTE_WORDS) return `Note can be at most ${MAX_NOTE_WORDS} words.`;
  return null;
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function NotesPage() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);

  const [editing, setEditing] = useState<Note | null>(null);
  const [editText, setEditText] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const { notes } = await employeeApi.listNotes();
      setNotes(sortNotes(notes));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load notes.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const upsert = (note: Note) => setNotes((list) => sortNotes([note, ...list.filter((n) => n._id !== note._id)]));

  const addNote = async () => {
    const problem = checkText(draft);
    if (problem) return setError(problem);
    setError(null);
    setAdding(true);
    try {
      const { note } = await employeeApi.createNote(draft.trim());
      upsert(note);
      setDraft('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the note.');
    } finally {
      setAdding(false);
    }
  };

  const openEdit = (note: Note) => {
    setEditing(note);
    setEditText(note.text);
    setEditError(null);
  };

  const saveEdit = async () => {
    if (!editing) return;
    const problem = checkText(editText);
    if (problem) return setEditError(problem);
    if (editText.trim() === editing.text) return setEditing(null);
    setSaving(true);
    try {
      const { note } = await employeeApi.updateNote(editing._id, { text: editText.trim() });
      upsert(note);
      setEditing(null);
    } catch (e) {
      setEditError(e instanceof Error ? e.message : 'Could not save the note.');
    } finally {
      setSaving(false);
    }
  };

  const togglePin = async (note: Note) => {
    setBusyId(note._id);
    try {
      const { note: updated } = await employeeApi.updateNote(note._id, { pinned: !note.pinned });
      upsert(updated);
    } catch (e) {
      Alert.alert('Something went wrong', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = (note: Note) =>
    Alert.alert('Delete note', 'Delete this note? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setBusyId(note._id);
          try {
            await employeeApi.deleteNote(note._id);
            setNotes((list) => list.filter((n) => n._id !== note._id));
          } catch (e) {
            Alert.alert('Something went wrong', e instanceof Error ? e.message : 'Please try again.');
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <FlatList
        data={notes}
        keyExtractor={(n) => n._id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <NoteEditor value={draft} onChangeText={setDraft} />
            <ErrorBanner message={error} />
            <Button title="Add note" onPress={addNote} loading={adding} disabled={!draft.trim()} />
            {notes.length ? <Text style={styles.section}>Your notes ({notes.length})</Text> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
          ) : (
            <Text style={styles.empty}>No notes yet. Write your first one above.</Text>
          )
        }
        renderItem={({ item }) => {
          const busy = busyId === item._id;
          return (
            <View style={[styles.card, item.pinned && styles.cardPinned]}>
              {item.pinned ? (
                <View style={styles.pinnedRow}>
                  <MaterialCommunityIcons name="pin" size={14} color={colors.primary} />
                  <Text style={styles.pinnedText}>Pinned</Text>
                </View>
              ) : null}
              <Text style={styles.text} selectable>
                {item.text}
              </Text>
              <View style={styles.footer}>
                <Text style={styles.date}>
                  {item.updatedAt !== item.createdAt ? 'Edited ' : ''}
                  {formatDate(item.updatedAt)}
                </Text>
                {busy ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <View style={styles.actions}>
                    <IconButton
                      icon={item.pinned ? 'pin-off-outline' : 'pin-outline'}
                      label={item.pinned ? 'Unpin note' : 'Pin note'}
                      onPress={() => togglePin(item)}
                    />
                    <IconButton icon="pencil-outline" label="Edit note" onPress={() => openEdit(item)} />
                    <IconButton icon="trash-can-outline" label="Delete note" danger onPress={() => remove(item)} />
                  </View>
                )}
              </View>
            </View>
          );
        }}
      />

      <SheetModal visible={!!editing} title="Edit Note" onClose={() => !saving && setEditing(null)}>
        <NoteEditor value={editText} onChangeText={setEditText} autoFocus />
        <ErrorBanner message={editError} />
        <Button title="Save changes" onPress={saveEdit} loading={saving} />
      </SheetModal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.md, marginBottom: spacing.sm },
  section: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    marginTop: spacing.sm,
  },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: spacing.xl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  cardPinned: { borderColor: colors.primary, borderWidth: 1, backgroundColor: '#FFF8F8' },
  pinnedRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pinnedText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  text: { fontSize: 15, lineHeight: 22, color: colors.text },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  date: { fontSize: 12, color: colors.textMuted },
  actions: { flexDirection: 'row', gap: spacing.xs },
});
