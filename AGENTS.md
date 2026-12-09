# AGENTS.md — Contributor & Agent Operations Guide

## System Prompts

All agent system prompts live in `/packages/shared/prompts/*.md` and can be edited live inside the **Agents** tab (`PUT /api/prompts/:agentId`) or reset to factory defaults (`POST /api/prompts/:agentId/reset`).

## Adding a New Specialized Agent

1. Add the agent ID to `AgentIdSchema` in `/packages/shared/schemas.ts`.
2. Add its default prompt and config in `/packages/shared/prompts.ts` and `/packages/shared/prompts/<id>.md`.
3. Register a new node in `runGenerationPipeline()` inside `/server/orchestrator/pipeline.ts` with a Zod schema + `@google/genai` `Schema`.
4. Add the agent badge/step to `STEPPER_AGENTS` and `AGENT_COLOR_MAP` in `/src/components/ActiveSessionView.tsx`.

## Debugging the Closed-Loop Patcher

1. Open **Active Session** and click **Simulate Bug** (or edit `/project/src/App.tsx` in **Code** to introduce an error).
2. The sandboxed preview iframe posts `runtime-error` (or `/api/runtime/bundle` returns `build` errors).
3. `executeSelfHealLoop()` calls `POST /api/runs/patch` up to 3 attempts, applying minimal diffs and re-validating compilation after each attempt.
4. Inspect unified diffs in the **Terminal** drawer or **Code -> Diff vs Snapshot**, and inspect security/audit entries in **Settings -> Agent Audit Log**.

## Known Limitations & Roadmap

- **Nested Iframe WebContainer**: Outer hosts that omit COOP/COEP delegation run in **Sandboxed Runtime Mode** (`esbuild` + Tailwind v4) automatically.
- **Browser Package Scope**: Sandboxed live preview currently bundles `react`, `react-dom`, and `lucide-react` locally without external CDNs to uphold strict CSP.
- **Roadmap**: Expand server-side Vitest sandbox execution inside WebContainer workers and add multi-file diff preview in Version Snapshots.
