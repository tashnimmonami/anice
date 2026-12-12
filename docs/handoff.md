# Implementation status and handoff

## P02 · Professional Dark and component gallery · 2026-12-12

Settings and the component gallery share one selector for Expressive Light, Expressive Dark, Professional Light and Professional Dark. The stored family, appearance and density are distinct. Explicit choices take effect immediately and reload with the same palette. Match Device follows the system within the chosen family. The optional true-black canvas still applies to Expressive Dark. Existing local preference keys are reused and there is no workspace data migration.

Open Design Preview, choose Component states, and switch through the four styles. Type in the practice draft, then verify it survives a style change. Open the sample removal confirmation, cancel or confirm, and undo the removal. Expand the activity table to see daily values. These controls use fictional examples. The offline indicator and editor surface illustrate states without adding offline storage or a production editor.

All 25 Chromium tests and both Vitest tests passed, along with formatting, lint, strict type checks and the production build. The audit covered desktop and narrow mobile layouts, visible text and non-text contrast, keyboard focus, active navigation and tabs, status wording, dialog focus restoration, and preference persistence and startup. The verified checks address the exercised WCAG 2.2 AA criteria. They do not establish app-wide conformance or assistive technology coverage.

## P02 · Professional Light · 2026-12-12

Open Settings and select Professional under Style family. Try Compact, reload, then switch back to Expressive. The previous Expressive appearance and density preference are recovered independently. Professional Light retains the same routes, demonstration data and controls. Inter ships locally and the startup script resolves the selected family before the app loads.

The visual audit covered the overview, capability directory, project guide, route recovery, dashboard widgets, note preview, component states, navigation, dropdown, search, tooltip, Quick Capture and Settings. All 20 Chromium regressions and both Vitest tests passed. Chromium covered the shared routes at 320px, 820px and 1440px, local fonts, contrast, startup appearance and preference persistence. Formatting, lint, strict type checking and the production build passed. Professional Dark is the next planned appearance.

## P02 · Expressive Dark · 2026-12-12

Settings offers Light, Dark and Match Device, which is the default. The two appearance preferences are stored locally. The startup script resolves them before CSS and React are available. AMOLED sets the dark canvas to black while the shared cards, controls and menus keep their surface colors. No note data migration is required.

Open Design Preview, select Dark in Settings and inspect the note, timers, heatmap and graph. Use Component states to inspect the tooltip and empty, loading and error states. Toggle the true-black canvas, then reload. Select Match Device to follow the system appearance. Test a switch while the page is scrolled and some note sample text is selected.

All 14 Chromium regressions and both Vitest tests passed. Formatting, lint, strict type checking and the production build passed. Chromium checked both palettes, initial appearance with application assets blocked, live system changes, reduced motion, contrast, and preservation of route, scroll, selected sample text, search input and tab state. Visual review covered the dark dashboard, menu, component states and settings. The dark mobile audit covered every existing route, search results and Quick capture. The writing surface is still a preview. Editor-specific selections and pending note edits can be verified when the editor ships. Professional appearance remains planned.

## P01A · Expressive Light · 2026-12-12

The shell now uses the requested Expressive Light palette, Space Grotesk headings, DM Sans interface text and JetBrains Mono metrics. Its sidebar collapses on desktop, and its navigation reflows on mobile. Search covers implemented pages. Settings changes the sample note size and persists the preference locally. Design Preview contains all fictional dashboard data. Quick capture links to the writing sample while note saving remains planned. The new preference key requires no data migration and sends no data externally.

Run `pnpm dev` or open the Vite URL in VS Code and navigate to `/design-preview`. Check the dashboard, then use the arrow keys to move between Dashboard and Component states. Open Settings, resize the sample text and reload. Use the workspace switcher to return to the overview.

Formatting, lint, type checks, two Vitest tests and the production build passed. Ten Chromium tests passed, including 320px, 820px and 1440px viewports, local fonts, keyboard navigation, focus restoration and nine contrast pairs. Visual inspection covered mobile, tablet and desktop. Expressive Dark is the next planned design family.

## P01 · Technical foundation · 2026-12-12

The starting tree contained the uncommitted P00 instructions, planning documents, branding JSON and README changes on `main` at `a816b67`. This phase extends that tree. The React/Vite client now has three functional destinations in Expressive Light. The implemented-capability registry drives the navigation and directory. Shared domain types and eight platform contracts compile without online services or persistence adapters.

| Local check | Observed result |
| --- | --- |
| Environment and installation | Ubuntu 26.04.1 LTS x86-64, Node 24.19.0, pnpm 10.34.10. Installed dependencies, then repeated a frozen install into an empty temporary directory from the pnpm store. |
| Development server | `pnpm dev` served the entry HTML and transformed module on loopback. Chromium opened all three routes in development with zero uncaught page errors and zero external requests. |
| Source checks | `pnpm format:check`, `pnpm lint` and `pnpm typecheck` passed. |
| Unit and recovery tests | `pnpm test` passed both Vitest tests covering registry invariants and a throwing React child with a safe recovery link. |
| Production build | `pnpm build` produced static assets, local fonts, the application license, third-party notices and bundle license inventory in `dist/`. |
| Production browser journeys | `pnpm test:e2e` passed five Chromium tests covering skip navigation and focus, history, direct routes and reloads, narrow-screen navigation, unknown routes and license downloads. |
| Visual review | Inspected the overview at 1280 × 860 and 320 × 700. The navigation wraps on narrow screens and the artwork stays clear of the main action. |
| P00 and repository regression | Rechecked branding, instruction import, local documentation links, unique roadmap IDs and phase references. Verified example private paths are ignored and the environment example is trackable. |
| CI | GitHub Actions is configured for pushes and pull requests with read-only repository access. Verification above ran locally. A hosted workflow result requires a pushed revision. |

### Manual verification

1. Follow the [README setup commands](../README.md). Open the development URL. Tab from the address bar to “Skip to content”, press Enter, then Tab to “Browse capabilities”. Follow it and use browser Back.
2. Open `/project` directly, reload it, and download each license document. Open `/missing/path` and follow “Return to overview”.
3. At 320 CSS pixels wide, visit all three navigation links. Check the current page indicator, focus outline and absence of horizontal scrolling.
4. Run the checks listed in the README. Build before running Playwright. If a system Chromium is needed, supply its executable path through the optional shell variable in [.env.example](../.env.example).
5. Run `git check-ignore private-notes/example.md local-data/test.db models/test.gguf .env.local` and inspect the matching paths. Reserve tracked source and fixtures for nonprivate data.

### Limits and next safe phase

No data schema or migration is introduced. This shell has no note editor, authentication, offline installation, sync, AI runtime or user records. Fonts and artwork ship locally. The project guide opens the public repository only when the user follows its source link. The owner-selected default license is AGPL-3.0-or-later. Updating hosted source links and third-party notices is part of releasing future changes.

Next proposed work is P02, beginning with Expressive Dark and rerunning the existing route and keyboard checks. Wait for the next prompt before implementing it.

## P00 · Foundation · 2026-12-12

The starting point was a clean `main` tracking `origin/main` at `a816b67`, with a README and a Node-oriented ignore file. There was no application, package manifest, test suite, license file or prior project instruction file. The original README description is retained.

P00 delivers the four FND requirements in the [registry](roadmap.md). The [project instructions](../AGENTS.md) govern subsequent prompts, and [CLAUDE.md](../CLAUDE.md) imports them. The [architecture](architecture.md) defines module boundaries, canonical data and experiments. The [design system](design-system.md) specifies theme order and persistence invariants. The [branding file](../config/branding.json) uses the existing repository name provisionally. A future client will consume it.

### Verification

| Check | P00 outcome |
| --- | --- |
| Branding JSON | Parsed successfully and contains a nonempty display name. |
| Repository documentation | Local Markdown link targets and the Claude instruction import resolve. |
| Registry | Requirement IDs are unique, referenced phases exist and statuses use the defined vocabulary. Only the four foundation requirements are verified. |
| Whitespace | Checked the README diff and all added text files for whitespace errors. |
| Unit tests, browser tests, lint, strict type checks, production build | Inapplicable to this phase. The repository has no package manifest, scripts or application entry point. |
| Regression | Reviewed the original README description and ignore file against the baseline. There is no prior executable feature to exercise. |

### Manual verification from the repository root

1. Run `git status --short --branch` to review the foundation changes and `git diff -- README.md` to compare the introduction with the original.
2. Run `python3 -m json.tool config/branding.json` to view the provisional name. Open `CLAUDE.md` and follow its import to the root instructions.
3. Follow the links from the README. Locate a feature such as offline editing (NOTE-003), check its phase and status, then follow its acceptance condition through the architecture and design plan.
4. Inspect the P02 sequence and UI-007. Verify that the plan repeats the theme-switch regression when the editor and timers become available.
5. Inspect ADR-004 and NET-001 before considering NET-003. An encrypted sync claim requires an accepted experiment and subsequent implementation evidence.

### Limitations, migrations and security

The foundation contains documentation and display-name configuration. There are no stored user records to migrate, dependencies to install, credentials to configure or online services to operate. The project distribution license is open for selection before release. Local storage, backups, encryption, AI capability and platform behavior still require implementation and testing. The architecture records which failures to exercise and where private data could cross a device boundary.

### Next handoff

Wait for Prompt 01. The proposed first slice is P01, the React/Vite shell in Expressive Light. Recheck Git status, verify the current toolchain and license compatibility, wire the central display name into the shell, and establish strict types, lint, Vitest, Playwright and a production build. Demonstrate a keyboard-accessible entry point and record the actual results. Use the scope in Prompt 01 if it selects a different slice.
