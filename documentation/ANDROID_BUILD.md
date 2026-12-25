# ANDROID_BUILD.md — Mobile PWA & Capacitor Android Build Guide

## Current Status
- **Installable PWA:** READY (`apps/website/manifest.json`, `apps/website/sw.js`, SVG icons).
- **Capacitor Config & Touch Controls:** READY (`apps/mobile/capacitor.config.json`, `apps/mobile/package.json`, `apps/mobile/touch-controls.js`).
- **Android APK Binary Build:** **BLOCKED** — Node.js/npm, Java JDK 17+, and Android SDK (`ANDROID_HOME`) are not currently installed on this Windows host.

## Steps to Build the Android APK (after installing prerequisites)
1. Install **Node.js LTS**, **OpenJDK 17+**, and **Android Studio / Android SDK**.
2. Open PowerShell in `motion-graphics-builder/apps/mobile`:
   ```powershell
   npm install
   npx cap add android
   npx cap sync android
   cd android
   .\gradlew assembleDebug
   ```
3. Output APK path: `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`.
4. Note: Exported `.mgtemplate.json` and `.mgtemplate.zip` files remain 100% compatible between the website and the Android app.
