# Branding Asset Inventory — Zevrik

## 1. Visual Identity & Design Decisions

- **Symbol**: Angular geometric **"Z"** prism inside a rounded dark navy container (`#0B1120`), carrying three luminous circular nodes (top-right `#E0F2FE`, bottom-left `#C7D2FE`, center `#F8FAFC`) symbolizing unified AI agents, multi-folder workspaces, and universal extensions.
- **Color Palette**:
  - Container / Dark Surface: `#0B1120` (deep slate navy), `#111827` (dark logo badge)
  - Dark-theme Primary Gradient: `#38BDF8` (sky) → `#6366F1` (indigo)
  - Light-theme Primary Gradient: `#2563EB` (cobalt) → `#4F46E5` (violet-indigo)
  - Wordmark Ink: `#F8FAFC` on dark, `#0F172A` on light
  - Subtitle Tagline: `UNIVERSAL AGENT ECOSYSTEM` (`#94A3B8` dark / `#475569` light)
- **Typography**: `Inter, system-ui, -apple-system, Segoe UI, sans-serif` (700 bold wordmark, 500 tracked uppercase tagline).
- **Originality**: New vector geometry independent from OpenCode's monogram; upstream `.github/assets/logo-ornate-{dark,light}.svg` assets remain untouched in place for historical completeness.

---

## 2. Generated Assets

| Asset Path | Format / Dimensions | Purpose |
| :--- | :--- | :--- |
| `.github/assets/zevrik-logo-dark.svg` | SVG (`420×96`) | Primary README & docs logo (dark mode) |
| `.github/assets/zevrik-logo-light.svg` | SVG (`420×96`) | Primary README & docs logo (light mode) |
| `.github/assets/zevrik-mark.svg` | SVG (`128×128`) | Standalone square monogram mark |
| `.github/assets/zevrik-favicon.svg` | SVG (`64×64`) | Scalable vector favicon |
| `packages/desktop/apps/web/pwa/icons/favicon-32.png` | PNG (`32×32`) | Web browser favicon |
| `packages/desktop/apps/web/pwa/icons/favicon-96.png` | PNG (`96×96`) | HiDPI browser favicon |
| `packages/desktop/apps/web/pwa/icons/apple-touch-icon.png` | PNG (`180×180`, maskable safe-area) | iOS Home Screen icon |
| `packages/desktop/apps/web/pwa/icons/icon-192.png` | PNG (`192×192`) | Web PWA icon |
| `packages/desktop/apps/web/pwa/icons/icon-512.png` | PNG (`512×512`) | Web PWA icon |
| `packages/desktop/apps/web/pwa/icons/maskable-192.png` | PNG (`192×192`, full-bleed maskable) | Android adaptive PWA icon |
| `packages/desktop/apps/web/pwa/icons/maskable-512.png` | PNG (`512×512`, full-bleed maskable) | Android adaptive PWA icon |
| `packages/desktop/apps/desktop/assets/icon.ico` | ICO (`16, 24, 32, 48, 64, 128, 256`) | Windows Desktop executable & taskbar icon |
| `packages/desktop/apps/desktop/assets/icon/icon-1024.png` | PNG (`1024×1024`) | High-resolution desktop master icon |
| `packages/desktop/apps/desktop/assets/icon/art-512.png` | PNG (`512×512`) | Desktop splash/artwork icon |
| `packages/desktop/apps/desktop/assets/icon/linux/{16,22,24,32,48,64,128,256}.png` | PNG (multiple sizes) | Linux hicolor icon theme sizes |

All raster icons were rendered with 4× supersampling and Lanczos resampling via Pillow `12.0.0` from the exact same normalized coordinates as `.github/assets/zevrik-mark.svg`.

---

## 3. Unmodified Upstream Icon Sets

- `packages/desktop/apps/desktop/assets/icon-dev/*` and `icon-prod/*` (including macOS `icon.icns` / `icon.icon`) were intentionally left as-is for follow-up macOS iconutil/composer regeneration when packaging macOS builds.
- `packages/desktop/apps/desktop/assets/fonts/OpenMono-Icons.ttf` and core UI/file/provider icons remain governed by `THIRD_PARTY_NOTICES.md` and `packages/desktop/scripts/web-icons.mjs`.
