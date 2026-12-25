# Ads & Social Accounts Setup

This guide has two parts:

1. **One-time developer setup** — Render env, Cloudflare R2, and the Meta/LinkedIn/TikTok developer apps.
2. **Client guide** — exactly where to tap in the MMC Ops mobile app to connect accounts and publish a post.

The client never needs Render access. After setup, the client only signs in to each social platform once and approves permissions.

> Platform console labels change occasionally. If a menu name differs slightly, look for the closest match (for example, **My Apps**, **Products**, **Auth**, or **Redirect URLs**).

---

# Part A — One-time developer setup

## 1. Cloudflare R2 — storage for uploaded photos/videos

Do this first so Render has the bucket credentials ready.

1. Sign in at <https://dash.cloudflare.com>.
2. In the left sidebar, open **R2 Object Storage**.
3. Click **Create bucket**.
4. Bucket name: `mmc-ads-media` (or any name you prefer). Choose a location close to the Philippines (for example, APAC) and click **Create bucket**.
5. Open the bucket → **Settings**. Copy the **S3 API endpoint** shown there. It looks like:

   ```text
   https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   ```

6. In the left sidebar of R2, open **Manage R2 API Tokens** (or **API Tokens**).
7. Click **Create API Token**.
8. Token name: `mmc-ops-api`. Permissions: **Object Read & Write**. Limit scope to the `mmc-ads-media` bucket.
9. Create the token, then copy and keep these three values:
   - **Access Key ID** → `S3_ACCESS_KEY_ID`
   - **Secret Access Key** → `S3_SECRET_ACCESS_KEY`
   - Endpoint from step 5 → `S3_ENDPOINT`

Do **not** enable public bucket access; the backend serves media to social platforms using short-lived signed URLs.

---

## 2. Meta — Facebook Page + Instagram Business

### 2.1 Create the Meta developer app

1. Go to <https://developers.facebook.com> and sign in with the Facebook account that will own the app.
2. Top right: **My Apps** → **Create App**.
3. Use case: choose **Other** → **Next**.
4. App type: choose **Business** → **Next**.
5. Enter an app name (for example `MMC Ops Social`) and your contact email → **Create app**. Confirm your password if prompted.
6. You are now on the app dashboard.

### 2.2 Add the required products

1. On the app dashboard, find **Add products to your app**.
2. Find **Facebook Login** → click **Set up**.
3. Find **Instagram** (or **Instagram Graph API**) → click **Set up**.
4. In the left sidebar, open **Facebook Login → Settings**.
5. In **Valid OAuth Redirect URIs**, add exactly:

   ```text
   https://mmc-ops-api.onrender.com/api/mobile/ads/oauth/meta/callback
   ```

6. Turn ON **Client OAuth Login** and **Web OAuth Login** if they are off. Click **Save changes**.

### 2.3 Add permissions/scopes

1. In the left sidebar, open **App Review → Permissions and Features** (older UI: **App Review → Permissions and Features** or **Use cases → Customize**).
2. Click **Request** / **Add** for each of these permissions:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_manage_posts`
   - `instagram_basic`
   - `instagram_content_publish`
   - `business_management`
3. For development testing, these permissions work for accounts with an App Role on the app. For public use, submit them through **App Review**.
4. If Meta asks for a Privacy Policy URL or App Domain during setup, use your website URL (`https://mmc-construction-lovat.vercel.app`) for testing, and complete the real domain later.

### 2.4 Add the client's Facebook account as a tester (development mode only)

1. In the left sidebar, open **App Roles → Roles** (or **App Roles**).
2. Click **Add People** → choose **Tester**.
3. Add the Facebook account (email or username) that manages the client's Page.
4. Ask the client to accept the invitation in their Facebook notifications or at <https://developers.facebook.com/requests>.
5. While the app is in Development mode, only added testers/admins can authorize it. For everyone else, complete **App Review** in 2.3 and switch the app to Live.

### 2.5 Copy App ID and App Secret

1. Left sidebar: **App settings → Basic**.
2. Copy **App ID** → Render `META_APP_ID`.
3. Click **Show** next to **App Secret** → copy → Render `META_APP_SECRET`.
4. Leave `META_GRAPH_VERSION=v24.0` unless Meta gives you a different version.

### 2.6 Prepare the client's Page and Instagram

The client must do this in their own Facebook/Instagram (or you can guide them):

1. Instagram must be a **Business** or **Creator** account:
   - Instagram app → **Settings** → **Account type and tools** → **Switch to professional account**.
2. Link Instagram to the Facebook Page:
   - Facebook Page → **Settings** → **Linked accounts** → **Instagram** → connect the Instagram account.
   - Or in **Meta Business Suite → Settings → Business assets** connect the Page and Instagram account.
3. The Facebook account used to connect must have **admin access** to the Page.
4. No Page ID is needed; the backend finds the Pages and linked Instagram Business account automatically after login.

---

## 3. LinkedIn — company page

1. Go to <https://developer.linkedin.com> and sign in with the LinkedIn account that administers the client's company page.
2. Open **My Apps** → **Create App**.
3. Fill in:
   - App name: `MMC Ops Social`
   - LinkedIn Page: select the client's company page
   - App logo, legal agreement → **Create app**
4. Open the **Auth** tab.
5. Under **Authorized redirect URLs for your app**, add exactly:

   ```text
   https://mmc-ops-api.onrender.com/api/mobile/ads/oauth/linkedin/callback
   ```

6. Copy **Client ID** → Render `LINKEDIN_CLIENT_ID`.
7. Copy **Primary Client Secret** → Render `LINKEDIN_CLIENT_SECRET`.
8. Open the **Products** tab and request **Community Management API** (needed for company page posting). Wait for approval.
9. Confirm the scopes shown under **Auth → OAuth 2.0 scopes** include `w_organization_social` (Render `LINKEDIN_SCOPES=w_organization_social`).
10. Find the company page numeric ID:
    - Open the LinkedIn company page while logged in as an admin.
    - The admin URL contains it: `https://www.linkedin.com/company/<NUMBER>/admin/`.
    - Copy `<NUMBER>` → Render `LINKEDIN_ORGANIZATION_ID`.
11. The client must be an **admin** of that company page.

---

## 4. TikTok — video only

1. Go to <https://developers.tiktok.com> and sign in.
2. Open **Manage apps** → **Create an app**.
3. App name: `MMC Ops Social`; select a category and description → create.
4. Open the app → **Add products**:
   - **Login Kit** → add
   - **Content Posting API** → add
5. In **Login Kit**, add the redirect URI exactly:

   ```text
   https://mmc-ops-api.onrender.com/api/mobile/ads/oauth/tiktok/callback
   ```

6. In **Login Kit / Scopes**, enable:
   - `user.info.basic`
   - `video.publish`
7. Under app credentials/details, copy:
   - **Client Key** → Render `TIKTOK_CLIENT_KEY`
   - **Client Secret** → Render `TIKTOK_CLIENT_SECRET`
8. For testing before approval:
   - Add the client's TikTok account under **Sandbox / Test users**.
   - Keep Render `TIKTOK_DIRECT_PUBLISH_ENABLED=false` and `TIKTOK_PRIVACY_LEVEL=SELF_ONLY`.
   - In the app, **Share from phone** still works as a fallback.
9. After TikTok approves the app via audit, set:
   - `TIKTOK_DIRECT_PUBLISH_ENABLED=true`
   - `TIKTOK_PRIVACY_LEVEL=PUBLIC_TO_EVERYONE`

TikTok direct posting supports **video only**; photos are rejected for TikTok.

---

## 5. Render — add environment variables

1. Open <https://dashboard.render.com> and sign in.
2. Click the service **mmc-ops-api**.
3. Open the **Environment** tab.
4. Click **Add Environment Variable** for each variable below. Use **Save Changes** when finished; Render redeploys automatically.

```env
ADS_OAUTH_BASE_URL=https://mmc-ops-api.onrender.com

# Generate once in PowerShell and paste the output:
# [Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
ADS_TOKEN_ENCRYPTION_KEY=<paste-base64-key>
```

> Keep `ADS_TOKEN_ENCRYPTION_KEY` stable. Changing it later invalidates saved social connections and the client must reconnect.

```env
STORAGE_DRIVER=s3
S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
S3_REGION=auto
S3_BUCKET=mmc-ads-media
S3_ACCESS_KEY_ID=<from-cloudflare>
S3_SECRET_ACCESS_KEY=<from-cloudflare>
S3_FORCE_PATH_STYLE=false
```

```env
META_APP_ID=<from-meta>
META_APP_SECRET=<from-meta>
META_GRAPH_VERSION=v24.0
```

```env
LINKEDIN_CLIENT_ID=<from-linkedin>
LINKEDIN_CLIENT_SECRET=<from-linkedin>
LINKEDIN_ORGANIZATION_ID=<numeric-company-page-id>
LINKEDIN_SCOPES=w_organization_social
LINKEDIN_API_VERSION=202506
```

```env
TIKTOK_CLIENT_KEY=<from-tiktok>
TIKTOK_CLIENT_SECRET=<from-tiktok>
TIKTOK_DIRECT_PUBLISH_ENABLED=false
TIKTOK_PRIVACY_LEVEL=SELF_ONLY
```

5. Wait for the deploy to finish. Check the log shows the service is live, then open:

   ```text
   https://mmc-ops-api.onrender.com/api/health
   ```

   It should return `{"status":"ok",...}`.

6. If Render was already running before these variables were added, use **Manual Deploy → Deploy latest commit** or **Restart service** after saving.

---

## 6. Mobile app install

1. Install the preview APK with **version code 9 / app version 1.1.0** or newer. The Ads tab needs native modules added in this build; EAS Update alone cannot add them.
2. Open the app and log in with an **Admin** or **Manager** account.
3. The bottom navigation should show: **Home · Quotes · Ads · Stats · Alerts · Account**.

---

# Part B — Client guide (in the mobile app)

Share this section with the client.

## 1. Connect social accounts

1. Open the **MMC Ops** app and log in.
2. Tap **Ads** in the bottom navigation (megaphone icon).
3. In the **Social accounts** card, find the platform:
   - **Facebook Page** → tap **Connect**.
   - **Instagram Business** → tap **Connect** (uses the same Meta login as Facebook; one Meta login connects both when the Instagram is linked to the Facebook Page).
   - **LinkedIn** → tap **Connect**.
   - **TikTok** → tap **Connect**.
4. A browser window opens:
   - Log in to the Facebook / LinkedIn / TikTok account that owns the Page or profile.
   - Choose the Page/account when asked.
   - Approve the requested permissions (**Continue** / **Allow** / **Authorize**).
5. The browser returns to the app. Wait for **Account connected.** and the green **Connected** badge.
6. If you see **Not set up on the server yet**, the developer still needs to add that platform's Render variables.
7. If you see **Reconnect needed**, tap **Connect** again.
8. For TikTok, if you see “direct posting is not approved yet,” use **Share from phone** on the post until the developer enables TikTok direct posting.

## 2. Create and publish a post

1. Stay on the **Ads** tab and scroll to **New post**.
2. Tap **Choose Photo** or **Choose Video**.
3. Allow access to photos/media when your phone asks.
4. Select the file:
   - Photo: JPG, PNG, or WebP, up to 10 MB.
   - Video: MP4, up to 50 MB, up to 60 seconds.
5. Wait for the upload to finish; your preview appears under **New post**.
6. Type a short caption in the **Caption** box.
7. Under **Post to**, tick each connected account that should receive the post.
   - If a photo is selected, TikTok is not offered — TikTok needs a video.
8. Tap **Publish**.
9. Confirm the accounts listed in the **Publish this post?** dialog by tapping **Publish**.
10. Watch **Recent posts**:
    - **Publishing** / **Posting** — still uploading to the platform.
    - **Published** — platform accepted the post.
    - **Needs attention** — some platforms succeeded and some failed; check the red error text.
    - **Failed** — none succeeded.
11. For failed platforms, tap **Retry failed**.
12. To post manually to any platform, tap **Share from phone** and choose the app from the phone share sheet.

## 3. Manage accounts and media

- **Disconnect**: in **Social accounts**, tap **Disconnect** under an account to remove it.
- **Reuse a photo/video**: in **Uploaded media**, tap a thumbnail to select it for a new post.
- **Delete media**: tap the trash icon under an uploaded media item (media used by an existing post cannot be deleted).
- **Refresh**: pull down on the Ads screen to reload account status and post results.

---

## 7. Common errors (quick fixes)

| Message | What it means | Fix |
|---|---|---|
| `Not set up on the server yet` | That platform's Render env is missing, or Render has not redeployed | Add the platform env variables on Render and redeploy |
| `Reconnect needed` | Token expired or access was revoked | Tap **Connect** again and approve |
| `TikTok direct posting is not approved yet` | TikTok audit is pending | Use **Share from phone**, or enable after approval |
| `OAuth redirect error` in browser | Callback URL mismatch | Verify the exact callback URL in the platform's developer console and `ADS_OAUTH_BASE_URL=https://mmc-ops-api.onrender.com` |
| `Could not connect the account` | Login was cancelled, tester access is missing, or the account has no Page/permission | Add the account as tester (development mode) or complete App Review; make sure the account is Page/company admin |
| Media upload fails | File is too large/unsupported, or R2 is not configured | Use JPG/PNG/WebP ≤10 MB or MP4 ≤50 MB; confirm `STORAGE_DRIVER=s3` and R2 keys on Render |
| Publish stays `Publishing` for a long time | Render free tier slept, or platform is still processing | Open the app again to wake the API; pull to refresh Recent posts |
