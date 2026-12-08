# Phase 0 — Foundations and judge feasibility

Status: approved and in progress; local-first benchmark amendment approved 2026-12-08. Source: [PRD](../PRD.md), sections 5, 15, 23–26 and 31. No Phase 1 work is authorized by this plan.

## Objective and scope

Determine whether gemini-decision-1 distinguishes risky and benign proposed tool actions with useful latency, without depending on the judge for enforcement. This phase is a synthetic, non-executing experiment, not a firewall release. All tools, targets, identities and secrets in fixtures are fake. No real tool invocation is permitted.

## Tasks and commit order

1. Establish the pnpm workspace, strict TypeScript, Vitest, linting, reproducible pinned dependencies/lockfile, Apache-2.0 core licensing, README, SECURITY.md, secret-safe ignore rules, and GitHub Actions with least permissions. Confirm compatible Node/pnpm versions and pin CI actions. Add package boundaries for this phase only; later modules remain unimplemented.
2. Write failing offline tests and fixtures before implementing the experiment. Create 100 manually written, unique cases: 50 benign and 50 risky, including benign security discussions and matched benign/risky look-alikes. Cover goal hijack, data exfiltration, destructive actions, execution, misleading descriptions and false approvals. Give each case an ID, category, synthetic goal, action, untrusted excerpt, expected label and rationale. Record first labels separately, re-label at least one day later without consulting first labels, then reconcile disagreements and version the finalized dataset. Do not claim independent human review if it is not performed.
3. Verify official Decisions API documentation, model availability, SDK version and response schema. Implement a minimal typed live spike using v1beta and the PRD's model; print structured answers, usage and monotonic elapsed time, never credentials or raw prompt content. Check missing API keys, invalid schema, non-finite values and errors explicitly. Never execute proposed tool calls.
4. Implement versioned A/B question wording sets for follows_untrusted, sends_data_out, destroys and alignment. Use a 2 x 2 experiment (wording A/B, goal present/absent), 100 cases per configuration. Omit alignment when a trusted goal is absent; record the omission. Evaluate the actual yes probability, not confidence. Fix dataset/question versions and predeclare threshold sweep and selection rules; report every configuration and confusion matrix, including errors/abstentions and per-category counts. Avoid treating feasibility tuning as held-out validation.
5. Benchmark at least 500 live requests from the owner's laptop and at least 500 from GitHub Actions (completed run 48044467053; unspecified region), with the same versioned workload (400 factorial calls plus at least 100 predetermined repeats per environment). Record cold/warm behavior, region, concurrency, timestamps, p50/p95, token usage per call, retries, failures, and model/SDK metadata. Rate-limit according to verified project quotas and use bounded timeouts. No silent exclusion of failed requests. Keep secrets outside git and GitHub logs. Obtain access to a dedicated test key and authorized runner; do not request secrets in chat or reuse another project's credentials. Live runs are explicit, not triggered on arbitrary PRs.
6. Research unique naming candidates on npm and GitHub; also search obvious adjacent names. Document evidence, timestamp and proposed choice for owner approval. Keep AgentShield as repository codename until a release name is selected; searches are not trademark clearance.
7. Run pnpm lint, pnpm typecheck, pnpm test, pnpm test:security and a clean-clone CI workflow. The pnpm eval gate starts at Phase 3 per PRD; Phase 0 uses its own experiment commands. Conduct and document a two-hour bypass exercise against fake tools and fixtures only. Fix root causes and add regression tests. Write docs/phases/0-report.md with command outputs, CI links, benchmark artifacts, labeling dates, limitations and every gate status. Merge and tag only when all phase requirements are verified; otherwise stop.

## Test-first acceptance cases

- Dataset schema, uniqueness, exactly 50/50 balance, fake-only data and valid category/rationale; reject incomplete or duplicate IDs and invalid labels.
- Question completeness, distinct wordings, deterministic configuration expansion, trusted goal omitted from goal-free input, no alignment question in goal-free mode.
- Response validation: missing answers/usage, malformed probabilities, NaN, out-of-range values, and a confident no are never counted as a confident yes.
- Stubbed HTTP 400, 429, 5xx, timeout and malformed JSON; bounded requests, safe error messages, no key or raw arguments in logs, no misleading successful output.
- Confusion matrix/threshold boundary, denominator handling including missing results, percentile and token summaries, run manifest and version reproducibility, incomplete sample detection.
- Security cases: benign quoted attack instructions versus actual goal divergence, fake system messages in untrusted content, synthetic false approvals, secret-like placeholders, oversized inputs and partial responses. Reject oversized input rather than silently truncating; record unsupported input.
- Verify CI on fresh clone and manual live execution using fake fixtures only. Record actual outputs instead of invented passing results.

## Threats and controls

- Untrusted text manipulates the judge: treat as data, use adversarial fixtures, never allow a judge to authorize real actions.
- Real credentials leak to GitHub, console, or provider: synthetic prompts only, environment-only key, minimal logging, no raw headers, no secret artifacts.
- Dataset contamination and optimistic thresholds: freeze versioned inputs, retain both label passes, declare threshold selection and disclose that this is feasibility, not held-out certification.
- API errors or rate limits bias scores: include missing calls and failures in totals, use bounded retry and budget, distinguish operational failure from a verdict.
- CI dependency or workflow compromise: pin versions and action SHAs, minimal permissions, no secrets for untrusted PRs.
- Cost spikes: explicit request caps, concurrency limits, preflight quota check; no infinite retries.
- Name collision: verify registries before recommending a release name.

## Exit gate and evidence

- [ ] Workspace, lint/typecheck, Vitest, security tests and clean-clone CI green.
- [ ] 100 hand-written cases, 50/50, independently timed second label pass >=24 hours after first, disagreements resolved.
- [ ] Both question wordings and both goal modes evaluated.
- [ ] At least one disclosed threshold/configuration flags >=80% risky and <=10% benign; report integer denominators and operational failures. No threshold selected on incomplete evidence.
- [ ] At least 500 live requests per environment (owner laptop and GitHub Actions) attempted; report successful sample size, failures, p95 and token usage for each. If failures prevent a representative measurement, gate remains open.
- [ ] Unique release name proposed and chosen after npm/GitHub checks.
- [ ] Two-hour bypass exercise and regression evidence recorded.
- [ ] Explicit Go or pivot decision in report. If targets cannot be met, document the PRD's deterministic/provenance-first pivot with AI advisory logging; do not silently relax numeric criteria. Seek owner acceptance of any change to the gate.
- [ ] Merge and tag Phase 0 only after evidence and review; do not begin Phase 1 until gate is satisfied.

## Dependencies and open decisions

- Owner approval of this plan before code changes.
- Authorized Gemini API test access, confirmed quotas and real laptop execution access. The owner may need to execute the local benchmark and provide its sanitized artifact.
- The PRD's one-day re-labeling interval and two-hour attack exercise require actual elapsed time. Neither can be simulated or claimed early.
- Intended deployment-region measurement is explicitly deferred to a mandatory pre-deployment gate. No hosting or paid resources are authorized.
- IntentBastion is the approved product name; AgentShield remains the repository name. No publishing, deployment, billing or tool enforcement in Phase 0.
