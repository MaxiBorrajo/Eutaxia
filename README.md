<picture>
  <source media="(prefers-color-scheme: dark)" srcset="brand/eutaxia-banner-dark.png">
  <img alt="Eutaxia" src="brand/eutaxia-banner-light.png">
</picture>

# Eutaxia

A desktop AI agent with a plugin architecture. It runs models locally and is extended with reusable modules that work the same with a local model or a cloud one.

The problem it targets is not cost or privacy: everything you build on top of an AI today (MCPs, rules, extensions, accumulated knowledge) ends up tied to a single vendor's closed ecosystem. Eutaxia is the missing neutral layer: build an extension once and use it with whatever model you want, without rewriting it.

> Capstone project for Programming — Universidad Nacional de Quilmes.

---

## Stack

- **Runtime:** Deno (Deno Desktop)
- **Frontend:** Vite + React
- **Styling:** Tailwind CSS
- **Components:** shadcn/ui on Base UI, Nova preset
- **Agent graphs:** LangGraph
- **Local model:** Ollama
- **Linting:** Oxlint in `frontend/`, native `deno lint` in `backend/`
- **Backend tests:** native `deno test` + `@std/assert`
- **Frontend tests:** Vitest + Testing Library (not installed yet)

Deno was chosen over Node on purpose: its URL-based module system and global cache avoid a per-project `node_modules`, which keeps exported plugins lightweight and simplifies the export/import feature planned for later.

---

## Requirements

- [Deno](https://deno.com) installed (`deno desktop` is experimental; check that your version includes it)
- [Ollama](https://ollama.com) running locally, with a model downloaded

---

## Development mode (hot reload)

To get live reload on both parts of the app at once, the development environment runs in two separate terminals. We develop in a regular web browser and package the app at the end.

**1. Start the backend (API)**
In a terminal, from the project root, start the Deno server with automatic restart:
```bash
deno task dev
```
*(This starts the backend at `http://localhost:8000` and watches `main.ts` and the `backend/` folder.)*

**2. Start the frontend (Vite)**
In another terminal, go into the frontend folder and start Vite:
```bash
cd frontend
deno desktop --hmr .
```
*(This starts the UI at `http://localhost:5173` with fast Hot Module Replacement (HMR).)*

**3. Open it**
Open `http://localhost:5173` in your browser. Every change you make in React shows up instantly, and if you change backend logic, the API restarts on its own in the background.

## Production mode (desktop app)

To build the native desktop executable, an automated script builds the frontend and packages the backend into a standalone binary using Deno.

From the project root (or from `backend/`), run:

```bash
deno task build:desktop
```

*(Or run `./build-desktop.sh` directly from the root.)*

When it finishes, the ready-to-use executable is in the `dist/` folder at the project root.

### Releases and update notices

Every merge to `main` publishes only the next patch version (`v0.1.0` → `v0.1.1`) with `.github/workflows/release.yml`; the latest `v*` tag is the source of truth and nothing is committed back. Changes that only touch `*.md` do not trigger a release. To try the builds without publishing, push a `release-test/<name>` branch (build only) or, on `main`, run the workflow by hand (*Actions → Release → Run workflow*) with `dry_run` enabled.

- **What is published:** one installer per platform, with the version in the name: `Eutaxia-X.Y.Z-linux-x86_64.deb` (opens with a double click in the software store) and `Eutaxia-X.Y.Z-windows-x86_64.msi`. macOS is not published for now.
- **How the app finds out:** `GET /api/app/update` (`backend/modules/app-updates/`) compares the version compiled into the binary (`Deno.desktopVersion`) with the latest GitHub release, cached for one hour. The frontend shows a notice linking to the installer for that system; the user downloads it and installs over the current version.
- **Why it does not update itself:** `Deno.autoUpdate` patches a file next to the executable, but the `.deb` installs into `/usr/lib` (root-owned) and on Windows Deno cannot replace the loaded DLL. If Linux ever goes back to a portable folder, this could be revisited (see the git history).
- **In development** there is no compiled version, so no notice is shown. To see the notice, start the backend with `EUTAXIA_VERSION_OVERRIDE=0.0.1`.

---

## Tests

The focus is the backend: that is where the business logic lives (agent graphs, plugin microkernel, use cases), while the frontend is mostly management UI where bugs are easy to spot by eye.

### Unit/integration tests (backend)

They run with Deno's native test runner, with no external dependencies and no real LLM:
```bash
cd backend
deno task test
```

To run a single file or folder:
```bash
deno test -A tests/unit/
deno test -A tests/unit/modules/plugins/set-plugins-active.test.ts
```

**Location: everything lives in `backend/tests/unit/`**, in subfolders that mirror the path of the code they test (e.g. `core/ai/strategy/scout/agent/prompt.test.ts` → `tests/unit/core/ai/strategy/scout/agent/prompt.test.ts`; `plugins/counter/index.ts` → `tests/unit/plugins/counter/index.test.ts`). This applies both to tests local to one file and to flows that cross several modules (microkernel + repo + router, for example).

When adding a new test, create its file in `tests/unit/<same-path-as-the-code>/`.

**Mocking the LLM:** any test that goes through a graph node (`ChatOllama`, `Scout.stream`, etc.) must mock the model's response and must not depend on Ollama running. The LLM is non-deterministic and slow; what is tested here is that the graph/routing reacts correctly to a given response, not the quality of that response. That is what the LLM eval is for (see below).

**Watch out for singletons:** `EutaxiaMicrokernel` and the database client (`infrastructure/db/orm.ts`) are process-wide singletons. In tests, create your own `new EutaxiaMicrokernel()` instead of `EutaxiaMicrokernel.getInstance()`, and point `dataDir`/`configDir` at a `Deno.makeTempDir()`, so tests do not interfere with each other or touch real user data. Exception: `initORM()` is also a process-wide singleton, so several tests in the same file end up sharing the same temporary DB; use unique names per test to avoid clashing with other tests in the same file.

### Coverage

```bash
cd backend
deno task test:coverage
```

Runs the whole suite instrumented and generates a browsable HTML report at `backend/coverage_profile/html/index.html` (open it directly in the browser). It also leaves an `lcov.info` in case you want to plug in an external tool (Codecov, a VS Code extension, etc.). The `coverage_profile/` folder is not committed (it is in `.gitignore`) because it is regenerable output.

Two numbers per file: **lines** (what percentage of the code ran at least once) and **branches** (what percentage of `if`/`switch`/ternaries ran through all their paths). It is normal for branches to be lower than lines: it means the happy path is tested but not every `catch`/edge case.

### LLM eval (plugin routing/abstention)

Different from the tests above: **it is non-deterministic and not a CI gate**. It runs the full `Scout` graph against a real Ollama model to measure whether the LLM picks the right plugin, abstains when it should, and extracts parameters correctly, which cannot be tested by mocking the model.

```bash
cd backend
deno task eval:llm            # uses qwen3:8b by default
deno task eval:llm lfm2.5     # or any model installed in Ollama
```

It requires Ollama running with a tool-calling model already downloaded (`ollama pull qwen3:8b`); if the requested model is not installed, the script reports `SKIPPED` instead of failing. It takes several minutes (each case is a real model call).

The cases live in `backend/tests/llm-eval/cases.ts` (routing, abstention, parameter extraction; easy to extend by adding entries to the array). The runner (`run.ts`) prints the result per case and a summary of **pass rate per category** at the end. A one-off 8/10 is not necessarily a regression (the model has its own variance), but a sustained drop is a sign that something broke (a prompt, an ambiguous plugin description, etc.). Run it by hand before touching Agent/Executor prompts or plugin descriptions, not on every commit.

**Frontend:** not installed yet (see the stack above). When it is added, the rule is to test logic in `src/features/*/lib/`, `src/features/*/api/`, `src/hooks/` and `src/lib/`, not UI snapshots.

---

## Project structure and conventions

### Backend (`backend/`)
```
main.ts                 entry point (used by build-desktop.sh and deno.json)
bootstrap/              startup: create-app.ts, desktop.ts, load-plugins.ts
core/                   cross-cutting platform, no feature logic
  api/ ollama/ files/ memory/ microkernel/ ai/ env.ts
modules/<feature>/      one slice per feature: router.ts, types.ts, use-cases/, lib/
infrastructure/db/      orm, schema/, repositories/, migrations/
plugins/                bundled plugins (each with its own bee-plugin.ts; imported/exported plugins never carry it)
config/  experiments/
```
- Files and folders use `kebab-case` (`send-message.ts`, `use-cases/`); classes inside stay PascalCase.
- A use case is a file with its own name (`use-cases/send-message.ts`); it only gets a folder if it needs helper files (`run-execution/run-execution.ts` + `plugin-node-executor.ts`).
- Tests: next to the file if they test something local (`send-message.test.ts`), or in `tests/unit/` if they cross modules. No `index.ts` in the backend.

### Frontend (`frontend/src/`)
```
features/<feature>/     chats, drafts, executions, interactions, models, model-settings, plugins
  api/ components/ hooks/ lib/ types.ts   (+ Context.tsx if any)
components/             ui/ (shadcn) and shared app components
hooks/                  shared hooks (useCopyFeedback, useKeyedState...)
lib/                    infrastructure (apiClient, sse, toastManager...) and shadcn's utils.ts
```
- Components are `PascalCase.tsx`; hooks `useSomething.ts`; everything else `camelCase.ts`. `components/ui/` and `lib/utils.ts` keep their names because of shadcn.
- Features use the same names as the backend modules.
- A feature does not import another feature's internal components, except through its `types.ts`, its `api/` or its root `index.ts`.

---

## Contributing

Before writing UI, read [`frontend/src/DESIGN.md`](frontend/src/DESIGN.md). It is not optional: it defines the color tokens, typography and component conventions that keep the interface consistent across several people.

Quick conventions:

- One component per file, one folder per component, PascalCase.
- Props explicitly typed with a `ComponentProps` interface. No `any`.
- Shared types in `frontend/types/`, not duplicated.
- `components/ui/` is generated by the shadcn CLI; do not edit it by hand.
- Ask before installing a new dependency. The bundle that `deno desktop` embeds already exceeds 250MB, and the end user pays for every addition in the installer.
