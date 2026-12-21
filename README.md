# TrimDock v3.1.0

**Private, zero-ads Video, Photo, PDF & AI Toolkit** — built as a static web app ([GitHub Pages](https://sachinbossprajapatiyt-netizen.github.io/clipforge-app/www/)) and packaged for Android / Google Play Store via Capacitor 6 (`com.trimdock.app`).

All media editing runs locally on your device. No videos, photos, PDFs, or exports are uploaded to TrimDock servers.

## Features (14 Local Tools)

### Video Tools
- **Video Splitter** — split into 15s, 30s, 60s, or custom-length clips with optional ZIP export.
- **Custom Range Cut** — trim exact start/end times with live preview and optional mute.
- **Speed, Mute & Audio** — change playback/export speed, mute, or extract WEBM/WAV audio.
- **Frame Grabber** — capture JPG/PNG video snapshots and bundle them in a ZIP.
- **Resize, Rotate & Compress** — downscale to 720p/480p, rotate, or flip horizontally.
- **Short Video to GIF** — convert 2–5 second clips into lightweight animated GIFs.

### Photo & PDF Tools
- **Photo Compressor (KB)** — quality slider, exact KB target presets (20/50/100/200 KB), JPG/WEBP/PNG, before/after slider, and batch ZIP.
- **Photo Format Converter** — single or batch JPG/PNG/WEBP conversion with ZIP export.
- **Social & DP Cropper** — 9:16, 16:9, 1:1, 4:5 presets with zoom, offset, and optional Reels/Shorts safe-zone guide.
- **Thumbnail & Watermark Editor** — outlined text, background pill, font size, position, opacity, and optional logo overlay.
- **Image to PDF** — A4/Letter/Fit pages, orientation, margins, and image reordering.
- **Passport / ID Photo Sheet Maker** — A4 or 4×6 sheets with 6, 8, or 12 copies and PNG/PDF export.

### AI & Utility Tools
- **Background Remover & Changer** — client-side `@imgly/background-removal` with live before/after slider and transparent/solid/gradient/custom-image backgrounds (first use downloads the model over the internet).
- **QR Code Maker (Offline)** — generate custom QR codes locally for URLs, text, Wi-Fi, UPI, WhatsApp, and email with PNG download and clipboard copy (no internet required).

## v3.1.0 Google Play Store Highlights
- **Zero ads & zero tracking**: all ad scripts and ad slots removed from HTML, CSS, JS, Privacy Policy, and Terms of Use.
- **Native Capacitor integration**:
  - `@capacitor/filesystem` + `@capacitor/share` wired through `window.TrimDockSave` (saves to `Documents/TrimDock`, falls back to app cache if needed, opens native Share sheet, and falls back to browser download on web).
  - `@capacitor/app` hardware `backButton` listener (closes active tool back to lobby; exits app from lobby).
  - `@capacitor/haptics` native light impact feedback wired into `playTapSound()` (falls back to `navigator.vibrate(12)` on web).
- **Memory & network safety**:
  - **150 MB** hard video cap with a **100 MB** large-file warning across Video Splitter and video tools.
  - Offline detection and timeout guards for `loadScript()`, `loadJSZip()`, `gif.worker.js`, and AI background removal.
- **Service Worker (`www/sw.js`)**:
  - Network-first caching (`trimdock-v2`) on web.
  - Automatically disabled and unregistered inside Capacitor native Android WebView.
- **Android config (`capacitor.config.json`)**:
  - `appId`: `com.trimdock.app`
  - `appName`: `TrimDock`
  - `android.webContentsDebuggingEnabled`: `false`

## External CDNs (On-Demand)
No advertising SDKs or analytics scripts are used. Public CDNs used only for fonts and optional libraries:
- `fonts.googleapis.com` / `fonts.gstatic.com` — DM Sans & Space Grotesk typography
- `cdn.jsdelivr.net` — `jszip@3.10.1` and `@imgly/background-removal@1.4.5`
- `cdnjs.cloudflare.com` — `gif.js@0.2.0` (`gif.js` + `gif.worker.js`) and `jspdf@2.5.1`

## Development & Capacitor Sync
No bundler is required; the web app lives directly in `www/`.

```bash
npm install
npx cap add android   # first time only
npx cap sync android
```

## GitHub Actions CI/CD (`.github/workflows/build-android.yml`)
Uses Node.js 22, `actions/setup-java@v5` (Temurin Java 21), Pillow for density-wise & adaptive launcher icons, and Android API 35 (`minSdkVersion 24`, `compileSdkVersion 35`, `targetSdkVersion 35`).

Jobs:
1. **`build-debug-apk`** — builds and uploads `TrimDock-Debug-APK` (`app-debug.apk`).
2. **`build-signed-release-aab`** — builds and uploads `TrimDock-Release-AAB` (`app-release.aab`) when all four GitHub Actions secrets are configured:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_STORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`

## Links & Contact
- Live web app: [https://sachinbossprajapatiyt-netizen.github.io/clipforge-app/www/](https://sachinbossprajapatiyt-netizen.github.io/clipforge-app/www/)
- Privacy Policy: [www/privacy.html](www/privacy.html)
- Terms of Use: [www/terms.html](www/terms.html)
- Contact: [sachinbossprajapatiyt@gmail.com](mailto:sachinbossprajapatiyt@gmail.com)
