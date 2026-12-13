# Design system

Use one accessible component tree and one set of interaction patterns. The style family controls typography, space, shape and emphasis. Appearance controls the palette. The four combinations are independent authored token sets. Use original visual assets and UI copy.

| Delivery order | Visual direction | Acceptance check |
| --- | --- | --- |
| 1. Expressive Light | Warm paper surfaces, ink text, a vivid accent, rounded controls and playful heading typography. Keep the writing surface quiet. | Navigate the shell and identify the primary action, current location and keyboard focus. |
| 2. Expressive Dark | Deep plum surfaces, pale text and bright accents with readable selection and caret colors. | Inspect the same shell, disabled controls and selected text on dark surfaces. |
| 3. Professional Light | Neutral canvas, compact spacing, restrained blue accents, aligned labels and subtle borders. | Complete the same keyboard journey with the denser layout. |
| 4. Professional Dark | Charcoal layers, fine dividers, cool accent and clear focus rings. | Distinguish active, selected, focused and error states in low light. |
| 5. Preference onboarding | Compare live Expressive and Professional previews with independent appearance, density and note text size. Continue locally or skip. | Compare all four styles, follow device appearance and recover the choice on reload. Verify offline cold start with the PWA in P03. |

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

## Preference onboarding

First-run setup opens in a modal over the requested workspace route. Each preview uses the real family tokens and shows the same sample note. Appearance, density and note text size update both previews. The selected family and appearance also theme the dialog. Changes remain a draft until the user continues locally. Skip and Escape discard the draft. Either action returns keyboard focus to the requested workspace.

The previews and visual choices use native radio groups. The dialog has an accessible name, moves focus to its heading on open and keeps keyboard interaction within the modal. Its content scrolls independently of the actions on short displays, and the entrance respects reduced motion. Settings can change every preference and offers a confirmed reset. Reset restores Expressive, Match Device, Comfortable density and 17px note text, disables the true-black canvas and clears the optional generation selection.

## Local notes

Local notes uses the shared workspace navigation. Quick capture links to the real note route, with the sample note still available in Design Preview. The note list and editor share the existing card, field and focus tokens. The editor remains active across changes to family, appearance, density and note text size. On narrow screens, the list stacks above the editor.

The note status uses text for locally saved, unsaved and unavailable states. Quota failures preserve the editor and expose Retry save and Save note file. Backup confirmation has its own status, and the synchronization status indicates that delivery is off. A waiting app update appears as a status message and leaves the current editor in place.

### Core editor controls

The formatting group offers paragraph and heading levels, inline marks, lists, links, history, and named text-color and highlight palettes. Color choices adapt to Light and Dark. Use accessible names and pressed states for icon controls, and preserve the text selection while choosing formatting. The browser supplies native text selection and composition. Focus mode hides workspace navigation and the note list while keeping the same editor, toolbar and save status. Escape returns to the workspace layout.

The body shows a word and character count. The Save failed state keeps the failed draft in the editing surface and offers Retry save. Trash requires confirmation and supports restoring the original note. A compatibility message and a plain-text preview replace the editing surface when the document cannot be edited safely. The note file action stays available.

### Advanced editing

Type `/` at the start of a paragraph to filter block commands. The menu follows the caret and supports Up, Down, Enter and Escape. The visible **Insert block** control offers the same block choices for touch and pointer use. Checkboxes and disclosure buttons retain native keyboard operation. Tables scroll within the editor on narrow screens.

**Reorder blocks** lists the note's top-level blocks with drag handles, named movement buttons and a status announcement. Alt + Shift + Up or Down reorders the block at the caret. Split view presents two independent scrolling editors side by side where space permits and stacks them on narrow viewports. Opening a second editor keeps the first session mounted.

### Note library and command palette

Local notes puts workspace and collection controls alongside the library. List and Gallery organize the same saved notes, with sorting and pin order saved per workspace. Gallery cards show a text excerpt and tags. Bulk selection uses labeled checkboxes, and the move dialog names the destination workspace and collection. A note's organization controls include tags, archive, favorite, pin and a local revisit date. Smart folders show saved combinations of tags, dates and statuses.

Open the command palette with its top bar button or Ctrl or ⌘ + K. The palette keeps focus in its search field, shows the selected search workspace and supports Up, Down, Enter and Escape. The editor's link shortcut adds Alt. Resolved wiki references display the target's current title. Missing and unresolved references offer a labeled control to choose a target. The Backlinks region lists notes that link to the current one.

Use **Find and replace** above the editor or Ctrl or ⌘ + F while editing. The panel shows the current match as highlighted body text and as a snippet, with a match count and previous and next controls. Enter and Shift + Enter navigate from the find field. Escape closes the panel and returns focus to the editor. The bulk review dialog shows before and after snippets on pages of 20 and requires an explicit apply action. If another edit changes the body, the dialog asks the user to review a new preview.

**Version history** opens a note-scoped dialog with dated checkpoints, a readable preview, and previous and current text. Restoration requires confirmation and creates a new version. The **Trash** list puts the most recently deleted notes first and shows their deletion times. **Restore note** brings back the original note. **Delete permanently** has its own confirmation. **Recovery settings** shows the selected workspace, both retention periods and the attachment cleanup policy before saving and applying them.

**Import note** shows the file's title, a text preview and any conversion disclosures before creating a note. **Export note** prepares the saved revision, lists Markdown limitations, and offers downloads or a local print document. **Workspace backup** shows the archive scope, due and verified states, folder permission failures, and record counts before restore. Keep the staged archive separate from the apply action so closing the dialog leaves existing notes alone.

## Tasks and calendar

Tasks combines the workspace picker, schedule views and saved filters above a shared task list. Each row shows its title, state, priority, schedule and linked items. The editor labels civil deadlines separately from exact times, with a time-zone field beside the timed controls. A confirmation names the effect of deleting a parent and its subtasks. Calendar layouts share the task editor and use text to distinguish deadlines from timed entries. The daily view shows an explicit empty state. On narrow screens, the calendar cards reflow.

## Timing and Focus Room

Timing groups Pomodoro, stopwatch, clocks and session history with the existing card, input and button styles. Selected phases and session outcomes have visible labels. Timer digits use tabular numbers and carry a readable timer name without announcing each tick. The layout reflows to one column on narrow screens. Focus Room hides the workspace chrome and keeps the goal, current phase, timer controls, sound and exit available. Its fullscreen view uses the current theme. A phase transition or theme change preserves the stored running or paused session.

## Event countdowns

Tasks includes active and archived countdown lists under **Projects and countdowns**. Pins lead the active list, and each countdown opens a stable detail view. The form has separate date, optional exact time and time-zone fields. Examination fields appear when that category is selected. The detail card uses a decorative accent border and expresses the countdown state in text, with no announcement on each clock tick.

The edit dialog, list buttons and delete confirmation follow the shared input and focus styles. The fields stack as space narrows. The detail view explains missing linked items and exposes save errors. Widget authorization has its own pending and unavailable states. The web preview uses the scoped snapshot and substitutes a generic title when the title is concealed.

## Home dashboard

The home page starts with Quick note capture, Today’s tasks and Countdowns. Each card has a named region and uses the current palette, control styles and card tokens. Small, medium and large sizes change the card footprint and how many list entries fit. The CSS grid keeps the saved reading order and becomes one column on narrow screens.

**Customize dashboard** opens the widget controls. **Add widget** shows the available tools. Each card has a drag handle, a corner resize handle and an **Options** disclosure with movement, size and removal controls. Keyboard and touch users can complete the layout changes through the disclosure. After a move, focus returns to the moved card’s Options control. After removal, focus moves to Add widget. A status region announces layout changes. Cards distinguish a list with no data, a loading workspace, an inaccessible source and an error with a retry action.

## Activity

The annual calendar uses original month panels and the shared heatmap tokens. Day buttons show their date and quantity in their accessible name. Arrow keys move by day or week, and Home and End move within a month. Selection has an outline. Calendar list view offers a date input and a month list with explicit quantities. The selected day has a details panel. Weekly and monthly reports use text tables, and the timeline provides a chronological list.

The legend scales color intensity within the selected year and filter. The calendar reflows by whole months. Streaks appear only after the user enables them, with the current streak bounded by the start of the selected year.

## Knowledge graph

The graph pairs a 2D canvas with ordinary form controls, search results and incoming and outgoing note links. The centered note has a larger marker, selection has a halo, and directional arrows indicate saved links. The tag key names the color groups in text. A saved point remains in place while labels or edges update. Layout and viewport changes use no animations.

The canvas supports dragging nodes, panning and zooming. The viewport buttons and keyboard actions offer the same inspection controls. Note navigation works through the adjacent links and search without relying on canvas hit testing. Panels stack on narrow screens, and large workspaces page the canvas to keep rendering bounded.

## Planning and task boards

Planning groups habits, goals, learning roadmaps and projects by workspace. Habit cards label open, completed and skipped occurrences in text. The date picker and history links allow review and correction. Streaks are hidden by default. A due reminder is an informational status and completion stays optional. Plan cards show the completion rule, count and progress bar together, with any self-assessment on a separate line. Roadmap steps follow milestone order. Archived plans are available in their own disclosure and via saved links.

Kanban groups tasks by current status and the Eisenhower matrix groups them by urgency and importance. Labeled native selectors move cards with keyboard, touch or pointer. Legacy tasks appear unclassified in the matrix until assigned. Both views share the existing task editor. Columns stack as space narrows, and links, inputs and status text use the active theme tokens.

## Student Mode

Settings has one opt-in control. The Student destination appears when enabled and uses the active style family and density. Course, semester and subject selectors establish the scope for Curriculum, Revision planner and Calculators. The syllabus uses labeled completion checkboxes and a text count. Linked records show the kind, name and relevant source state in text.

The revision form uses labeled date and weekday fields, topic checkboxes and a schedule preview. Every selected topic has a date selector limited to available days. Saving records the reviewed distribution. Calculator cards show the saved rules, formula, scope and validation beside their results. Forms and results stack on narrow screens and share the workspace field, focus and status tokens.

## Active recall

The deck library and card list share a two-column layout that stacks on narrow screens. Deck, card and session dialogs use native modal focus handling. The review face has a named reveal button, a separate answer face and four named rating buttons. Reduced-motion preferences remove the turn animation. Practice is untimed, with immediate text feedback and an optional explanation.

Learning progress adds five semantic marker colors to the knowledge graph. Gray indicates an unstudied topic, blue current learning, green strong recall, orange revision, and red repeated difficulty. Topic buttons name their measured state and open the linked material and history. Self-assessment has a separate labeled control. All four appearances share these controls and their focus styles.
