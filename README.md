# NEON STRIKE GO

Mobile-first AR Laser Tag & GPS Loot-Hunt game packaged as a native **Android APK** (`com.neonstrikego.app`) with 6 realistic 3D procedural weapons, 5 named arena sectors, live GPS + compass PvP tracking, custom scopes, a full offline solo engine, and a drag-and-drop HUD layout editor.

## Download & Install Android APK

1. Open the **Actions** tab in this repository.
2. Click the latest **Build Android APK App** run.
3. Under **Artifacts**, download **`NEON-STRIKE-GO-Android-APK`**, extract **`NEON-STRIKE-GO.apk`** onto your Android phone, and tap it to install.
4. Allow **Install unknown apps** if prompted, then grant **Camera** and **Location** permissions on first launch.

*(Push a tag like `v1.0.0` to also attach `NEON-STRIKE-GO.apk` directly on the **Releases** page.)*

## GitHub Workflow
- **Build Android APK App** (`.github/workflows/android-apk.yml`): Builds the entire game with Bun, syncs it into the native Capacitor Android project (`android/`), configures Android SDK 35 + Java 21, compiles **`NEON-STRIKE-GO.apk`**, and uploads it automatically on every push to `main`/`master` and every `v*` tag.

## Build the Android App Locally

```bash
bun install
bun run lint
bun run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

The installable APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`.

## Run Multiplayer Server (Optional)

Solo mode runs completely offline inside the APK. To host live multiplayer rooms on a local or cloud server:

```bash
bun install
NODE_ENV=production bun run server.ts
```

## Key Features
- **Native Android App Packaging** — Portrait-locked Capacitor 7 app (`com.neonstrikego.app`) with keep-screen-on, dark obsidian splash screen, custom shield app icon across all Android densities, and full camera/GPS/haptics/audio permissions.
- **Standalone Offline Solo Engine** — All 5 named arena sectors, drop-point selection, 6 3D guns, medkits, shields, ammo, power-ups, Golden Airdrops, EMP shockwaves, simulator drones, respawns, and career stats work with zero server needed.
- **Live Phone GPS & Compass PvP** — Walk and turn physically to move across devices, lock onto real opponents by GPS bearing, and trade hits directly (virtual Move Stick remains optional in Settings).
- **Per-Weapon ADS Scopes & Full HUD Editor** — 8X telescopic sniper lens, holographic rifle sights, classic normal FPS Fire button logo (plus 3 alternate styles), dedicated Reload button with progress ring, drag-and-drop button layout editor, and custom sensitivity controls.
