# anice
A modern, all in one productivity workspace for students and professionals to take notes, organize ideas, manage tasks, and enhance their everyday workflow.

Settings offers Expressive and Professional style families plus Comfortable and Compact density. Both families support Light, Dark and Match Device. Expressive Dark offers an optional true-black canvas. Open Component states in Design Preview to audit all four styles in the component gallery. It includes an overview, a directory of implemented capabilities, a project guide and a labeled Design Preview dashboard. The first release target is a free, local-first web app where a person can write and reopen a note offline without an account. The repository name is the temporary display name in [branding configuration](config/branding.json).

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

Open the local URL printed by Vite. The navigation exposes all four pages. Open `/design-preview` for the sample dashboard. `.env.example` documents optional test configuration. Keep private notes, backups, databases, model weights and credentials outside the checkout. The ignore rules also cover common local paths and formats.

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

Use `pnpm format` to format source and configuration. Playwright serves the production build on loopback port 4173 and shuts it down after the suite. To inspect the build manually, use `pnpm preview`. A production static host must serve `index.html` for client-side page routes and serve asset files directly. Later phases will add the Professional design family and offline note persistence.

## License

First-party code is licensed under the GNU Affero General Public License, version 3 or any later version, without warranty. See the [license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md). When distributing or hosting a modified build, make its corresponding source available to users and update the project guide's source link to the matching repository or archive.
