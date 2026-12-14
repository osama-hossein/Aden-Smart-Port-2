# ADEN PORT INTELLIGENCE — Project Blueprint

> **Simulation Notice**: ADEN PORT INTELLIGENCE is a functional enterprise simulation inspired by the Port of Aden (Aden Container Terminal, Ma'alla Wharf, Oil Harbour, and Anchorage Basin). All vessel calls, cargo manifests, organizations, coordinates, and financial records use realistic **fictional seed data**. This platform never claims a live AIS feed or official connection to the real Port of Aden Authority.

---

## 1. Platform Overview & Tech Stack

**ADEN PORT INTELLIGENCE** is a bilingual (**Arabic RTL / English LTR**) enterprise maritime port management, terminal coordination, and customs intelligence platform.

| Layer | Technology Choice | Rationale |
| --- | --- | --- |
| Frontend Framework | **React 19 + TypeScript + Vite** | Strict type safety, fast builds, modular feature slices |
| Styling & UI Primitives | **Tailwind CSS v4 + shadcn/ui** | CSS variable semantic tokens, dark-first dual-theme, accessible primitives |
| Motion | **Framer Motion (`motion`)** | Compositor-only transitions (`transform`, `opacity`) respecting `prefers-reduced-motion` |
| Iconography | **Lucide React** | Crisp, uniform 1.5px stroke operational icons |
| Data Visualization | **Recharts** | Responsive berth utilization, TEU throughput, and dwell-time analytics |
| Backend Architecture | **Firebase (Cloud Firestore + Firebase Auth)** | Real-time collection listeners for berth/vessel updates, granular RBAC via Security Rules, serverless scalability |
| Localization (i18n) | **Strongly-typed Bilingual Context (`ar` / `en`)** | Zero runtime key drift, automatic `dir="rtl"` / `dir="ltr"` and `lang` synchronization, `Intl` formatting for dates/numbers |

> **Step 1 Scope Note**: During the architecture and foundation phase, no external backend is provisioned yet. All domain types are designed directly for Firestore document modeling and can be backed by a deterministic in-memory/local seed adapter until production Firebase credentials are connected.

---

## 2. Feature-Based Folder Structure

The codebase follows a **feature-sliced modular architecture** so domain workflows, state, schemas, and components stay cohesive and maintainable:

```text
src/
├── app/                          # App shell, routing, providers (Theme, Locale, Auth/RBAC)
├── components/
│   ├── ui/                       # shadcn/ui base primitives (Button, Dialog, Table, Sheet, etc.)
│   └── layout/                   # Operational sidebar, top bar, breadcrumbs, theme/lang switchers
├── features/
│   ├── vessels/                  # Vessel registry, voyages, ETA/ETD scheduling, port calls
│   ├── cargo/                    # Manifests, shipments, cargo items, container yard inventory
│   ├── traders/                  # Importers, exporters, freight forwarders, shipping agents
│   ├── infrastructure/           # Terminals, berths, draft/LOA constraints, warehouses, silos
│   ├── tracking/                 # Simulated harbor chart, anchorage queue, container lookup
│   ├── documents/                # Bills of Lading, Customs Declarations, Certificates, versioning
│   ├── admin/                    # User/role management, RBAC matrix, system audit logs, tariffs
│   └── public-portal/            # Public vessel schedule, berth availability summary, shipment lookup
├── lib/
│   ├── i18n/                     # Bilingual dictionaries (ar/en), strongly-typed translator hook
│   ├── rbac/                     # Role definitions, permission guards, route/action checks
│   ├── utils/                    # Classname merger (cn), Intl date/currency/coordinate formatters
│   └── firebase/                 # (Future phase) Firestore client, converters, security helpers
├── types/
│   └── database.ts               # Core TypeScript interfaces for all 14 entities & 9 RBAC roles
├── index.css                     # Midnight Navy & Muted Champagne Gold tokens + dual-theme rules
└── main.tsx                      # Application entry point
```

### Feature Domain Responsibilities

1. **`src/features/vessels`** — Master vessel registry (IMO, MMSI, call sign, dimensions, flag), voyage itineraries, port call lifecycle (`scheduled` → `anchored` → `berthed` → `departed`), pilotage & tug requests.
2. **`src/features/cargo`** — Electronic manifests, shipments, granular cargo line items (HS codes, dangerous goods class), ISO container inventory (`20GP`, `40HC`, `40RF`, `OOG`), reefer temperature & yard slot tracking.
3. **`src/features/traders`** — Organization directory covering importers, exporters, shipping agents, customs brokers, and carriers; commercial registration, credit status, contact points, and active cargo volume.
4. **`src/features/infrastructure`** — Port terminals (Container, General Cargo, Bulk, Tanker), berth geometry (length, max draft, gantry crane count), warehouses, cold-storage facilities, and real-time capacity utilization.
5. **`src/features/tracking`** — Fictional spatial simulation of Aden's harbor basin (anchorage sectors, approach channel, berths), voyage timeline playback, and public/authenticated container tracking search.
6. **`src/features/documents`** — Maritime documentation repository (Bill of Lading, Manifest Summary, Certificate of Origin, Inspection Report, Delivery Order, Customs Invoice) with verification status and audit trail.
7. **`src/features/admin`** — User & organization account administration, 9-role RBAC policy viewer, immutable audit log explorer, and simulation data reset controls.
8. **`src/features/public-portal`** — Unauthenticated read-only portal presenting published sailing schedules, port operational notices, terminal overview, and basic B/L or container reference status lookup.

---

## 3. Database Schema & Entity-Relationship Diagram (ERD)

All entities share a common Firestore-friendly base (`id`, `createdAt`, `updatedAt`, `isSimulated`) and store bilingual display fields where appropriate (`nameEn`, `nameAr`).

### Entity-Relationship Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ VESSELS : "operates / agencies"
    ORGANIZATIONS ||--o{ SHIPMENTS : "imports / exports"
    ORGANIZATIONS ||--o{ USERS : "employs"

    VESSELS ||--o{ VOYAGES : "undertakes"
    VOYAGES ||--o{ PORT_CALLS : "schedules"

    TERMINALS ||--o{ BERTHS : "contains"
    TERMINALS ||--o{ WAREHOUSES : "manages"
    BERTHS ||--o{ PORT_CALLS : "hosts"

    PORT_CALLS ||--o{ MANIFESTS : "submits"
    MANIFESTS ||--o{ SHIPMENTS : "declares"
    SHIPMENTS ||--o{ CARGO_ITEMS : "itemizes"
    SHIPMENTS ||--o{ CONTAINERS : "packs into"
    WAREHOUSES ||--o{ CARGO_ITEMS : "stores"
    WAREHOUSES ||--o{ CONTAINERS : "yards"

    SHIPMENTS ||--o{ DOCUMENTS : "attaches"
    VESSELS ||--o{ DOCUMENTS : "carries"
    MANIFESTS ||--o{ DOCUMENTS : "supports"

    SHIPMENTS ||--o| CLEARANCE_WORKFLOWS : "requires"
    DOCUMENTS ||--o{ CLEARANCE_WORKFLOWS : "verified in"

    USERS ||--o{ AUDIT_LOGS : "triggers"
```

### Core Collections Summary (14 Entities)

| # | Collection / Entity | Primary Key & Unique Refs | Key Relationships |
| --- | --- | --- | --- |
| 1 | `vessels` | `id`, `imoNumber`, `mmsi`, `callSign` | Belongs to `operatorOrgId` (`organizations`) |
| 2 | `voyages` | `id`, `voyageNumber` | References `vesselId` |
| 3 | `portCalls` | `id`, `callReference` | References `voyageId`, `vesselId`, `terminalId`, `berthId`, `agentOrgId` |
| 4 | `terminals` | `id`, `code` (e.g. `ACT`, `MW`, `OH`) | Parent of `berths` & `warehouses` |
| 5 | `berths` | `id`, `code` (e.g. `ACT-B1`) | References `terminalId`, optional `currentPortCallId` |
| 6 | `warehouses` | `id`, `code` (e.g. `WH-C2`) | References `terminalId` |
| 7 | `manifests` | `id`, `manifestNumber` | References `portCallId`, `voyageId`, `agentOrgId` |
| 8 | `shipments` | `id`, `billOfLadingNumber` | References `manifestId`, `consigneeOrgId`, `shipperOrgId` |
| 9 | `cargoItems` | `id`, `hsCode` | References `shipmentId`, optional `containerId`, `warehouseId` |
| 10 | `containers` | `id`, `containerNumber` (ISO 6346) | References `shipmentId`, `manifestId`, optional `warehouseId` |
| 11 | `organizations` | `id`, `registrationNumber` | Referenced as operators, agents, importers, exporters, brokers |
| 12 | `documents` | `id`, `documentNumber` | Polymorphic link via `entityType` + `entityId` |
| 13 | `clearanceWorkflows` | `id`, `referenceCode` | References `shipmentId`, `manifestId`, `consigneeOrgId`, step history |
| 14 | `auditLogs` | `id` (append-only) | References `actorUserId`, `actorRole`, `entityType`, `entityId` |

### Firestore Collection Layout Strategy

- Top-level collections are used for all 14 entities to support cross-port queries (e.g., searching a container number globally, filtering all pending clearance workflows across vessels, inspecting chronological audit logs).
- `auditLogs` is strictly **append-only** (no updates or deletes permitted in Security Rules).
- Denormalized summary fields (`vesselNameEn`, `berthCode`, `billOfLadingNumber`) are stored selectively on high-read operational records (`portCalls`, `clearanceWorkflows`) to minimize read amplification.

---

## 4. Nine-Role RBAC Model

Every authenticated session resolves to one of 9 explicit roles defined in `UserRole` (`src/types/database.ts`). Unauthenticated sessions default to `public_visitor`.

| Role (`UserRole`) | Arabic Label | Primary Scope |
| --- | --- | --- |
| `super_admin` | مدير النظام الأعلى | Full platform configuration, RBAC policy control, audit log export, simulation reset |
| `port_admin` | مدير الميناء | Executive operations across terminals, berths, vessels, cargo, finance, and staff |
| `vessel_ops` | عمليات السفن | Vessel registry, voyages, port calls, berth assignments, pilotage/harbor tracking |
| `cargo_ops` | عمليات البضائع | Manifests, containers, cargo items, warehouse/yard allocations, discharge logs |
| `documentation_officer` | مسؤول التوثيق | Bills of Lading, certificates, manifest verification, document approval/rejection |
| `clearance_officer` | مسؤول التخليص الجمركي | Customs clearance workflows, holds, inspections, gate-out release authorization |
| `finance_officer` | المسؤول المالي | Port dues, storage/demurrage assessment, payment clearance verification, billing |
| `trader_importer` | تاجر / مستورد | Scoped strictly to their own organization's shipments, containers, docs, and clearance |
| `public_visitor` | زائر عام | Read-only public sailing schedule, terminal overview, and limited reference lookup |

### Permission Matrix Overview

| Module | `super_admin` | `port_admin` | `vessel_ops` | `cargo_ops` | `documentation_officer` | `clearance_officer` | `finance_officer` | `trader_importer` | `public_visitor` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Vessels & Port Calls | Full | Full | Write | Read | Read | Read | Read | Public | Public |
| Terminals & Berths | Full | Full | Write | Read | Read | Read | Read | Read | Public |
| Manifests & Cargo | Full | Full | Read | Write | Verify | Read | Read | Own | — |
| Containers & Warehouses | Full | Full | Read | Write | Read | Read | Read | Own | Lookup |
| Organizations / Traders | Full | Full | Read | Read | Read | Read | Read | Own | — |
| Documents | Full | Full | Read | Read | Verify | Read | Read | Own/Upload | — |
| Clearance Workflows | Full | Full | — | Read | Verify | Approve | Pay Check | Own | — |
| Finance / Billing | Full | Read | — | — | — | Pay Status | Full | Own | — |
| Audit Logs & Admin | Full | Read | — | — | — | — | — | — | — |

---

## 5. Bilingual RTL / LTR Architecture

Because maritime professionals in Aden operate seamlessly between Arabic and English, localization is treated as a first-class architectural invariant:

### Direction & Document Synchronization
- Toggling language updates `<html lang="ar" dir="rtl">` or `<html lang="en" dir="ltr">` immediately.
- Layout components strictly use **CSS logical properties** (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `border-s`, `border-e`) instead of physical `left`/`right` utilities so sidebars, tables, drawers, and directional icons mirror automatically.
- Technical identifiers (IMO numbers, ISO container codes like `MSCU4829104`, coordinates `12°47.4'N 044°58.8'E`, manifest codes, and tabular numbers) are explicitly wrapped with `dir="ltr"` and `font-mono tabular-nums` so Arabic bidi shaping never scrambles alphanumeric sequences.

### Strongly-Typed Translation Strategy
- Translation dictionaries (`src/lib/i18n/dictionaries/en.ts` and `ar.ts`) implement a shared TypeScript `TranslationSchema` interface so missing Arabic or English keys fail compilation at build time.
- Domain records store dual language fields (`nameEn`/`nameAr`, `descriptionEn`/`descriptionAr`) with a `localize(locale, en, ar)` helper.
- Dates, numbers, weights (`MT`), volumes (`TEU`), and currencies (`USD` / `YER`) are formatted via `Intl.DateTimeFormat` and `Intl.NumberFormat` using Western Arabic numerals (`nu-latn`) for tabular alignment across operational tables.

---

## 6. Phased Implementation Roadmap

1. **Step 1 (Current)**: Architecture Blueprint, Design System, Midnight Navy & Champagne Gold Tokens, Fonts, and Core TypeScript Database Types.
2. **Step 2**: Bilingual Context (`ar`/`en` RTL/LTR), Theme Provider (`dark`/`light`), RBAC Context with simulated role switcher, and realistic fictional seed dataset.
3. **Step 3**: Operational App Shell (collapsible RTL-aware sidebar, 3-zone top bar, executive command overview with Recharts analytics).
4. **Step 4**: Core Operational Modules (`vessels`, `infrastructure`, `cargo`, `traders`).
5. **Step 5**: Intelligence & Governance (`tracking` simulated harbor map, `documents`, `clearanceWorkflows`, `admin` audit logs, `public-portal`).
6. **Step 6**: Firebase Firestore & Auth integration layer (replacing the local seed repository when ready for production).
