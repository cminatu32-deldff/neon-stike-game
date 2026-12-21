# NEON STRIKE GO

Mobile-first AR Laser Tag & GPS Loot-Hunt party web app with 3D procedural weapons, named arena sectors, live GPS + compass PvP tracking, custom scopes, and a drag-and-drop HUD layout editor.

## Easy Download & Install

### Option 1: Install on Your Phone (PWA)
1. Open the live app URL in **Chrome** (Android) or **Safari** (iPhone).
2. Tap **Install App** on the title screen (or **Share → Add to Home Screen** on iOS).
3. Launch **NeonStrike** full-screen right from your home screen.

### Option 2: Download Full Built Game from GitHub Actions
1. Go to the **Actions** tab in this repository and open the latest **CI Build & Full Game Packages** run.
2. Download either:
   - **`neon-strike-go-web-html.zip`** — All built game HTML (`index.html`, `404.html`), JS/CSS bundles, PWA manifest, service worker, and icons (ready for static hosting).
   - **`neon-strike-go-full-game.zip`** — Complete runnable game (`dist/`, `server.ts`, full `src/`, `public/`, config files, and `HOW-TO-RUN.txt`) for live multiplayer rooms.
3. Or open **Releases** after pushing a tag like `v1.0.0` (or clicking **Run workflow** on **Release Download Package**) to grab both zips in one click.

### Option 3: Play Directly on GitHub Pages
1. In your GitHub repo, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main` (or trigger **Deploy Game HTML to GitHub Pages** in the **Actions** tab) to publish the built game HTML automatically.
*(Note: GitHub Pages serves the static HTML/PWA game; for real-time WebSocket multiplayer rooms, run `neon-strike-go-full-game.zip`.)*

## GitHub Workflows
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
