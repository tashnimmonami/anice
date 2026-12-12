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
| P07 · Study | Notes and scheduling | Review due cards and analyze a user-supplied exam paper with source references. |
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
| UI-006 | P02 | Preference onboarding offers all four choices and persists selection across reload. | planned |
| UI-007 | P02 | Theme changes preserve routes and preferences. Extend verification to notes, selection, pending edits and running timers as they land. | planned |
| UI-008 | P01A | Collapse the desktop sidebar, navigate at mobile widths, switch views, search pages and open settings and quick capture by keyboard. | verified |
| UI-009 | P01A | Inspect the Design Preview bento and component states, verify text and focus contrast and load all three licensed font families locally. | verified |
| UI-010 | P01A | Adjust sample note text size in settings and recover the preference after reload. | verified |
| WEB-003 | P03 | Install the PWA on a supported target and cold-start offline after the first load. | planned |
| OSS-001 | P01 | Record license and compatibility for adopted dependencies. Resolve distribution license and notices before release. | verified |
| GOV-001 | P01 | Review each delivered feature for free access, original UI and code, and donation independence. Disclose external operating costs wherever services are offered. | verified |

## Notes and knowledge management

| ID | Phase | Requirement and acceptance check | Status |
| --- | --- | --- | --- |
| NOTE-001 | P03 | Create and reopen a formatted note without signing in or connecting to a network. | planned |
| NOTE-002 | P03 | Edit and reorder typed blocks through Tiptap backed by one Y.Doc, then reload and undo supported edits. | planned |
| NOTE-003 | P03 | Commit Yjs updates in IndexedDB. Test concurrent tabs, interrupted saves and retry without data loss. | planned |
| NOTE-004 | P04 | Import and export supported Markdown constructs, report unsupported content and preserve the original on failure. | planned |
| NOTE-005 | P04 | Derive HTML and PDF exports from the same stored note and verify content and ordering. | planned |
| ORG-001 | P04 | Move a note between folders and reopen it by stable ID. | planned |
| ORG-002 | P04 | Add, filter and remove tags after reload. | planned |
| ORG-003 | P04 | Save a smart-folder query and see membership change after an edit. | planned |
| ORG-004 | P04 | Follow links and backlinks after a target rename and handle a missing target. | planned |
| ORG-005 | P04 | Find edited notes offline and recover equivalent results after rebuilding the index. | planned |
| ORG-006 | P04 | Inspect a past version and restore it while retaining the intervening history. | planned |
| ORG-007 | P04 | Trash and restore a note with its attachments. Confirm permanent deletion separately. | planned |
| ORG-008 | P04 | Restore a versioned backup in a fresh workspace. Reject a corrupt archive without partial replacement. | planned |
| ORG-009 | P04 | Explore an interactive knowledge graph, open a linked note and update edges after edits. | planned |
| ORG-010 | P06 | Compute an activity heatmap from real local events and verify local-day boundaries. | planned |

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
| WORK-001 | P06 | Customize a dashboard and recover its layout after reload. | planned |
| WORK-002 | P06 | Add, configure and remove dashboard widgets independently. | planned |
| WORK-003 | P06 | Run a Pomodoro work/break cycle across backgrounding. | planned |
| WORK-004 | P06 | Resume a countdown at the correct remaining time after sleep. | planned |
| WORK-005 | P06 | Display a clock with the selected time zone. | planned |
| WORK-006 | P06 | Start, pause and resume a stopwatch without counting paused time. | planned |
| WORK-007 | P06 | Create, schedule and complete persisted tasks. | planned |
| WORK-008 | P06 | Show dated items on the correct calendar day across time zones. | planned |
| WORK-009 | P06 | Schedule and cancel a reminder with an accurate platform capability or permission state. | planned |
| WORK-010 | P06 | Track habit completions and verify day-boundary behavior. | planned |
| WORK-011 | P06 | Edit a goal and derive progress from persisted records. | planned |
| STUDY-001 | P07 | Enter and leave Student Mode with the same underlying workspace. | planned |
| STUDY-002 | P07 | Create, edit and review local flashcards linked to source material. | planned |
| STUDY-003 | P07 | Rate a review and reproduce its next due date with the clock under test. | planned |
| STUDY-004 | P07 | Analyze previous-year exam questions, group recurring topics and trace findings to supplied questions. | planned |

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
