---
name: bloodyAD Studio
description: A desktop console for bloodyAD — every AD operation as a described form, in letterpress ink.
colors:
  ink-void: "#0f0e0b"
  ink-ground: "#16150f"
  ink-panel: "#1d1b14"
  ink-raised: "#252218"
  ink-rule: "#35301f"
  ink-rule-soft: "#2a2719"
  bone: "#ede6d6"
  bone-dim: "#b7ae98"
  bone-faint: "#7d7660"
  bone-ghost: "#55503f"
  vermilion: "#d0573a"
  vermilion-deep: "#a63d26"
  dust: "#7f9bb3"
  ochre: "#c99a4b"
  moss: "#7f9b6a"
typography:
  display:
    fontFamily: "Newsreader, Iowan Old Style, Georgia, serif"
    fontSize: "34px"
    fontWeight: 500
    lineHeight: "1.1"
    letterSpacing: "-0.025em"
  hero:
    fontFamily: "Newsreader, Iowan Old Style, Georgia, serif"
    fontSize: "clamp(34px, 4vw, 52px)"
    fontWeight: 500
    lineHeight: "1.06"
    letterSpacing: "-0.03em"
  body:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: "1.5"
    letterSpacing: "0em"
  label:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "10.5px"
    fontWeight: 500
    lineHeight: "1.4"
    letterSpacing: "0.16em"
  mono:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: "1.55"
    letterSpacing: "0em"
rounded:
  sm: "2px"
  pill: "999px"
spacing:
  hair: "4px"
  sm: "8px"
  md: "12px"
  lg: "22px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.bone}"
    textColor: "{colors.ink-void}"
    rounded: "{rounded.sm}"
    padding: "9px 16px"
  button-primary-hover:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink-void}"
  button-danger:
    backgroundColor: "{colors.vermilion}"
    textColor: "{colors.bone}"
    rounded: "{rounded.sm}"
    padding: "9px 16px"
  input:
    backgroundColor: "{colors.ink-void}"
    textColor: "{colors.bone}"
    rounded: "{rounded.sm}"
    padding: "8px 10px"
  panel:
    backgroundColor: "{colors.ink-ground}"
    textColor: "{colors.bone}"
    rounded: "{rounded.sm}"
---

## Overview

**Ink Cabinet** is a dark letterpress world for an offensive-security tool. The operator is a solo
AD specialist working long sessions in a dark room, fluent in bloodyAD's vocabulary and allergic to
hand-holding. The interface is a cabinet of drawers: charcoal ground, warm bone ink, heavy Newsreader
terms, tabular monospace numerals, and visible 1px rules that read as pressed type, not chrome.

One pigment carries all meaning: vermilion. It is the registration mark, the destructive warning, the
focus ring, and the count on a family card — never a decoration. Everything else is ink-ramp
hierarchy or a quiet semantic wash (dust = info, ochre = warning, moss = success).

## Colors

The palette is two ramps plus three pigments.

- **Ink ramp** (`ink-void` → `ink-rule`) builds depth without shadows. `ink-void` is the page well,
  `ink-ground` panels, `ink-panel` hover faces, `ink-raised` the highest cards. `ink-rule` is any
  hairline border; `ink-rule-soft` is the faint 48px registration grid on the body.
- **Bone ramp** is text. `bone` for primary, `bone-dim` for supporting prose, `bone-faint` for
  captions and eyebrows, `bone-ghost` for disabled and placeholders.
- **Vermilion** `#d0573a` is the accent and the danger color simultaneously — this is deliberate: a
  destructive op is the tool's whole point, so the accent *is* the caution. `vermilion-deep` is its
  pressed/hover state; `vermilion-wash` (14% alpha) is its fill.
- **dust** `#7f9bb3` marks informational states and links; **ochre** `#c99a4b` degraded/warning;
  **moss** `#7f9b6a` the connected lamp and success. Each has a 12–14% wash for fills.

Contrast: body text is bone `#ede6d6` on ink-void `#0f0e0b` (~14:1). `bone-dim` on ink-ground is
~7:1. Never place `bone-faint` or `bone-ghost` as body copy — captions only, and never for a required
label.

## Typography

Two self-hosted faces, no CDN.

- **Newsreader** (variable) is the voice: headings, the brand, family names, prose, the hero. Weight
  400–700. Negative tracking (`-0.02em` to `-0.03em`) on display sizes; normal tracking on body.
- **IBM Plex Mono** is the evidence: command names, flags, SIDs, DNs, code, counts, eyebrows. Always
  with `font-variant-numeric: tabular-nums` so columns of SIDs align.
- `.eyebrow` is the letterpress small-cap: 10.5px mono, 500, `0.16em` tracking, uppercase,
  `bone-faint`. It labels every region.
- Body line-length is capped (~56–66ch) for the lede and summaries. The mono is 12.5px in code,
  11px in meta.

## Layout

The shell is a fixed 268px command rail and a fluid stage, under a 44px session band. Everything is a
CSS grid of named regions; only the inner lists scroll.

- `app` → `band` / `body(rail + stage)`.
- The stage routes between Overview, a command Detail, and the Console.
- Detail uses `grid-template-rows: 1fr auto auto`: scrolling form on top, pinned run-bar, results pane.
- The field sheet (`.form-sheet`) is a two-column grid with `gap:0`; each `.param` paints its own
  1px right and bottom border and every even child drops its right border, so the sheet reads as a
  ruled letterpress form rather than floating boxes.
- Breakpoints: 1000px collapses the two-column overview; 760px drops the rail to a horizontal strip.
  The desktop window has a hard minimum of 1040×680, so mobile is a graceful floor, not a target.

## Elevation & Depth

There are no drop shadows. Depth is layered ink and a single 1px rule.

- Panels sit on the ground by a border and a one-step-lighter fill (`ink-ground`, `ink-panel`,
  `ink-raised`).
- The run-bar and result pane use a 1px top rule; the drawer and proof sheet use a scrim
  (`rgba` ink) plus the modal's own border.
- The one concession to physical depth is the body's faint radial pigment glows and the masked
  registration grid — texture, not shadow.

## Shapes

Rectangles with 2px corners. Nothing is pill-shaped except status dots and chips' optional pill
radius. The accent `overview-mark` is a bordered square holding a circled-pen glyph. Rules are always
1px, never rounded. The proof sheet and drawer are square-cornered sheets that slide/scale in from
their trigger.

## Components

- **Session band**: 44px bar; lamp (moss when connected), brand `bloodyAD` with `AD` in vermilion,
  domain/host chips, auth chips, Connect button, TLS badge. Opens the Session drawer.
- **Rail**: search field, four family groups (get/add/set/remove) with counts, mono command names,
  a vermilion dot on destructive items, and a pinned `console` row. The foot states total operations
  and version.
- **Command detail**: eyebrow kicker (`GET / SYNTHETIC PREVIEW`), Newsreader title, summary, optional
  danger banner, the field sheet, an "Equivalent command" preview (mono, read-only), a pinned run
  bar with inline validation, and the results pane.
- **Field sheet**: `.param` cells with mono name, vermilion required asterisk, type tag, docstring.
  Bool = custom switch; literal = select; list = repeatable rows; text/number = `.input`.
- **Proof sheet**: modal for destructive ops. "Before → after" stamp, the exact operation id and
  fragment pairs, a collapsible CLI preview, and a checkbox that gates a vermilion "Run operation".
- **Results**: four tabs — Table (sortable, expandable rows), ACL ledger (emphasizes the
  right/permission), JSON, Stream (the raw JSON-lines). Copy and export JSON in the header.
- **Console**: a raw `family name --flag value` line, streamed back through the same Results chrome.

## Do's and Don'ts

Do:

- Use vermilion for exactly one meaning at a time — accent *or* danger — and keep the runs short.
- Reach for the ink ramp before any shadow or blur.
- Set command names, flags, SIDs, DNs and counts in IBM Plex Mono with tabular numerals.
- Keep the eyebrow labels; they are the letterpress signature that makes dense app screens legible.
- Label every synthetic row as demo/synthetic. Demo data is never presented as real directory state.

Don't:

- Introduce neon, glow, gradient buttons, glassmorphism, or terminal green — this world is printed,
  not luminous.
- Use emoji as icons; use Lucide line icons at 13–16px, one stroke language.
- Put `bone-ghost` text on a required path or as body copy.
- Animate layout properties; animate transform/opacity only, respecting `prefers-reduced-motion`.
- Split the accent into "primary" and "error" — vermilion is both, and that economy is the identity.
