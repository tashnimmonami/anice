# Project instructions

These instructions apply throughout the repository. Read the [handoff](docs/handoff.md), [feature registry](docs/roadmap.md), [architecture decisions](docs/architecture.md) and [design system](docs/design-system.md) before changing the project.

## Product commitments

- Build a free, open-source notes, productivity, study, knowledge management and collaboration application. Keep every feature available without advertising, subscriptions or paid unlocks. Voluntary donations confer no privileges. Describe operator or provider costs honestly, including hosting, storage, SMS and inference.
- Personal notes work offline without an account. Users control their data, exports and backups. Online identity, synchronization, collaboration and AI providers are optional. Obtain explicit consent before private information leaves the device. Support self-hosting for online infrastructure.
- Create original branding, UI and source code. Use familiar workflows as functional inspiration. Read the application name from [central branding configuration](config/branding.json). Keep persistent identifiers independent of the display name.
- Use appropriately licensed open-source dependencies and keep required notices. Verify current official documentation, compatibility and license terms before selecting versions, extensions or models. Record the decision and source in the repository.
- Use real persisted data in production. Restrict mocks to clearly labeled demos and tests. Expose incomplete, failed and pending operations accurately. Keep credentials out of source, builds, logs and examples.

## Architecture and design

- Begin with React, Vite, strict TypeScript, pnpm and Git. Use semantic CSS variables, Tailwind where useful and accessible reusable primitives. Plan for an installable offline PWA. Use Vitest for logic and Playwright for browser journeys.
- Bind Tiptap/ProseMirror to Yjs as the canonical note document. Treat Markdown, HTML, PDF and search indexes as derived representations. Persist locally in IndexedDB. Keep native SQLite and application-file adapters behind the same contracts.
- Define interfaces for storage, blobs, search, identity, synchronization, AI providers, notifications and clocks. Grow modules within one app. Add infrastructure only when a feature requires it. Target React Native with Expo for mobile and Tauri for desktop, using OS-specific widget and secure-storage implementations where necessary.
- Implement Expressive Light, Expressive Dark, Professional Light, Professional Dark and then theme preference onboarding, in that order. Share components and application logic. A theme change must preserve notes, editor selection, unsaved edits, timers, routes and preferences.
- Evaluate Matrix for encrypted sync and communication through a proof of concept. Use established SDKs and encryption libraries. On encryption failure, stop sending. Never implement custom cryptography, key exchange or a plaintext fallback.
- Prioritize local inference via Ollama or compatible WebLLM models. Evaluate Qwen3 4B alongside alternatives. Verify hardware, license, storage, context limits and tool support. Cloud inference requires user configuration and explicit data consent. Route agent actions through validated application tools, scoped permissions, reviewable changes and explicit authorization for sensitive or external actions.

## For each implementation prompt

1. Read existing instructions, inspect relevant files, check Git status and preserve user changes. Establish what already works from code and recorded evidence.
2. Map the prompt to stable registry IDs, identify affected consumers and migration risks, and implement only its scope and necessary prerequisites. Extend working features in place. Preserve them across subsequent phases.
3. Run relevant tests, regression checks, lint, strict type checks and production builds. Test the normal user entry point. Report commands, actual outcomes and gaps, including unavailable checks.
4. Update requirement statuses and record evidence. Keep architecture decisions, design system, implementation status and handoff current in this repository. Document limitations, migration and security implications, manual verification steps and the next safe phase.

The roadmap describes future work. Each prompt authorizes its own scope. Stop at the end of each requested phase and wait for the next prompt.
