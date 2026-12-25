# MMC Ops mobile app (Expo + EAS)

Native Android/iOS companion for the MMC Operations dashboard. Phase 1 covers:

- **Home** — quote request KPIs, website traffic snapshot, latest requests
- **Quotes** — quote requesters (leads) list, filters, detail, timeline, status updates, activity logging, follow-up scheduling, assign/reassign
- **Analytics** — consented website visitor analytics (Admin, Manager, Viewer only)
- **Alerts** — live notification inbox (WebSocket) with Expo push notifications
- **Account** — profile, live connection status, push permission, sign out

## Requirements

- Node.js 22+
- Expo account and EAS CLI (`npx eas-cli`)
- Backend API running (`npm run dev` at the repo root or deployed API)
- For physical devices: `EXPO_PUBLIC_API_URL` pointing to the API on the same network (or HTTPS in production)

## Local development

```powershell
# From repo root
npm install

# Local development API URL (Expo loads this automatically during `expo start`)
# Example: EXPO_PUBLIC_API_URL=http://192.168.1.77:5050/api
New-Item mobile\.env.development -ItemType File -Force

# Start the Expo dev server (restart with -c after changing .env files)
npm run mobile
```

`mobile/.env` holds the deployed API URL used for preview/production updates, while `mobile/.env.development` overrides it for local testing only (both are gitignored). After changing env values, restart Expo with `npx expo start -c`.

Default API URLs when `EXPO_PUBLIC_API_URL` is not set:

- Android emulator: `http://10.0.2.2:5050/api`
- iOS simulator: `http://localhost:5050/api`

Physical phones cannot reach `localhost` — set `EXPO_PUBLIC_API_URL=http://<your-computer-LAN-IP>:5050/api` in `mobile/.env.development` and ensure the backend is reachable on that port.

WebSocket realtime connects to the same API host at `/api/mobile/ws` using a short-lived ticket issued by `POST /api/mobile/realtime/ticket`.

## EAS builds (internal installs)

First-time setup:

```powershell
cd mobile
npx eas-cli login
npx eas-cli init          # creates/links the EAS project and updates extra.eas.projectId in app.json
```

Build profiles in `eas.json`:

- `development` — development client, internal distribution
- `preview` — internal distribution, Android APK
- `production` — store builds with auto-incrementing versions

Build installable previews:

```powershell
# Android APK (share/install via link or QR)
npx eas-cli build --platform android --profile preview

# iOS internal build (needs an Apple Developer account + registered devices or TestFlight)
npx eas-cli build --platform ios --profile preview
```

For iOS ad hoc installs, register devices first with `npx eas-cli device:create`. For easiest iOS distribution, submit the build to TestFlight (`npx eas-cli submit --platform ios`).

Set the production API URL in both places:

1. **Builds** — add an env block to `eas.json` profiles:

```json
"preview": {
  "distribution": "internal",
  "env": { "EXPO_PUBLIC_API_URL": "https://your-api.example.com/api" }
}
```

2. **EAS Updates** — `eas update --environment preview` reads EAS environment variables, not `.env` files. Set it once per environment:

```powershell
npx eas-cli env:create --environment preview --name EXPO_PUBLIC_API_URL --value "https://mmc-ops-api.onrender.com/api" --visibility plaintext
npx eas-cli env:create --environment production --name EXPO_PUBLIC_API_URL --value "https://mmc-ops-api.onrender.com/api" --visibility plaintext
```

Without the EAS environment variable, update bundles fall back to the local-dev default API URL (`localhost`/`10.0.2.2`) and mobile login fails with "Cannot connect to the server".

Production builds require HTTPS for the API (Android blocks cleartext HTTP in release builds).

## Ads & social publishing

Admins and managers get an **Ads** tab in the bottom navigation. They can upload an image (JPG/PNG/WebP, max 10 MB) or short MP4 video (max 50 MB), write a caption, choose connected accounts, and publish with one tap.

- **Storage**: uploaded media is stored through the backend `FileStorage` driver. Configure Cloudflare R2 on the backend (`STORAGE_DRIVER=s3`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`) so media survives restarts and can be fetched by social platforms.
- **Connections**: OAuth is handled by the backend; the app opens the platform login in the browser and returns via `mmcops://ads/connected`. Callback URLs are `${ADS_OAUTH_BASE_URL}/api/mobile/ads/oauth/{meta|linkedin|tiktok}/callback`. Tokens are encrypted on the server with `ADS_TOKEN_ENCRYPTION_KEY`.
- **Platforms**: Facebook Page + Instagram Business use one Meta app; LinkedIn uses the organization configured by `LINKEDIN_ORGANIZATION_ID`; TikTok direct posting stays disabled until the TikTok app is approved (`TIKTOK_DIRECT_PUBLISH_ENABLED=true`). **Share from phone** is available on every post as a fallback.
- **Native packages**: `expo-image-picker`, `expo-video`, `expo-sharing`, and `expo-web-browser` require a fresh preview/development build (EAS Update alone cannot add these modules).

## Push notifications

1. In `app.json`, replace `REPLACE_WITH_EAS_PROJECT_ID` (usually done by `eas init`).
2. Android: create a Firebase project, add an Android app with package `com.mmc.ops` (or your final package), then upload the FCM V1 service account key and `google-services.json` through EAS credentials (`npx eas-cli credentials`).
3. iOS: let EAS generate/manage the APNs key for `com.mmc.ops` (Apple Developer account required).
4. Optional: set `EXPO_ACCESS_TOKEN` in the backend environment to enable Expo's authenticated push API.

Remote push does not work in Expo Go; use a preview APK or development build. Push registration happens automatically after login (permission prompt) and can be retried from **Account**. On emulators/simulators push token registration is reported as unavailable.

Push events currently cover new public quote requests (Admin/Manager/Viewer), lead assignments, and the existing project/task/team notification events. New quote requests and direct assignments are marked **Important**: they use the max-priority Android `Quote alerts` channel (`quote-alerts`) with sound and a strong vibration pattern, show a banner even while the app is open, and appear with an Important badge in Alerts.

If remote push is unavailable (Expo Go, simulators, or before EAS/Firebase setup), important alerts are shown as local notifications while the app is running and connected; in-app toasts remain the fallback when notification permission is denied. Tapping a push opens the related quote request when available; other links open the Notifications tab.

After logging in on a physical device, **Account -> Send test alert** sends a real high-priority test push to that device and reports any Expo/FCM delivery error. Custom vibration patterns are Android-only; iOS uses the system notification sound/haptics behavior.

## Troubleshooting CORS / connectivity

- Start the backend first and check `GET http://localhost:5050/api/health` from the same computer.
- In non-production, the backend automatically allows `localhost` / `127.0.0.1` / private-LAN origins (so Expo web on `http://localhost:8081` works). Production only allows the origins configured in `CLIENT_ORIGINS`.
- If you see a CORS/network error on `/api/mobile/auth/login`, make sure the API URL is correct and the backend process was restarted after pulling the latest CORS changes.
- Physical devices cannot use `localhost` — set `EXPO_PUBLIC_API_URL` to your computer's LAN IP (for example `http://192.168.1.100:5050/api`) and restart the Expo dev server.

## Changing app identifiers

Before the first store build, update the placeholder identifiers in `app.json`:

- `ios.bundleIdentifier`
- `android.package`
- Firebase Android app package (must match `android.package`)
