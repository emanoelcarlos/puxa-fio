# PuxaFio

**PuxaFio** is a browser-based 2D CAD drafting tool for building electrical floor plans, preliminary load schedules, and room-by-room bills of materials. It is inspired by ABNT NBR 5410, NBR 5444, and NBR IEC 60617 symbology standards and runs 100% client-side with automatic persistence in `localStorage`.

> **Disclaimer:** PuxaFio is an auxiliary drafting and estimation tool. It does not replace full engineering calculations or the supervision of a licensed electrical professional.

---

## Features

### Interactive 2D CAD Canvas
- **Drawing & Editing Tools:** Select (`V`), Pan (`Space` or middle-click), Wall (`W`), Conduit (`E`), Room Label (`T`), Ruler (`M`), and Area (`A`).
- **Smart Snapping:** Configurable grid snap (`0.10 m`, `0.25 m`, `0.50 m`) plus automatic wall-alignment and wall cutouts for doors and windows.
- **Manipulation & Organization:** Multi-select via `Shift+Click` or marquee drag, group/ungroup (`Ctrl+G` / `Ctrl+Shift+G`), layer ordering (front/back/up/down), rotation (`R`), horizontal/vertical flip (`H` / `Y`), and right-click context menu.
- **Measurements:** Linear ruler showing total distance plus `ΔX` / `ΔY` deltas in meters, and rectangular area tool in `m²`.
- **Reference Floor Plan Overlay:** Import or drop an image onto the canvas, adjust opacity, and lock its position to trace walls and electrical points over an architectural plan.
- **Undo / Redo:** Up to 50 history snapshots (`Ctrl+Z` / `Ctrl+Y`) with automatic local persistence.

### Electrical Symbology Catalog
- **49 NBR Symbols** grouped across 7 categories:
  - Architecture (doors, windows)
  - Lighting (ceiling, recessed, wall sconces, linear/LED, emergency, spotlights)
  - Switches (single-pole, double-pole, 3-way, 4-way, multi-gang, switch+outlet combo, timer, doorbell, occupancy sensor, dimmer)
  - Outlets (low, mid-height, high, duplex, triplex, floor, dedicated appliance TUE, air conditioning)
  - Panels & Boxes (QDC, QGLF, kWh meter, ceiling/wall/floor junction boxes)
  - Motors & Telecom (motor/pump, transformer, siren, intercom, RJ45 data, TV, telephone)
  - Single-Line / Protection (1P breaker, RCD/IDR, SPD/DPS, grounding PE)
- **Live Search & Drag-and-Drop:** Filter symbols by name or category and drag them directly onto the canvas (or click to place at the viewport center).
- **Configurable Multi-Gang Switches:** Dynamically add, remove, or change individual switch gang types (`Single-Pole`, `3-Way`, `4-Way`, `Double-Pole`).

### Properties Inspector, Load Schedule & Bill of Materials
- **Properties Panel:** Edit circuit ID, power (`VA`), switch command letters, room assignment, window width, rotation, scale, wall thickness, conduit routing style (`Ceiling Recessed`, `Wall Recessed`, `Surface Mounted`), wire gauge, and NBR conductor counts (`Phase`, `Neutral`, `Ground`, `Return`).
- **Load Schedule:** Live summary of total connected load (`VA`), lighting points, outlet points, total conduit length (`m`), and per-circuit current estimates (`127V`).
- **Bill of Materials (BOM):** Automatic item quantities with optional **By room** grouping, click-to-select matching elements on the canvas, and drag-and-drop reassignment between rooms.

### Import, Export & Preferences
- **Export:** High-resolution `.PNG`, `.SVG` vector drawing, and editable `.JSON` project backups.
- **Import:** Load saved `.JSON` project files or restore the built-in sample 2-bedroom + office floor plan at any time.
- **Settings:** Light/Dark theme toggle, grid step size, global symbol scale (`55%`–`120%`), and scroll-wheel zoom sensitivity.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `V` | Select tool |
| `W` | Wall tool |
| `E` | Conduit tool |
| `T` | Room label tool |
| `M` | Ruler measurement tool |
| `A` | Area measurement tool |
| `Space` (hold) / Middle-click | Pan canvas |
| `Ctrl+Z` / `Cmd+Z` | Undo |
| `Ctrl+Y` / `Cmd+Y` | Redo |
| `Ctrl+G` / `Cmd+G` | Group selected elements |
| `Ctrl+Shift+G` / `Cmd+Shift+G` | Ungroup selected elements |
| `R` | Rotate selected symbol(s) by 45° |
| `H` / `Y` | Flip selected symbol(s) horizontally / vertically |
| `Delete` / `Backspace` | Delete selected element(s) |
| `Escape` | Close modals/menus and clear selection |

---

## Tech Stack

- **React 19** + **TypeScript**
- **Vite 6**
- **Tailwind CSS 4**
- **HTML5 2D Canvas**
- **Vitest** + **Testing Library**

---

## Project Structure

```text
src/
├── canvas/          # 2D canvas symbol shapes & scene renderer
├── components/
│   ├── canvas/      # EditorCanvas & CanvasContextMenu
│   ├── common/      # BrandLogo, Icons, Modal, Toast
│   ├── layout/      # Header, LeftSidebar, RightSidebar
│   ├── modals/      # ExportModal, SettingsModal, AboutModal
│   └── sidebar/     # PropertiesPanel, SchedulePanel, LayerOrderControls
├── constants/       # Editor constants, NBR symbol catalog, sample project
├── context/         # ProjectContext (state, undo/redo history, localStorage sync)
├── hooks/           # useTheme, useToast, useEditorShortcuts
├── types/           # TypeScript domain and editor interfaces
└── utils/           # Geometry, normalization, schedule/BOM calculation, export helpers
```

---

## Getting Started & Commands

### Prerequisites
- **Node.js** (v18+ recommended; tested with v22)
- **npm** (v9+ recommended)

### 1. Install dependencies

```bash
npm install
```

### 2. Run the development server

Starts Vite with hot module replacement (HMR) at `http://localhost:5173`:

```bash
npm run dev
```

### 3. Type-check the codebase

Runs the TypeScript compiler without emitting output:

```bash
npm run typecheck
```

### 4. Build for production

Runs TypeScript project references check (`tsc -b`) and generates the production bundle in `dist/`:

```bash
npm run build
```

### 5. Preview the production build locally

Serves the built `dist/` folder locally to verify the production bundle:

```bash
npm run preview
```

### 6. Run tests

Runs the Vitest unit and component test suite once:

```bash
npm test
```

Runs Vitest in watch mode during development:

```bash
npm run test:watch
```
