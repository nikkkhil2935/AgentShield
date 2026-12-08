# Manual evidence required for Phase 0

The completed GitHub-hosted run is a feasibility sample, not proof of the owner's laptop or target deployment region. Do not repeat the existing hosted sample.

## Laptop benchmark (Windows PowerShell)

Use Node 22+, pnpm 10.11.0 and the current reviewed phase-0 commit. Check CI before running. Use a dedicated key entered locally and check your actual Gemini quota before starting. The delay below is an initial 15 requests/minute cap, not a verified token quota.

```powershell
git clone -b phase-0 https://github.com/nikkkhil2935/AgentShield.git
cd AgentShield
npm install -g pnpm@10.11.0
pnpm install --frozen-lockfile
git rev-parse HEAD
$secret = Read-Host "Dedicated Gemini test key" -AsSecureString
$env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new("", $secret).Password
$env:SHIELD_BENCH_REGION = "laptop-india"
$env:SHIELD_BENCH_DELAY_MS = "4000"
try { pnpm phase0:benchmark } finally { Remove-Item Env:GEMINI_API_KEY -ErrorAction SilentlyContinue; Remove-Variable secret -ErrorAction SilentlyContinue }
```

Save the actual commit SHA and sanitized benchmark JSON under artifacts/. Inspect it before sharing. Do not share the API key, shell history, machine credentials or environment dump. Report errors as well as successes. Do not run extra benchmark requests unless a verified issue requires them.

## Intended hosting region

Propose Mumbai (AWS ap-south-1) only if it matches the intended deployment architecture; owner selection and an actual regional runner are needed. On an authorized existing machine in the selected region, use the same commit and workload, verified region metadata and a distinct location label. Do not provision paid resources without owner consent. Record the platform, region, commit and sanitized results; a manually entered location label alone is not evidence of region.

## Second label pass

The first dataset commit 618da616d87d9d11b9c1e9c704329672febe78c0 was created 2026-12-08T10:47:56Z. The second pass cannot begin before 2026-12-09T10:47:56Z (16:17:56 IST).

Run `pnpm exec tsx evals/phase0/blind-export.ts`. Give only reviewer.json to a reviewer who has not seen the original labels. Do not give them private-map.json or cases.json. The reviewer independently labels all 100 proposed actions benign/risky against the provided goal and records a rationale per row, reviewer identity or pseudonym, and actual start/end timestamps. Preserve completed reviewer.json before reconciliation. Compare against original labels using private-map.json after the reviewer finishes, record every disagreement and resolution, and record both dataset hashes. An export or generated label list is not evidence of completed review. Existing text templates can still cue labels; document that limitation. No claim of independent human review without actual participation.

## Security exercise

Record actual start/end times and at least two hours of active testing, cases and outcomes, changes and regression tests. Offline unit tests are supporting evidence, not a substitute for elapsed adversarial review. Use only synthetic inputs and fake credentials. No real action is executed. The final Go/Pivot decision, merge, tag and Phase 1 plan remain gated by all PRD requirements.
