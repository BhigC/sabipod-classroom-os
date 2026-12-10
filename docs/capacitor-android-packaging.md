# Semifinals Packaging Guide: Capacitor Android `.apk` (Zero-Internet Distribution)

**Scope:** Phase 2 / XPRIZE Moonshot Semifinals (~10 schools / ~160 learner tablets + 20 teacher phones, Mid-2027)  
**Phase 1 Reality Note:** During December 2026 – January 2027 Nigeria pilots and the February 15, 2027 Qualifying Submission, **SomaLoop runs natively as an Android Chrome PWA ("Add to Home Screen")** built directly by `vite-plugin-pwa` (`dist/sw.js`). Chrome PWA handles IndexedDB, `getUserMedia` mic/camera, and browser `<a download>` exports with zero Android Studio dependency.  
**Why Add Capacitor in Phase 2:** On managed multi-school Android Go tablet fleets, an installed `.apk` removes Chrome's address bar and tab switcher, locks reliably into Android Screen Pinning / Kiosk mode for 6-year-olds, and installs cleanly from an OTG USB stick or SD card with zero internet access.

---

## 1. Capacitor Stack & Initialization

SomaLoop's production build already outputs static client assets into `dist/` (`npm run build`). Packaging into Android requires these exact packages in Phase 2:

- `@capacitor/core`
- `@capacitor/cli` (devDependency)
- `@capacitor/android`
- `@capacitor/filesystem` (replaces Web `<a download>` file saves inside Android WebView)
- `@capacitor/share` (hands exported CSV/JSON files to Android local share sheet / Bluetooth / Nearby Share / Files app)

### 1.1 Installation & Config Commands (Run on Developer Build Machine)

```bash
npm install @capacitor/core @capacitor/filesystem @capacitor/share
npm install -D @capacitor/cli
npm install @capacitor/android
npx cap init "SomaLoop Classroom OS" org.somaloop.classroom --web-dir dist
npx cap add android
```

Recommended `capacitor.config.ts` aligned with `vite.config.ts`:

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.somaloop.classroom',
  appName: 'SomaLoop Classroom OS',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
```

Keeping `androidScheme: 'https'` is critical so `navigator.mediaDevices.getUserMedia` (both microphone capture in `audioEngine.ts` and `VoicePackStudio.tsx` and camera QR scanning in `QrSyncPanel.tsx`) runs inside a secure origin inside Android WebView.

---

## 2. Android Manifest & Runtime Permissions (`android/app/src/main/AndroidManifest.xml`)

SomaLoop uses microphone capture (`OralEchoBar`, `VoicePackStudio`), rear camera scanning (`QrSyncPanel` via `jsqr`), and local file exports. Add the exact permissions below inside `<manifest>` in `android/app/src/main/AndroidManifest.xml`:

```xml
<!-- Oral phonics VAD + Teacher Voice Pack recording -->
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

<!-- Bidirectional QR Sync camera scanner (optional hardware so camera-less tablets still install) -->
<uses-permission android:name="android.permission.CAMERA" />
<uses-feature android:name="android.hardware.camera" android:required="false" />
<uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />

<!-- Offline file read/write fallback on older Android Go (API <= 32) -->
<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />
```

### 2.1 WebView `WebChromeClient` Permission Bridge
Unlike desktop Chrome, Android System WebView blocks `getUserMedia()` unless the host `BridgeActivity` both holds OS runtime permissions (`ActivityCompat.requestPermissions` for `Manifest.permission.RECORD_AUDIO` and `Manifest.permission.CAMERA`) **and** forwards WebView permission requests inside `WebChromeClient.onPermissionRequest`:

1. Request Android OS `RECORD_AUDIO` and `CAMERA` permissions on first Teacher/Pod boot (or before invoking `getUserMedia`).
2. In `MainActivity.java` / `BridgeWebChromeClient` customization, verify `request.getOrigin()` matches `https://localhost` (Capacitor's local bundled origin) and call `request.grant(request.getResources())` only for `PermissionRequest.RESOURCE_AUDIO_CAPTURE` and `PermissionRequest.RESOURCE_VIDEO_CAPTURE`.
3. Never weaken origin checks or grant permissions to external origins (SomaLoop loads zero external URLs).

---

## 3. Replacing Web `<a download>` Exports Inside Capacitor WebView

Inside standard Android Chrome PWA, `Blob` + `URL.createObjectURL()` + `<a download>` triggers the OS download manager cleanly. Inside an embedded Android WebView (`Capacitor`), clicking a synthetic `<a download>` `blob:` link frequently fails silently or produces zero file output.

### 3.1 Exact Codebase Callsites to Bridge
Every offline export in SomaLoop currently flows through two exact places:
1. **`src/utils/browserFile.ts` (`downloadTextFile(content, filename, mimeType)`):**
   - Called by `src/components/teacher/EgraAssessor.tsx` -> `somaloop-assessments-anonymized.csv`
   - Called by `src/components/teacher/VoicePackStudio.tsx` -> `somaloop-voicepack-<lang>.json`
   - Called by `src/components/judge/TeaSimulator.tsx` -> `somaloop-tea-appendix-c.csv`
2. **`src/components/teacher/QrSyncPanel.tsx` (`handleDownloadJson`):**
   - Currently builds `somaloop-<podId>-<direction>.json` via `URL.createObjectURL` + `<a download>`; route this through `downloadTextFile()` so all 4 exports share one native Capacitor bridge.

### 3.2 Native Export Adapter (`Capacitor.isNativePlatform()`)

Update `downloadTextFile` (or a dedicated async helper `saveOfflineFile`) to branch cleanly when running inside Capacitor while keeping browser PWA behavior intact:

```ts
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export async function exportTextArtifact(
  content: string,
  filename: string,
  mimeType: string,
): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    // Existing browser PWA path (ObjectURL + <a download> with 1s delayed revoke)
    return downloadTextFile(content, filename, mimeType);
  }

  // 1. Write file into app cache or public Documents directory offline
  const written = await Filesystem.writeFile({
    path: `SomaLoop/${filename}`,
    data: content,
    directory: Directory.Documents,
    encoding: Encoding.UTF8,
    recursive: true,
  });

  // 2. Hand file URI to Android Share / Nearby Share / Bluetooth / Files viewer
  await Share.share({
    title: filename,
    text: 'SomaLoop offline classroom export',
    url: written.uri,
    dialogTitle: `Save or share ${filename}`,
  });

  return true;
}
```

### 3.3 Printable Stimulus & Badge Kit Note (`PrintKitView.tsx`)
In browser PWA mode, `PrintKitView.tsx` calls `window.print()` using `@media print` CSS rules (`src/styles/global.css`). Android WebView supports `PrintManager` only via native `WebView.createPrintDocumentAdapter()`. For 10-school Semifinals deployments, keep a pre-rendered PDF copy of each language pack's 1-page Stimulus Sheet and cut-out badge grid inside the field deployment kit USB drive (or hook `PrintManager` in `MainActivity`) so schools without printers can print laminated sheets at a district print shop ahead of Week 1.

---

## 4. Building, Signing & Zero-Internet Tablet Provisioning

### 4.1 Reproducible Build & Release Signing

```bash
# 1. Build production static bundle (verified TypeScript + Workbox assets)
npm run build

# 2. Copy updated dist/ into Android native shell
npx cap sync android

# 3. Build signed release APK offline using Gradle
cd android
./gradlew assembleRelease
```

Sign `app-release-unsigned.apk` with Team SomaLoop's offline release keystore using Android `apksigner` and generate a verification hash:

```bash
apksigner sign \
  --ks somaloop-release.jks \
  --ks-key-alias somaloop-deploy \
  --out somaloop-classroom-os-v0.2.0.apk \
  android/app/build/outputs/apk/release/app-release-unsigned.apk

apksigner verify --verbose somaloop-classroom-os-v0.2.0.apk
shasum -a 256 somaloop-classroom-os-v0.2.0.apk > somaloop-classroom-os.sha256
```

### 4.2 Zero-Internet Classroom Provisioning (8 Tablets + 1 Teacher Phone)
At a school cluster with **zero internet**:
1. **Master USB OTG Drive / microSD Kit:** Copy `somaloop-classroom-os-v0.2.0.apk`, `somaloop-classroom-os.sha256`, regional `somaloop-voicepack-<lang>.json` bundle(s), and printable PDF stimulus sheets onto an OTG USB-A/USB-C drive (plus one backup microSD card).
2. **Sideload via USB (`adb`) or On-Device File Manager:**
   - **Fastest fleet method (laptop + USB cable):** Enable USB Debugging temporarily -> run `adb install -r somaloop-classroom-os-v0.2.0.apk` on each tablet -> disable USB Debugging immediately after verification.
   - **Zero-laptop method:** Plug OTG drive into tablet -> allow temporary `"Install unknown apps"` for Android Files -> install APK -> **revoke `"Install unknown apps"` permission immediately** afterward so children cannot sideload software.
3. **Pod Pinning & Offline Smoke Test:**
   - Open SomaLoop on each tablet -> unlock Teacher Copilot (PIN `1234`, then set school Teacher PIN in `Roster`) -> import the recorded `somaloop-voicepack-<lang>.json` in `Voice Studio` -> assign tablet's pod (`POD-1`..`POD-8`) -> return to `Pod View` -> enable **Android Screen Pinning** (Settings -> Security -> App Pinning) so Grade 1 learners stay safely inside SomaLoop without exiting to device settings.
4. **Verify QR Sync Round-Trip:** Scan a test `Pod -> Teacher QR` from `POD-1` onto the Teacher Smartphone in Airplane Mode before leaving the school staging room.
