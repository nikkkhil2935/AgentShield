# IntentBastion

Formerly codenamed AgentShield; the GitHub repository retains its original name for now.

AI agent action firewall research. Phase 0 is a non-executing feasibility experiment; no security enforcement is implemented yet.

## Setup

Node.js 22+ and pnpm 10.11.0. Install dependencies with `pnpm install`; use the committed lockfile with `pnpm install --frozen-lockfile`. For Windows Corepack shim errors, see the [manual verification guide](docs/phases/0-manual-verification.md). Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:security`.

## Live experiment

Use a dedicated Gemini test key in the environment, never in git. Set `SHIELD_BENCH_REGION` to a truthful environment label, e.g. `laptop-india`. Run `pnpm phase0:spike` to check the SDK response or `pnpm phase0:benchmark` for 500 synthetic calls (400 factorial cases and 100 repeats). Set `SHIELD_BENCH_DELAY_MS` according to your verified request and token quotas. Benchmark uses cancellable REST calls, spike uses the official SDK. Results are stored locally in ignored `artifacts/`; inspect and sanitize before sharing. Do not run with real agent data. No proposed actions execute.

See [PRD](docs/PRD.md), [Phase 0 plan](docs/phases/0-plan.md) and [report](docs/phases/0-report.md). No progression until the exit gate passes.
