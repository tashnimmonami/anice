# Feature registry and delivery roadmap

IDs stay with their requirements if scheduling changes. Add new IDs rather than recycling retired ones. Each row identifies the observation needed for verification. Record the actual evidence and any limits in the [handoff](handoff.md).

| Status | Meaning |
| --- | --- |
| planned | In scope for a future prompt. |
| in progress | Implementation or evaluation has started. |
| verified | The stated acceptance check has evidence. A verified design document verifies planning only. |
| deferred | Intentionally postponed. Revisit at the listed phase or decision. |
| blocked | Work started or is due, and a named dependency prevents progress. Record the blocker in the handoff. |

## Delivery sequence

The phases describe dependencies and outcomes. Prompt 01 sets the scope of the first implementation slice. Later phase numbers are roadmap references, not assumptions about future prompt contents.

| Phase | Entry dependency | Exit demonstration |
| --- | --- | --- |
| P00 · Foundation | Repository inspection | Instructions, architecture, design plan, registry and handoff can be followed from a fresh checkout. |
| P01 · Web shell | Foundation and Prompt 01 | Build an accessible, branded Expressive Light shell and run the first browser journey. |
| P01A · Expressive Light | Shared shell | Ship and verify the Expressive Light design family and its labeled dashboard. |
| P02 · Appearance | Shared shell | Deliver Expressive Dark, Professional Light, Professional Dark and then onboarding. Check state preservation at each step. |
| P03 · Offline notes | Shared shell and persistence contract | Create, edit, close and reopen a real note offline. Verify recovery and installability. |
| P04 · Knowledge management | Durable notes | Organize, find, link, export, back up and restore local notes. |
| P05 · Rich capture | Documents, blobs and backups | Capture media and annotated material, reopen offline and recover it from a backup. |
| P06 · Productivity | Durable records and preferences | Use local dashboards, timers and planning tools across reload and device sleep. |
| P07 · Study | Notes and scheduling | Use an optional curriculum and revision workspace, then review due cards and analyze a user-supplied exam paper with source references. |
| P08 · Local AI | Local retrieval and provider boundaries | Evaluate hardware and models. Demonstrate scoped local assistance and explicit consent for external inference. |
| P09 · Encrypted transport experiment | Durable updates, backup and recovery | Record a Matrix go/defer decision using the failure and convergence cases in ADR-004. |
| P10 · Online workspaces | Accepted transport and permissions design | Opt into a self-hosted workspace and demonstrate authorized sync, editing and communication across devices. |
| P11 · Native | Stable data format, domain commands and adapter tests | Reopen a portable workspace on each supported platform and exercise device-specific storage and widgets. |
| P12 · Ecosystem | Stable public contracts and permissions | Validate extension isolation, accessibility and opt-in data access before enabling extensions. |

## Foundation, presentation and delivery

| ID | Phase | Requirement and acceptance check | Status |
| --- | --- | --- | --- |
| FND-001 | P00 | Permanent project instructions and Claude import resolve from the repository root. | verified |
| FND-002 | P00 | Decision record names data ownership, all eight ports, online experiment and AI boundaries. | verified |
| FND-003 | P00 | Registry, design plan, status and reproducible handoff are reachable from the README. | verified |
| FND-004 | P00 | One parseable branding configuration supplies a temporary display name. | verified |
| WEB-001 | P01 | React/Vite shell consumes branding, uses strict TypeScript and builds through reproducible pnpm scripts. | verified |
| WEB-002 | P01 | Vitest, Playwright, lint and type checks run against the first real entry point where applicable. | verified |
| WEB-004 | P01 | Every registered capability opens a real route. Deep links, keyboard focus, render-error fallback and unknown-route recovery work. | verified |
| WEB-005 | P01 | Strictly type-check the shared domain types and eight platform interfaces while keeping future adapters unimplemented. | verified |
| DEV-001 | P01 | Configure a read-only CI workflow for pushes and pull requests and exercise its foundation checks locally. | verified |
| DEV-002 | P01 | Supply a secret-free environment example and verify Git exclusions for private data, databases, model files and credentials. | verified |
| UI-001 | P01 | Accessible shared navigation and controls support keyboard focus, touch and narrow viewports. | verified |
| UI-002 | P01 | Expressive Light renders through semantic tokens. | verified |
| UI-003 | P02 | Expressive Dark passes the same interaction and contrast checks. | verified |
| UI-011 | P02 | Save Light, Dark and Match Device choices, resolve the initial palette before application assets, and apply the optional true-black dark canvas. | verified |
| UI-004 | P02 | Professional Light applies its palette, Inter type and shape through shared components. | verified |
| UI-012 | P02 | Save Comfortable or Compact independently of style family and retain the selection when switching families or reloading. | verified |
| UI-005 | P02 | Professional Dark preserves hierarchy and visible interactive states. | verified |
| UI-013 | P02 | Select and persist all four style combinations, with family and appearance stored separately. | verified |
| UI-014 | P02 | Exercise the shared component gallery across all four styles and verify rendered contrast, focus, and state indicators. | verified |
| UI-006 | P02 | First-run onboarding previews both families in Light, Dark and Match Device, supports independent density and text size, and remembers local continuation or skip. | verified |
| UI-015 | P02 | Keep the optional self-described generation choice in device preferences. Edit or clear it in Settings and reset personalization without changing workspace data. | verified |
| UI-007 | P02 | Theme changes preserve routes and preferences. A paused timer retains its elapsed time across a theme change. Extend the remaining coverage as features land. | in progress |
| UI-008 | P01A | Collapse the desktop sidebar, navigate at mobile widths, switch views, search pages and open settings and quick capture by keyboard. | verified |
| UI-009 | P01A | Inspect the Design Preview bento and component states, verify text and focus contrast and load all three licensed font families locally. | verified |
| UI-010 | P01A | Adjust sample note text size in settings and recover the preference after reload. | verified |
| WEB-003 | P03 | Install the PWA on a supported target and cold-start offline after the first load. | in progress |
| OSS-001 | P01 | Record license and compatibility for adopted dependencies. Resolve distribution license and notices before release. | verified |
| GOV-001 | P01 | Review each delivered feature for free access, original UI and code, and donation independence. Disclose external operating costs wherever services are offered. | verified |

## Notes and knowledge management

| ID | Phase | Requirement and acceptance check | Status |
| --- | --- | --- | --- |
| NOTE-001 | P03 | Create and reopen a formatted note without signing in or connecting to a network. | verified |
| NOTE-002 | P03 | Edit and reorder typed blocks through Tiptap backed by one Y.Doc, then reload and undo supported edits. Top-level blocks can move by drag or keyboard and changes are undoable. | verified |
| NOTE-003 | P03 | Commit Yjs updates in IndexedDB. Test concurrent tabs, interrupted saves and retry without data loss. | verified |
| NOTE-006 | P03 | Use portable storage and blob contracts, stable workspace and entity IDs, and atomic versioned migrations. | verified |
| NOTE-007 | P03 | Show local commit and backup states independently, preserve drafts on quota failure, and keep synchronization off. | verified |
| NOTE-008 | P03 | Create, open, rename and move notes to recoverable Trash. Offer quick creation, supported rich-text commands, counts, keyboard shortcuts and focus mode. | verified |
| NOTE-009 | P03 | Open unsupported note content in read-only compatibility mode. Preserve the original Yjs blocks, marks and attributes and prevent older unsafe builds from writing. | verified |
| NOTE-010 | P03 | Restore editor position and pending updates on a same-tab reload. Handle pasted content and show saving, saved and failed states. | verified |
| NOTE-011 | P03 | Insert and edit checklists, tables, callouts, quotes, dividers and collapsible sections from the slash menu or block controls. Reopen them and preserve their state in a Yjs note file. | verified |
| NOTE-012 | P03 | Move top-level blocks by drag or keyboard. Undo and redo a move without losing block content. | verified |
| NOTE-013 | P03 | Keep two distinct notes open in split view with independent selection, scroll and saving. | verified |
| NOTE-014 | P03 | Highlight fenced code, render local LaTeX and sanitized Mermaid, and preserve source in the canonical document. | verified |
| WEB-006 | P03 | Precache a coherent version of the app shell and keep a waiting worker from reloading an active editor. | verified |
| NOTE-004 | P04 | Stage Markdown import, export supported constructs, disclose conversion losses and preserve existing notes on failure. | verified |
| NOTE-005 | P04 | Stage sanitized HTML import and derive HTML, PDF and print output from the same stored note. Verify content and ordering. | verified |
| NOTE-015 | P04 | Find literal text in the note body, review each bulk replacement, reject stale previews and undo the applied batch. | verified |
| ORG-001 | P04 | Move a note between folders and reopen it by stable ID. | verified |
| ORG-002 | P04 | Add, filter and remove tags after reload. | verified |
| ORG-003 | P04 | Save a smart-folder query and see membership change after an edit. | verified |
| ORG-004 | P04 | Follow links and backlinks after a target rename and handle a missing target. | verified |
| ORG-005 | P04 | Find edited notes offline, recover equivalent results after rebuilding the index, and measure query responsiveness and scope isolation in a representative local library. | verified |
| ORG-006 | P04 | Preview and compare immutable checkpoints, then repeatedly restore as new versions while retaining intervening history. | verified |
| ORG-007 | P04 | Recover trashed notes and attachments by stable ID, confirm permanent deletion separately, and enforce workspace retention, privacy and deletion markers. | verified |
| ORG-008 | P04 | Restore and compare a full workspace archive offline in a clean installation. Reject unsafe, corrupt and duplicate archives without partial replacement. | verified |
| ORG-009 | P04 | Explore local and workspace 2D graphs from committed note links, navigate by keyboard and recover saved positions. | verified |
| ORG-010 | P06 | Compute a private annual activity heatmap and reports from durable local events and verify date boundaries. | verified |
| ORG-011 | P04 | Remember a local backup interval and verify automatic writes while Local notes is visible in a browser with folder permission. | verified |

## Capture, media and mathematics

| ID | Phase | Requirement and acceptance check | Status |
| --- | --- | --- | --- |
| CAP-001 | P05 | Scan and crop a document with camera permission or a user-selected image. | planned |
| CAP-002 | P05 | Run OCR locally and let the user review extracted text alongside its source. | planned |
| CAP-003 | P05 | Save and reopen PDF annotations at the correct page and location. | planned |
| CAP-004 | P05 | Place a user-drawn signature and verify it in the exported document. | planned |
| CAP-005 | P05 | Insert an image, supply alternative text and reopen its persisted bytes offline. | planned |
| CAP-006 | P05 | Attach, export and restore a file with its name and content intact. | planned |
| CAP-007 | P05 | Save editable drawing strokes and reopen the drawing. | planned |
| CAP-008 | P05 | Accept handwriting input and preserve stroke geometry after reload. | planned |
| CAP-009 | P05 | Record and replay an audio note locally and handle denied microphone permission. | planned |
| CAP-010 | P05 | Edit and render equations in mathematical notes with source preserved. | planned |
| CAP-011 | P05 | Evaluate supported calculations locally and report invalid expressions safely. | planned |

## Productivity and study

| ID | Phase | Requirement and acceptance check | Status |
| --- | --- | --- | --- |
| WORK-001 | P06 | Move and resize dashboard widgets by pointer or keyboard and recover the layout after reload. | verified |
| WORK-002 | P06 | Add or remove workspace and device widgets through a shared registry without altering their underlying records. | verified |
| WORK-003 | P06 | Run a Pomodoro work/break cycle across backgrounding. | verified |
| WORK-004 | P06 | Recompute countdown status from the current time at midnight and after suspension. | verified |
| WORK-005 | P06 | Display a clock with the selected time zone. | verified |
| WORK-006 | P06 | Start, pause and resume a stopwatch without counting paused time. | verified |
| WORK-007 | P06 | Create, edit, complete and delete persisted tasks and subtasks. Advance recurring occurrences by stable task ID. | verified |
| WORK-008 | P06 | Show civil deadlines and exact-time tasks in daily, weekly and monthly calendar layouts across time zones. | verified |
| WORK-009 | P06 | Show due in-app reminders and request browser notification permission only after explicit opt-in. | verified |
| WORK-010 | P06 | Schedule daily, weekly or weekday habits, record skips and completions, and preserve history through schedule edits and local day boundaries. | verified |
| WORK-011 | P06 | Link and edit goals, preserve previous completion rules, and display measured completion separately from self-assessment. | verified |
| WORK-012 | P06 | Save workspace task filters and follow links to notes, folders, projects and countdowns. | verified |
| WORK-013 | P06 | Persist one completion event per occurrence, preserve events in backups, and define the future team assignment contract. | verified |
| WORK-014 | P06 | Use the same Pomodoro in Focus Room with a session goal, optional fullscreen and licensed ambient sound. | verified |
| WORK-015 | P06 | Restore a timestamp-based timer after a reload or simulated suspension, distinguish session outcomes and commit once across tabs. Expose a timer port for widgets. | verified |
| WORK-016 | P06 | Create, edit, pin, archive, complete and delete event countdowns with civil or exact targets and local note or task links. | verified |
| WORK-017 | P06 | Authorize and revoke a persistent countdown widget snapshot and conceal the title by default. | verified |
| WORK-018 | P06 | Commit one activity contribution per completed focus session and preserve corrections and exclusions across reload. | verified |
| WORK-019 | P06 | Log manual activity and review accessible day details, a timeline, period reports and a yearly recap. | verified |
| WORK-020 | P06 | Move one persisted task between Kanban statuses and Eisenhower quadrants, including within a project. | verified |
| WORK-021 | P06 | Complete linked milestones under explicit rules, archive and restore projects, and preserve milestone and habit activity in backups. | verified |
| WORK-022 | P06 | Surface habit reminders and milestone completions in dashboard widgets and count completed occurrences and milestones in the activity heatmap. | verified |
| STUDY-001 | P07 | Enable and disable Student Mode on the same workspace, with study navigation hidden by default. | verified |
| STUDY-002 | P07 | Create, edit and review local flashcards linked to source material. | verified |
| STUDY-003 | P07 | Rate a review and reproduce its next due date with the clock under test. | verified |
| STUDY-004 | P07 | Analyze previous-year exam questions, group recurring topics and trace findings to supplied questions. | planned |
| STUDY-005 | P06 | Save an examination subject and link its revision plan to a local note or task. | verified |
| STUDY-006 | P06 | Create a learning roadmap and organize its source links and ordered milestone steps. | verified |
| STUDY-007 | P07 | Organize courses, semesters and subjects, then link lecture notes, notebooks, assignments, exams, deadlines, focus sessions and learning plans. | verified |
| STUDY-008 | P07 | Track syllabus completion and retain stable topic and question reference IDs through edits and backup restore. | verified |
| STUDY-009 | P07 | Preview distribution across available days, move a selected topic, and recover the manual revision plan offline. | verified |
| STUDY-010 | P07 | Set institution attendance and grade rules, inspect assumptions and validation, and calculate semester GPA and course CGPA. | verified |
| STUDY-011 | P07 | Practice a scoped, randomized quiz offline, inspect explanations and retry missed questions. | verified |
| STUDY-012 | P07 | Inspect measured topic and note progress, revision attempts and a separate saved self-assessment in Graph. | verified |
| STUDY-013 | P07 | Open decks from exams, find scheduled reviews in Tasks and Calendar, and inspect review activity in Activity and dashboard widgets. | verified |

## AI, online services and collaboration

| ID | Phase | Requirement and acceptance check | Status |
| --- | --- | --- | --- |
| AI-001 | P08 | Run a local assistant via Ollama and handle an unavailable runtime or oversized context. | planned |
| AI-002 | P08 | Run a compatible browser-local model via WebLLM on supported hardware and handle unsupported devices. | planned |
| AI-003 | P08 | Evaluate Qwen3 4B and alternatives for license, hardware, storage, context, latency and tool support on named targets. | planned |
| AI-004 | P08 | Retrieve local, permitted excerpts for RAG, cite notes and remove deleted content from retrieval. | planned |
| AI-005 | P08 | Run specialized agents through validated tools, scoped permissions, change review and authorization for sensitive or external actions. | planned |
| AI-006 | P08 | Use an optional user-configured cloud provider only after informed consent to the exact data and destination. Test decline and cancellation. | planned |
| NET-001 | P09 | Evaluate Matrix encrypted transport, recovery and failure behavior. Record evidence and a go/defer decision. | planned |
| NET-002 | P10 | Connect and disconnect optional Google identity while preserving account-free local notes. | planned |
| NET-003 | P10 | Opt into encrypted sync, converge offline edits and retain pending writes when encryption fails. | planned |
| NET-004 | P10 | Deploy optional services on a self-hosted installation with documented backup, restore and cost boundaries. | planned |
| TEAM-001 | P10 | Create a shared team workspace, enforce membership and test removal against future changes. | planned |
| TEAM-002 | P10 | Collaboratively edit one document with two authorized clients and converge after reconnect. | planned |
| MSG-001 | P10 | Exchange secure direct messages between verified devices and surface trust failures. | planned |
| MSG-002 | P10 | Send secure group messages and test membership changes. | planned |
| MSG-003 | P10 | Create and use channels with explicit visibility, permissions and encryption state. | planned |

## Native platforms and extensions

| ID | Phase | Requirement and acceptance check | Status |
| --- | --- | --- | --- |
| NATIVE-001 | P11 | Exercise SQLite, application-file storage and OS secure storage with restart, migration and recovery tests. | planned |
| NATIVE-002 | P11 | Create, edit and reopen a note offline on Android through React Native/Expo. | planned |
| NATIVE-003 | P11 | Configure an Android home-screen widget and verify refresh and privacy behavior. | planned |
| NATIVE-004 | P11 | Exercise the native iOS client's offline note and backup round-trip. | planned |
| NATIVE-005 | P11 | Verify iOS widget updates and privacy choices under OS lifecycle constraints. | planned |
| NATIVE-006 | P11 | Package Tauri for Linux and reopen persisted notes on a supported distribution. | planned |
| NATIVE-007 | P11 | Install the Windows desktop build and recover a workspace after restart. | planned |
| NATIVE-008 | P11 | Launch the macOS desktop build and verify local storage and file permissions. | planned |
| EXT-001 | P12 | Install, restrict and remove a community plugin without losing workspace data. | planned |
| EXT-002 | P12 | Apply and remove a community theme through validated semantic tokens. | planned |
| EXT-003 | P12 | Connect and revoke an integration with explicit data scopes. | planned |
| EXT-004 | P12 | Optional infinite canvas. Revisit once note references, media and extension storage are stable. | deferred |
| EXT-005 | P12 | Optional personal wiki. Revisit after backlinks and portable exports are verified. | deferred |
| EXT-006 | P12 | Optional developer tools. Revisit after extension permissions and APIs stabilize. | deferred |
| EXT-007 | P12 | Optional shared focus rooms. Revisit after timers, membership and secure transport are verified. | deferred |
| EXT-008 | P12 | Optional additional communication tools. Scope after core messaging and channel permissions are verified. | deferred |
