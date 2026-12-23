# SwiftChat Mobile — native Android & iOS app

The companion app for the **SwiftChat web platform (v8)**. It is built with Expo (React Native) and talks to the
same Supabase database and the same web server as your SwiftChat installation, so a team member signs in with
the same email and password and sees the same workspaces, conversations and records.

> The mobile app is **not** a standalone product. You need a working SwiftChat v8 web installation first
> (Supabase project + the web app deployed on your domain). The app reads its data from there.

---

## 1. What's inside

| Area | Screens |
|------|---------|
| Home | Dashboard overview, quick reports, performance, conversation & sales analytics, tasks |
| Inbox | Conversation list, chat view, reply, internal notes, quick replies, voice notes, AI reply suggestions |
| CRM | Contacts, contact details, companies, leads, new contact |
| Sales | Deals (list + kanban), quotes, invoices, appointments, calendar |
| More | Commerce (orders, products, payment links), notifications, AI assistant, workspaces, profile, appearance (light / dark / system), security |
| Security | Session stored in the iOS Keychain / Android Keystore, optional PIN or biometric (Face ID / fingerprint) app lock, trusted devices |
| Device | Camera / document scanner, QR & barcode reader, contacts import, location, push notifications, offline queue (changes sync when the connection returns) |

Look & feel: the app follows the **live theme of the user's workspace** on the web (colours, logo), so a re-brand
done in the web app is picked up by the app automatically.

Language: the mobile interface is mainly in **English** in this release.

---

## 2. Requirements

- A running **SwiftChat v8** web installation (HTTPS domain) and its **Supabase** project.
- **Node.js 20 LTS or newer** and npm.
- A free **Expo account** — https://expo.dev/signup (needed for cloud builds and push notifications).
- To test on a phone quickly: the **Expo Go** app (Android / iOS).
- For publishing: a **Google Play Console** account (Android) and/or an **Apple Developer** account (iOS).
  You do **not** need a Mac for iOS builds — Expo's cloud build (EAS) builds iOS for you.

---

## 3. Connect the app to your server (required)

Open `app.json` and fill in the three values under `expo.extra`:

```json
"extra": {
  "SUPABASE_URL": "https://YOUR-PROJECT-REF.supabase.co",
  "SUPABASE_ANON_KEY": "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY",
  "API_BASE_URL": "https://your-domain.com"
}
```

| Key | Where to find it |
|-----|------------------|
| `SUPABASE_URL` | Supabase dashboard → Project Settings → API → Project URL (the same value as `VITE_SUPABASE_URL` in your web `.env`) |
| `SUPABASE_ANON_KEY` | Supabase dashboard → Project Settings → API keys → **publishable** (or legacy **anon**) key (same as `VITE_SUPABASE_PUBLISHABLE_KEY` on the web) |
| `API_BASE_URL` | The public HTTPS address of your SwiftChat web app, without a trailing slash |

> **Security:** only ever use the *publishable / anon* key here. **Never** put the `service_role` key, a
> secret key, or any other private key into the app — everything in `app.json` ends up inside the app file and
> can be read by anyone who installs it. Access to data is protected by Supabase Row Level Security, exactly as on
> the web.

Until these values are filled in, the sign-in screen shows *"This app is not connected to a server yet…"*.

---

## 4. Run it on your phone (development)

```bash
npm install
npx expo start
```

Scan the QR code with **Expo Go** (Android) or the Camera app (iOS) and sign in with a SwiftChat account.

Notes:
- This project uses **Expo SDK 58**. If your Expo Go app refuses to open the project because of an SDK
  mismatch, use a development build (below) or an EAS preview build (step 7).
- Push notifications and some native features (biometrics, background sync) only work fully in a
  development or production build, not in Expo Go.

Development build on your own device / emulator:

```bash
npx expo run:android     # needs Android Studio
npx expo run:ios         # needs a Mac with Xcode
```

Useful checks:

```bash
npm run typecheck        # TypeScript — should report 0 errors
npx expo-doctor          # checks the Expo setup and package versions
```

---

## 5. Re-brand the app (your name, icon, store ids)

All of this is in `app.json`:

| Field | Change it to |
|-------|--------------|
| `expo.name` | The app name shown under the icon, e.g. `"Acme Chat"` |
| `expo.slug` | A short id for your Expo project, e.g. `"acme-chat"` |
| `expo.scheme` | Deep-link scheme, lowercase letters only, e.g. `"acmechat"` |
| `expo.ios.bundleIdentifier` | Your unique iOS id, e.g. `"com.acme.chat"` |
| `expo.android.package` | Your unique Android id, e.g. `"com.acme.chat"` |
| `expo.version` | The store version, e.g. `"1.0.0"` |
| `expo.android.adaptiveIcon.backgroundColor` | Background colour behind the Android icon |
| `plugins` → `expo-splash-screen` → `backgroundColor` | Splash screen colour (light and dark) |

> The bundle identifier / package name **must be unique and cannot be changed** after you publish to the stores.
> Do not publish with the placeholder `com.yourcompany.swiftchat`.

Images in `assets/` (PNG — keep the same file names):

| File | Size | Used for |
|------|------|----------|
| `icon.png` | 1024 × 1024 | App icon (iOS and default) |
| `adaptive-icon.png` | 1024 × 1024, logo inside the centre ~66% | Android adaptive icon foreground |
| `splash-icon.png` | 1024 × 1024, transparent background | Splash screen logo |
| `brand-logo.png` | 512 × 512 | Logo in the app header / sign-in when the workspace has no logo |
| `favicon.png` | 48 × 48 | Web preview only |

**Use the logo from your web app automatically.** The logo inside the app (header, sign-in) always follows the
logo uploaded in your web app's Super Admin, live — no rebuild needed. The home-screen icon and splash logo
are part of the installed app file, so they can only change with a new build. You don't have to copy them by
hand: every EAS cloud build first runs `npm run brand:sync`, which downloads the latest PWA app icon (PNG,
square, 512 px or larger) from `API_BASE_URL` and writes `icon.png`, `adaptive-icon.png` (padded for Android's
round/squircle masks), `splash-icon.png` and `brand-logo.png`. Run `npm run brand:sync` yourself to preview
the icons locally. If the server can't be reached, or no icon is uploaded, the build keeps the files in `assets/`.

Permission texts (camera, microphone, location, contacts…) are in `expo.ios.infoPlist` and in the `plugins`
section; edit them to mention your app's name. Removing a permission you don't need (and its plugin) makes store
review easier.

---

## 6. Universal links (optional)

`app.json` contains placeholders for opening `https://your-domain.com/...` links directly in the app:
`expo.ios.associatedDomains` (`applinks:your-domain.com`) and `expo.android.intentFilters` (`host`).
Replace `your-domain.com` with your web domain. For verified links your web server must also serve
`/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` — see
https://docs.expo.dev/linking/ios-universal-links/ and https://docs.expo.dev/linking/android-app-links/.
If you don't need this, delete both sections; the app works without them.

---

## 7. Build and publish with EAS

```bash
npm install -g eas-cli
eas login
eas init                       # links the project to your Expo account (adds a projectId to app.json)

eas build -p android --profile preview      # installable .apk to test on any Android phone
eas build -p android --profile production   # .aab for Google Play
eas build -p ios --profile production       # for the App Store / TestFlight

eas submit -p android          # upload to Google Play
eas submit -p ios              # upload to App Store Connect
```

**Install the build on a phone**
- **Android (preview APK):** when the build finishes, EAS shows a link and QR code. Open it on the phone,
  download the `.apk` and tap it (allow "Install unknown apps" for the browser once).
- **Android (Play Store):** `eas submit -p android` uploads the `.aab`; release it to an Internal testing
  track first, add your testers' e-mails, and they install it from the Play Store link.
- **iOS:** Apple does not allow side-loading. Either run `eas device:create` (register each iPhone) before an
  internal build, or — simpler — `eas build -p ios --profile production` + `eas submit -p ios` and install
  through **TestFlight**. Public release goes through App Store review.

Build profiles are in `eas.json`. EAS creates and stores the signing keys for you on the first build (or you can
upload your own). Keep keystore / certificate files out of the project folder and never share them.

---

## 8. Push notifications

The app registers each device's Expo push token in the `push_tokens` table (created by the web installation's
database migrations). The web server sends the notifications from `/api/public/push-dispatch` when a row is added
to `notifications`.

To make this work in your installation:
1. Run `eas init` (step 7) so the app has an Expo `projectId` — push tokens need it.
2. For Android, add Firebase Cloud Messaging credentials to your Expo project
   (https://docs.expo.dev/push-notifications/fcm-credentials/). iOS push credentials are created by EAS.
3. Make sure the database function `dispatch_notification_push` in your Supabase project calls **your** domain
   (`https://your-domain.com/api/public/push-dispatch`) with your own cron token. Older migrations created it
   with a fixed endpoint, so point it at the same Vault-based helper the web app's background jobs use (needs the
   Vault secrets `wacrm_cron_base_url` and `wacrm_cron_token` — see "Background jobs" in the web documentation).
   Run once in the Supabase SQL editor:

   ```sql
   create or replace function public.dispatch_notification_push()
   returns trigger language plpgsql security definer set search_path = public as $$
   begin
     perform public._wa_cron_post('/api/public/push-dispatch',
                                  jsonb_build_object('notification_id', new.id));
     return new;
   exception when others then
     return new;
   end;
   $$;
   ```

---

## 9. Project structure

```
app/                 Screens (Expo Router — every file is a route)
  (auth)/            Sign-in
  (tabs)/            Home, Inbox, CRM, Sales, More
  conversation/ crm/ sales/ dashboard/ settings/ …
src/
  api/               Supabase client and data queries
  auth/              Session, workspaces, PIN / biometric lock, trusted devices
  components/        Shared UI (AppHeader, AppText, cards, lists, sheets)
  inbox/ native/     Inbox helpers; camera, voice, location, links
  notifications/     Push registration
  offline/           Offline queue, network status
  theme/             Design tokens + live workspace theme
  lib/env.ts         Reads the values from app.json → expo.extra
assets/              Icons, splash, fallback logo
app.json             App name, ids, permissions, server settings
eas.json             Cloud build profiles
```

If you extend the app: import `Text` / `TextInput` from `@/components/AppText` (Inter font), take colours from
`useTheme()`, and read server settings only through `@/lib/env`.

---

## 10. Troubleshooting

| Problem | Fix |
|---------|-----|
| "This app is not connected to a server yet" | Fill in `expo.extra` in `app.json` (step 3) and restart `npx expo start`. |
| Sign-in says *Invalid login credentials* | Use an account that can sign in on your web app; check that `SUPABASE_URL` and the key belong to the same project. |
| Sending a message or AI reply fails | `API_BASE_URL` must be your live web app (HTTPS) running SwiftChat **v8** — the app uses its `/api/mobile/*` routes. |
| Expo Go: "Project is incompatible with this version of Expo Go" | Use a development build (`npx expo run:android`) or an EAS preview build. |
| `npm install` peer-dependency errors | The project ships `.npmrc` with `legacy-peer-deps=true`; run the install from this folder. |
| Changes don't show up | Stop Metro and run `npx expo start -c` to clear the cache. |

---

## Changelog

### 1.0.0
- First release of the native Android & iOS app (works with the SwiftChat v8 web platform).
