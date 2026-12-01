# EduMatrix mobile (React Native, Android)

The native app for students, teachers and admins. It uses the same backend and API as the web app, and keeps the
web's brand (deep teal + lime, Plus Jakarta Sans / Hind Siliguri, light and dark, English and Bangla) with a
phone-first layout: floating tab bar, large-title headers, hero cards, skeleton loading and spring press animations.

- Build and install: see `../BUILD_APK.md`.
- The server address is set in the app (login screen > Server, or Profile > Server) and saved on the phone.
  `src/config.ts` only holds the first-launch suggestion.
- Design tokens: `src/theme/palette.ts`. Shared components: `src/components/ui.tsx`. Strings (en + bn): `src/i18n.ts`.
- Checks: `npm run typecheck` and `npm run test:smoke` (renders every screen in English and Bangla with mocked API data).
- Rule (ADR-006): only the JWTs (plus UI preferences: server, language, theme) live on the device (Keychain). All data is fetched from the API.

## Push notifications (FCM) - app side

Server side is already done (`backend/services/push.js`, see docs Cycle 9). To switch the app side on:

1. Create a Firebase project, add an Android app with package name = the one in `android/app/build.gradle` (`applicationId`), download `google-services.json` into `android/app/` (it is gitignored-safe to keep out of the repo).
2. `android/build.gradle`: add `classpath 'com.google.gms:google-services:4.4.1'` to `buildscript.dependencies`.
   `android/app/build.gradle`: add `apply plugin: 'com.google.gms.google-services'` at the bottom.
   (Do this only AFTER `google-services.json` is in place, or the build fails.)
3. `npm install` (adds `@react-native-firebase/app` and `messaging`), then rebuild: `npm run android`.
4. Backend: set `FCM_SERVICE_ACCOUNT_FILE` + `DB_PUSH_*` (see `backend/.env.example`).

Behaviour: after login / register / session restore the app asks for the Android 13+ notification permission, then
`POST /api/notifications/devices`. On sign-out it calls `DELETE /api/notifications/devices/:token` BEFORE clearing the
Keychain (gives up after 3 s so sign-out never hangs). Foreground pushes show an alert with a "View" button; tapping a
push (background or cold start) opens the Notifications screen. If Firebase is not configured, everything in
`src/push/push.ts` fails quietly and the in-app inbox keeps working.
