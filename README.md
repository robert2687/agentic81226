# Agentic Studio

A browser-based multi-agent software engineering platform inspired by Google AI Studio "Build" mode. Describe an application in natural language (or attach a UI screenshot) and a team of specialized agents plans, designs, architects, codes, tests, reviews, and self-heals the app with live preview.

## Architecture

- **Orchestration (`/server/orchestrator`)**: Deterministic `StateGraph` with `MemorySaver` checkpointing and conditional edges routing across **Orchestrator**, **Planner**, **Visual Designer**, **Architect**, **Coder**, **Tester**, **Reviewer**, and **Patcher**.
- **LLM Provider (`/server/llm/provider.ts`)**: Gemini integration via `@google/genai` behind a swappable `LLMProvider` interface with Zod structured JSON output validation and automatic schema repair retries.
- **Security & Guardrails (`/server/security/guardrails.ts`)**: Strict `/project` POSIX path confinement, `.env` write blocking, untrusted prompt delimiter filtering, package denylist, and secret redaction.
- **Dual Live Runtime (`/server/runtime/bundler.ts` & `/src/lib/webcontainerRunner.ts`)**:
  - Boots `@webcontainer/api` automatically when `window.crossOriginIsolated` and `SharedArrayBuffer` are enabled.
  - Falls back cleanly into **Sandboxed Runtime Mode** (server-side `esbuild` + Tailwind CSS v4 virtual bundle executing inside a strict `sandbox="allow-scripts allow-forms allow-modals"` iframe with typed `postMessage` error telemetry) or **Code-Only Mode**.
- **Self-Healing Closed Loop**: Compilation errors, failed checks, and iframe runtime errors trigger `Patcher` automatically (up to 3 iterations) with unified diffs and rollback snapshots.

## Quick Start

### Bash (macOS / Linux)
```bash
cp .env.example .env
# Set GEMINI_API_KEY in .env or AI Studio Secrets
npm install
npm run dev
```

### PowerShell (Windows)
```powershell
Copy-Item .env.example .env
# Set $env:GEMINI_API_KEY or edit .env
npm install
npm run dev
```

Open `http://localhost:3000`.

## Verification Commands

- **Typecheck**: `npm run lint`
- **Unit Tests**: `npm test`
- **Production Build**: `npm run build`
- **Evaluation Suite**: `npx tsx evals/benchmark.ts`
- **E2E Smoke Test**: `npx playwright test` (with server running on port 3000)

## Database (Optional Supabase Persistence)

Apply `supabase/schema.sql` to your Supabase Postgres project to enable multi-user persistence with Row Level Security across `projects`, `project_snapshots`, `agent_runs`, and `audit_logs`. When Supabase env vars are absent, Agentic Studio persists workspaces seamlessly in `localStorage`.

## Git Workflow

Use feature branches (`feature/<scope>`) and Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).
