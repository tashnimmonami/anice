# Architecture decisions

“Accepted” records design intent. Implementation evidence belongs in the [handoff](handoff.md). “Proposed” requires a decision after an experiment.

## ADR-001 · Accepted · One offline web client first

Start with one React/Vite client in strict TypeScript, built with pnpm and tracked in Git. Components invoke application commands. Commands use domain models and injected ports. Only platform adapters touch browser databases, device APIs or provider SDKs. Compose adapters at application startup. Extract shared packages when a second client needs them. This lets the first note work with a static app host and local browser storage.

Use one display name from [branding configuration](../config/branding.json) for UI, document titles, install metadata and later platform packaging. Keep the database name, document IDs, export format and installed app identity stable across rebranding.

The PWA should precache versioned application assets after a first successful visit. Keep private content in local persistence, and coordinate service worker updates with editor commits and schema upgrades. Surface quota or write failures with an opportunity to recover pending work. Verify an offline cold start separately from editing in an already open tab. [Vite guide](https://vite.dev/guide/) · [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)

## ADR-002 · Accepted · One canonical document per note

Give each note a stable ID and a Y.Doc. Store its rich block tree in a named Y.XmlFragment and editable note metadata in shared Yjs types. Tiptap/ProseMirror binds to that fragment. Initialize a new document once. Load saved updates before opening an existing editor. Configure collaboration-aware undo. Keep editor selection and pending composition in the live editor instance. [Tiptap collaboration](https://tiptap.dev/docs/editor/extensions/functionality/collaboration) · [Yjs offline persistence](https://docs.yjs.dev/getting-started/allowing-offline-editing)

The edit path is a user command, a Yjs transaction, then a local commit of its update for the note ID. Acknowledge durability only after that commit. Feed committed changes to rebuildable local projections such as snippets, backlinks and search. Sequence or checkpoint index work so that restarting after an interrupted update repairs stale results. Multiple tabs must preserve distinct committed updates. Test duplicate replay and reopen after a failed write before introducing a network provider.

Import Markdown or HTML by parsing and validating supported blocks and reporting conversion losses. Export Markdown, HTML and PDF from the canonical document. A lossless backup includes versioned Yjs data, referenced blob bytes and required workspace records. Give references stable IDs. Stage and validate an import before making it visible. Preserve old data on migration failure and reject unsupported newer schemas without overwriting them. Restore a historical revision as a new change so collaborators can converge.

## ADR-003 · Accepted · Platform contracts

The [TypeScript interfaces](../src/platform/ports.ts) define these contracts. Introduce a concrete adapter when its first feature is implemented.

| Port | Operations and guarantees | First and later adapters |
| --- | --- | --- |
| Storage | Open a versioned workspace, load snapshots and updates, append changes atomically, read/write workspace records, report commit or failure. Preserve pending edits for retry. | IndexedDB on web. SQLite for native records and updates. |
| Blobs | Put, open and delete bytes by stable reference. Stage content before publishing its reference. Clean up orphaned bytes only after checking live notes, trash and retained revisions. | IndexedDB blobs, then application-private files on native. |
| Search | Apply committed revisions, query within a workspace and rebuild projections after migration. Exclude trashed or inaccessible material. | Local browser index, later a native local index. |
| Identity | Represent local use without sign-in, explicitly connect or disconnect an account, report session state. Signing out must preserve personal local work. | Local identity first. Optional Google login through supported identity flows later. |
| Synchronization | Opt in per workspace, exchange committed updates, checkpoint acknowledged progress, retry idempotently and pause on trust or permission failures. | Disabled by default. Matrix candidate subject to ADR-004. |
| AI provider | Describe execution location, models and capabilities. Stream or cancel inference over an explicitly scoped input. Return proposed tool calls for application validation. | Ollama and WebLLM first. Explicitly configured cloud adapter later. |
| Notifications | Query support and permission, request permission on user action, schedule/cancel by stable ID and expose delivery constraints. | Browser capabilities first, OS scheduling where available. |
| Clock | Read wall time for deadlines and monotonic time for active elapsed intervals. Persist timer state and reconcile sleep/reload. | Platform clock in production, controllable clock in tests. |

Keep blobs separate from document updates and link them by ID. Keep account credentials in platform-appropriate secure storage. Browser storage and a data export have different exposure risks from encrypted transport. Document those risks when the respective adapters ship.

## ADR-004 · Proposed · Matrix for optional encrypted transport

Matrix offers room membership, device identity and SDK-managed end-to-end encryption. It merits testing as a self-hostable transport for Yjs updates and messages. Document history size, room metadata visible to the server, device recovery and revocation are material constraints. Google authentication, workspace permissions and device trust are separate decisions. A successful login alone cannot authorize a recipient. [Matrix SDK](https://matrix-org.github.io/matrix-js-sdk/) · [Matrix encryption guide](https://matrix.org/docs/matrix-concepts/end-to-end-encryption/)

Run an isolated experiment using a self-hosted homeserver, synthetic notes and two clients. Bind a test workspace to an encrypted room, enable SDK encryption and verify devices. Exchange Yjs updates through encrypted events. Disconnect both clients, make divergent edits, reconnect and check convergence under retries and duplicate events. Measure event size, initial catch-up, checkpoint recovery and behavior at server limits. Test encrypted media separately from event bodies.

Remove a member, add an unverified device, lose keys and interrupt encryption initialization. Check future recipient access, recovery behavior and the server-visible event and media payloads. Record limits on recalling data already delivered. Keep unsendable edits locally pending and fail closed. Before accepting this decision, publish the threat model, test observations, residual metadata exposure and operating costs. If the experiment fails, leave online delivery deferred while local editing continues.

## ADR-005 · Accepted boundary · Local-first AI, provider choice under evaluation

Start with a capability check before loading a model. For each exact artifact, record license and notices, format, download and disk size, RAM/VRAM, runtime and hardware, tested context budget, latency, cancellation and structured tool support. Test on representative hardware. Ask before downloading weights. Qwen3 4B is a candidate whose upstream card lists Apache-2.0. Verify the actual converted artifact, quantization and runtime combination during evaluation. [Qwen3-4B model card](https://huggingface.co/Qwen/Qwen3-4B) · [WebLLM](https://webllm.mlc.ai/)

Distinguish local execution from a local endpoint that relays a cloud model. Require a confirmed local model for local-only mode. A failed capability check keeps notes on device. For a cloud request, show the destination, model and selected excerpts, including retrieved context, before consent. Keep embeddings and retrieval local by default and respect workspace membership, trash and deletion during retrieval. [Ollama API](https://docs.ollama.com/api/introduction)

Treat model output and retrieved text as untrusted. Validate tool arguments and resource scope in the application, preview edits, and authorize sensitive or external actions before execution. Recheck authorization when applying the change. Give users a reviewable record without logging private prompts or secrets by default.

## ADR-006 · Accepted direction · Native clients and extensions follow the web core

Use React Native and Expo for Android and iOS, and Tauri for Linux, Windows and macOS. Reuse the domain commands and adapter contracts. Validate editor binding, SQLite migrations, blob durability, backup portability and secure storage on each target. Widgets need OS-specific lifecycle, permissions and explicit choices about private previews. Community plugins and integrations require a capability model with explicit grants and revocation before they can access notes or external services.

## Open decisions

At each adoption, record exact versions, peer compatibility, SPDX licenses, notices and the relevant official documentation. Evaluate free Tiptap extensions individually. Choose native storage bindings, PWA tooling, Matrix deployment and specific model artifacts when the relevant phase has a testable use case.

## ADR-007 · Accepted · Prompt 01 web modules and toolchain

The shell composes three routed feature modules in `src/features`. The [capability registry](../src/app/capabilities.ts) supplies stable IDs, paths, navigation labels and descriptions for working features. Its IDs key the component map in [App.tsx](../src/app/App.tsx). Register a route only when it has a usable page. Shared UI lives in `src/ui`, portable identity and update types in `src/domain`, and adapter interfaces in `src/platform`. Local paths resolve through browser history. A route-level error boundary keeps shell navigation usable after a page throws, and a root boundary covers shell failures.

Choose Node 24 and pin pnpm and direct packages in the [manifest](../package.json) and transitive resolutions in the lockfile. React and React DOM share a version. Keep TypeScript 6.0.3 within the installed typescript-eslint peer range. pnpm checks peer compatibility during installation. React Router provides navigation and matching. Vite serves assets and builds the client. [React](https://react.dev/reference/react/Component) · [React Router](https://reactrouter.com/start/declarative/installation) · [Vite](https://vite.dev/guide/) · [pnpm](https://pnpm.io/installation)

Vitest exercises domain and component behavior with jsdom for DOM tests. Playwright runs Chromium against the built site. ESLint flat configuration covers application and test code, and Prettier formats source and configuration. The read-only GitHub Actions workflow installs the frozen dependencies and runs those same checks. [Vitest](https://vitest.dev/guide/) · [jsdom](https://github.com/jsdom/jsdom) · [Playwright CI](https://playwright.dev/docs/ci) · [typescript-eslint](https://typescript-eslint.io/getting-started/) · [Prettier](https://prettier.io/docs/install)

Adopt AGPL-3.0-or-later for first-party source. Runtime JavaScript uses MIT/ISC terms. Lucide includes a Feather MIT notice. The locally bundled fonts use OFL-1.1. The [third-party notices](../THIRD_PARTY_NOTICES.md) preserve the installed production packages' license texts. When dependencies change, compare the inventory with `pnpm list --prod --depth Infinity` and refresh the notices from those releases. Vite also generates `bundled-licenses.md` in each distribution. Tooling and type packages use MIT or Apache-2.0 for the direct versions selected here. [Lucide React](https://lucide.dev/guide/packages/lucide-react) · [Fontsource](https://fontsource.org/docs/getting-started/install) · [SPDX license entry](https://spdx.org/licenses/AGPL-3.0-or-later.html)

## Expressive Light refinement

The shell consumes the route registry for search and navigation. Its note size preference uses a single local browser key, remains usable in memory when storage is unavailable, and does not introduce a note schema. Design Preview is a registered page with in-source fictional examples. Countdown, focus, activity and graph cards are visual samples. Workspace view switching uses existing routes.

Space Grotesk and JetBrains Mono replace Instrument Serif while DM Sans remains bundled. The installed Fontsource packages are version 5.3.1 and use OFL-1.1. Their upstream notices are included in the distribution. [Space Grotesk](https://fontsource.org/fonts/space-grotesk/use) · [JetBrains Mono](https://fontsource.org/fonts/jetbrains-mono/use)

### Appearance initialization

The HTML entry point applies the locally stored appearance before the first styled frame and supplies an initial canvas and native color scheme. The shell keeps the root attributes in sync thereafter. Explicit Light and Dark override the device setting, while Match Device responds to its media query. The AMOLED preference only changes the dark canvas. Two local preference keys are added independently of note data. If browser storage is unavailable, device appearance provides the initial value and Settings can change it for the current visit.

### Style family and density

The existing appearance hook resolves family, density and effective appearance on the document root. The four explicit style choices set the family and appearance keys independently. Match Device follows the system appearance within either family. The AMOLED preference applies to Expressive Dark. The startup script applies all three attributes before the app loads. The two new local keys require no migration. Shared components consume CSS tokens through the existing routes and state.

Professional Light uses the locally bundled Inter Variable package at 5.3.1 under OFL-1.1. The upstream license is included in the third-party notices. [Fontsource Inter](https://fontsource.org/fonts/inter/use)
