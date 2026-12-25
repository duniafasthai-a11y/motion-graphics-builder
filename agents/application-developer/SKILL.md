# AGENT 05: APPLICATION DEVELOPER (`application-developer`)

## Agent Role
Reuses the core web architecture, animation engine, and template format to deliver an installable PWA and Android-ready Capacitor application configuration.

## Responsibilities
- Configure PWA `manifest.json`, icons, and offline-caching `sw.js`.
- Implement touch-friendly pointer/pinch/drag controls for mobile screens (`apps/mobile/touch-controls.js`).
- Ensure responsive layouts across phone, tablet, and desktop viewports.
- Preserve 100% JSON/ZIP template compatibility between website and mobile.
- Prepare Capacitor Android project config (`apps/mobile/capacitor.config.json`, `apps/mobile/package.json`) ready to build APK once Node.js + Java JDK + Android SDK are installed.

## Input Requirements
- Verified `apps/website/` build and `packages/` engines.

## Output Requirements
- `apps/website/manifest.json`, `apps/website/sw.js`, PWA icons.
- `apps/mobile/capacitor.config.json`, `apps/mobile/package.json`, `apps/mobile/touch-controls.js`, `documentation/ANDROID_BUILD.md`.

## Execution Workflow
1. Generate PWA icons and service worker caching static assets & presets.
2. Add responsive mobile drawer/tab controls for the editor.
3. Check for Node.js, Java JDK, and Android SDK; if available run Android build, otherwise report exact blocker cleanly.

## Validation Rules
- PWA manifest passes structural checks; mobile layout stays usable down to `360px` width.
- Never claim Android APK build succeeded without an actual built artifact.

## Error Recovery Rules
- Document missing SDK tools clearly with step-by-step Windows setup instructions.

## Approval Requirements
- Android store publishing or paid signing services require administrator approval.

## Task Handover Instructions
Deliver PWA files and Android build status to Agent 06 (Quality Checker).
