---
name: "SmartCare OS"
description: "Clinical enterprise operations design system prioritizing clarity, predictable hierarchy, and rapid task execution for hospital staff."
---

## Overview

SmartCare OS is a hospital operations platform built for high-stakes clinical and administrative clarity. The interface pairs crisp light-neutral surfaces and dark navy typography with restrained blue accents and unambiguous semantic status indicators. Every layout decision favors immediate scanability, minimal clicks, and zero decorative clutter so both clinical leads and non-technical housekeeping staff can act without training.

## Colors

The palette uses **Clinical Navy** (`#0B1C30`) for primary typography, **Restrained Blue** (`#1D4ED8`) for primary actions and active navigation states, and **Pure White / Slate Neutral** surfaces (`#FFFFFF`, `#F8FAFC`) with subtle hairline borders (`#E2E8F0`). Semantic status colors (`success`, `warning`, `error`, `info`) are reserved strictly for operational states—never decoration—and predictive analytics use distinct soft-tinted containers so they are never confused with live operational status.

```yaml
colors:
  primary: "#1D4ED8"
  on-primary: "#FFFFFF"
  primary-container: "#DCE1FF"
  on-primary-container: "#001551"
  secondary: "#475569"
  on-secondary: "#FFFFFF"
  secondary-container: "#E2E8F0"
  on-secondary-container: "#0F172A"
  tertiary: "#0369A1"
  on-tertiary: "#FFFFFF"
  tertiary-container: "#E0F2FE"
  on-tertiary-container: "#0C4A6E"
  background: "#F8FAFC"
  on-background: "#0B1C30"
  surface: "#F8FAFC"
  surface-dim: "#E2E8F0"
  surface-bright: "#FFFFFF"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F1F5F9"
  surface-container: "#E2E8F0"
  surface-container-high: "#CBD5E1"
  surface-container-highest: "#94A3B8"
  on-surface: "#0B1C30"
  surface-variant: "#F1F5F9"
  on-surface-variant: "#334155"
  outline: "#64748B"
  outline-variant: "#E2E8F0"
  inverse-surface: "#0F172A"
  inverse-on-surface: "#F8FAFC"
  inverse-primary: "#93C5FD"
  error: "#DC2626"
  on-error: "#FFFFFF"
  error-container: "#FEE2E2"
  on-error-container: "#7F1D1D"
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  info: "#0369A1"
  on-info: "#FFFFFF"
  info-container: "#E0F2FE"
  on-info-container: "#0C4A6E"
```

## Typography

**Tinos** (Google Fonts' metric-compatible Times New Roman equivalent) anchors all page titles, section headings, operational tables, labels, and body copy. **Red Hat Mono** is retained for bed IDs, asset codes, timestamps, and tabular metrics (`tabular-nums`).

```yaml
typography:
  display-lg:
    fontFamily: "Tinos"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Tinos"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Tinos"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Tinos"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Tinos"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Tinos"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Tinos"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Tinos"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Tinos"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Tinos"
    fontSize: 11px
    fontWeight: 700
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Red Hat Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Red Hat Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop views use a persistent left sidebar (`240px` expanded, `72px` collapsed) paired with a fluid main workspace (`max-w-[1440px]`) following a strict 4-level information hierarchy: Page Identity, Key Information (KPIs & alerts), Detailed Information (tables & breakdowns), and Actions/Details (side drawers & modals). Mobile housekeeping views use a single-column task-focused layout with `48px` minimum touch targets. Spacing follows a `4px` base grid.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 24px
  page-margin: 24px
```

## Elevation & Depth

SmartCare OS relies on **Low-Contrast Hairline Outlines** (`1px solid #E2E8F0`) and subtle surface stepping (`#F8FAFC` canvas background with `#FFFFFF` cards and `#F1F5F9` table headers/sub-panels) rather than heavy drop shadows. Only modal dialogs and slide-over detail drawers use a restrained shadow to separate them from the operational workspace.

## Shapes

Corner radii are moderate and structured—never pill-bloated or overly sharp—maintaining a disciplined enterprise cadence across cards, tables, inputs, and buttons.

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are crisp and immediate. Hover and focus transitions resolve in `100ms`, while slide-over detail drawers and confirmation modals enter cleanly in `200ms` with no decorative looping animations or pulsing dots.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Copy is direct, clinical, and action-oriented. Use sentence case for all headings, table columns, and buttons. Label actions with clear verbs (`Assign Cleaner`, `Allocate Bed`, `Verify Room`, `Export Report`) rather than generic labels. Format all counts, bed IDs, and timestamps consistently (`tabular-nums`, `HH:MM`, `MMM DD, YYYY`), and distinguish **Live Status** from **Historical Data** and **Predicted Demand** with explicit labels.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
