# Shop Management – Mobile App

Expo (SDK 58) + Expo Router app with two roles:

| Role     | Can do                                                        |
|----------|---------------------------------------------------------------|
| Admin    | Log in, Product, Category, Employee (add / edit / revoke / delete), Vendors, App Settings, log out |
| Employee | Log in, Fast Billing, Search Products, Orders, Restock, Notes, My Profile, log out |

There is no sign-up. The single admin is created once on the backend
(see `../Backend/README.md`); employees are created by the admin in the app.

## Run

1. Start the backend: `cd ../Backend && npm run dev`
2. Point the app at it: `cp .env.example .env.local` and set `EXPO_PUBLIC_API_URL`
   (on a real phone use your computer's LAN IP, e.g. `http://192.168.1.10:5000`;
   phone and computer must be on the same Wi-Fi).
3. `npm install && npm start`, then scan the QR code with Expo Go, or press `a` / `i`.

## Structure

```
src/
  app/                 routes (Expo Router)
    _layout.tsx        auth provider + role-based protected stacks
    index.tsx          redirects to /welcome, /admin or /employee
    welcome.tsx        "Welcome to Shop": pick Admin or Employee
    login.tsx          sign in for the chosen role
    admin/             admin area with a side menu (drawer, opened from the top-left icon):
                       Dashboard, Fast Billing, Product, Category, Employee, Vendors, Orders,
                       Dues, Bills,
                       App Settings, Log out
    employee/          employee area, same side menu:
                       Dashboard, Fast Billing, Search Products, Orders, Restock, Notes, My Profile, Log out
  components/          Button, TextField, ErrorBanner, InfoRow, SheetModal, EmployeeFormModal, EditProfileModal,
                       SectionPage, AppDrawer (shared side menu)
  constants/           theme colors, API URL
  context/             AuthContext (session state)
  lib/api.ts           fetch wrapper: bearer token, auto-refresh, logout
  lib/token-storage.ts refresh token in Keychain/Keystore (expo-secure-store)
  screens/             screens shared by admin and employee (Fast Billing)
  types/               shared types
```

## Auth flow

- Login returns a 15-minute access token (kept in memory only) and a refresh token
  (stored in secure storage).
- When the access token expires, the app refreshes it once and retries the request.
- On launch, the stored refresh token restores the session; the splash screen stays up
  until that check finishes.
- Routes are guarded with `Stack.Protected`: an employee can never open `/admin`.

## Checks

```
npm run typecheck
npx expo-doctor
```

## Private APK (no Play Store)

1. Deploy the backend so `https://basantivarietystore.in/api/health` returns `{"status":"ok"}`.
   (To use another address, change `EXPO_PUBLIC_API_URL` in `eas.json` → build profile `apk`.)
2. `npx eas-cli login`, then `npx eas-cli build -p android --profile apk`.
3. Download the `.apk` from the link EAS prints and send it to staff directly.
   On each phone allow "Install unknown apps" for the app used to open it (Files, WhatsApp…).
4. Updates: build again with the same command and share the new APK. It installs over the old
   one and keeps the login, because EAS signs every build with the same key and raises the
   version number automatically. Do not delete the Android keystore in your Expo account:
   without it, phones would have to uninstall the app before installing a new APK.
