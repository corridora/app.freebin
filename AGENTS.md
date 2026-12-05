# Freebin agent guide

These instructions apply throughout this repository. Read [CONTRIBUTING.md](CONTRIBUTING.md), the relevant component README, and any nested `AGENTS.md` before changing a component.

## Complete and commit each task

- Create a Git commit after completing each task, unless the user instructs otherwise.
- Run the appropriate checks before committing and report any known validation failures accurately.
- Commit the task's changes while preserving unrelated user work and honoring repository ignore rules. Inspect `git status` first and stage only paths or hunks belonging to the task.
- Use a concise commit message describing the resulting change.
- Include the commit's short hash and the validation performed in the final response.
- If the task produces no file changes, do not create an empty commit.
- When a task spans multiple repositories, commit the task's changes separately in each affected repository.

## Repository boundaries and behavior

- Use Node.js 24 or newer and npm. Root scripts delegate to packages; this is not an npm workspaces monorepo. `npm run install:app` installs site dependencies; `npm run extension:install` installs extension dependencies.
- `src/site` contains the SvelteKit frontend, Cloudflare Worker, and server implementation; see [the site guide](src/site/README.md). `src/extension` contains the VS Code extension; see [the extension guide](src/extension/README.md).
- Keep authorization on the server for every operation. Preserve private response caching and public-capture redaction; keep credentials out of page data, errors, and static assets.
- Corridora owns login, registration, passwords, and user management. Freebin owns bins, API keys, and workspace permissions. Preserve the documented identity handoff and exact-origin allowlist; do not introduce Freebin-local password authentication.
- Capture bodies are read once. Replay and forwarding create separate attempts and preserve the original capture. Keep destination validation and sensitive-header stripping intact.
- Schema changes require a new numbered SQL migration in `src/site/migrations`; preserve applied migration history and validate with local D1.
- API/configuration changes must update `src/site/static/openapi.yaml`, relevant `src/site/static/schemas`, examples, and documentation together.
- Keep `.env` files, credentials, private capture payloads, and local build/test output out of commits. Use synthetic examples and local or disposable test resources.

## Validation

- Run commands from the directory specified below; check [CONTRIBUTING.md](CONTRIBUTING.md) and current package scripts for the full workflow.
- Site changes, from `src/site`: `npm run types`, `npm run check`, `npm test`, `npm run build` cover Worker types, Svelte/TypeScript, behavior, and the Worker build.
- Frontend, routing, session, capture, sharing, or OAuth changes also require the compiled Worker browser journeys. From `src/site`: `npm run db:migrate:local`, `npm run demo:create`, install Playwright Chromium if needed, then `npm run test:e2e`.
- Session tests use the fake Corridora service at `http://127.0.0.1:8790` and Freebin at `http://localhost:8788`; allow that exact Freebin origin in central `FREEBIN_AUTH_ORIGINS`.
- Deployment packaging changes: `npm run deploy:dry-run` from `src/site` checks packaging without uploading code.
- Extension changes: `npm run extension:test` from the repository root compiles and tests the extension.
- Documentation-only changes: verify relative links, command names, working directories, and examples against source, then run `git diff --check`; application test suites are unnecessary.
