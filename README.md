# NEON STRIKE GO

Mobile-first AR Laser Tag & GPS Loot-Hunt party web app with 3D procedural weapons, named arena sectors, live GPS + compass PvP tracking, custom scopes, and a drag-and-drop HUD layout editor.

## Easy Download & Install

### Option 1: Install the Native Android App (`.apk`)
1. Go to the **Actions** tab in this repository and open the latest **Build Android APK App** run.
2. Download **`NEON-STRIKE-GO-Android-APK`** and unzip **`NEON-STRIKE-GO.apk`** onto your Android phone.
3. Tap the APK to install (allow **Install unknown apps** if prompted), grant **Camera** and **Location** permissions on first launch, and play full-screen right from your home screen with your custom **NEON STRIKE GO** app icon!
*(Push a tag like `v1.0.0` to also attach `NEON-STRIKE-GO.apk` directly on the **Releases** page.)*

### Option 2: Install on iPhone / Any Phone (Home Screen App)
1. Open the app URL in **Safari** (iPhone) or **Chrome** (Android).
2. Tap **Install App** (or **Share → Add to Home Screen** on iOS).
3. Launch **NeonStrike** full-screen offline or online right from your home screen.

### Option 3: Download Game Bundles from GitHub Actions
1. Open the latest **CI Build & Full Game Packages** run under **Actions**.
2. Download **`neon-strike-go-full-game.zip`** (complete game + multiplayer server + `HOW-TO-RUN.txt`) or **`neon-strike-go-web-html.zip`** (built game bundle).

## GitHub Workflows
- **Build Android APK App** (`.github/workflows/android-apk.yml`): Installs Java 21 + Android SDK 35, builds the complete game, syncs Capacitor Android, compiles the installable **`NEON-STRIKE-GO.apk`**, and uploads it (plus attaches it to GitHub Releases on `v*` tags).
- **CI Build & Full Game Packages** (`.github/workflows/ci.yml`): Installs with **Bun** (with npm fallback), typechecks, builds all HTML/JS/CSS/PWA files, verifies `index.html` and manifest/service worker outputs, smoke-tests `/api/health` and served HTML, and uploads both `neon-strike-go-web-html.zip` and `neon-strike-go-full-game.zip`.
- **Deploy Game HTML to GitHub Pages** (`.github/workflows/pages.yml`): Builds with the right GitHub Pages base path (`VITE_BASE_PATH`), creates `404.html` + `.nojekyll`, and publishes the playable game HTML directly to GitHub Pages.
- **Release Download Package** (`.github/workflows/release.yml`): Runs on `v*` tags or manual **Run workflow** — verifies and attaches both Web HTML and Full Game zips to a GitHub Release.
- **Full Application CI** (`.github/workflows/neon-strike.yml`): Verifies every core HTML, PWA, AR, HUD, and 3D source file, smoke-tests the server, and uploads the full production build.

## Run Locally

This repository uses **Bun** (`bun.lock`), and also works with **npm** / **Node.js 22+**.

```bash
bun install
bun run dev
```

*(Or with npm: `npm install && npm run dev`.)*

Open `http://localhost:3000` (use HTTPS or a tunnel when testing rear camera + GPS/compass on real phones).

## Production Build

```bash
bun run lint
bun run build
NODE_ENV=production bun run server.ts
```

*(Or with npm on Node.js 22.18+: `npm run lint && npm run build && NODE_ENV=production npm start`.)*

## Key Features
- **Live Phone GPS & Compass PvP** — Walk and turn physically to move across devices, lock onto real opponents by GPS bearing, and trade hits directly (virtual Move Stick remains optional in Settings for desk testing).
- **5 Named Arena Sectors** — Core Hub, North Plaza, East Overpass, South Dock, and West Tower, each populated automatically with distinct guns, medkits, shields, ammo, and power-ups.
- **Starting Drop Map** — Pick your starting drop point on the tactical map and deploy with the **MX-9 Tactical Pistol**.
- **6 Realistic 3D Procedural Weapons** — MX-9 Pistol, Viper-45 SMG, Breacher-12 Shotgun, MK-18 Carbine, Lancer-88 Rail Sniper, and Hydra-6 Rotary Cannon with shell ejection and 3D glowing bullet tracers.
- **Per-Weapon ADS Scopes & Full HUD Editor** — 8X telescopic sniper lens, holographic rifle sights, 4 selectable Fire button designs, dedicated Reload button with progress ring, drag-and-drop button positioning, presets (`Classic`, `4-Finger`, `Lefty`, `Minimal`), and custom sensitivity controls.
