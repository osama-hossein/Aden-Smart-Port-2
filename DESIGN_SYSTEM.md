# ADEN PORT INTELLIGENCE — Design System

**Aesthetic Direction**: **Midnight Navy & Muted Champagne Gold** — a restrained, dark-first maritime command aesthetic inspired by nocturnal bridge instruments, brass maritime chronometers, and modern port operations centers. Includes a calibrated **Alabaster Daylight** light theme for high-ambient bright environments.

---

## 1. Design Principles

1. **Operational Clarity Over Ornamentation**: Port coordinators monitor dozens of vessel calls, drafts, manifests, and berth windows simultaneously. High-contrast typographic hierarchy and calm dark surfaces prevent fatigue during long shifts.
2. **Dark-First with Complete Dual-Theme Parity**: Midnight Navy (`.dark`) is the default experience. Toggling to Light Mode swaps semantic CSS variables cleanly without brittle `!important` inversion overrides.
3. **60-30-10 Color Discipline**:
   - **60%** Dominant neutral canvas (`#070D18` dark / `#F5F6F8` light)
   - **30%** Structural surfaces, tables, hairline borders, and muted typography (`#0C1526` dark / `#FFFFFF` light)
   - **10%** Muted Champagne Gold accent (`#C8AB6F` dark / `#9A7B3C` light) reserved strictly for primary actions, active navigation, and focus rings
4. **Zero-Pill Metadata & Single-Elevation Depth**: Statuses and metadata use unboxed typography paired with subtle separators (`·`, `/`). Data containers rely on flat surfaces with 1px hairline borders rather than nested drop-shadow cards.
5. **No Hue-Only Signaling**: Every operational state pairs semantic color with an explicit bilingual text label or functional icon for color-blind accessibility.

---

## 2. Color Palette & Theme Tokens

Defined in `src/index.css` using Tailwind CSS v4 `@theme inline` and `@custom-variant dark (&:where(.dark, .dark *));`.

### Brand & Surface Tokens

| Token | CSS Variable | Dark Mode (Midnight Navy) | Light Mode (Alabaster Daylight) | Usage |
| --- | --- | --- | --- | --- |
| Canvas | `--background` | `#070D18` | `#F5F6F8` | Root viewport canvas |
| Foreground | `--foreground` | `#EEF1F6` | `#0B1322` | Primary headings & body copy |
| Card / Surface | `--card` | `#0C1526` | `#FFFFFF` | Panels, data tables, KPI surfaces |
| Popover | `--popover` | `#101B30` | `#FFFFFF` | Dropdowns, tooltips, command menus |
| Primary Accent | `--primary` | `#C8AB6F` (Champagne Gold) | `#9A7B3C` (Aged Brass) | Primary CTAs, active nav, selected state |
| Primary Foreground | `--primary-foreground` | `#070D18` | `#FFFFFF` | Text inside primary buttons |
| Secondary | `--secondary` | `#132036` | `#EAEEF4` | Secondary buttons, segmented tracks |
| Muted Text | `--muted-foreground` | `#8F9FB6` | `#526075` | Captions, table headers, timestamps |
| Border | `--border` | `#1D2B44` | `#DCE2EC` | Hairline structural dividers |
| Ring | `--ring` | `#C8AB6F` | `#9A7B3C` | `focus-visible` keyboard focus rings |
| Sidebar | `--surface-sidebar` | `#09111F` | `#0E1A2E` | Anchored maritime navy rail |

### Midnight Navy & Champagne Scale

| Navy Step | Hex | Champagne Step | Hex |
| --- | --- | --- | --- |
| `navy-950` | `#060B14` | `champagne-300` | `#DFD0AE` |
| `navy-900` | `#0B1322` | `champagne-400` | `#CDB47F` |
| `navy-850` | `#0F1A2E` | `champagne-500` | `#B89A5A` |
| `navy-800` | `#14223A` | `champagne-600` | `#9A7B3C` |
| `navy-700` | `#1D304F` | `champagne-700` | `#7A602C` |
| `navy-600` | `#294168` | — | — |

### Semantic Maritime Status Tokens

| State | Dark Hex | Light Hex | Example Domain Meaning |
| --- | --- | --- | --- |
| **Nominal** | `#34D399` | `#15803D` | Berthed, Cleared, Approved, Active |
| **Warning** | `#FBBF24` | `#B45309` | Anchored Waiting, Inspection Pending, Expiring Soon |
| **Critical** | `#F87171` | `#B91C1C` | Customs Hold, Overdue Demurrage, Rejected, Maintenance Outage |
| **Info** | `#60A5FA` | `#1D4ED8` | Inbound En Route, In Transit, Draft Submitted |
| **Neutral** | `#94A3B8` | `#475569` | Departed, Archived, Scheduled |

### Chart Series Palette (Recharts)

1. `chart-1`: Champagne Gold (`#C8AB6F` / `#9A7B3C`) — Primary throughput / TEUs
2. `chart-2`: Maritime Blue (`#60A5FA` / `#1D4ED8`) — Vessel arrivals / inbound
3. `chart-3`: Harbor Teal (`#2DD4BF` / `#0F766E`) — Cleared / outbound
4. `chart-4`: Slate Steel (`#94A3B8` / `#64748B`) — Anchorage / capacity baseline
5. `chart-5`: Signal Amber (`#FBBF24` / `#B45309`) — Dwell time / delays

---

## 3. Typography & Bilingual Font Pairing

Loaded via Google Fonts in `index.html` with strict `2 + 1` discipline:

| Role | Font Family | Weights | Application |
| --- | --- | --- | --- |
| **English UI & Display** | `Inter` | `300, 400, 500, 600, 700` | Headings, navigation, body prose in `dir="ltr"` |
| **Arabic UI & Display** | `IBM Plex Sans Arabic` | `300, 400, 500, 600, 700` | Headings, navigation, body prose in `dir="rtl"` |
| **Tabular & Maritime Data** | `JetBrains Mono` | `400, 500, 600` | IMO/MMSI, ISO container IDs, coordinates, HS codes, weights, timestamps |

### Type Scale & Rules

| Level | Size | Line Height | Weight | Notes |
| --- | --- | --- | --- | --- |
| Display / Page Title | `clamp(1.75rem, 2.5vw, 2.5rem)` | `1.18` | `600` | `text-wrap: balance`, no orphan trailing words |
| Section Heading | `1.125rem` – `1.25rem` | `1.35` | `600` | Title case, no `//` or uppercase mechanical prefixes |
| Body / Table Cell | `0.875rem` – `0.9375rem` | `1.55` | `400` | High scannability; comfortable Arabic vertical rhythm |
| Metadata / Caption | `0.75rem` – `0.8125rem` | `1.45` | `400` / `500` | Quiet muted slate; separated by `·` |
| Data / Telemetry | `0.8125rem` – `0.875rem` | `1.4` | `500` | Always `font-mono tabular-nums` and `dir="ltr"` |

- **Dark Mode Optical Compensation**: `+0.005em` letter-spacing in English dark mode to preserve stroke clarity; explicitly reset to `0` for Arabic RTL to protect connected letterforms.
- **No Ghost Watermarks**: Never place oversized low-opacity text behind headings or containers.

---

## 4. Layout, Spacing & RTL Mirroring Rules

- **Workspace Shell**: `260px` collapsible navigation rail (`border-e` hairline divider) + single-row top header bar + fluid main viewport (`max-w-[1440px]`).
- **Top Bar Contract**: Single row (`h-16`) with 3 balanced zones:
  - Start: Concise brand wordmark or active breadcrumb trail
  - Center/End: Primary actions & utility switches (`Language` + `Theme`) — kept single-line (`whitespace-nowrap shrink-0`)
- **Density**: Table row height `40px`–`44px`; numeric columns aligned `text-end` with `tabular-nums`.
- **Radius Scale**: `--radius: 0.5rem` (`8px` panels, `6px` inputs/buttons). Inner elements follow $r_{\text{inner}} = r_{\text{outer}} - \text{padding}$.
- **Logical CSS Only**: Never hardcode `ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`, or `border-l-*`. Always use `ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, and `border-s-*` for seamless Arabic RTL mirroring.
- **No Thick Left/Start Accent Stripes**: Avoid `border-l-4` / `border-s-4` callouts; use subtle hairline borders and tonal contrast instead.

---

## 5. Motion & Interaction Guidelines

- **Timing Budget**: Hover, tab, and control transitions settle within `150ms–200ms` using `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Compositor-Only**: Animate strictly `transform`, `opacity`, and `filter` (never `width`, `height`, `top`, `left`, or `margin`).
- **Accessibility**: Global `@media (prefers-reduced-motion: reduce)` guard disables non-essential motion.
- **Focus Visibility**: Every interactive element exposes a crisp Champagne Gold `focus-visible:ring-2 focus-visible:ring-ring` outline.

---

## 6. Component State Standards

Every operational module implemented in subsequent phases must design all four states explicitly:
1. **Populated** — Structured table rows, charts, or berth strips with real-feeling fictional Aden seed data.
2. **Empty** — Calm explanatory copy with one clear primary action button.
3. **Loading** — Geometry-matched skeletons (delta ≤ 2px) with zero layout shift.
4. **Filtered / No Match** — Explicit active filter summary with a one-click `Reset Filters` control.
