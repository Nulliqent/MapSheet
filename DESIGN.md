---
name: Wrangler
description: Precision tabular-to-JSON workbench — Cartographic Survey Sheet by day, Dark-Room Data Bench by night.
colors:
  shell-teal: "#0f292e"
  shell-border: "#1a3f46"
  shell-fg: "#f1f7f6"
  shell-muted: "#9eb9bd"
  shell-pill: "#183d44"
  shell-pill-active: "#0d7a6f"
  cool-paper: "#f7f9f8"
  panel-white: "#ffffff"
  sage-mist: "#eef3f1"
  survey-hairline: "#dce4e1"
  survey-hairline-strong: "#c2cfca"
  survey-ink: "#112224"
  survey-ink-muted: "#4a6063"
  survey-teal: "#0d7a6f"
  survey-teal-deep: "#0a635a"
  survey-teal-soft: "#e3f4f1"
  matched-green: "#0e7a4b"
  matched-green-soft: "#e6f5ee"
  drift-amber: "#b45309"
  drift-amber-soft: "#fef3c7"
  error-red: "#c81e1e"
  error-red-soft: "#fde8e8"
  selection-mint: "#ccebe5"
  darkroom-shell: "#0a0e14"
  darkroom-shell-border: "#1e2631"
  darkroom-shell-pill-active: "#1d3649"
  obsidian: "#0d1117"
  graphite: "#161b22"
  graphite-raised: "#1c222b"
  darkroom-hairline: "#262c36"
  darkroom-hairline-strong: "#374151"
  darkroom-ink: "#e6edf3"
  darkroom-ink-muted: "#919ca8"
  sky-cyan: "#38bdf8"
  sky-cyan-light: "#7dd3fc"
  sky-cyan-soft: "#122a3a"
  sky-cyan-ink: "#082032"
  darkroom-green: "#34d399"
  darkroom-green-soft: "#0f2922"
  darkroom-amber: "#fbbf24"
  darkroom-amber-soft: "#2e240e"
  darkroom-red: "#f87171"
  darkroom-red-soft: "#311619"
typography:
  headline:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: "28px"
  title:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: "20px"
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  label:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
  table-header:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: "16px"
    letterSpacing: "0.05em"
  data:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
    fontFeature: "tnum"
rounded:
  sm: "4px"
  md: "6px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
components:
  button-primary:
    backgroundColor: "{colors.survey-teal}"
    textColor: "{colors.panel-white}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 10px"
    height: "28px"
  button-primary-hover:
    backgroundColor: "{colors.survey-teal-deep}"
  button-secondary:
    backgroundColor: "{colors.sage-mist}"
    textColor: "{colors.survey-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  input:
    backgroundColor: "{colors.cool-paper}"
    textColor: "{colors.survey-ink}"
    typography: "{typography.data}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "28px"
  segmented-option-active:
    backgroundColor: "{colors.panel-white}"
    textColor: "{colors.survey-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  step-pill-active:
    backgroundColor: "{colors.shell-pill-active}"
    textColor: "{colors.panel-white}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
  status-pill-error:
    backgroundColor: "{colors.error-red-soft}"
    textColor: "{colors.error-red}"
    typography: "{typography.data}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
  status-pill-drift:
    backgroundColor: "{colors.drift-amber-soft}"
    textColor: "{colors.drift-amber}"
    typography: "{typography.data}"
    rounded: "{rounded.sm}"
    padding: "2px 6px"
---

# Design System: Wrangler

<!-- impeccable:design-map -->
Name: Wrangler
Colors: primary: shell-pill-active #0d7a6f; neutral: shell-teal #0f292e; status: matched-green #0e7a4b; primary: survey-teal #0d7a6f; primary: survey-teal-deep #0a635a (+38 more in the sidecar)
Fonts: Inter (headline, title, body, label, table-header); JetBrains Mono (data)
Spacing: xs 4px, sm 8px, md 12px, lg 16px
Radius: sm 4px, md 6px
North Star: "The Survey Sheet"
Rules:
- The One Meaning Rule. Green, amber and red mean matched, needs-confirmation and error, everywhere and in both themes.
- The Hairline Rule. Structure is drawn with `--ms-border` at 1px.
- The Data-Only Mono Rule. `.ms-mono` is reserved for values a user reads as data.
- The Flat Bench Rule. Surfaces never lift at rest or on hover.
Don't:
- Don't use bare `border` / `divide-*` expecting a colour from text; the base layer pins it to the hairline token, and anything else must be explicit.
- Don't add shadows to resting surfaces or animate layout for show.
- Don't use green, amber or red outside their status meanings.
- Don't set data in the UI sans or labels in monospace.
Do:
- Do take every colour from an `--ms-*` token so both themes stay in lockstep.
- Do keep transitions to colour/opacity at 150ms (`transition-colors duration-150`).
- Do use semantic landmarks, `aria-current="step"`, `role="group"` + `aria-pressed` segments, explicit labels, and `role="alert"` / `role="status"` live regions.
- Do keep text at WCAG AA (≥ 4.5:1) in both themes and keep every control keyboard-reachable with a visible focus ring.
- Do explain why a primary action is disabled.
- Do reflow, never pan: no page-level horizontal scroll from 375px to 1920px; rails become a drawer below `lg` and wide data scrolls inside its card.
Map: frontend/src/index.css
Map: frontend/public/favicon.svg
Full: .impeccable/design-full.md (read a section when you need its detail)
