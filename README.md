# Nodal — Visual Mind Map & Node Graph Studio

A dark-mode, Apple-inspired spatial canvas for hierarchical mind maps and free-form node graphs. Ships as both a web app and a native **Rust + Tauri v2** Windows 10/11 desktop app (`.exe` / `.msi`).

## Features

- **Unified Graph Model**: Mix tree mind maps and free-form shader-style node graphs with cross-links in the same file.
- **Drag-to-Link from `+` Handle**: Hover any node (including parent/root nodes):
  - **Click `+`** to add a child node.
  - **Drag `+`** onto any other node to connect them with a live curved wire.
- **Layouts**: Manual, Tree Left-to-Right, Tree Top-Down, and Radial with spring-animated transitions.
- **Custom Controls & Design Gallery**: Press `Ctrl+Shift+G` to inspect all tokens, toggles, sliders, segmented controls, and color palettes.
- **Keyboard Shortcuts**: Press `?` anytime to view the full shortcut list (`Tab` add child, `Enter` sibling, `Ctrl+Z/Y` undo/redo, `Ctrl+F` search, `F` fit to view).
- **Save & Export**: `.mmap` JSON (versioned with migrations), SVG, PNG, and Markdown outline.

## Compile the Windows 10/11 `.exe` on GitHub Actions

1. Push this repository to GitHub (on branch `main` or `master`).
2. Open your repository's **Actions** tab.
3. The **Build Windows Desktop App (.exe)** workflow starts automatically (or click **Run workflow** manually).
4. Once finished, download your compiled app under **Artifacts**:
   - `Nodal-Windows-Installer-exe` — Windows 10/11 setup installer (`Nodal_0.1.0_x64-setup.exe`)
   - `Nodal-Windows-Portable-exe` — standalone `nodal.exe`
   - `Nodal-Windows-msi` — MSI installer package

## Local Development

```bash
npm install
npm test          # run pure graph/layout/IO unit tests
npm run dev       # start web canvas on http://localhost:3000
npm run build     # production build
```

To build the native desktop binary locally (requires Rust stable + Windows WebView2):

```bash
npx @tauri-apps/cli@2 dev
npx @tauri-apps/cli@2 build
```
