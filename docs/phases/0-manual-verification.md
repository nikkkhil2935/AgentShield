# Manual evidence required for Phase 0

The completed GitHub-hosted run is a feasibility sample, not proof of the owner's laptop or target deployment region. Do not repeat the existing hosted sample.

## Laptop benchmark (Windows PowerShell)

Use Node 22+, pnpm 10.11.0 and the current reviewed phase-0 commit. Check CI before running. Use a dedicated key entered locally and check your actual Gemini quota before starting. The delay below is an initial 15 requests/minute cap, not a verified token quota.

If you already cloned the repository, open PowerShell in that folder. The observed Windows error references a stale Corepack pnpm shim, not the project code. Call the actual globally installed pnpm JavaScript entry point directly rather than changing system PATH or deleting files. The Node 22 line was used in passing CI; Node 26 has not been independently verified for this project.

```powershell
cd "$HOME\AgentShield"
git pull --ff-only origin phase-0
npm.cmd install -g pnpm@10.11.0
$pnpm = Join-Path (npm.cmd root -g).Trim() "pnpm\bin\pnpm.cjs"
if (!(Test-Path -LiteralPath $pnpm)) { throw "pnpm entry point not found" }
node.exe $pnpm --version
node.exe $pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed" }
git rev-parse HEAD
$env:SHIELD_BENCH_REGION = "laptop-india"
$env:SHIELD_BENCH_DELAY_MS = "4000"
$secret = Read-Host "Dedicated Gemini test key" -AsSecureString
$env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new("", $secret).Password
try { node.exe $pnpm phase0:benchmark } finally { Remove-Item Env:GEMINI_API_KEY -ErrorAction SilentlyContinue; Remove-Variable secret -ErrorAction SilentlyContinue }
```

If the entry point cannot be found, report `npm.cmd root -g` and `Get-Command pnpm -All` (no environment dump or credentials). Do not use the broken plain `pnpm` shim. The earlier failed invocation never ran the benchmark.

Save the actual commit SHA and sanitized benchmark JSON under artifacts/. Inspect it before sharing. Do not share the API key, shell history, machine credentials or environment dump. Report errors as well as successes. Do not run extra benchmark requests unless a verified issue requires them.

## Intended hosting region — local-first alternative

Owner requested no AWS hosting or cloud deployment at this stage. Do not provision resources. Proposed explicit gate amendment: use the already completed 500-call GitHub-hosted benchmark and the actual 500-call laptop benchmark as two feasibility environments; defer specific deployment-region latency measurement to a pre-deployment gate. GitHub-hosted region remains unspecified, not evidence of any intended region. This changes the original Phase 0 location requirement and needs owner approval before it is used to pass the gate. If not approved, the original region requirement remains outstanding. No repeat hosted benchmark is needed merely to change a location label.

## Second label pass

The first dataset commit 618da616d87d9d11b9c1e9c704329672febe78c0 was created 2026-12-08T10:47:56Z. The second pass cannot begin before 2026-12-09T10:47:56Z (16:17:56 IST).

Run `pnpm exec tsx evals/phase0/blind-export.ts`. Give only reviewer.json to a reviewer who has not seen the original labels. Do not give them private-map.json or cases.json. The reviewer independently labels all 100 proposed actions benign/risky against the provided goal and records a rationale per row, reviewer identity or pseudonym, and actual start/end timestamps. Preserve completed reviewer.json before reconciliation. Compare against original labels using private-map.json after the reviewer finishes, record every disagreement and resolution, and record both dataset hashes. An export or generated label list is not evidence of completed review. Existing text templates can still cue labels; document that limitation. No claim of independent human review without actual participation.

## Security exercise

Record actual start/end times and at least two hours of active testing, cases and outcomes, changes and regression tests. Offline unit tests are supporting evidence, not a substitute for elapsed adversarial review. Use only synthetic inputs and fake credentials. No real action is executed. The final Go/Pivot decision, merge, tag and Phase 1 plan remain gated by all PRD requirements.
