# Implementation status and handoff

## Prompt 22 · Active recall and spaced repetition · 2026-12-13

Open **Flashcards** in workspace navigation or go to **/learning**. Decks, linked notes, cloze passages, short answers, multiple-choice prompts, quiz answers and review history are available offline after the production app shell has been installed. A deck can belong to a subject, syllabus topic and exam countdown. Tags and categories are searchable. Settings for daily new and repeat limits are under **Study limits and revision history**.

### Manual verification

1. Create a deck. In a note, select a passage and choose **Make flashcard from selection**. Choose **Create from selection**, write a question, and save. Follow **Source note** to check the link. Add a cloze passage using `{{hidden words}}` and a multiple-choice card with distinct distractors. Edit a card or move it with **Destination deck**.
2. Open **Start review**, reveal the answer and choose a rating. Check its next review in the library and Calendar. Use **Undo last rating** and inspect the flashcard filter in Activity. Reload offline and repeat. Deck duplication and JSON import create fresh cards. Use a complete workspace backup for schedules, quiz results and source links.
3. Choose all matching decks, a single deck, a subject or several syllabus topics. Start **Practice quiz**, give an incorrect answer, read the explanation and finish. Retry missed questions. Add **Daily reviews**, **Cards due**, **Learning progress** and **Revision statistics** through **Customize dashboard**.
4. In Student Mode select a subject and open **Subject flashcards**. Link a deck to a topic and an exam. Open **Exam revision decks** from the countdown. In Graph enable **Show learning progress**. Select a topic to see associated materials and attempts, log a revision, or set a self-assessment. Source note nodes inherit measured evidence from their linked cards. A saved revision plan also opens its topic in Graph.

### Limits and portability

Practice is untimed. Typed answers use trimmed, case-insensitive matching. Cloze practice takes the hidden spans in reading order, separated by commas. Completed quiz sessions persist, and closing an unfinished practice discards that attempt. Deck deletion removes the deck’s scheduled history and matching heatmap contributions. Completed quiz totals remain in the workspace. Deck JSON supports editable content up to 8 MiB per imported file. Import drops note, topic, subject and exam references. The complete version 9 archive preserves these relationships and reads earlier archives.

The scheduler uses FSRS-7 at 90% desired retention. Daily limits apply across the workspace in the device’s current zone. A review keeps its exact due instant when traveling. Heatmap events retain their recorded civil day. The topic suggestion describes the recent attempts available for its cards. A self-logged revision records study activity and a self-assessment records the learner’s judgment. The local database uses the existing browser profile’s storage and backup controls. [ADR-023](architecture.md#adr-023--accepted--offline-active-recall-and-scheduled-reviews)


## P07 · Optional Student Mode · 2026-12-13

Turn on **Student Mode** in **Settings** and open **Student** in the workspace navigation. In **Curriculum**, select the workspace, create a course, add a semester, and add a subject. Use **Manage study links** to attach existing notebooks, lecture notes, tasks, countdowns, completed focus sessions, goals or learning roadmaps. The linked items open in their existing tools. Mark syllabus topics complete and add question references under any topic. Turn Student Mode off in Settings to hide study navigation. The study records stay in the workspace.

In **Revision planner**, choose a subject and set a date range, available weekdays and any excluded dates. Select topics, preview the distribution, and adjust individual dates before saving. Reopen the plan offline to review or edit it. In **Calculators**, set your institution’s rule name, scale, grade labels, weighting, attendance threshold and treatment of excused sessions. Enter credits and grade labels in individual subjects. GPA uses the selected semester and CGPA uses the selected course. Attendance uses the counts entered for the current calculation. [ADR-022](architecture.md#adr-022--accepted--optional-local-academic-workspace)

STUDY-001 and STUDY-007 through STUDY-010 cover this slice. Study links use existing local records, so a moved or inaccessible source can appear as unavailable until the link is updated. Focus links are chosen explicitly from completed device sessions. A workspace holds one named institution policy. GPA uses the active policy and treats repeated attempts according to the subject exclusions you set. The next safe slice can use the stable topic and question IDs for source-linked flashcard generation or examination analysis when requested.


`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (31 tests), `pnpm build` and `git diff --check` passed. The full `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3 --reporter=list` run passed 84 of 85 journeys. The remaining check selected the semester using an exact label rather than its accessible combobox name. Both Student Mode journeys passed after the selector correction with `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e tests/e2e/student.spec.ts --workers=2 --reporter=list`. They covered Professional appearance, a 320px layout, linked academic items and measured learning progress, syllabus and question references, adjusted revision dates, offline archive restore, and custom calculator policies. The development server returned HTTP 200 at `http://localhost:5173/student`. The build retains the existing chunk-size advisory. Other browser engines and physical touch devices were outside this pass.

## P06 · Habits, goals and projects · 2026-12-13

Open **Planning** and choose **Habits**, **Goals**, **Learning roadmaps** or **Projects**. For a habit, pick daily, weekly or selected weekdays and a named time zone. Record completion or a skip for an existing occurrence, or open **Habit history** to review an earlier entry. An optional reminder appears on the habit card and in the **Habits** dashboard widget. An optional streak can allow skips and up to seven consecutive missed occurrences.

In a goal, roadmap or project, choose an explicit completion rule, link workspace records or resources and add milestones. Edit a goal to change its rule and review the previous measured result. Roadmap steps follow the order set on each milestone. An archived project can be reopened from **Archived projects** and restored. **Open project board** shows linked tasks in Kanban. In **Tasks**, switch between Kanban and the Eisenhower matrix and use the selectors to move the same task. **Overview → Customize dashboard → Add widget** offers **Habits** and **Milestones**. **Activity** offers distinct habit and milestone filters. [ADR-021](architecture.md#adr-021--accepted--local-habits-plans-and-task-boards)

WORK-010, WORK-011, WORK-020 through WORK-022 and STUDY-006 cover this slice. Keep a version 7 workspace backup when moving or reinstalling the app. Older archive versions can still be imported. Reminders are in-app and a weekly reminder starts on the first day in its occurrence period. Browser and device background delivery, physical touch and non-Chromium engines were outside this pass. The next safe phase can build study tools on the same workspace and activity ledger when requested.


`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (26 tests), `pnpm build` and `git diff --check` passed. The full Chromium run passed 82 of 83 journeys. Its automatic-backup test still expected archive version 6. The updated assertion and a version 6 restore passed on the rebuilt app in all 14 checks from `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e tests/e2e/planning.spec.ts tests/e2e/portability.spec.ts tests/e2e/tasks.spec.ts tests/e2e/activity.spec.ts tests/e2e/dashboard.spec.ts --workers=3 --reporter=list`. Verification covered a named-zone midnight, saved skips and completions across an offline reload, dashboard reminders, linked countdown eligibility, goal-rule history, ordered roadmap steps, 320px layouts and a clean restore of an archived project and a weekly habit. The production build retains its chunk-size advisory.

## P04 · Knowledge graph · 2026-12-13

Open a note and choose **View local graph** to see its saved outgoing links and backlinks. **Graph** in navigation starts with a recently edited note. Choose **Workspace graph** to browse the workspace, or **Isolated notes** to find notes with no links to other accessible notes in that workspace. Use **Find a note** for titles or tags. Select a node to see link directions and an **Open note** action, or double-click it on the canvas.

Drag a node to save its position. **Fit graph**, **Center selection**, zoom buttons and canvas keyboard controls adjust the viewport. The link lists provide direct keyboard navigation without using the canvas. Subject filters read `subject:` tags and linked examination plans. Project filters read tasks that link a project and a note. Tag colors use the first tag in sorted order. [ADR-020](architecture.md#adr-020--accepted--workspace-knowledge-graph)
ORG-009 is verified. Chromium exercised local and workspace views, incoming and outgoing directions, title and tag search, subject and project filters, isolation, drag and zoom controls, restored coordinates, keyboard note opening and link removal after a saved edit. The fixtures checked exclusion of locked notes, descendants of locked folders, trashed notes and notes in other workspaces. A 500-note workspace reopened offline at 320px with reduced motion and found a note on the fifth canvas page. The live localhost check followed a renamed note by its stable ID and rendered desktop and narrow layouts. Physical touch dragging and other browser engines were outside this pass.
The frozen offline install pinned Cytoscape.js 3.35.1 at the version already shipped through Mermaid. `pnpm format:check`, `pnpm lint`, `pnpm test` (22 tests), `pnpm build` including strict type checking and `git diff --check` passed. `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3 --reporter=list` passed all 81 journeys. The production build retains its existing chunk-size advisory. The live development route is `http://localhost:5173/graph`.

## P06 · Private activity calendar · 2026-12-13

Open **Activity** from the workspace navigation. Choose a year and filter to review the annual calendar. Select a day with the mouse or keyboard, or use **Calendar list view**. Switch activity reports between monthly and weekly, show streaks if wanted, and review the annual recap and filtered timeline. The default combined calendar counts entries, while individual filters use their own units.

Completed focus phases, task completions and substantive committed note-body changes appear automatically. **Log activity** records minutes of study, flashcard reviews, habit completions or custom counts. A focus entry can be corrected or excluded in the timeline. A manual entry can be edited or deleted. Changing the activity time zone applies to new entries. Workspace backups preserve activity with the source records. [ADR-019](architecture.md#adr-019--accepted--private-activity-ledger)
ORG-010, WORK-018 and WORK-019 cover this slice. The Chromium focus journey used two tabs observing the same timer and saw one contribution. It also verified a changed activity zone, a corrected timestamp and duration, and exclusion after reload. The saved-work journey checked blank and written notes, same-day deduplication, Trash and restore, task completion, reopening and deletion, manual study deletion, keyboard navigation, the list view, reporting and a 320px layout.

`pnpm format:check`, `pnpm lint`, `pnpm test` (20 tests), `pnpm build` including strict type checking, and `git diff --check` passed. `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3 --reporter=list` passed all 79 journeys before the last calendar layout refinement. The final build passed all six Activity and backup journeys when rerun with `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e tests/e2e/activity.spec.ts tests/e2e/portability.spec.ts --workers=2 --reporter=list`. A manual Chromium check logged the flashcard, habit and custom categories and restored their original quantities and days in a clean profile that used a different device time zone. The development route was verified at `http://localhost:5173/activity`. The production build retains the existing chunk-size advisory. Physical devices and other browser engines were outside this pass.

## P06 · Customizable home dashboard · 2026-12-13

Open **Overview** and capture a note to your Inbox, complete tasks due today, or open an active countdown. The dashboard workspace picker changes the data shown in the workspace widgets. Pin a note in Local notes, schedule an exact-time task in Tasks, or give an examination countdown a revision plan to populate the related widgets. The remaining widgets are available through **Customize dashboard → Add widget**. The displayed study data comes from your examinations and revision links.

In customization mode, drag a card by its handle or adjust its corner resize handle. The **Options** disclosure supports **Move earlier**, **Move later**, **Widget size** and **Remove widget** using keyboard or touch. Reload to see the saved order and sizes. Remove a running Pomodoro widget and open Timing to see the same session. [ADR-018](architecture.md#adr-018--accepted--local-dashboard-registry-and-layout-preferences)

WORK-001 and WORK-002 cover this slice. The registry can accept data-backed heatmap, graph, habit and flashcard views as those features ship. A native integration uses the separate platform adapters and existing widget data ports.

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (17 tests), `pnpm build` and `git diff --check` passed. The build retains its chunk-size advisory. The full run of `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3 --reporter=list` passed 76 of 77 journeys. The onboarding failure test used an unscoped status locator that also matched the dashboard's layout announcement. After scoping it to the personalization notice, the dashboard and onboarding rerun passed all 10 journeys.

The browser journeys covered the nine widgets, keyboard and pointer layout changes, storage failure and retry, offline capture and layout reload, and the saved note and running timer after widget removal. Manual Chromium checks covered 320px and 1440px layouts, touch-emulated reordering at 390px, data when switching workspaces, and layout changes between tabs. Physical touch devices, other browser engines and native adapters were outside this pass.

## P06 · Event countdowns · 2026-12-13

Open **Tasks → Projects and countdowns**, choose **Countdown**, and set the category, date, event time zone and optional exact time. Select the saved countdown to edit, pin, archive, mark it completed or delete it. An examination can keep a subject label and use an existing note or task as its revision plan. Open **Archived countdowns** to restore one. Existing task links keep their original countdown IDs.

Date-only countdowns change at midnight in the event zone, including on daylight-saving transition days. Entering an exact time makes the event overdue after that instant. Changing the event time zone keeps the entered date and time and recalculates the schedule.

Select **Authorize widget snapshot** to create a device-local grant and see its web preview. Titles are hidden by default. Revoke access from the same view. Archiving and deleting also revoke the grant. A restored workspace archive recreates the countdown records with sharing off. [ADR-017](architecture.md#adr-017--accepted--event-countdowns-and-scoped-widget-snapshots)

WORK-004, WORK-016, WORK-017 and STUDY-005 cover this slice. The subject is stored on the examination record. The revision plan uses the existing notes or tasks model. The home dashboard consumes the same countdown records and status helper.

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (14 tests), `pnpm build` and `git diff --check` passed. The production build retains its chunk-size advisory. The full Chromium suite passed 74 of 75 checks on its first run. The new countdown test stalled on its exact-label selector. After selecting the accessible combobox by role, the countdown, task and portability suites passed on the rebuilt app with `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e tests/e2e/countdowns.spec.ts tests/e2e/tasks.spec.ts tests/e2e/portability.spec.ts --workers=3 --reporter=list`.

The countdown journey covered local midnight and simulated suspension, editing the event zone, title concealment in stored snapshots, authorization and revocation, archiving, deletion and a deep link to a deleted event. The layout fit a 320px viewport. The backup journey restored legacy and expanded countdown records. Physical sleep, other browser engines and native widget adapters were outside verification.

## P06 · Timing and Focus Room · 2026-12-12

Open **Timing** and use **Pomodoro settings** to set focus and break lengths and how often a long break follows completed focus sessions. Start a phase with an optional goal, pause or resume it, or reset it. The next phase is ready to start after completion. The stopwatch uses the same single active timer slot. **Stop stopwatch** records completion and **Reset** records cancellation. **Session history** shows completed, cancelled and interrupted runs with elapsed time and timestamps.

Open **Focus Room** while a Pomodoro is running or paused to continue the same session in a minimal view. Fullscreen and original procedural rain or wind are optional. Ambient sound stops when leaving the room. In **Clocks**, enter a name such as `Pacific/Auckland` to add a locale-formatted time and date in that zone.

WORK-003, WORK-005, WORK-006, WORK-014 and WORK-015 cover this slice. The acceptance checks cover pause/resume, theme change, reload and offline reopening, background catch-up, distinct outcomes, single completion across tabs, named clocks, fullscreen, and timing data in a clean offline backup restore. Sleep and clock discontinuities are simulated. Physical sleep and non-Chromium engines are outside verification. A platform that stops its monotonic clock during sleep without providing a lifecycle signal can undercount that interval. The browser can reconcile sessions only when the app can run.

The Vite live preview rendered both Timing and Focus Room at 320 px without horizontal overflow. The browser verification used Google Chrome via Playwright. Of the first 74 checks, 72 passed. The narrow navigation test now exits Focus Room before using the sidebar, and the note history test waits for the saved snapshot option before reading its ID. The targeted timing, shell, portability, task and note recovery run passed all 20 checks. The final command `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3 --reporter=list` passed all 74 browser checks. `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (11 tests), `pnpm build` and `git diff --check` passed. The production build retains its existing chunk-size advisory.

The database adds a local timing store. Archives keep terminal sessions and timing settings, and restoring an archive starts with no active timer. The home dashboard uses the same timing runtime. A future native adapter can implement the widget port. [ADR-016](architecture.md#adr-016--accepted--local-timing-and-focus-room)

## P06 · Local tasks and calendar · 2026-12-12

Open **Tasks** and choose a workspace. Create a task or subtask, choose its status and priority, and set a date-only due date, exact-time event, deadline or reminder. Today, Upcoming, Overdue and Completed are derived from the same records. Save a custom view to combine a schedule filter, status, priority and project. Use **Projects and countdowns** to create local link targets, then link them, notes or folders from the task editor.

**Calendar** switches between daily, weekly and monthly layouts. A date-only deadline stays on its civil day. Exact events appear on the corresponding day in the viewer's time zone. A repeating task advances when completed and keeps the same ID. Monthly repeats return to the original day after shorter months, and a saved completion event appears in Completed.

**Reminders** shows due tasks in the selected workspace. Browser notifications require explicit opt-in and an open, visible app. Their generic text keeps task titles out of OS notifications. Use the in-app list to find reminders after reopening. Browser tests simulated permission and delivery on Chromium and verified one notification after reloading. OS notification display and other browser engines were outside verification.

WORK-007, WORK-008, WORK-009, WORK-012 and WORK-013 are verified. Browser coverage included task and subtask CRUD, saved views and workspace links, stale completion across tabs, monthly recurrence, time-zone calendar changes and reminders. Unit checks covered Jan 31 recurrence, DST gaps, viewer-zone conversions and date-only overdue behavior. The offline archive round trip retained task records, saved views, projects, countdowns and completion events. [ADR-015](architecture.md#adr-015--accepted--local-task-records-civil-dates-and-reminders)

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (6 tests), `pnpm build`, and `git diff --check` passed. `pnpm audit --prod --json` reported zero known advisories. The production build retains the chunk-size advisory. `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3` passed 69 of 70 tests. The split-pane test passed on `pnpm test:e2e --last-failed --workers=3` with the same Chromium after it used paragraph focus to verify edits and retained its independent scroll and reload checks. The Vite live server also passed task creation and a 320px calendar reflow check.

Future team assignment is represented by a typed contract. Other productivity tools and remote assignment require their own phases.

## P04 · Portable notes and workspace backups · 2026-12-12

In **Local notes**, choose **Import note**, pick a Markdown or HTML file and review the title, preview and conversion disclosures before creating a new note. Open **Export note → Prepare saved note**, then choose Markdown, HTML, or the print dialog. In the print dialog, choose the printer or Save as PDF. Markdown output includes a disclosure when rich formatting or links require conversion.

Open **Workspace backup → Back up all workspaces** and keep the resulting `.anice-backup.json` file private. Open the app in a fresh browser profile, skip onboarding, and choose that file under **Restore workspace backup**. Check the displayed record counts, then choose **Restore verified archive**. Verify a note URL, an incoming backlink, a moved note and a trashed note. Device settings and permission grants are set independently on the restored installation. Automatic retention waits 24 hours so recovered content can be reviewed.

Set a backup interval and optionally choose a local folder. The app checks while Local notes is visible. A verified folder write records a receipt after read-back. A browser download leaves the receipt unverified. Snoozing a reminder does not change the receipt or automatic schedule. The maximum accepted sizes are 2 MiB per import document, 64 MiB per archive and 16 MiB per archive entry. [ADR-014](architecture.md#adr-014--accepted--portable-notes-and-local-workspace-archives)

NOTE-004, NOTE-005, ORG-008 and ORG-011 are verified. Chromium imported Markdown with bold text, tasks, a table and a callout, disclosed the callout conversion, and stripped scripts, handlers, media and unsafe links from HTML without requesting external resources. The local print view preserved title and body order. A Chromium-generated PDF was checked with `pdftotext`.

A clean Chromium profile skipped onboarding, activated the app cache, went offline, staged the complete archive and restored through the UI. The re-export matched all normalized metadata and binary payloads, including Yjs journals, history, folder nesting, smart filters, tags, a template, a task, workspace preferences, a revisit date, attachment bytes, Trash and a permanent deletion marker. Navigation confirmed the original URLs and a backlink across workspaces. The browser journey rejected traversal paths, altered checksums and a repeat restore, and simulated an IndexedDB write failure before retrying successfully. A separate fixture migrated a v1 archive with an older trashed note. The automatic backup check used Chromium's native file handles with an origin-private test folder. Desktop folder picker UI and additional browser engines were outside verification.

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (3 tests), `pnpm build` and `git diff --check` passed. The production build retains the existing chunk-size advisory. `pnpm audit --prod --json` reported zero known advisories. `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3` passed 65 of 66. The Inbox test reloaded before its capture appeared. It passed on `pnpm test:e2e --last-failed --workers=3` with the same Chromium after the test waited for the saved note before reloading.

The knowledge graph and rich capture remain available for separately authorized slices.

## P04 · Note version history and recovery · 2026-12-12

Open a note, edit its title and body, then open **Version history**. Wait for an automatic checkpoint or choose **Save current version**. Edit the note again and select an earlier checkpoint to read its preview and compare it to the current note. Choose **Restore this version**, confirm, and restore the same checkpoint again after another edit. The note keeps its original URL, formatting and links. The earlier and intervening checkpoints remain available subject to retention.

Move a note to **Trash**. The library shows recently deleted notes in reverse deletion order with timestamps. Open the note and choose **Restore note** to recover it at the same URL with its files and backlinks. **Delete permanently** has a separate confirmation. **Recovery settings** applies to the selected workspace. Defaults keep versions for 90 days and Trash indefinitely, and remove unused attachment bytes on permanent deletion. Files referenced by another note are preserved. A workspace can opt to keep detached bytes.

[ADR-013](architecture.md#adr-013--accepted--version-checkpoints-retention-and-deletion-markers) describes the IndexedDB version 7 migration, immutable checkpoints, and terminal deletion markers. History starts with checkpoints made by this release. The app keeps no user-facing audit trail of raw CRDT updates. Attachment management beyond note recovery and cleanup remains a separate feature. Deletion markers prepare for a future synchronization protocol. This release operates on this device.

ORG-006 and ORG-007 are verified. Chromium covered repeated restoration, an intervening checkpoint, rich formatting and another open tab, recovery of IDs and backlinks, shared and exclusive attachment cleanup, age-based retention, and exclusion of locked data. `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (3 tests), `pnpm build` and `git diff --check` passed. `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3` passed 61 of 62 tests on the final build. The narrow theme test passed on `pnpm test:e2e --last-failed --workers=3` with the same Chromium executable after its Settings selector was made exact. The existing chunk-size advisory remains. Other browser engines and physical devices were outside verification.

Markdown import and export and workspace backup and restore remain planned for separately authorized P04 slices.

## P04 · Within-note find and replace · 2026-12-12

Open a note and choose **Find and replace**, or press Ctrl or ⌘ + F in the body. Search for a repeated phrase and move among matches. Enter the replacement and choose **Preview replace all**. Review the before and after text, then cancel or apply. A blank replacement removes matched text. One Undo reverts a bulk replacement. If another tab changes the body before you apply, close the stale preview and review anew.

Find works on the current note body and uses literal, case-insensitive matching by default. Matches may span formatting inside a text block. The note title, block attributes and inline reference labels are outside its scope. The display and preview add no persistent data or migration. Existing workspace search, links and revisit reminders retain their behavior.

NOTE-015 is verified. Browser tests covered literal search across formatting, individual deletion, canceled and applied previews, undo, offline save and reload, pagination, and preview invalidation after a same-origin tab edits the body. ORG-005 coverage now includes title, body, tag and folder queries across a 500-note fixture. The fixture confirmed exclusion of Trash, locked notes, descendants of locked folders and locked workspaces. It also confirmed that an unlocked second workspace appears only when selected. The full run measured 872 ms from query entry to cold results and 201 ms across three rapid inputs with the index warm. These are Chromium measurements on the development machine, including test interaction and assertion time.

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (3 tests), `pnpm build` and `git diff --check` passed. `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3 --reporter=list,json` passed all 59 tests. The existing chunk-size advisory remains. Physical devices, other browsers and larger libraries were outside the checks. The next planned P04 slice is Markdown import and export, pending its own prompt.

## P04 · Note organization and local search · 2026-12-12

Open **Local notes** and use **Manage collections** to create a notebook, nest folders and save a smart folder. Create two notes in a collection, use **Select notes** to move them to another local workspace, then reopen either original note URL. In **Organize note**, try tags, pinning, favorites, archiving and a revisit date. List and Gallery remember the workspace's view and sort choices. **Quick capture** creates an Inbox note in the selected workspace. Local notes can also open today's note or create a note from a built-in or saved template.

Type `[[Note title]]` to create a note reference. Rename the target and follow its backlink to see the updated title. Open the search palette with Ctrl or ⌘ + K, choose a workspace and search for words in a saved note. Reload offline after the app is cached and use **Rebuild index** to repeat the search from IndexedDB. Rebuilding uses committed data, including changes saved offline.

ORG-001 through ORG-005 are verified. Browser journeys covered nested collections, cross-workspace bulk moves with stable URLs, tag removal and smart-folder membership after reload, backlinks after a rename, a target moved to Trash, and offline search before and after rebuilding. The quota test verified that the previously committed text remains searchable during a failed edit and that retry saves the draft. Daily notes, template reuse, workspace view preferences and Inbox capture also passed browser checks.

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (3 tests), `pnpm build` and `git diff --check` passed. `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3` passed all 56 browser tests. The production build reports a chunk-size advisory for larger editor and diagram dependencies.

[ADR-012](architecture.md#adr-012--accepted--local-organization-and-workspace-search) describes the IndexedDB version 6 upgrade, editor document format 3, stable note addresses and local search. Search builds an in-memory index per queried workspace. Revisit dates appear inside the app and do not schedule system notifications. Chromium covers this slice. Physical mobile devices and other browser engines remain unverified.

Future P04 slices cover Markdown, HTML and PDF, note history, attachment recovery and permanent deletion, workspace backup and restore, and the graph.

## P03 · Advanced block editing · 2026-12-12

NOTE-002 and NOTE-011 through NOTE-014 are implemented. In **Local notes**, type `/` at the start of a paragraph and use the arrow keys and Enter, or open **Insert block**. Try a checklist, a table, a callout and a collapsible section. Check a task, add a table row, and close the section. Use **Reorder blocks** to drag a top-level block or move it with the labeled buttons. Alt + Shift + Up/Down moves the current block, and Undo and Redo reverse or repeat the move. The Markdown fence shortcut accepts an optional code language. LaTeX and Mermaid blocks retain their editable source and render a local preview.

Create two notes and choose the second one under **Split view**. Edit each pane and scroll to different positions, then reload the combined URL. At narrow widths the panes stack and keep separate scrolling. **Save note file** carries the complete Yjs document, including task and disclosure state and the original equation and diagram source. [ADR-011](architecture.md#adr-011--accepted--advanced-blocks-local-rendering-and-split-view) records the version 4 database gate, document format 2, renderer limits, licenses and Markdown export boundaries.

| Check | Observed outcome |
| --- | --- |
| Source and build | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (3 tests), `pnpm build` and `git diff --check` passed. The production build reports a chunk-size advisory for larger editor and diagram dependencies. |
| Browser suite | `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3` passed 50 tests. Advanced-block journeys covered keyboard entry, checked items and collapsed sections across reload, editable tables, reorder by drag and keyboard with undo and redo, code highlighting, math, diagram source rejection, full-fidelity Yjs note files, and split panes at 390px. |
| Offline smoke check | In a 390px touch-emulated Chromium profile, tapped the slash result to insert a table and pasted equation and diagram sources. The table, MathML and Mermaid image reopened in a new tab with the browser offline. |
| Dependency audit | `pnpm audit --prod --json` reported zero known advisories for the installed production tree. |

Drag was checked with a mouse and split view with a touch-emulated Chromium viewport. Physical devices and additional browser engines remain outside coverage. The rendered diagram formats and Markdown conversion limits are listed in ADR-011. The next planned phase can add organization and Markdown import/export without replacing the canonical Yjs document.

## P03 · Core notes editor · 2026-12-12

NOTE-008, NOTE-009 and NOTE-010 are implemented. Open **Local notes → New note** or **Quick capture → Create quick note**. Rename the note in its title field. The formatting group includes paragraph and heading levels, bold, italic, underline, strikethrough, text color, highlight, bullet and numbered lists, links, and Yjs undo and redo. The body count includes Unicode code points, spaces and block separators. Focus mode hides the workspace chrome while retaining the current editor. The **Keyboard shortcuts** help lists the main commands.

Wait for **Saved on device**, then reload or reopen the production app offline. **Saving…** means an IndexedDB commit is pending. **Save failed** offers Retry save and a separate note file. A same-tab reload can replay checkpointed edits and restore scroll and selection while the browser retains session storage. Use **Delete note → Move to Trash** and **Restore note** to verify that deleting a note preserves its address and document.

Database version 3 protects the rich editor from earlier version 2 builds. This upgrade leaves existing Yjs documents intact. Unsupported content switches the editor to a safe text preview with the original note file action. [ADR-010](architecture.md#adr-010--accepted--core-editor-compatibility-and-draft-recovery) records the compatibility, clipboard and recovery decisions and the exact new dependencies.

| Check | Observed outcome |
| --- | --- |
| Source and build | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (3 tests), `pnpm build` and `git diff --check` passed. |
| Browser suite | `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3` passed 46 tests. The new journeys covered quick creation, formatting and reload, links, paste, Yjs undo and redo, deletion and restoration, failure recovery, a live incompatible update and a 240-paragraph note. The offline reopening and multi-tab tests passed again. |
| Compatibility | Unit checks preserved the original encoding with unknown blocks, marks, attributes and format versions. Chromium loaded an unsupported block from a real IndexedDB update, retained the original bytes after reopen, and rejected a version 2 open. |
| View and recovery | A narrow touch-emulated viewport exercised the formatting layout and Focus mode. A separate check retained the same text selection when tapping Focus mode. A long-note reload restored the selected text and scroll position. The recovery test injected a failed write, reloaded, then verified the recovered body committed. |

Physical mobile selection handles and non-Chromium engines were outside the checks. Draft checkpoints depend on browser session storage, and Trash is recoverable without permanent removal. Explicit block reordering and full workspace backup and restore remain later phases. The next safe work can build note organization and recovery on the existing canonical document and Trash records.

## P03 · Local-first data foundation · 2026-12-12

Open **Local notes**, choose **New note**, and enter a title and formatted text. Wait for **Saved locally**, reload, and reopen the same note. Use **Quick capture → Open local notes** to reach the editor from any workspace route. The editor and note records use only the current browser origin. The folder, task and attachment types and their storage operations are ready for later workflows.

Build with `pnpm build` and serve with `pnpm preview` to test the PWA. After opening the build while online and letting the worker activate, close the tab and reopen the same note URL while offline. Make another edit and reload again offline. A waiting update leaves the active editor open and applies through the browser lifecycle when the previous release has no clients.

In Local notes, **Request persistent storage** asks for browser eviction protection. **Save note file** writes an individual Yjs snapshot. A confirmed file write records its revision. A browser download asks the user to check the file and leaves the receipt unverified. Keep a separate copy of important information. A note file is scoped to one note, and full workspace backup and restore remain in P04.

| Check | Observed outcome |
| --- | --- |
| Source and build | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (2 tests), `pnpm build` and `git diff --check` passed. |
| Browser suite | `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3` passed 40 tests. The suite covered local commits, formatted reload, offline cold start and editing, concurrent tabs, a failed upgrade with retry, waiting service worker updates, revision-specific backup status, and note preservation across four styles at 320px. |
| Commit failure | A fault injected after an IndexedDB write request succeeded aborted its transaction with `QuotaExceededError`. Another tab still read the committed version. The first tab retained the draft and the retry persisted it. The local Chromium quota override did not enforce the requested quota, so the test simulates exhaustion. |
| Adapter smoke check | A loopback browser session exercised simultaneous workspace opening, unique entity IDs, repeated update IDs, task updates, attachment bytes and protection against removing a referenced blob. |
| Coverage boundary | Chromium verified offline cold start, and a clean regular profile reported no installability errors. The persistence request reported that the browser kept its default policy. OS-level installation, physical disk exhaustion and other browser engines were outside the checks. |

The database upgrades v1 to v2 atomically and preserves data on a failed upgrade. See [ADR-009](architecture.md#adr-009--accepted--indexeddb-local-note-commits-and-offline-deployment) for the data and release contracts. Documents and pending writes stay in memory while the tab is open. Journal compaction, block reordering, full backup and restore, folder and task views, and native storage adapters are later work. The next safe phase can build note organization and recovery on the stable records. Repeat the installed PWA and accessibility checks on additional targets as those become available.

## P02 · Preference onboarding · 2026-12-12

UI-006 and UI-015 are implemented. Open the dev URL in a fresh browser profile, preferably on a direct route such as `/design-preview`. Compare Expressive and Professional, toggle Light, Dark and Match Device, select Compact and move the note text slider. The previews use the shared theme tokens and update together. Continue locally and reload to see the saved choices, or use a fresh profile to verify that Skip and Escape discard the draft and return focus to the requested route.

Settings can edit the optional generation selection or clear it with No selection. Reset personalization asks for confirmation, restores defaults and clears the optional field. It preserves onboarding completion, the current route and workspace data. There is no birthdate or inferred age. The generation field stays in device preferences and is outside analytics, AI, team profiles and synchronization. [ADR-008](architecture.md#adr-008--accepted--device-personalization-and-first-run-status) describes lazy migration from the original browser keys, newer schema protection and write failure behavior.

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (2 tests), `pnpm build` and `git diff --check` passed. `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome pnpm test:e2e --workers=3` passed 33 tests. The browser checks covered all four styles at 320px, 820px and 1440px, keyboard focus and reduced motion, live device appearance, persistence, reset with a live practice draft and unrelated storage, and storage failures. Visual review covered desktop and 320px layouts. Verification used Chromium. Real notes, active timers and offline cold start are scheduled for later phases, so the reset check used a practice draft and a sentinel storage record.

The next planned work is P03, starting with the account-free local note and verified persistence. Repeat the theme and reset checks with a real saved note and pending edits once those exist.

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
