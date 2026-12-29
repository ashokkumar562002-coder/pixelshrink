---
version: alpha
name: PixelShrink
description: Quiet, workspace-first image optimization for designers, developers and store owners.
colors:
  primary: "#006D59"
  on-primary: "#FFFFFF"
  background: "#F6F7F8"
  surface: "#FFFFFF"
  text: "#182322"
  muted: "#627370"
  border: "#DCE3E0"
  selected: "#E5F4EF"
  error: "#B42318"
  dark:
    background: "#121917"
    surface: "#1C2522"
    text: "#F1F5F3"
    muted: "#A9BAB4"
    border: "#35423D"
    accent: "#7EE3C5"
    selected: "#193A30"
    error: "#FFBAB2"
typography:
  body:
    fontFamily: system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif
    fontSize: 14px
    lineHeight: 1.6
    fontWeight: 400
  page-heading:
    fontFamily: system-ui, sans-serif
    fontSize: 32px
    lineHeight: 1.16
    fontWeight: 700
    letterSpacing: "-1.2px"
  panel-heading:
    fontFamily: system-ui, sans-serif
    fontSize: 17px
    fontWeight: 700
    lineHeight: 1.4
  label:
    fontFamily: system-ui, sans-serif
    fontSize: 13px
    fontWeight: 650
    lineHeight: 1.5
rounded:
  control: 6px
  button: 7px
  panel: 10px
spacing:
  tight: 4px
  small: 8px
  normal: 12px
  gutter: 16px
  panel: 18px
  section: 24px
  desktop: 32px
omitted:
  - section: motion
    reason: The file workspace avoids ornamental animation; native interactive feedback is sufficient.
components:
  primary-button:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.button}"
  page:
    backgroundColor: "{colors.background}"
    textColor: "{colors.text}"
  secondary-copy:
    textColor: "{colors.muted}"
  selected-nav:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.primary}"
  message-error:
    textColor: "{colors.error}"
  dark-page:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.text}"
  dark-panel:
    backgroundColor: "{colors.dark.surface}"
  dark-divider:
    backgroundColor: "{colors.dark.border}"
  dark-secondary-copy:
    textColor: "{colors.dark.muted}"
  dark-selected-nav:
    backgroundColor: "{colors.dark.selected}"
    textColor: "{colors.dark.accent}"
  dark-message-error:
    textColor: "{colors.dark.error}"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel}"
  divider:
    backgroundColor: "{colors.border}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
---

# PixelShrink design system

## Overview

An image workbench, not a promotional landing page. The user's images, controls and measurable output are the composition. A restrained ink-and-emerald palette, compact navigation and predictable interactions should feel like a useful desktop tool translated to the web.

## Colors

Neutral surfaces form the hierarchy. Emerald is reserved for the primary action, selected state and successful result; red indicates actionable errors. Dark mode is a user-selectable equivalent, not the default. Use the defined text colors on their corresponding surfaces. Never rely on color alone to communicate state.

## Typography

Use readily available system sans-serif fonts; no font downloads. A clear left-aligned title identifies the selected tool. Align numeric file sizes and dimensions for quick comparison. Small text is reserved for actual file constraints and meaningful help; never use typographic filler.

## Layout

At desktop widths, keep navigation in a 228px rail and settings in a 306px column, with the image area taking remaining width. At medium widths, compact the columns; below 850px stack the workspace and settings, and make tool navigation horizontally scrollable. Keep primary controls reachable without horizontal page overflow. Compare and crop panels follow the workspace in document order and remain hidden until useful.

## Elevation & Depth

Use thin neutral borders and almost no elevation. Modals use a backdrop to clarify focus. No glow, glass surfaces, decorative gradients or ornamental floating cards. The checkerboard in the image preview communicates transparency, not decoration.

## Shapes

Subtle, practical corner radii are consistent across controls, images and panels. Avoid arbitrary pills; the main action is a rectangular button with a visible focus outline.

## Motion & Micro-interaction

Use immediate drag-over, focus, selection and progress feedback. Avoid entrance effects, automatic carousel motion and decorative animations. Respect native keyboard and screen-reader interactions.

## Voice & Content Strategy

Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining. Never invent testimonials, logos, user counts or stats. Actual input and output bytes, dimensions and savings are operational results, not marketing claims. Explain unsupported formats, target-size limitations and privacy accurately. Keep contextual help next to the control it explains.

## Components

Primary upload and process actions should be unmistakable. The empty uploader should use short copy with format and file constraints; result rows show image identity, actual dimensions, status and available actions. Settings use appropriate native form controls. Preserve distinct states for empty, busy, success, error and cancellation. Use the actual comparison rather than a decorative stock image.

## Do's and Don'ts

- Keep the workspace above the fold, with useful content-specific controls.
- Use consistent spacing and readable labels, including on mobile.
- Remove decorative numbering and repetitive explanatory sections.
- Never replace working controls with mockups or fabricated proof.
- Run the pinned DESIGN.md linter and Design Slop Cop plus functional and responsive checks before completion.
