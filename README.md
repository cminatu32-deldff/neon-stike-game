# NEON STRIKE GO

Mobile-first AR Laser Tag & GPS Loot-Hunt party web app with 3D procedural weapons, named arena sectors, live GPS + compass PvP tracking, custom scopes, and a drag-and-drop HUD layout editor.

## Easy Download & Install

### Option 1: Install on Your Phone (PWA)
1. Open the live app URL in **Chrome** (Android) or **Safari** (iPhone).
2. Tap **Install App** on the title screen (or **Share → Add to Home Screen** on iOS).
3. Launch **NeonStrike** full-screen right from your home screen.

### Option 2: Download from GitHub Actions
1. Go to the **Actions** tab in this repository.
2. Open the latest **CI Build & Artifact** run and download `neon-strike-go-build.zip`.
3. Or open **Releases** after pushing a tag like `v1.0.0` (or clicking **Run workflow** on **Release Download Package**) to grab `neon-strike-go-v1.0.0.zip` in one click.
4. Unzip the download, install dependencies (`bun install` or `npm install`), and start the server (`bun run server.ts` or `NODE_ENV=production npm start`).

## GitHub Workflows
- **CI Build & Artifact** (`.github/workflows/ci.yml`): Runs on every push/PR to `main`/`master` — installs with **Bun** (falling back to npm if needed), typechecks (`tsc --noEmit`), builds Vite + PWA assets, smoke-tests `/api/health`, and uploads `neon-strike-go-build.zip`.
- **Release Download Package** (`.github/workflows/release.yml`): Runs on `v*` tags or manual **Run workflow** — builds, packages `neon-strike-go-<tag>.zip`, uploads an artifact, and publishes a GitHub Release.
- **Full Application CI** (`.github/workflows/neon-strike.yml`): Verifies all core AR/HUD/3D source files, checks PWA icons, smoke-tests `/api/health`, and uploads the production bundle.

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
