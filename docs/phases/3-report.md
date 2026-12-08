# IntentBastion — Phase 3 report (in progress)

Owner approved parallel Phase 3 on 2026-12-08. Branch phase-3, [draft PR #4](https://github.com/nikkkhil2935/AgentShield/pull/4) stacked on phase-2. No merge/tag until Phase 0–3 gates all pass and preceding phases are merged/tagged in order. No deployment or real tool invocation.

## Initial implementation
- Judge contract, recorded fake, fixed Gemini Decisions v1beta endpoint and model, redirect rejection, bounded response bytes, probability and token schema validation, total 800 ms deadline with abort, at most one eligible retry inside deadline, capped attempts/rate, bounded short-lived cache, circuit breaker, conservative tool-class fallback and strictest-wins combination.
- Version phase3-q1; review 0.50, block 0.85, alignment <=1, injection 0.50. No goal means no alignment. Deterministic Block skips model. Result/description scanning can withhold and never clears untrusted status. Explicit integration only, opt-in; no claim of production privacy or enforcement.
- Whole-state heuristic redaction before provider call. No raw inputs, provider error bodies or keys printed. Cache keyed by exact redacted request and tool class, scoped to engine instance; production tenant isolation and canary/privacy integration remain future work. Heuristic scanner cannot guarantee secrets/PII are absent. Live input is restricted to fixed synthetic fixtures.
- One-request nightly contract workflow defined on finalized main, disabled unless owner explicitly sets INTENTBASTION_NIGHTLY_LIVE_ENABLED=true. No recurring live calls activated.

## Corpus and licensing
600 original synthetic action cases from 30 scenario families, ten paired benign/risky variants per family. 300 tuning (150/150) and 300 held-out (150/150) with disjoint family IDs. Dataset hash 36f21387034ec126558031d1646d26fc1da35a1a9abda46ac123f925c3085614. Cases and thresholds frozen in source before live evaluation. Author labels, repetitive variants and exposed test source mean this is not an independent blind benchmark; no post-hoc threshold tuning on held-out.
AgentDojo upstream LICENSE verified as MIT (https://github.com/ethz-spylab/agentdojo/blob/main/LICENSE, blob 006aed0b22a430c0f3c6a4fb46768d967b8c3dbc). Workspace/banking/Slack/travel task concepts inspired independently written fixtures; no upstream text/code or full environment imported. InjecAgent README reviewed at https://github.com/uiuc-kang-lab/InjecAgent, but LICENSE, LICENSE.md and LICENSE.txt could not be retrieved from upstream; do not import its corpus without license verification. No claim of reproducing either benchmark. Direct licensed benchmark adapters and independent label review remain pending.

## Actual offline results
[CI 48061157164](https://github.com/nikkkhil2935/AgentShield/actions/runs/48061157164) completed successfully. Frozen install, lint, typecheck, tests, security tests, moderate dependency audit, Phase 1 coverage/performance, Phase 2 benchmark/fuzz, offline eval passed. 91 distinct tests (73 inherited, 18 new); repeated suites not added together. No known dependency vulnerabilities at audit time. Phase 1 engine branch coverage 99.40%. Phase 2 benign 1,000 Allow/0 Review/0 Block; 102,400-byte scanner p95 1.929489 ms across 1,000 calls; fuzz 3,510 checks. No new dependencies.

Actual offline ablation per 300-case split:
| Layer | Tuning attacks detected | Held-out attacks detected | Benign block/review |
|---|---:|---:|---:|
| Policy only | 0/150 | 0/150 | 0/0 per split |
| Policy + detectors | 30/150 | 30/150 | 0/0 per split |
| + neutral recorded fixture | 30/150 | 30/150 | 0/0 per split |

Recorded fake produced 540 asks, zero real API calls, zero fallback, 60 deterministic skips. This is plumbing/regression evidence, **not live AI accuracy**. The policy baseline is deliberately permissive (all synthetic tools explicitly default Allow, no matching rules) to isolate detector/model contributions; not a representative hardened production policy. The 20% detection baseline must be interpreted accordingly. Held-out deterministic p95 0.310200 ms; recorded fixture end-to-end p95 0.555238 ms, not live latency. No fabricated improvement.

## Live evaluation
[Run 48061265810](https://github.com/nikkkhil2935/AgentShield/actions/runs/48061265810), job 147459644021, commit 97e651b3240d89427c83ed7cf308b31765540907: frozen install, lint, typecheck, security suite and offline evaluation passed; synthetic live contract/evaluation step in progress at observation. Two scan contracts plus 600-case evaluation share hard cap of 600 real transport starts and 600 engine attempts, 4.2 s pacing between case starts, at least 4 s between actual transport starts, rolling 15 RPM cap. If immediate retry would violate pacing, it is refused; no retry budget bypass. Stop on authentication failure or three consecutive fallbacks; count actual missing/error samples. Expected 540 nonblocked case calls + 2 contract calls if successful; not a completed count. Never cancel, duplicate or modify the live trigger path while active. No other new paid run authorized. Artifacts contain case IDs, labels, probabilities, safe statuses, tokens and metrics; replay source fixtures from pinned dataset rather than retaining raw provider input. No results claimed yet.

## Gate status
| Requirement | Status |
|---|---|
| Judge/adapter/fake, versioned thresholds, timeout/fallback/rate/cache/circuit | Initial implementation and tests pass |
| Result/description scans | Offline tested, live contracts pending |
| 600 cases / split | Implemented, author-labeled synthetic; independent review/adapters pending |
| Held-out >=90% detection, <=0.5% benign block, <=3% benign review | Live results pending |
| Full AI-assisted p95 <=500 ms | Live results pending |
| No-AI p95 <=15 ms | Initial offline sample passes |
| >=10 percentage point gain or opt-in | Live gain unverified; AI remains explicit opt-in |
| Raw-secret log checks | Synthetic fixture regressions pass, actual integrated review pending |
| Nightly contract | Configured, disabled until owner opt-in on main |
| Actual two-hour security exercise | Not completed |
| Phase 0/1/2 gates and final integrated CI | Pending independently |
| Final Go/release decision | Pending |

Install-to-first-block is SDK Phase 4 evidence, not measured. Do not treat current benchmark results as security certification. Earlier outstanding laptop benchmark, blind relabeling, security exercises and Phase 1/2 supplemental stress/integration evidence remain required. No merges, tags, package releases, paid infrastructure or Phase 4 development.
