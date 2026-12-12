# Design system

Use one accessible component tree and one set of interaction patterns. The style family controls typography, space, shape and emphasis. Appearance controls the palette. The four combinations are independent authored token sets. Use original visual assets and UI copy.

| Delivery order | Visual direction | Acceptance check |
| --- | --- | --- |
| 1. Expressive Light | Warm paper surfaces, ink text, a vivid accent, rounded controls and playful heading typography. Keep the writing surface quiet. | Navigate the shell and identify the primary action, current location and keyboard focus. |
| 2. Expressive Dark | Deep plum surfaces, pale text and bright accents with readable selection and caret colors. | Inspect the same shell, disabled controls and selected text on dark surfaces. |
| 3. Professional Light | Neutral canvas, compact spacing, restrained blue accents, aligned labels and subtle borders. | Complete the same keyboard journey with the denser layout. |
| 4. Professional Dark | Charcoal layers, fine dividers, cool accent and clear focus rings. | Distinguish active, selected, focused and error states in low light. |
| 5. Preference onboarding | Present all four labeled choices with meaningful previews. Persist the choice locally and let users revisit it in settings. | Choose a theme, reload offline and recover the selection. |

## Tokens and primitives

Define CSS custom properties for canvas, surface, raised surface, text, muted text, border, accent, on-accent, selection, focus and danger. Add semantic tokens for heading/body faces, type scale, spacing, radius, elevation and motion. Components consume these roles. Keep fonts and required visual assets available offline. Tailwind utilities may consume the same variables.

Begin with buttons, inputs, navigation, a focus-managed dialog and the reading/editing surface as their first workflows require them. Give icon controls accessible names, pair color with text or shape, support keyboard and touch, return focus on dismissal and respect reduced motion. Check contrast in each palette, text zoom and narrow viewport reflow.

## Theme switching contract

Change family and appearance on the document root. Keep the React tree, router, editor instance, Y.Doc, timer service and preference store alive. Avoid keying providers, routes or the editor on theme values. Recover the editor's selection when returning focus from the picker. Commit the preference independently of document writes.

In Playwright, exercise every directed transition between available themes. As features land, repeat with a nonempty selection, an uncommitted edit, a running timer and a nested route. Assert document identity and content, selection endpoints, eventual durability, timer deadline, URL and unrelated preferences. Check focus with the keyboard and verify preference persistence on reload. Record which states actually existed and were tested in the [handoff](handoff.md).

## Expressive Light

The [stylesheet](../src/style.css) defines canvas, surface, ink, secondary text, primary action, focus, lavender and lime roles. The sidebar and top bar share the same tokens. Use dark ink on lime and white text on purple actions. Layout spacing follows a 4/8px rhythm, with 24px card corners and 15px interface text. Space Grotesk is used for headings, DM Sans for UI and prose, and JetBrains Mono for technical text and timers. All font files are bundled locally.

The desktop sidebar collapses to an icon rail. Mobile navigation displays all page destinations. The workspace switcher moves between the personal workspace and Design Preview. The search field matches shipped page titles. Dialogs use native modal focus handling. Tabs use arrow, Home and End keys. Reusable controls and states live in [the UI components](../src/ui/Primitives.tsx).

Design Preview displays fictional notes, countdowns, focus timers, activity and graph data. The sample note uses a quiet surface and 17px text at 1.7 line height by default. Settings adjusts it from 15px to 24px and stores the choice on the device. Quick capture provides an entry point to the sample note while note saving is planned.

## Expressive Dark

The dark palette uses charcoal for the canvas, a warmer surface for cards, and a raised surface for menus and dialogs. Lavender distinguishes primary actions, active states and focus rings. Lime marks the countdown metric and selected accents. Filled lime elements use a separate dark foreground token. The heatmap has its own ordered dark palette, and the error surface pairs muted rose with readable text.

Settings offers Light, Dark and Match Device. Match Device is the default, and follows live changes to the system color scheme. The optional true-black canvas applies only in dark appearance, with charcoal cards and controls. The preference changes root attributes used by semantic CSS tokens. Existing routes, components, and content stay mounted while appearance changes.

## Professional Light

Professional Light uses a cool gray canvas, white surfaces, navy text and blue for primary actions and focus. Inter supplies headings, interface text and note prose. JetBrains Mono remains the technical face. Cards use 12px corners and controls use 8px corners. The welcome illustration is hidden by a style token. Charts, cards, status states and controls retain their shared structure.

Comfortable and Compact are independent of style family and appearance. Compact reduces card padding, grid gaps and desktop control heights. Touch and mobile controls keep a 44px minimum height. Note text size is controlled by its own preference.

## Professional Dark and component gallery

Professional Dark uses the Professional typography, radii and spacing with a deep slate canvas, raised blue-gray surfaces and pale blue actions. All four choices apply semantic foreground, surface, action, focus, outline, status and chart tokens at the document root. Components inherit these roles through the shared styles. Match Device can be enabled for either family.

Open Design Preview and select Component states to audit the gallery. Its selector changes the current style while keeping the tab, form and practice draft in place. The gallery includes forms, navigation, cards, the note writing surface, dialogs, a destructive confirmation with undo, charts, and loading, error and offline states. All examples are fictional and temporary. The activity heatmap includes a table with the underlying daily values, and the knowledge graph describes its relationships in text.

The accessibility checks use the rendered colors of text, borders, focus outlines and state indicators. They target 4.5:1 for normal text and 3:1 for qualifying large text and meaningful non-text indicators. Selected links and tabs carry programmatic state and a visible marker. Errors and offline examples use descriptive text. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
