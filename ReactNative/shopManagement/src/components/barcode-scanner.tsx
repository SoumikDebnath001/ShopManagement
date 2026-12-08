import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { colors, radius, spacing } from '@/constants/theme';

// Retail barcodes, common label formats and QR. Codabar / Code 93 / DataMatrix
// are left out: they are rare on products and cause most false reads.
const BARCODE_TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'itf14', 'qr'];

// The same product must give the same code on every phone. iPhones report a
// 12-digit UPC-A as a 13-digit EAN-13 with a leading 0; Android reports 12 digits.
export const normalizeScanned = (type: string, data: string) => {
  const code = data.trim();
  if (/ean.?13/i.test(type) && /^0\d{12}$/.test(code)) return code.slice(1);
  return code;
};

// A code must be read this many times in a row before it is accepted, so a
// half-seen or blurred barcode can't add the wrong product.
const CONFIRM_READS = 2;

type Props = {
  onScanned: (code: string) => void;
  onCancel: () => void;
  /** Height of the camera area; omit to fill the parent. */
  height?: number;
};

// Live camera that reports the first barcode it sees, then stops.
export function BarcodeScanner({ onScanned, onCancel, height }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const done = useRef(false); // the camera fires many events per second; report only one
  const last = useRef({ code: '', count: 0 });
  const [torch, setTorch] = useState(false);

  const box = [styles.box, height ? { height } : { flex: 1 }];

  if (!permission) {
    return (
      <View style={[box, styles.center]}>
        <ActivityIndicator color={colors.white} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[box, styles.center, styles.ask]}>
        <Text style={styles.askText}>Camera access is needed to scan barcodes.</Text>
        {permission.canAskAgain ? (
          <Button title="Allow camera" onPress={requestPermission} />
        ) : (
          <Button title="Open settings" onPress={() => Linking.openSettings()} />
        )}
        <Button title="Cancel" variant="outline" onPress={onCancel} />
      </View>
    );
  }

  return (
    <View style={box}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
        onBarcodeScanned={({ type, data }) => {
          if (done.current || !data) return;
          const code = normalizeScanned(String(type), data);
          if (!code) return;
          last.current = last.current.code === code ? { code, count: last.current.count + 1 } : { code, count: 1 };
          if (last.current.count < CONFIRM_READS) return;
          done.current = true;
          onScanned(code);
        }}
      />
      {/* Aiming frame */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
        <View style={styles.frame} />
        <Text style={styles.tip}>Fit the barcode inside the box · hold steady</Text>
      </View>
      <Pressable
        onPress={() => setTorch((t) => !t)}
        accessibilityRole="button"
        accessibilityLabel={torch ? 'Turn light off' : 'Turn light on'}
        style={[styles.torch, torch && { backgroundColor: colors.white }]}>
        <MaterialCommunityIcons name={torch ? 'flashlight' : 'flashlight-off'} size={22} color={torch ? '#000' : colors.white} />
      </Pressable>
      <View style={styles.cancel}>
        <Button title="Cancel" variant="outline" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#000', borderRadius: radius.md, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  ask: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  askText: { fontSize: 15, color: colors.text, textAlign: 'center' },
  frame: {
    width: '80%',
    height: 140,
    borderWidth: 3,
    borderColor: colors.primary,
    borderRadius: radius.md,
  },
  tip: { color: colors.white, marginTop: spacing.md, fontWeight: '600', textShadowColor: '#000', textShadowRadius: 4 },
  torch: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancel: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.lg },
});
