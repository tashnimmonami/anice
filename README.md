# anice
A modern, all in one productivity workspace for students and professionals to take notes, organize ideas, manage tasks, and enhance their everyday workflow.

On first use, compare live style previews and continue locally without an account, or skip the setup. Settings lets you revisit or reset your choices. It offers Expressive and Professional style families plus Comfortable and Compact density. Both families support Light, Dark and Match Device. Expressive Dark offers an optional true-black canvas. Open Component states in Design Preview to audit all four styles in the component gallery. It includes an overview, a directory of implemented capabilities, a project guide and a labeled Design Preview dashboard. Open **Local notes** to write and reopen rich-text notes on this device without an account. The repository name is the temporary display name in [branding configuration](config/branding.json).

| Start here | What it contains |
| --- | --- |
| [Project instructions](AGENTS.md) | Product commitments and the workflow for each implementation prompt |
| [Roadmap and feature registry](docs/roadmap.md) | Stable requirement IDs, delivery order, status and acceptance checks |
| [Architecture decisions](docs/architecture.md) | Data ownership, module contracts, online and AI experiments |
| [Design system](docs/design-system.md) | Theme order, shared primitives and state-preservation criteria |
| [Implementation status and handoff](docs/handoff.md) | What exists, what was checked and the next proposed phase |

## Run locally

Use Node 24.19.0 or a later Node 24 patch (the tested version is in `.nvmrc`) and pnpm 10.34.10. With Node 24 and Corepack installed, run the following in a checkout. The shell needs no account, service, API key or environment file.

```sh
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. The navigation includes Local notes. Open `/design-preview` for the sample dashboard. `.env.example` documents optional test configuration. Keep private notes, backups, databases, model weights and credentials outside the checkout. The ignore rules also cover common local paths and formats.

### Preview inside VS Code

Open the Command Palette and run **Tasks: Run Task**, then choose **Website: start live preview**. When Vite prints its local URL, open the Command Palette again and run **Simple Browser: Show**. Enter the URL, usually `http://127.0.0.1:5173`. Keep the task running while you work. Vite updates the preview as source files change. Stop the task with the terminal's Stop button when finished.

## Verify a change

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install --with-deps chromium
pnpm test:e2e
```

Use `pnpm format` to format source and configuration. Playwright serves the production build on loopback port 4173 and shuts it down after the suite.

### Notes editor

Choose **New note** in Local notes, or use **Quick capture → Create quick note**. You can also press **Ctrl or ⌘ + Alt + N**. The editor saves locally while you write. Focus mode hides the workspace sidebar and note list. Deleted notes go to Trash, where you can restore them.

Type `/` at the start of a paragraph or use **Insert block** for checklists, tables, callouts, quotes, dividers, collapsible sections, code, equations and diagrams. Use **Reorder blocks** or **Alt + Shift + Up/Down** to move top-level blocks. Choose another note under **Split view** to edit both notes with separate scroll and selection.

Use **Find and replace** or press **Ctrl or ⌘ + F** while editing the note body. **Preview replace all** lets you review each change before applying it. One Undo reverses the bulk edit.

Use **Version history** to save, preview, compare or restore a checkpoint. In **Trash**, reopen a recently deleted note to restore it or confirm permanent deletion. **Recovery settings** controls version and Trash retention and attachment cleanup for the selected workspace.

Use **Import note** to review and create a note from Markdown or HTML. **Export note** offers Markdown and HTML downloads and a print view. Select **Save as PDF** in the browser print dialog to create a PDF. Markdown limitations appear in the preview and the file.

Use **Workspace backup** to export all local workspaces together and restore a verified archive into a clean browser profile. Archives preserve saved notes, attachments, note history and stable relationships. They contain readable private data. An optional backup interval shows reminders, and eligible browsers can write verified backups to a permitted folder while Local notes is open and visible. See the [handoff](docs/handoff.md) for the restore check and format limits.

### Local tasks and calendar

Open **Tasks** to create tasks, subtasks and repeating schedules. Switch between Today, Upcoming, Overdue, Completed, custom views and daily, weekly or monthly Calendar. A deadline date stays on its calendar day. Exact-time tasks display in your current time zone. Use **Reminders** to opt in to browser notifications while the app is open and visible.

If a save fails, retry or save a separate note file while the draft is open. The browser may recover pending edits after a reload in the same tab. The read-only compatibility view preserves notes with unsupported content and keeps their original note files available.

### Timing and Focus Room

Open **Timing** to set Pomodoro durations and the long-break interval, run a stopwatch, or save world clocks by named time zone. Open **Focus Room** for the same Pomodoro with an optional goal, fullscreen and locally generated rain or wind. The app recovers running and paused timers from local storage and records session outcomes when it can run. There is no closed-app alarm.

### Organize and find notes

In **Local notes**, use **Manage collections** to create notebooks, nested folders and smart folders. Use **Organize note** to move, tag, pin, favorite or archive a note. **Quick capture** can save text or a link to the selected workspace's Smart Inbox. Daily notes and reusable templates are available from the note library.

Type `[[Note title]]` in the editor to reference a note by title, or select a target from the link dialog. Use **Ctrl or ⌘ + K** to find notes and collections in the selected workspace. The command palette and its **Rebuild index** action work offline after the app has cached.

### Offline app

Run `pnpm build` and `pnpm preview` to try the installable build. Open the preview while connected so the browser can cache the app. Then revisit the same preview origin offline and open Local notes. The browser's install control is available on supported devices. For hosting, serve the complete build at the origin root over HTTPS, return `index.html` for client routes, and serve `sw.js` and assets directly. Keep `sw.js` revalidatable. Deploy the full build together.

Development and production preview use different browser origins and therefore different local databases. The development server leaves the service worker disabled. In Local notes, use **Request persistent storage** to ask the browser for eviction protection. Use **Save note file** to save a separate Yjs copy of an individual note. Browser storage can still be cleared, and the rest of the workspace is outside the note file. See the [handoff](docs/handoff.md) for recovery and update behavior.

## License

First-party code is licensed under the GNU Affero General Public License, version 3 or any later version, without warranty. See the [license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md). When distributing or hosting a modified build, make its corresponding source available to users and update the project guide's source link to the matching repository or archive.
