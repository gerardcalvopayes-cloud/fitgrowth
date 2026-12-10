---
name: FitGrowth Agency OS
description: Dense, calm command center for agencies managing boutique-gym acquisition and conversion.
colors:
  brand-light: "#176bff"
  brand-light-hover: "#0758df"
  brand-dark: "#3b82f6"
  brand-dark-hover: "#60a5fa"
  light-background: "#f5f7fb"
  light-surface: "#ffffff"
  light-surface-strong: "#eef2f8"
  light-foreground: "#111827"
  light-muted: "#64748b"
  light-border: "#dfe5ee"
  dark-background: "#080d17"
  dark-surface: "#101827"
  dark-surface-strong: "#192234"
  dark-foreground: "#f3f6fb"
  dark-muted: "#94a3b8"
  dark-border: "#263248"
  sidebar-light: "#0c1424"
  sidebar-dark: "#070b13"
  inverse: "#ffffff"
  danger: "#dc2626"
typography:
  display:
    fontFamily: "Inter, ui-sans-serif, Segoe UI, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Inter, ui-sans-serif, Segoe UI, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Inter, ui-sans-serif, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Inter, ui-sans-serif, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  label:
    fontFamily: "Inter, ui-sans-serif, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "normal"
rounded:
  sm: "8px"
  md: "12px"
  panel: "14px"
  lg: "16px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.brand-light}"
    textColor: "{colors.inverse}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.brand-light-hover}"
  button-outline:
    backgroundColor: "{colors.light-surface}"
    textColor: "{colors.light-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "36px"
  input:
    backgroundColor: "{colors.light-surface}"
    textColor: "{colors.light-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "40px"
  panel:
    backgroundColor: "{colors.light-surface}"
    textColor: "{colors.light-foreground}"
    rounded: "{rounded.panel}"
    padding: "20px"
  badge:
    backgroundColor: "{colors.light-surface-strong}"
    textColor: "{colors.light-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "4px 8px"
  nav-active:
    backgroundColor: "{colors.brand-light}"
    textColor: "{colors.inverse}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "40px"
---

## Overview

**Creative North Star: "Quiet Agency Control Room"**

FitGrowth is a dense but calm operating system for an agency that manages acquisition and conversion across boutique gyms. Its visual hierarchy favors rapid scanning: stable navy navigation, neutral layered surfaces, compact controls, aligned metrics, and electric blue reserved for actions and high-value signals.

The system supports light and dark themes without changing its character. Theme-aware neutral surfaces carry most of the interface; blue establishes agency, focus, and selection. Demo content is always identified in context, never left for the operator to infer.

**Key Characteristics:**
- Compact operational density with generous separation between functional groups.
- Navy and neutral surfaces with electric-blue actions and key data.
- Strong scan paths through short labels, bold tabular values, and restrained borders.
- Reusable panels, fields, badges, buttons, and responsive navigation.
- Explicit demonstration labels and explanations wherever data or behavior is simulated.

**The Operational Signal Rule.** Reserve electric blue for actions, focus, active navigation, and key data; neutral surfaces do the structural work.

## Colors

### Primary
- **Electric Blue:** The interactive and analytical signal used for primary buttons, active navigation, focus rings, links, icons, and the most important chart series. Its theme-specific values are normative in the token layer.
- **Blue Hover:** A deliberate state change for primary actions; use the matching light or dark theme token.

### Neutral
- **Background:** The lowest page layer. It stays cool and quiet in both themes.
- **Surface:** The default card, control, header, and dialog plane.
- **Strong Surface:** The secondary layer for filters, grouped content, skeletons, and low-emphasis fills.
- **Foreground / Muted:** Foreground carries decisions and values; muted text carries labels, metadata, and explanatory copy.
- **Border:** A low-contrast divider for panels, tables, fields, and sticky chrome.
- **Sidebar:** A stable navy anchor shared by both themes so navigation remains visually persistent.

### Semantic
- Status colors are sparse and literal: emerald for success or active, amber for warning or paused, red for danger or destructive actions, and blue for informational or demonstration badges.

**The Neutral-Majority Rule.** Most of every screen is neutral; color is a functional signal, not decoration.

## Typography

**Display Font:** Inter (with ui-sans-serif and Segoe UI fallbacks)  
**Body Font:** Inter (with ui-sans-serif and Segoe UI fallbacks)

**Character:** A single utilitarian sans-serif family keeps Spanish product copy compact and data legible. Tabular numerals and the `cv02` character variant improve metric alignment and UI clarity.

### Hierarchy
- **Display** (700, display token, 1.2): Page-level operational headings.
- **Headline** (700, headline token, 1.25): Dialog titles and prominent section headings.
- **Title** (700, title token, 1.4): Panel, card, and shell titles.
- **Body** (400, body token, 1.5): Descriptions, field content, tables, and working copy.
- **Label** (600, label token, 1.4): Metadata, badges, metric annotations, and compact labels; uppercase is limited to micro-labels such as agency or KPI captions.

**The Numbers Lead Rule.** Use bold tabular values and quiet labels so operators can compare performance before reading detail.

## Layout

The desktop shell uses a fixed-width navigation rail that starts at 260px and can collapse to 76px. A sticky 64px header holds scope, theme, and account controls. Main content is capped at 1600px, uses 24px desktop padding, and composes responsive grids from 12–20px gaps. Panels typically use 16–20px internal padding.

At small widths the rail becomes an off-canvas drawer behind a dimmed overlay, the header reduces secondary context, and controls stack. Cards collapse to one column; horizontal datasets retain a minimum width and scroll rather than crushing columns. Coarse-pointer controls respect a minimum 44px touch target even when their visual size is more compact.

**The Scan Before Scroll Rule.** Preserve aligned labels, values, and repeated card anatomy; responsive layouts may stack groups but must not scramble their internal reading order.

## Elevation & Depth

FitGrowth is flat by default. Depth comes primarily from tonal layering and low-contrast borders. Shadows are reserved for the brand mark, active navigation, draggable cards, hover-lift gym cards, and modal surfaces; they communicate state or separation rather than permanent decoration. Sticky chrome adds a restrained backdrop blur.

### Shadow Vocabulary
- **Brand Glow** (`0 8px 24px rgba(23,107,255,.3)`): Brand mark only.
- **Active Navigation** (`0 7px 18px rgba(23,107,255,.22)`): Current desktop navigation item.
- **Card Rest** (`0 3px 12px rgba(15,23,42,.06)`): Compact draggable CRM cards.
- **Card Hover** (`0 12px 30px rgba(15,23,42,.08)`): Interactive gym-card lift.
- **Modal High:** A strong system shadow for dialogs over a 45–50% navy overlay.

**The Flat-at-Rest Rule.** Standard data panels use border plus tonal contrast; add shadow only when state, drag, hover, or modality requires depth.

## Shapes

The form language is gently rounded and systematic. Controls and navigation use the small radius, grouped blocks and icon tiles use the medium radius, data panels use the panel radius, and dialogs or feature cards use the large radius. Pills are reserved for compact status badges and avatars. Borders stay thin and low contrast; dashed borders identify empty states.

**The Nested Radius Rule.** Inner controls use a smaller radius than the container that owns them, keeping dense compositions visibly structured.

## Components

### Buttons
- **Shape:** Compact rounded rectangle using the small radius; default height is 36px, with 32px small, 40px large, and square icon variants.
- **Primary:** Electric-blue fill, white text, semibold body typography, and compact horizontal padding.
- **Hover / Focus:** Switch to the theme hover blue; focus uses a two-pixel blue ring with a background-colored offset. Disabled controls block interaction and reduce opacity.
- **Secondary / Outline / Ghost:** Secondary uses the strong surface; outline uses a surface fill and border; ghost begins quiet and gains a strong-surface fill. Danger is solid red.

### Chips
- **Style:** Fully rounded, 11px semibold labels with 4px by 8px padding. Neutral uses the strong surface; semantic tones use low-opacity fills and readable colored text.
- **State:** Badges describe status or context and do not masquerade as buttons. “Demostración” and “Datos simulados” use the information treatment.

### Cards / Containers
- **Corner Style:** Data panels use the panel radius; feature and dialog containers may use the large radius.
- **Background:** Default surface over the page background; nested working areas use the strong surface.
- **Shadow Strategy:** Border and tone at rest; see Elevation & Depth for stateful exceptions.
- **Border:** One-pixel theme border.
- **Internal Padding:** 16px for dense metrics and 20px for standard panels.

### Inputs / Fields
- **Style:** 40px high surface field with the small radius, one-pixel border, 12px horizontal padding, and muted placeholder text.
- **Focus:** Border shifts to electric blue with a two-pixel soft-blue ring.
- **Error / Disabled:** Errors use compact red semibold support text; disabled or demo-only functions state their limitation in nearby copy.

### Navigation
- The desktop rail is navy with quiet slate labels and 40px rows. Hover uses a translucent white fill; the active route is electric blue with white text and a restrained glow. Mobile replaces the persistent rail with a menu-triggered drawer while keeping the same route order and active state.

### Dialogs
- Dialogs use a large-radius surface, 24px padding, a strong shadow, and a centered responsive width. A navy overlay and slight blur separate the task. Destructive confirmations pair explicit consequence copy with a red action.

### Data Panels
- Metrics use a quiet label, blue icon, bold tabular value, and brief muted annotation. Tables keep muted headers, stable column alignment, and horizontal scrolling when needed. Charts may use additional series colors, but blue remains the primary comparative signal.

## Do's and Don'ts

### Do:
- **Do** keep most surfaces neutral and reserve electric blue for actions, focus, active navigation, and key data.
- **Do** preserve repeated panel anatomy and aligned tabular metrics for fast cross-gym comparison.
- **Do** label simulated data and unavailable integrations directly in the relevant header, badge, or disabled control.
- **Do** stack responsive groups without changing their internal information order, and retain 44px coarse-pointer targets.
- **Do** use borders and tonal layering before reaching for shadows.

### Don't:
- **Don't** add decorative gradients; the only gradient in the system is the functional skeleton shimmer.
- **Don't** flood dashboards with accent color or use blue as a general-purpose surface fill.
- **Don't** hide demo status in global fine print or imply that unavailable external services are connected.
- **Don't** invent one-off corner radii, spacing values, or component treatments when a documented primitive fits.
- **Don't** compress wide tables into unreadable mobile columns; allow deliberate horizontal scrolling.
