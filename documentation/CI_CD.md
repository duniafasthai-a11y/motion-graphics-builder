# CI_CD.md — Automated CI/CD & Cloud Release Pipeline

## Workflows Included (`.github/workflows/`)

### 1. `ci.yml` — Automated Test, Container Build & Production Deploy
Runs automatically on every `push` and `pull_request` to `main` / `master`:
1. **`validate-and-test`**:
   - Python syntax verification (`py_compile`) across backend & scripts
   - Strict schema + uniqueness check of all 20 presets (`scripts/validate_presets.py 20`)
   - Full unit & live SQLite REST API integration tests (`python -m unittest discover -s tests -v`)
   - Automated backup snapshot creation (`scripts/backup.py ci-check`)
   - Uploads QA & backup artifacts
2. **`docker-build`**:
   - Builds production container image from `Dockerfile`
   - Boots container and smoke-tests `GET /api/health`
3. **`deploy-production`**:
   - On push to `main`, triggers `RENDER_DEPLOY_HOOK_URL` (GitHub Repository Secret) automatically when configured.

### 2. `android-release.yml` — Cloud Capacitor Android APK Builder
Runs on manual trigger (`workflow_dispatch`) or version tags (`v*`):
1. Sets up **Node.js 20** + **Java JDK 17 (Temurin)** on GitHub Actions Ubuntu runner
2. Installs Capacitor in `apps/mobile` and syncs the shared `apps/website` bundle
3. Runs `./gradlew assembleDebug`
4. Uploads downloadable **`MotionCraft-Android-Debug-APK`** artifact — no local Android Studio required!

## One-Time Setup for Permanent Launch
1. Create a GitHub repository and push `motion-graphics-builder/`.
2. Connect the repo to **Render** (`render.yaml`) or **Railway** (`railway.json`).
3. (Optional) Paste Render's Deploy Hook URL into GitHub → **Settings → Secrets → Actions → `RENDER_DEPLOY_HOOK_URL`** for automatic zero-touch deploys on every push.
4. Go to **Actions → Android APK Build (Capacitor) → Run workflow** to build & download your Android `.apk` anytime.
