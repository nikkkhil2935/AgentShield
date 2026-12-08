# IntentBastion — Phase 1 implementation plan (planning draft)

Status: **DRAFT / BLOCKED BY PHASE 0**. Owner authorized preparation only on 2026-12-08. This document is not authorization to implement or merge Phase 1. Rebase/review this plan against the final Phase 0 report and copy it into the `phase-1` branch only after the amended Phase 0 gate passes and Phase 0 is merged/tagged. Obtain explicit approval of this plan per PRD section 31 before implementation.

Source of truth: [PRD](../PRD.md), especially sections 5, 6, 8–12, 23, 25–26 and 31. IntentBastion is the approved product name; the existing repository remains AgentShield. Local-first; no hosting, paid services, package publication or new Gemini requests are needed.

## 1. Deliverables and boundaries

Implement FR-01 (Action normalization), FR-02 (YAML policy and deterministic verdicts), FR-03 (policy validation and unit-test CLI), plus canonical action hashing, immutable argument snapshots, and three starter policies. Phase 1 is a pure local decision library: no actual tool invocation, no Gemini, no approval execution, no SDK interception, no MCP gateway, no database or dashboard. Phase 2 owns semantic detectors and shell/SQL/path/URL parsers; Phase 3 owns the live judge. Missing downstream layers must not be represented as completed checks.

Proposed package boundaries: `packages/core` (Action/Decision schema, immutable JSON, hash, verdicts); `packages/policy` (schema, YAML parser, compiler, typed matchers, evaluator, explanations); `packages/cli` (init/validate/test/explain); `examples/policies` and `evals/phase1`. Keep the Phase 0 checks intact. Use strict TypeScript, pnpm, Zod per PRD, Node crypto, an audited YAML parser, Vitest; consider fast-check and a Vitest-compatible coverage provider after verifying versions, supported Node runtimes and audit results. Pin and commit dependencies; no dependencies introduced in this planning commit.

## 2. Proposed API and security contracts

- Preserve the PRD section 11 Action and Decision fields and tool classes (read, write, external, destructive, execute). Require nonempty bounded IDs, namespaced tool, valid timestamp, valid JSON arguments; reject unknown fields. Trusted application context supplies agent/session identity and optional goal. The tool registry determines class; an agent-supplied class is never authoritative. Unknown runtime tools take the unknown-tool fallback. Missing, mismatched or malformed trusted context must never produce Allow.
- Snapshot validated arguments before evaluating: accept only JSON-compatible data, reject cycles, functions, symbols, undefined, nonfinite numbers, unsupported object prototypes, accessors, proxies and excessive depth/size/entries. Use a null-prototype or equivalent safe representation; inspect own properties without invoking accessors; do not trust inherited keys. Freeze the copied tree, not merely the top level. Explicitly document the supported JSON input boundary, including duplicate JSON member rejection before parsing where textual input is accepted. Treat invalid values as non-Allow, without logging raw input.
- Canonical JSON follows RFC 8785/JCS semantics; hash SHA-256 over canonical JSON of exactly agentId, sessionId, tool, args as specified in PRD section 11. No incidental timestamps or action ID enter the digest. Stable key order, array order significant; reject unsupported numbers and invalid Unicode according to the canonicalization contract. Include a versioned, documented representation and cross-runtime golden vectors. Hashing is not authentication. Bind the returned internal snapshot to the digest for Phase 4 consumers; never execute tools in Phase 1.
- Decision remains `{verdict,reasons,actionHash,latencyMs}` for valid actions. Propose a separate discriminated invalid-action result with Block and no fabricated hash, or a typed error mapped to Block at the public evaluation boundary. Choose one during approval; no thrown exception may be converted to Allow. Reasons are stable codes and safe messages, not raw args. Include policy version in evaluation metadata; judge metadata is explicitly not applicable. Latency uses monotonic clock and is excluded from semantic determinism comparisons.

## 3. Policy semantics (proposed decisions requiring approval)

Preserve the PRD version:1, defaults.unknown_tool, defaults.judge_unavailable, tools and rules format. Strict Zod schemas; reject duplicate YAML keys and rule IDs, multiple documents, anchors/aliases, merge keys, explicit custom tags, unsafe object keys, unknown fields/operators/tool classes and unsupported versions. Validate rule references against the trusted tool registry at compile time; runtime unknown tools are distinct from policy typos. Bound file bytes, nesting, rules, tool count, matcher list lengths and string lengths; proposed initial budgets: 256 KiB policy, 64 KiB action arguments, depth 32, 1,000 rules, 1,000 tools, 100 items per matcher. Document limits, and test both sides of every boundary. No evaluation of expressions, arbitrary code, regex supplied by users, file/network references, or dynamic imports from YAML.

All matching rules combine by strictest verdict (Allow < Review < Block), regardless of rule order. To reconcile strict monotonicity with safe unmatched behavior, propose a trusted per-tool `default` field (extension to PRD sample), compiled into a baseline. Known tools without an explicit default use Review, except destructive/execute use Block; safe starter read tools can explicitly set Allow. Matching rules can only tighten baseline; default:allow is an intentional trusted policy configuration, never inferred from class. Adding rules alone cannot lower a verdict, including the first rule. Unknown tools have at least Review; reject policy defaults that try to make unknown tools Allow. Explicit default changes are not rule-addition operations. Require owner approval of this semantic extension before building; otherwise resolve the baseline/monotonicity tension in a revised plan.

Phase 1 matchers: exact namespaced tool, trusted tool class, trusted environment and bounded typed scalar/list comparisons on declared attributes. Match conditions within a rule are AND; list semantics are explicit membership. Recognize the PRD example fields `sql.statement` and `recipient.domain_not_in` as typed parser-derived attributes, but do not implement SQL or email parsing in this phase. Attributes must be supplied by trusted application or future parser context, never raw agent claims. Use a tri-state matcher result (match/no-match/unknown); missing, invalid or unavailable attributes produce an unknown check, not a false negative. For a potentially matching rule with unknown attributes, apply a safe floor (read/write/external at least Review; destructive/execute Block), and do not lower a possible Block rule. Rules ruled out by other known false conditions do not contribute. Unknown matcher names fail compilation. A failed policy load stops startup. Do not implement a fake AI-unavailable event: compile and test fallback-by-class configuration for future judge integration, not pretend the judge has run.

Canonicalize compiled policies internally, freeze snapshots, keep evaluations side-effect-free. Rule explanations report matched, not matched or unknown with stable reason codes and safe field names only, with a bounded output. Explicitly explain why a more permissive rule did not override a stricter baseline or rule.

## 4. Test-first implementation sequence

| Step | Scope | Required evidence before moving on |
| --- | --- | --- |
| 1A | Workspace boundaries, Action/Decision schemas, verdict ordering | Failing schema and trust-boundary tests, then passing tests |
| 1B | Canonical JSON, SHA-256, snapshots | Golden vectors, reorder invariance, mutation resistance, invalid JSON tests |
| 1C | YAML loading, Zod schema, registry, compile | Reject malformed input, unsafe YAML, duplicate rules, unknown references, excessive size |
| 1D | Matcher evaluator, defaults, strictest-wins, explanations | Table tests for every matcher/default, rule permutations and monotonicity properties, unknown attributes fail safely |
| 1E | CLI and starter policies | End-to-end local CLI tests, safe outputs/exit codes, all three starter policies validate and test |
| 1F | Coverage, fuzz/property tests, performance, adversarial exercise | Actual reports, regression CI, real two-hour exercise, all bypasses fixed or explicitly documented |
| 1G | Gate and release review | Phase 1 report, all criteria true, owner review before merge/tag |

Use small meaningful commits; add failing regression tests before fixes. Never weaken existing Phase 0 tests to pass Phase 1. Do not count repeated executions as separate tests. Verify new dependency compatibility/audit before locking.

## 5. CLI and starter policies

`shield init` creates a selected starter policy in the current directory and refuses overwrite by default. `shield validate` validates and compiles a policy, reports structured safe diagnostics. `shield test` loads local declarative fixtures containing fake actions, trusted context and expected verdict; exits nonzero on any mismatch or invalid fixture. `shield explain <action.json>` prints each rule considered, match outcome, safe reason, final verdict and action hash. Proposed exit codes: 0 success, 1 validation/test mismatch, 2 invocation/I/O error; explain's verdict is data, not proof of execution. No arbitrary code execution in policy tests or init template. CLI tests cover missing files, invalid JSON, invalid YAML, duplicate fields, unsafe overwrite, stable stdout/stderr and no credential echo.

Starter policies: coding agent (safe documented reads, review writes, block destructive/execute by default); support agent (known read tools, review writes/sends, block destructive/execute); data analyst (documented read-only queries only where tool class is trusted, review otherwise, block destructive/execute). Use synthetic tool names and explicit baseline defaults. No SQL parsing or actual read-only DB enforcement claimed until Phase 2 and the integration boundary.

## 6. Security tests and threats

- Malformed action/unknown tool/tool-class spoofing, missing or spoofed goal/session/identity, attacker-supplied parsed attributes, unknown matchers, conflicting rules, missing context and invalid policy. Assert no accidental Allow on any invalid input.
- Post-evaluation mutation, nested argument aliases, key-order/hash ambiguity, Unicode, negative zero, nonfinite numbers, accessors, proxies, prototype keys, cycles and bounds. Ensure no getter execution or unsafe property traversal.
- YAML duplicate keys, alias bombs, multiple documents, tag/merge-key abuse, unknown versions and extreme input. Use safe, bounded fixture sizes; no actual destructive operations.
- CLI fixture abuse, path/overwrite hazards, raw fake secret in error output. Tests inspect output and errors for fake secret placeholders; no real secrets or tools.
- Property tests: same inputs yield same verdict/reasons/hash (exclude latency); adding a rule to unchanged baseline never loosens verdict; permutations preserve verdict; hash stable under object key reorder, sensitive to supported semantic value changes, identity/tool changes. Document JSON equivalences such as -0/0 and identical numeric representations instead of demanding impossible distinctions.
- Security exercise: actual two hours actively testing against fake tools/fixtures, timestamp start/end and each attempt, outcome, reproducible regression or documented limitation; no artificial delay substituted for work. Report bypasses and boundaries (this library is not an enforcement choke point). No assertion of complete protection.

## 7. Performance and exit criteria

Measure end-to-end engine evaluation of valid raw Action plus trusted context against precompiled policy (validation, snapshot, canonicalization/hash, matching, aggregation and reason construction). Exclude policy compilation from the hot-path number, measure it separately. Use monotonic timing, warm-up, a fixed synthetic workload, disclosed Node/OS/CPU, policy/rule counts and input bytes. Proposed reference gate: 100-rule mixed workload and 1 KiB representative arguments, 10,000 post-warm-up calls, three runs, p95 <2 ms in each on a documented reference environment. Also measure 10/1,000-rule policies, deeply nested/near-limit inputs, invalid inputs and cold compilation; report actual p50/p95/p99 and failures. The reference workload is a proposed operationalization, not a relaxation of the PRD; agree on it before implementation. No favorable-only sample selection or dropped failures.

Required exit gate:

- [ ] Phase 0 amended gate passed and merge/tag verified; plan approved.
- [ ] FR-01/02/03 implemented and tested, all four CLI commands and three starter policies working.
- [ ] Engine branch coverage >=95% for core and policy production code (report per-file/per-package and combined; no exclusions that hide uncovered logic).
- [ ] No input crashes into Allow; table, property and adversarial tests pass, including immutable hash binding and verdict monotonicity.
- [ ] Engine p95 <2 ms for agreed reference workload; full benchmark outputs and stress cases reported.
- [ ] Clean-clone CI frozen install, lint, typecheck, test, test:security, coverage/performance gates and dependency audit pass; all earlier Phase 0 regressions green. `pnpm eval` begins Phase 3.
- [ ] Two-hour actual security exercise documented, known bypasses fixed or disclosed; no unresolved critical/high security issue.
- [ ] `docs/phases/1-report.md` records commands, outputs, CI links, actual counts, coverage, metrics, remaining limitations and every gate. Stop for review; merge/tag only when all gates pass.

## 8. Open decisions for explicit plan approval

1. Trusted per-tool default baseline and monotonic rule additions (section 3).
2. Invalid-action Block result with absent hash versus typed error mapped to Block.
3. Proposed input bounds and reference performance workload.
4. Dependency versions and canonicalization library selection after official documentation, compatibility and vulnerability checks at implementation time.

No Phase 1 implementation is started by this document. Existing Phase 0 blockers (owner laptop benchmark, timed second label pass, real two-hour adversarial review and final Go/Pivot) must be resolved first. No Phase 1 branch, release or cloud deployment is created.
