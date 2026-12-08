// Backend base URL. Set EXPO_PUBLIC_API_URL in .env (see .env.example).
// On a physical phone use your computer's LAN IP, e.g. http://192.168.1.10:5000.
// Android emulator: http://10.0.2.2:5000. iOS simulator / web: http://localhost:5000.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:5000').replace(/\/$/, '');

// A release APK must use HTTPS: Android blocks plain http:// in release builds,
// and passwords / bills must travel encrypted. Fail loudly instead of silently.
if (!__DEV__ && !API_URL.startsWith('https://')) {
  console.error(`EXPO_PUBLIC_API_URL must be an https:// address in release builds (got ${API_URL}).`);
}
