# IntentBastion Phase 2 — Detectors and parsers

Status: owner approved parallel development and preparation of this plan on 2026-12-08. Stacked on phase-1; no merge until Phase 0, 1 and 2 gates pass, preceding phases merged/tagged in order, and final integrated CI passes. No Phase 3 work or deployment. Source: PRD sections 5, 11, 13, 23, 25–26 and 31.

## Scope and threat model
Implement FR-04 and FR-05, plus repeat/budget detection, bounded nested scanning, redaction and canary CLI. A scanner can tighten but never loosen an upstream verdict. No tools are executed. Secret values are memory-only, and diagnostics contain fixed detector IDs, severity and structural numeric argument paths rather than user keys/raw values. Do not send data to any provider. Parser configuration, paths, roots, destination resolution, tool class, action identity and repeat counters are trusted application inputs, never agent claims. Phase 4/5 must provide authenticated identity, enforce tool execution on the exact checked arguments, pin checked DNS results and redirects, and eliminate filesystem TOCTOU races at the actual execution boundary. Phase 2 is not a sandbox or network proxy.

## Implementation sequence
1. Write positive, negative and evasive tests before implementation. Preserve Phase 0/1 tests.
2. One detector interface returning safe findings, redacted JSON and stricter verdict. Scan keys/values, nested arrays/objects, contiguous split strings, known credential prefixes/private keys/connection strings and contextual entropy, email/phone/card Luhn/Aadhaar Verhoeff/PAN, fake canary exact matches, zero-width/bidi/tags, bounded decoding (base64, hex, URL) and normalization. Reuse typed placeholders within a scan; encoded/ambiguous source is redacted as a whole when sensitive. No raw secrets in diagnostic output. Bound byte/depth/entry/decoding/finding budgets, fail closed on exhaustion. Use the Phase 1 JSON snapshot helper with an explicit 128 KiB detector input limit; the Phase 1 normalization cap remains 64 KiB, so 100 KB detector benchmarks are standalone, not proof the whole pipeline accepts that size.
3. Implement shell and SQL parsing with audited libraries, conservative allow subset, unparseable/unsupported operations Review. Shell parser does not execute expansions; opaque syntax, substitutions, pipelines and unknown commands cannot Allow. SQL dialect explicitly PostgreSQL, inspect AST, restrict supported forms, flag DDL/multi-statements and unsafe writes. Use trusted per-tool argument routing; no heuristic guessing of whether ordinary text is a command.
4. File path detector resolves roots and existing target symlinks; missing/inaccessible targets Review, outside roots Block. No file content reads. URL detector only HTTP(S), exact host allowlist, private/metadata address rejection, all resolved addresses checked, missing trusted resolution Review, redirects separately revalidated. No network access. Conservative nonpublic IPv6 handling. Require execution-side DNS pinning and path-race controls later.
5. Session-local bounded repetition and call-budget guard; no claim of persistent/distributed enforcement. Canary creation CLI writes a random fake token to stdout only by explicit command; no provider calls or automatic persistence.
6. Add deterministic synthetic 1,000 benign fixtures, parser fuzz tests, measured 100 KB benchmark (p95 <10 ms), regression CI with prior phase coverage/performance retained. Use actual output for report. Time-box parser fuzz runs; bound input before calling third-party parsers; review remaining complexity limitations. A true two-hour adversarial exercise is required; automated tests alone do not satisfy it.

## Exit criteria
- Every section 13 detector implemented and positive/negative/evasive tests passing; report limitations.
- Unparseable becomes at least Review; no malformed input produces an accidental Allow.
- Under 1% Block among 1,000 distinct benign synthetic actions; disclose Review and Allow separately.
- Measured p95 <10 ms for 100 KB detector input; disclose configuration, sample count, hardware, failures and scope.
- No fixture secret in redacted diagnostic output; real two-hour security exercise documented, no unresolved critical/high findings.
- Frozen install, lint, typecheck, security tests, prior phase coverage and performance, dependency audit pass.
- Complete 2-report with actual output. Preceding gates and merge/tag order remain required.
