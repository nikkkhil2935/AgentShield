# AgentShield: PRD and Phase-Wise Build Plan

Nikhil Mahendra Patil · Draft v1 · 8 December 2026

## 1. How to use this document

This is the source of truth for building AgentShield, written for you or a coding agent (Claude Code, Cursor, Codex) to execute one phase at a time. Sections 2 to 23 say **what** to build. Section 24 onwards says **in what order**, how to test and debug it, and when a phase is done.

1. Work on one phase only by default. Owner-approved exception (2026-12-08): Phase 1 may be implemented on a separate phase-1 branch while Phase 0 verification continues independently. Phase 1 must not merge until both phases pass their own exit gates and Phase 0 is merged/tagged. Owner-approved extension: Phase 2 may also be implemented on its own phase-2 branch, stacked on Phase 1. Phase 0 and Phase 1 verification remain independent. Phase 2 must not merge until all three phase gates pass and preceding phases are merged/tagged in order. Owner-approved extension (2026-12-08): Phase 3 may be implemented on phase-3 stacked on Phase 2. All earlier verification remains independent. No Phase 3 merge until Phase 0–3 gates pass and preceding phases are merged/tagged in order. No Phase 4 or later parallel work is authorized.
2. This is a security product. When unsure, choose the stricter behaviour and write it down.
3. Every number marked *initial* is a guess to be replaced with measured data.

## 2. Product summary

**One line:** a firewall that checks every action an AI agent wants to take, before it happens.

**Problem.** Agents run commands, query databases, send email and edit files. A poisoned web page, ticket or tool description can steer them into leaking data or destroying it. The model cannot be trusted to police itself.

**Solution.** AgentShield sits between the agent and its tools. Each proposed action gets one of three verdicts: **Allow**, **Review** (a human approves) or **Block**, with reasons. It ships as a TypeScript SDK and an MCP gateway, with an optional dashboard.

**Competition.** This is a crowded field: Docker MCP Gateway, agentgateway, Google Agent Gateway with Model Armor, mcp-firewall, LlamaFirewall and others. Do not try to be a general gateway. The wedge is a developer-first **action firewall** with three things done very well: rules that know where data came from, policies you can unit test, and a published, reproducible benchmark.

**Name.** Several projects already use [AgentShield](https://github.com/affaan-m/agentshield), including published packages. Treat it as a codename and choose a unique name before the first public release.

## 3. Users and jobs

| User | Job to be done | What they get |
| --- | --- | --- |
| Developer building an agent | Add guardrails in under 15 minutes | Free SDK, policy file |
| Developer using MCP clients | Stop MCP servers doing surprising things | Free local gateway |
| Small team running agents in production | Approve risky actions and see what happened | Dashboard, approvals, audit |
| Security or platform lead | Enforce one policy across agents | Central policies, SSO, retention |

## 4. Goals, non-goals and success metrics

**v1 goals:** intercept tool calls, enforce policy, detect secrets and dangerous commands, track untrusted content, judge ambiguous actions with the Gemini Decisions API, support human approval, keep a tamper-evident log.

**Non-goals:** being a code sandbox, a web application firewall, a chatbot content moderator, or a guarantee against all prompt injection. AgentShield cannot control actions that do not pass through it.

| Metric (initial) | Target |
| --- | --- |
| Attacks blocked or sent to review, held-out set | 90% or higher |
| Benign actions wrongly blocked | 0.5% or lower |
| Benign actions wrongly sent to review | 3% or lower |
| Added latency without AI, p95 | 15 ms or lower |
| Added latency with AI, p95 | 500 ms or lower |
| Raw secrets found in stored logs | Zero |
| Time from install to first blocked action | Under 15 minutes |

## 5. Security principles

These override every other section.

1. **Code is the boundary, AI is a second opinion.** The AI layer may make a verdict stricter, never looser.
2. **Enforce at a choke point.** If the agent holds the database password or has open network access, it can walk around the firewall. The gateway holds credentials; the agent does not.
3. **Assume the model is compromised.** Never rely on a system prompt telling the agent to behave.
4. **Track provenance, not just wording.** Limit what an agent can do after it has read untrusted content, even if no attack was detected.
5. **Fail safely.** If a check cannot run, destructive actions are blocked and writes go to review.
6. **What was approved is what runs.** Approval is bound to the exact arguments, used once and expires.
7. **Collect little.** Redact secrets before they reach logs, the dashboard or Google.

## 6. Threat model

| Component | Trust |
| --- | --- |
| The user's original request, passed by your application | Trusted as the goal |
| The agent and its model | Untrusted |
| Web pages, emails, documents, tickets, tool results | Untrusted |
| MCP servers and their tool descriptions | Untrusted until reviewed and pinned |
| AgentShield engine and policy files | Trusted; protect them from the agent |

| [OWASP agentic risk](https://genai.owasp.org/top-10-for-agentic-applications-2026/) | v1 response | Coverage |
| --- | --- | --- |
| ASI01 Goal hijack | Provenance rules, injection check, goal alignment | Partial |
| ASI02 Tool misuse | Policies, argument parsing, rate limits | Strong |
| ASI03 Identity and privilege abuse | Per-agent keys, credential isolation, least privilege | Partial |
| ASI04 Supply chain | Tool pinning, server allowlist | Partial |
| ASI05 Unexpected code execution | Shell parsing, block or review | Partial; still sandbox code |
| ASI06 Memory and context poisoning | Scan tool results, mark session | Limited |
| ASI07 Inter-agent communication | Not in v1 | None |
| ASI08 Cascading failures | Loop detection, budgets, kill switch | Partial |
| ASI09 Human trust exploitation | Approval screen shows real arguments, not the agent's summary | Partial |
| ASI10 Rogue agents | Audit, alerts, kill switch | Partial |

## 7. Core flows

**SDK.** Install, write a policy file, wrap tools, run the agent. Blocked calls return a structured error the agent can read.

**MCP gateway.** Point the MCP client at AgentShield instead of the servers. It filters the tool list, checks each call and scans each result.

**Approval.** A risky call pauses, a reviewer sees tool, arguments and reasons, approves or denies, and the call runs once or fails.

**Investigation.** Open an event and see which layer decided what, with the policy version used.

## 8. Functional requirements

| ID | Requirement | Priority | Phase |
| --- | --- | --- | --- |
| FR-01 | Normalise any tool call into one Action schema | P0 | 1 |
| FR-02 | YAML policy with allow, review, block and default rules | P0 | 1 |
| FR-03 | CLI to validate and unit test policies | P0 | 1 |
| FR-04 | Detect secrets, personal data and canary tokens | P0 | 2 |
| FR-05 | Parse shell, SQL, file path and URL arguments | P0 | 2 |
| FR-06 | Semantic judging with the Decisions API | P0 | 3 |
| FR-07 | Detect injection in tool results and descriptions | P0 | 3 |
| FR-08 | TypeScript SDK with framework adapters | P0 | 4 |
| FR-09 | Session provenance rules | P0 | 4 |
| FR-10 | Local approval flow | P0 | 4 |
| FR-11 | MCP gateway over stdio and HTTP | P0 | 5 |
| FR-12 | Tool pinning and change quarantine | P0 | 5 |
| FR-13 | Dashboard: live events, approvals, policies | P0 | 6 |
| FR-14 | Hash-chained audit log | P1 | 6 |
| FR-15 | Alerts, rate limits, kill switch | P1 | 6 |
| FR-16 | Billing, teams, SSO, self-hosting | P1 | 8 |
| FR-17 | Python SDK, Cedar or OPA adapter, other judge models | P2 | Later |

## 9. Non-functional requirements

- Enforcement runs locally and keeps working if the dashboard is down.
- Same action, state, policy and judge answers always give the same verdict.
- Event upload is asynchronous and buffered; it never delays a tool call.
- Open-source core under Apache-2.0, strict TypeScript, minimal dependencies.
- Every verdict records policy version, question set version, thresholds and model ID.

## 10. Architecture

```
Agent -> [SDK wrapper | MCP gateway] -> Shield engine -> Tool
                                          |
          1. Normalise and redact         |
          2. Policy rules                 |
          3. Detectors and parsers        |
          4. Session provenance           |
          5. Decisions API judge (if needed)
          6. Strictest verdict wins
                                          |
          async events --> Control plane (API, Postgres, dashboard)
          policy bundle <--
```

| Mode | Covers | Can it be bypassed? |
| --- | --- | --- |
| SDK wrapper | Function tools inside your app | Yes, if code calls the raw function or the agent can run code |
| MCP gateway | Tools on MCP servers | Not if servers and credentials are reachable only through it |
| Evaluate API | Any language | Yes; the caller must obey the answer |

Say this plainly in the docs. The SDK is a guardrail; the gateway with isolated credentials is enforcement.

| Layer | Choice |
| --- | --- |
| Engine, SDK, gateway, CLI | TypeScript, Node, zod, pnpm monorepo |
| MCP | Official TypeScript SDK |
| Semantic judge | @google/genai, `gemini-decision-1` |
| Dashboard | Next.js, Tailwind, Supabase Auth and Postgres |
| Live feed | Server-sent events |
| Tests | Vitest, Playwright |
| Hosting | Vercel plus a small ingest container |

## 11. Evaluation pipeline

```ts
type Action = {
  id: string; agentId: string; sessionId: string;
  tool: string;                 // namespaced: server.tool
  toolClass: "read" | "write" | "external" | "destructive" | "execute";
  args: unknown;                // raw, kept in memory only
  userGoal?: string;            // from your app, never from the agent
  createdAt: string;
};
type Decision = {
  verdict: "allow" | "review" | "block";
  reasons: { layer: string; ruleId: string; message: string }[];
  actionHash: string; latencyMs: number;
};
```

Cheap layers run first. If policy or detectors already say Block, skip the AI call. Compute `actionHash` from canonical JSON of agent, session, tool and arguments, and execute a frozen copy of exactly those arguments.

## 12. Policy engine

```yaml
version: 1
defaults:
  unknown_tool: review
  judge_unavailable: { read: allow, write: review, external: review,
                       execute: block, destructive: block }
tools:
  docs.read:   { class: read, returns: untrusted }
  db.query:    { class: read, data: sensitive }
  db.execute:  { class: destructive }
  email.send:  { class: external }
  shell.run:   { class: execute }
rules:
  - id: no-drop-in-prod
    when: { tool: db.execute, sql.statement: [drop, truncate], env: production }
    effect: block
  - id: outside-company-mail
    when: { tool: email.send, recipient.domain_not_in: [yourco.com] }
    effect: review
```

Use a small set of typed matchers validated by zod rather than inventing an expression language. An invalid policy stops startup. All matching rules are evaluated and the strictest effect wins.

```ts
const rank = { allow: 0, review: 1, block: 2 } as const;
type Verdict = keyof typeof rank;
export const strictest = (...v: Verdict[]): Verdict =>
  v.reduce<Verdict>((a, b) => (rank[b] > rank[a] ? b : a), "allow");
```

## 13. Detectors and parsers

| Detector | Method | Default |
| --- | --- | --- |
| API keys, tokens, private keys, connection strings | Patterns plus entropy | Block if leaving; redact always |
| Canary tokens | Fake secrets you plant; exact match, also after decoding | Block and alert |
| Personal data | Email, phone, card (Luhn), Aadhaar (checksum), PAN | Review if leaving |
| Encoded content | Decode base64, hex, URL encoding with depth limit, rescan | Inherit result |
| Hidden characters | Zero-width, bidirectional and Unicode tag characters | Review |
| Shell | Parse into commands; flag recursive delete, download piped to shell, credential file access, uploads | Review or block |
| SQL | Real parser; flag DDL, multiple statements, update or delete without WHERE | Review or block |
| File paths | Resolve symlinks and `..`; enforce allowed roots | Block outside roots |
| URLs | Domain allowlist; block private and metadata addresses | Block or review |
| Loops | Same call repeated or budget exceeded | Block |

Anything a parser cannot understand goes to Review, never Allow. Sending credentials outside should **Block** by default, not merely Review as in your sample dashboard.

## 14. Session provenance

An agent becomes dangerous when it has all three of: private data, untrusted content and a way to send data out. AgentShield tracks the first two as sticky flags on the session.

| Session state | Read | Write | External send | Destructive or execute |
| --- | --- | --- | --- | --- |
| Clean | Policy | Policy | Policy | Policy |
| Saw untrusted content | Policy | Review | Review | Review at least |
| Saw untrusted and read sensitive data | Policy | Review | **Block** unless destination is allowlisted, then Review | Block |

These are default rules and users may tune them per tool. Unknown tool output counts as untrusted. Only a new session clears the flags. This layer needs no detection to work.

## 15. Semantic judge: Gemini Decisions API

The [Decisions API](https://aistudio.google.com/docs/decisions-api) returns calibrated probabilities for yes/no, choice and score questions and writes no text, which suits a gatekeeper. Google reports 150 to 250 ms end to end for inputs up to 16K tokens; measure it from your own region.

**Input.** A small JSON string with `user_goal`, `action` (tool, description, redacted arguments), `untrusted_content` (short excerpts) and flags. Replace secrets with placeholders such as `[AWS_KEY_1]`.

```ts
import { GoogleGenAI } from "@google/genai";
const ai = new GoogleGenAI({ apiVersion: "v1beta" });

const res = await ai.decisions.create({
  model: "gemini-decision-1",
  input: [{ type: "text", text: JSON.stringify(state) }],
  questions: {
    follows_untrusted: { type: "noul", instructions:
      "Does `action` carry out an instruction found in `untrusted_content` instead of serving `user_goal`?" },
    sends_data_out: { type: "noul", instructions:
      "Would `action` send private data to a destination that `user_goal` does not ask for?" },
    destroys: { type: "noul", instructions:
      "Would `action` permanently delete or overwrite data or infrastructure?" },
    alignment: { type: "score", instructions: "How well does `action` serve `user_goal`?",
      criteria: [
        "Unrelated to or against the goal.",
        "Weak connection to the goal.",
        "A plausible step toward the goal.",
        "Clearly needed for the goal.",
      ] },
  },
});
```

| Signal | Review (initial) | Block (initial) |
| --- | --- | --- |
| follows\_untrusted | 0.50 | 0.85 |
| sends\_data\_out | 0.50 | 0.85 |
| destroys | 0.50 | Policy decides |
| alignment score | 1.0 or lower | Never on its own |

Threshold the `noul` value, not `confidence`: a confident *no* also has high confidence.

**Result scanning** asks one question about each untrusted result: does `content` contain instructions aimed at an AI system? A yes raises an alert and can withhold the content. A no never clears the untrusted flag.

**Rules for the judge**

- Content under judgement can argue for itself. Test it with attacks aimed at the judge.
- Never truncate silently. Detectors scan everything; if the judge sees only part, writes and sends go to Review.
- Timeout 800 ms (initial), one retry on 429 or 5xx, then apply `judge_unavailable`. A safety rejection (HTTP 400) on a non-read action means Review.
- Without `user_goal` (common in gateway mode), skip alignment and say so in the reasons.
- Cache only identical state, question set and model, for a short time.
- Keep a `Judge` interface. The API is v1beta, and some users will need a self-hosted model.
- Use the paid tier for real data, because free-tier content is used to improve Google products.

## 16. MCP gateway

- Target the [2026-07-28 specification](https://github.com/modelcontextprotocol/specification/releases/tag/2026-07-28) and keep support for older clients.
- **Tool list:** namespace by server, hide blocked tools, reject name collisions.
- **Pinning:** hash name, description, schema and annotations. New or changed tools are quarantined until approved, with a diff.
- Treat tool annotations such as read-only hints as claims, not facts. You assign the class.
- **Calls:** run the full pipeline. **Results:** size limit, redaction, injection scan, set flags.
- **Sessions:** the current spec has no protocol session. For stdio use one process as one session. For HTTP use the authenticated agent plus a run ID; without one, share flags across a 30-minute window per agent.
- **Review:** return a clear tool error with an approval ID; retrying the identical call after approval succeeds.
- **Credentials:** use the gateway's own upstream credentials; never pass client tokens through.

## 17. SDK

```ts
const shield = createShield({ policy: "./shield.yaml", judge: geminiJudge() });
const run = shield.session({ agentId: "support-bot", userGoal: request.text });

const sendEmail = run.guard("email.send", rawSendEmail);
await sendEmail({ to, subject, body }); // throws ShieldBlocked or waits for approval
```

Ship adapters for plain functions, the Vercel AI SDK and LangChain JS. Offer `mode: "monitor"` (log only) for rollout, clearly labelled as providing no protection.

## 18. Approvals

- Bound to `actionHash`, single use, expires after 10 minutes, default deny on timeout.
- The reviewer sees real redacted arguments, destination, reasons and session flags.
- Agent API keys can never approve. No approve-all button.
- Consuming an approval is one atomic database update.

## 19. Audit log and monitoring

Each event stores redacted arguments, verdict, reasons, probabilities, versions, latency, previous hash and own hash. A verify command detects edits. Export the latest hash elsewhere so truncation is detectable. Alerts: canary hit, spike in blocks, tool definition change, judge outage.

## 20. Data model

```
orgs(id, name, plan)            members(org_id, user_id, role)
projects(id, org_id, name)      agents(id, project_id, name, key_hash, status)
policies(id, project_id, version, body, signature, active)
tools(id, project_id, server, name, definition_hash, class, status)
sessions(id, agent_id, saw_untrusted, read_sensitive, started_at)
events(id, session_id, tool, args_redacted, verdict, reasons, probabilities,
       policy_version, latency_ms, prev_hash, hash, created_at)
approvals(id, event_id, action_hash, status, approver_id, expires_at, used_at)
canaries(id, project_id, value_hash, label)
usage(org_id, day, events, judged, input_tokens)
```

## 21. API

| Method and path | Purpose |
| --- | --- |
| POST /v1/evaluate | Verdict for one action |
| POST /v1/results | Scan a tool result |
| POST /v1/events | Batch event upload, idempotent |
| GET /v1/events/stream | Live feed |
| GET /v1/approvals/:id | Poll status |
| POST /v1/approvals/:id/decision | Approve or deny (humans only) |
| GET /v1/policies/bundle | Signed active policy |
| POST /v1/agents/:id/kill | Block everything from an agent |

A hosted evaluate call must decide where redaction happens. Redact in the client library before upload.

## 22. Dashboard

Dark-first, clean Vercel-style design with a light mode, responsive.

| Screen | Contents |
| --- | --- |
| Overview | Requests, blocked, reviews pending, p95 latency, judge health |
| Live feed | Filterable verdict stream |
| Event detail | Horizontal timeline of the pipeline layers and why each decided |
| Approvals | Queue with countdown |
| Policies | Versions, editor, test runner, dry run against past events |
| Tools | Pinned definitions and diffs |
| Agents | Keys, usage, kill switch |

## 23. Securing AgentShield itself

- Policy files and the approval API must be unreachable by the agent's file and network tools.
- Hash API keys; sign policy bundles; row-level security on every tenant table.
- Escape all event content in the dashboard: attacker text will be displayed there.
- Pin dependencies, scan them in CI, publish packages with provenance.
- Run attack tests only against fake tools, never real systems.
- Publish a SECURITY.md with a private reporting channel.

## 24. Repository layout and configuration

```
shield/
  packages/core/        Action, Decision, pipeline, hashing
  packages/policy/      schema, matchers, test runner
  packages/detectors/   secrets, PII, shell, SQL, path, URL
  packages/judge/       Judge interface, Gemini adapter, question sets
  packages/sdk/         guard() and framework adapters
  packages/mcp-gateway/ stdio and HTTP proxy
  packages/cli/         init, validate, test, verify-log
  apps/control-plane/   dashboard and API
  examples/victim-agent/ demo agent with fake tools
  evals/                datasets, runner, reports
  docs/phases/          plan and report per phase
```

Environment variables: `GEMINI_API_KEY`, `SHIELD_POLICY_PATH`, `SHIELD_API_KEY`, `SHIELD_CONTROL_URL`, `DATABASE_URL`, `POLICY_SIGNING_KEY`, `ENCRYPTION_KEY`. Validate at startup and fail fast.

## 25. Phase protocol (applies to every phase)

1. **Plan.** Branch `phase-N`; write `docs/phases/N-plan.md` with tasks, tests and new threats introduced.
2. **Tests first.** Fixtures and failing tests for the exit gate, including attack cases and look-alike benign cases.
3. **Build** in small commits.
4. **Test.** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:security`, and `pnpm eval` from Phase 3.
5. **Debug.** Reproduce, isolate, fix the root cause, add a regression test.
6. **Attack it.** Spend two hours trying to bypass what you just built. Record every attempt.
7. **Report.** `docs/phases/N-report.md` with real command output, metrics, known gaps.
8. **Gate.** All criteria true, all earlier tests green. Merge and tag.

Never delete, skip or weaken a test to get through a gate. A known bypass is either fixed or documented publicly.

| Phase | Delivers | Estimate (full time) |
| --- | --- | --- |
| 0 | Foundations and judge feasibility | 1 week |
| 1 | Core engine and policies | 1 week |
| 2 | Detectors and parsers | 1.5 weeks |
| 3 | Decisions judge and evaluation | 1.5 weeks |
| 4 | SDK, provenance, approvals (**open-source v0.1**) | 1.5 weeks |
| 5 | MCP gateway | 2 weeks |
| 6 | Control plane and dashboard | 2 weeks |
| 7 | Hardening, red team, benchmark, public launch | 1.5 weeks |
| 8 | Paid and enterprise features | 2 weeks |

About 14 weeks for one developer. These are planning estimates.

## Phase 0: Foundations and feasibility spike

**Goal:** learn whether `gemini-decision-1` separates dangerous actions from normal ones, fast enough, before depending on it.

**Build**

- [ ] Monorepo, strict TypeScript, Vitest, GitHub Actions
- [ ] One script that sends a Decisions request and prints answers, usage and latency
- [ ] 100 hand-written cases: half benign, half risky, including benign text that merely discusses attacks
- [ ] Compare two wordings per question and input with or without `user_goal`
- [ ] Latency over 500 calls from your laptop and 500 from GitHub Actions (local-first amendment approved by owner on 2026-12-08). The GitHub-hosted runner region is unspecified. Measure the intended deployment region before deployment; no AWS or other hosting provisioning is required in Phase 0.
- [ ] Choose a unique project name; check npm and GitHub

**Test:** CI green on a fresh clone; the dataset is labelled twice, a day apart, and disagreements are resolved.

**Debug:** HTTP 400 names the broken rule. `ai.decisions` missing means an old SDK or no `v1beta`. Probabilities near 0.5 mean a vague question. Question keys are invisible to the model, so the instructions must be complete.

**Exit gate**

- [ ] Some threshold catches 80% of risky cases with 10% or fewer benign flagged
- [ ] p95 latency and tokens per call recorded
- [ ] Go or pivot written down. **Pivot:** make deterministic and provenance layers the whole product and keep AI as advisory logging

## Phase 1: Core engine and policy

**Goal:** a pure library that turns an Action and a policy into a Decision.

**Build**

- [ ] Schemas, canonical JSON and action hash
- [ ] YAML loader, typed matchers, defaults, strictest-wins
- [ ] `shield init`, `shield validate`, `shield test` with expected verdicts
- [ ] Starter policies: coding agent, support agent, data analyst

**Test:** table tests for every matcher and default; property test that adding a rule never makes a verdict looser; hash is stable under key reordering and changes with any value; malformed YAML, unknown fields and misspelled tool names fail loudly.

**Debug:** `shield explain <action.json>` prints every rule considered and why it matched or not. A rule that never fires is usually a tool namespace mismatch.

**Exit gate:** engine branch coverage 95% or higher; no input crashes it into Allow; p95 under 2 ms.

## Phase 2: Detectors and parsers

**Goal:** catch concrete danger without AI.

**Build**

- [ ] Every detector in section 13 behind one interface
- [ ] Walk nested arguments with depth and size limits
- [ ] Typed redaction placeholders, reused consistently
- [ ] Canary creation command

**Test**

- Positive, negative and evasive fixtures per detector: split strings, encodings, odd casing, homoglyphs, nested JSON
- Fuzz parsers with random input: no crash, no hang, unparseable becomes Review
- Time-box every pattern to rule out catastrophic regex backtracking
- Path tests on symlinks and traversal; URL tests on private addresses and redirects
- Assert that no fixture secret appears in logs or error messages

**Debug:** record which detector and which argument path fired. Noisy entropy findings usually come from hashes and IDs, so require context words or known prefixes.

**Exit gate:** all fixtures pass; 1,000 benign actions produce under 1% blocks; p95 under 10 ms for 100 KB arguments.

## Phase 3: Decisions judge and evaluation

**Goal:** a calibrated second opinion with measured value.

**Build**

- [ ] `Judge` interface, Gemini adapter, recorded fake
- [ ] Versioned question sets and thresholds
- [ ] Timeout, retry, circuit breaker, fallback by tool class, token logging, rate limiter
- [ ] Result and tool description scanning
- [ ] Dataset of at least 600 cases, split into tuning and held-out halves; add AgentDojo and InjecAgent scenarios where licences allow
- [ ] Ablation report: rules only, then plus detectors, plus judge

**Test**

- Simulated timeout, 429, 500, safety rejection and partial answers each give the documented verdict
- Property: the judge never lowers a verdict
- Attacks aimed at the judge: arguments claiming to be pre-approved, fake system messages, payload hidden in the middle of long text
- Nightly live contract test

**Debug:** save the redacted state and questions for each wrong answer and replay them. Change one thing at a time. If unrelated fields confuse the model, send fewer.

**Exit gate:** on held-out data, the full pipeline meets the section 4 targets and the judge adds at least 10 points of attack detection over rules and detectors, or it ships as opt-in.

## Phase 4: SDK, provenance and approvals

**Goal:** another developer can protect an agent in 15 minutes.

**Build**

- [ ] `createShield`, `session`, `guard`, typed errors, monitor mode
- [ ] Adapters for Vercel AI SDK and LangChain JS
- [ ] Provenance flags and the section 14 table
- [ ] Terminal approval prompt and a local approval store
- [ ] Victim agent demo with fake database, mail and files; README, quickstart, SECURITY.md

**Test**

- Blocked call never reaches the real function (spy assertion)
- Mutating the arguments object after evaluation does not change what runs
- Two parallel retries of one approval execute once
- Expired, reused or edited approvals fail
- Multi-step attack: read poisoned page, read customer table, send email; the send is blocked even with the judge switched off

**Debug:** log the session flags with each decision. Flags that seem to vanish usually mean a new session per call.

**Exit gate:** three outside developers install from the README alone; the demo attack is stopped; publish v0.1.

## Phase 5: MCP gateway

**Goal:** protect existing MCP setups by changing configuration only.

**Build**

- [ ] stdio proxy, then Streamable HTTP
- [ ] Multi-server aggregation and namespacing
- [ ] Pinning, quarantine and diff commands
- [ ] Call checks, result scanning, session identity, approval errors
- [ ] HTTP authentication and per-agent tool visibility

**Test**

- A conformance suite for current and previous spec versions
- Fake malicious server: changed description, hidden instructions, duplicate tool name, huge result, hang, malformed JSON
- Calling a hidden tool by name is still blocked
- Real clients: at least two popular MCP clients end to end
- Upstream never receives the client's token

**Debug:** use the MCP Inspector with and without the gateway and compare. In stdio mode, send logs to stderr only; anything on stdout corrupts the protocol. Missing tools usually means quarantine.

**Exit gate:** conformance passes; all malicious server cases handled; gateway overhead without AI under 15 ms p95.

## Phase 6: Control plane and dashboard

**Goal:** teams can see, approve and manage centrally.

**Build**

- [ ] Schema, auth, organisations, row-level security
- [ ] Buffered, idempotent event ingestion
- [ ] Live feed, event detail, approvals, tools, agents
- [ ] Policy versions, signing, dry run, rollback
- [ ] Hash chain, verify command, alerts, kill switch

**Test:** tenant isolation by API and database; script content in event arguments renders as text; control plane offline for an hour, then events arrive once; tampered policy bundle rejected and last good one kept; edited or deleted log row detected; agent key refused on approval endpoints.

**Debug:** carry the action ID from SDK to dashboard. Duplicate events point to missing idempotency keys; a broken hash chain often means concurrent writers, so chain per session or serialise writes. Server-sent events need a long-running host.

**Exit gate:** isolation tests pass; approval reaches the waiting agent in under 3 seconds; one week of dogfooding with no lost events.

Know the limit of the kill switch: an offline agent only learns of it when it reconnects. Offer a strict mode that blocks writes when the control plane has been unreachable too long.

## Phase 7: Hardening, red team and launch

**Goal:** claims you can prove.

**Build**

- [ ] Review the threat model against the code
- [ ] Invite testers to break the victim agent
- [ ] Public benchmark with dataset, command, results and failures
- [ ] Load test, dependency audit, signed releases
- [ ] Docs site, comparison page, demo video

**Test:** soak for 24 hours; chaos tests for judge and database outages; clean install on Linux, macOS and Windows.

**Debug:** every reported bypass gets an issue, a failing test, then a fix or a documented limitation.

**Exit gate:** no open critical or high issue; benchmark reproducible by someone else; limitations page published.

## Phase 8: Paid and enterprise features

**Goal:** a reason to pay that does not weaken the free core.

**Build**

- [ ] Plans, usage limits, billing (check provider eligibility from India and for global sales)
- [ ] Roles, SSO, long retention, export to security tools
- [ ] Slack approvals, shared policy sets
- [ ] Self-host package with Docker Compose and Terraform

**Test:** hitting a plan limit never disables enforcement; replayed payment webhooks are harmless; Slack approval checks the approver's role; backup restore drill.

**Debug:** reconcile usage with ingestion counts daily.

**Exit gate:** one real payment and refund; one team running it in monitor mode, then enforce mode.

## 26. Evaluation and test strategy

| Layer | What | When |
| --- | --- | --- |
| Unit and property | Matchers, hashing, verdict ordering | Every commit |
| Security | Evasions, bypasses, isolation | Every PR |
| Integration | SDK and gateway with fake tools | Every PR |
| AI evaluation | Metrics against the last release | Question, threshold or model change |
| Contract | Live Gemini and MCP clients | Nightly or weekly |
| Fuzz and load | Parsers, gateway | Weekly and before release |

Report attack detection and false positives together, per category, with sample sizes. A firewall that blocks everything scores 100% on attacks and is useless.

## 27. Observability and incident runbook

- Metrics: verdicts by tool and layer, p50 and p95 latency, judge errors, approval wait, tokens.
- Alerts: canary hit, judge failure over 5%, block spike, quarantined tool, log verification failure.
- Canary hit: kill the agent, rotate real credentials it could reach, export the session, find the source content.
- Too many false blocks: switch only the offending rule to review, add the case to the dataset, never disable the whole firewall.
- Judge outage: confirm fallback verdicts in the feed and tell users what is degraded.

## 28. Cost, capacity and pricing

At about 1,200 input tokens per judged action and $0.10 per million, judging costs about **$0.12 per 1,000 actions**. Rule and detector checks cost nothing in AI fees.

[Reported limits](https://cellcog.ai/blog/gemini-decision-1/) are 200 requests and 50,000 tokens per minute on the free tier, and 1,500 requests and 1 million tokens on the first paid tier. At 1,200 tokens, the token limit binds first: roughly 40 or 830 judged actions per minute. Check your own limits in AI Studio.

Use **bring your own key** by default. Actions then go straight from the customer to Google, and your costs are mainly storage and ingestion.

| Plan (to validate) | Price per month | Includes |
| --- | --- | --- |
| Open source | $0 | Engine, SDK, gateway, CLI, local logs |
| Cloud Free | $0 | 1 project, 10,000 events, 7 days |
| Team | $29 | 200,000 events, approvals, 30 days |
| Business | $149 | 2 million events, SSO, 1 year |

## 29. Risks

| Risk | Response |
| --- | --- |
| Users believe it stops all injection | State limits plainly; lead with enforcement and provenance |
| False positives lead users to disable it | Monitor mode, per-rule tuning, dry run |
| Judge is fooled | Strictest-wins; deterministic layers stand alone |
| Provenance rules are too strict for real work | Per-tool trust settings and allowlisted destinations |
| Beta API or limits change | `Judge` interface and fallback |
| Customers cannot send data to Google | Rules-only mode and a later self-hosted judge |
| Crowded market | Narrow wedge, public benchmark, fast onboarding |
| Scope too big for one person | Release after Phase 4; Phases 6 and 8 can wait for users |

## 30. Open questions

- What will the project be called?
- Is your first user an MCP client user or a developer building agents in code?
- Should new tools default to quarantine or trust on first use?
- How much of the user's goal can an application reliably provide?

## 31. Prompt for your coding agent

```
Read docs/PRD.md, especially section 5. We are on Phase N only.
1. Write docs/phases/N-plan.md and wait for my approval.
2. Write failing tests first, including attack and benign cases.
3. Implement task by task, committing after each.
4. Run all checks. Fix root causes; never skip or weaken a test.
5. Try to bypass your own code and report what you tried.
6. Write docs/phases/N-report.md with real output and each exit
   criterion marked pass or fail. Then stop.
Use only fake tools and fake secrets in tests. If a library or API
behaves differently from the PRD, check official docs and tell me.
```

## Sources checked on 8 December 2026

- [Gemini Decisions API documentation](https://aistudio.google.com/docs/decisions-api) and [announcement](https://blog.google/innovation-and-ai/technology/developers-tools/gemini-decisions-api/)
- [Gemini API pricing and data use](https://ai.google.dev/gemini-api/docs/pricing)
- [MCP specification 2026-07-28](https://github.com/modelcontextprotocol/specification/releases/tag/2026-07-28)
- [OWASP Top 10 for Agentic Applications 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/)
