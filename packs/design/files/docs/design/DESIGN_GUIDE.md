# {{PROJECT_NAME}} — Design Guide

> Managed by dev-kit (`design` pack). Fill in the token tables once; the checklists apply to every
> mockup and every UI change. Where code holds the real values (a theme file, CSS variables), link
> it here and let the code win when the two disagree.

## 1. Principles

1. **Clarity over decoration.** Every element earns its place; one primary action per view.
2. **Consistency.** Reuse existing components and tokens before inventing new ones. A new
   component is a design decision and gets a Decision log line.
3. **Accessible by default.** WCAG 2.1 AA is the floor, not a polish step (§5).
4. **Every state is designed.** Empty, loading, error and success are part of the design, not
   afterthoughts (§3).
5. **Works everywhere.** Narrow screens, 200 % zoom, keyboard only, light and dark themes.
6. **Honest UI.** Labels say what happens; destructive actions say what is lost and ask first.

## 2. Tokens

Name tokens by role (`color.text.muted`), not value (`gray-500`). Components use tokens only —
no raw values in component code.

| Category | Tokens to define | Values / source |
|---|---|---|
| **Color** | background, surface, surface-raised, border, text (default, muted, inverse), primary (+hover, +active), success, warning, danger, info, focus-ring — each for light **and** dark | _link or table_ |
| **Typography** | font families; scale (xs → 3xl) with size / line-height / weight; heading levels h1–h4; numeric/tabular style | _…_ |
| **Spacing** | base unit and scale (e.g. 4 px: 1, 2, 3, 4, 6, 8, 12, 16) | _…_ |
| **Radius** | none, sm, md, lg, full | _…_ |
| **Elevation** | levels 0–3 (shadow or border), and which layers use them (card, menu, dialog, toast) | _…_ |
| **Motion** | durations (fast/base/slow), easings, and the reduced-motion rule | _…_ |
| **Breakpoints** | names and widths; the layout at each | _…_ |
| **Z-layers** | base, sticky, dropdown, dialog, toast — one ordered list, no ad-hoc values | _…_ |

## 3. Component checklist

Every new or changed component covers:

- **States:** default · hover · focus-visible · active/pressed · disabled · loading · empty ·
  error (and selected / checked / expanded where they apply).
- **Content extremes:** long text (wraps or truncates with the full value reachable), missing
  data, one item, many items.
- **Themes:** light and dark both meet contrast (§5).
- **Responsive:** usable from the smallest supported width to wide screens; touch targets at
  least 24 × 24 CSS px (44 × 44 recommended).
- **Keyboard + screen reader:** reachable, operable, announced correctly (§5).
- **Reuse:** built from existing tokens and components; any new variant is named and documented.

## 4. Mockup checklist

Before a mockup goes into **Proposed**:

- [ ] Linked to its issue; states the problem and who it is for.
- [ ] Uses the tokens and components above; anything new is called out.
- [ ] Shows the empty, loading and error states, not just the happy path.
- [ ] Shows narrow and wide layouts (and dark mode if the product has it).
- [ ] Copy is real, not lorem ipsum; destructive actions are explicit.
- [ ] Accessibility notes: focus order, labels for icon-only controls, contrast of new colours.
- [ ] Options are labelled **Option A / B / C** with the trade-off of each in one line.
- [ ] Self-contained: an HTML/SVG file or image in `docs/design/areas/<area>/`, or a link the
      reviewer can open.

## 5. Accessibility — WCAG 2.1 AA (the floor)

| Area | Rule |
|---|---|
| **Contrast** | Text 4.5 : 1; large text (≥ 24 px, or ≥ 18.66 px bold) and UI components/graphics 3 : 1 — in every theme. Never convey state by colour alone (add text, icon or pattern). |
| **Focus** | Every focusable element has a clearly visible focus indicator. **Never remove focus indicators** (`outline: none` without a visible replacement is a defect). Focus order follows reading order. |
| **Keyboard** | Everything works with keyboard only: Tab / Shift+Tab to move, Enter / Space to activate, Escape closes dialogs and popovers, arrow keys inside composite widgets. No keyboard traps except the intended dialog focus trap. |
| **Semantics** | Native elements first: `<button>` for actions, `<a href>` for navigation, `<input>`/`<select>` for input, real tables for tabular data. **Never use a `div` or `span` as a button.** One `h1` per page; headings in order; landmarks (`header`, `nav`, `main`, `footer`). |
| **Forms** | Every control has a visible label or accessible name; required fields marked visually and programmatically; errors are specific, next to the field, and announced (`role="alert"` / `aria-live`). |
| **Dialogs** | Focus moves into the dialog, is trapped while open, Escape closes it, focus returns to the trigger. |
| **Images & icons** | Informative images have meaningful `alt`; decorative ones `alt=""`; icon-only buttons have an accessible name. |
| **Motion** | Respect `prefers-reduced-motion`; nothing flashes more than 3 times per second; no auto-playing motion without a pause control. |
| **Zoom & reflow** | Usable at 200 % zoom and at 320 CSS px width without horizontal scrolling for text. |

**How to verify (state each in the PR):** automated scan (e.g. axe) with no unresolved
critical/serious issue · keyboard-only walkthrough of the changed flow · screen-reader smoke test ·
contrast check of new colours · 200 % zoom check.
