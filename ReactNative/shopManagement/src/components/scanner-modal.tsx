import { useEffect, useRef } from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { BarcodeScanner } from '@/components/barcode-scanner';
import { colors, spacing } from '@/constants/theme';

type Props = {
  visible: boolean;
  title?: string;
  onScanned: (code: string) => void;
  onClose: () => void;
};

// Full-screen barcode scanner.
export function ScannerModal({ visible, title = 'Scan barcode', onScanned, onClose }: Props) {
  // The code waits here until the scanner has fully closed; whatever comes next
  // (the item pop-up, an alert) can then open reliably.
  const pending = useRef<string | null>(null);
  const deliver = () => {
    const code = pending.current;
    pending.current = null;
    if (code) onScanned(code);
  };

  useEffect(() => {
    if (visible || Platform.OS === 'ios') return; // iOS uses onDismiss below
    const t = setTimeout(deliver, 350); // Android: after the slide-out
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      onDismiss={deliver}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.safe}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
          </View>
          {/* Mounted only while visible, so the camera turns off when closed. */}
          {visible ? (
            <BarcodeScanner
              onScanned={(code) => {
                pending.current = code;
                onClose();
              }}
              onCancel={onClose}
            />
          ) : null}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  header: { padding: spacing.lg },
  title: { color: colors.white, fontSize: 20, fontWeight: '700' },
});
