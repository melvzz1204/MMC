# Ads & Social Accounts Setup

This guide covers the one-time developer setup and the client's day-to-day steps for the mobile **Ads** tab.

The client never needs Render access. After the developer configures Render and the platform developer apps once, the client only opens **Ads → Social accounts → Connect** and logs in to each platform.

## 1. Backend on Render

Add or confirm these variables on the `mmc-ops-api` Render service, then redeploy/restart:

```env
ADS_OAUTH_BASE_URL=https://mmc-ops-api.onrender.com

# 32 random bytes, base64. Generate once and keep it stable (changing it invalidates stored connections):
# [Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
ADS_TOKEN_ENCRYPTION_KEY=<base64-32-byte-key>

# Cloudflare R2 (required for uploads and platform media fetch)
STORAGE_DRIVER=s3
S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=<bucket>
S3_ACCESS_KEY_ID=<r2-key>
S3_SECRET_ACCESS_KEY=<r2-secret>
S3_FORCE_PATH_STYLE=false

META_APP_ID=
META_APP_SECRET=
META_GRAPH_VERSION=v24.0

LINKEDIN_CLIENT_ID=
LINKEDIN_CLIENT_SECRET=
LINKEDIN_ORGANIZATION_ID=
LINKEDIN_SCOPES=w_organization_social
LINKEDIN_API_VERSION=202506

TIKTOK_CLIENT_KEY=
TIKTOK_CLIENT_SECRET=
TIKTOK_DIRECT_PUBLISH_ENABLED=false
TIKTOK_PRIVACY_LEVEL=SELF_ONLY
```

For R2, create a bucket and an API token with **Object Read & Write**. Without `STORAGE_DRIVER=s3`, uploaded ad media is stored on Render's ephemeral disk and will be lost on restart/redeploy.

## 2. Meta — Facebook Page + Instagram Business

1. Create a **Business** app at <https://developers.facebook.com> and add **Facebook Login** and **Instagram** (Graph API / content publishing).
2. Add this redirect URI:

   ```text
   https://mmc-ops-api.onrender.com/api/mobile/ads/oauth/meta/callback
   ```

3. Required permissions/scopes:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_manage_posts`
   - `instagram_basic`
   - `instagram_content_publish`
   - `business_management`
4. Set `META_APP_ID`, `META_APP_SECRET`, and `META_GRAPH_VERSION` on Render.
5. While the app is in Development mode, add the client's Facebook account under **App Roles → Testers/Developers** and have them accept the invite. For production/public use, submit **App Review** for the scopes and complete Business Verification if Meta requires it.
6. Client requirements: the Facebook account must manage the Facebook Page; Instagram must be a Business/Creator account linked to that Page. One Meta login stores both connections automatically.

## 3. LinkedIn — company page

1. Create an app at <https://developer.linkedin.com> and request **Community Management API** access for organization posting.
2. Add this redirect URI:

   ```text
   https://mmc-ops-api.onrender.com/api/mobile/ads/oauth/linkedin/callback
   ```

3. Find the company page numeric ID from `linkedin.com/company/<ID>/admin/`.
4. Set `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_ORGANIZATION_ID` on Render.
5. Client requirement: the LinkedIn account must be an admin of the company page.

## 4. TikTok — video only

1. Create an app at <https://developers.tiktok.com> with **Login Kit** and **Content Posting API**; scopes `user.info.basic`, `video.publish`.
2. Add this redirect URI:

   ```text
   https://mmc-ops-api.onrender.com/api/mobile/ads/oauth/tiktok/callback
   ```

3. Set `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET` on Render.
4. Keep `TIKTOK_DIRECT_PUBLISH_ENABLED=false` and `TIKTOK_PRIVACY_LEVEL=SELF_ONLY` during sandbox testing; add the client's TikTok account as a sandbox tester.
5. After TikTok approves the app, set `TIKTOK_DIRECT_PUBLISH_ENABLED=true` and `TIKTOK_PRIVACY_LEVEL=PUBLIC_TO_EVERYONE`. Until then, use **Share from phone** in the app.

## 5. Mobile app install

- Install preview APK **version code 9 / app version 1.1.0** or newer; it includes the native packages needed by the Ads tab (`expo-image-picker`, `expo-video`, `expo-sharing`, `expo-web-browser`). EAS Update alone cannot add native modules.
- OAuth callbacks return to the app via `mmcops://ads/connected?status=...`.

## 6. Client quick guide

1. Sign in as **Admin** or **Manager** and open **Ads**.
2. Under **Social accounts**, tap **Connect** on Facebook, LinkedIn, or TikTok. Sign in with the account that owns the Page/profile and approve permissions.
   - Facebook and Instagram each open the same Meta login. One successful Meta connect stores both connections when the Page has a linked Instagram Business account.
3. In **New post**, choose a photo (JPG/PNG/WebP ≤10 MB) or video (MP4 ≤50 MB, up to 60 seconds), write a caption, tick the accounts, and tap **Publish**.
4. Watch the status for each account. Use **Retry failed** for failed platforms or **Share from phone** as a fallback.
5. TikTok accepts video only.

## 7. Common errors

- **Not set up on the server yet** — Render env is missing for that platform or the service was not redeployed.
- **Reconnect needed** — the connection expired or was revoked; tap **Connect** again.
- **TikTok direct posting is not approved yet** — use **Share from phone** until TikTok approval and `TIKTOK_DIRECT_PUBLISH_ENABLED=true`.
- **OAuth redirect error** — verify the exact callback URI in the platform developer console and `ADS_OAUTH_BASE_URL`.
- **Media upload/storage failure** — verify R2 credentials and `STORAGE_DRIVER=s3` on Render.
