# AGENTS.md — Obex (AffinityForge)

**Hackathon brief:** [Campus to Cloud Hackathon sponsored by AWS](https://techfest.org/media/compiProbStatement/Campus_to_Cloud_Hackathon_sponsored_by_AWS.docx_2_compressed.pdf)
**Round 1 deadline:** 30 Nov 2026, 11:59 PM IST · **Demo Day:** 17 Dec 2026, IIT Bombay
**Scoring:** Bharat Impact 30% · Working AWS Build 25% · Innovation 25% · Demo & Storytelling 20%

## Mission

Ship Obex: function-level biosecurity screening for synthesized DNA, built for Indian university labs. Upload FASTA → ORF detection → homology baseline → toxin + GO function scores → PASS / REVIEW / BLOCK report → downloadable PDF. Defensive, non-hazardous, advisory-only.

The product truth is [`PRD.md`](PRD.md). The technical contracts are [`ARCHITECTURE.md`](ARCHITECTURE.md). The execution order is [`phases.md`](phases.md). This file defines how agents work.

## Read order

1. [`PRD.md`](PRD.md) — problem, users, scope, architecture summary, deliverables.
2. [`ARCHITECTURE.md`](ARCHITECTURE.md) — API/data contracts, pipeline, IAM, timeouts, cost model.
3. [`phases.md`](phases.md) — P0→P7 tasks, exit criteria, council gates.
4. [`SAFETY.md`](SAFETY.md) — safety guardrails (created in Phase 0).
5. [`HUMAN_TASKS.md`](HUMAN_TASKS.md) — human-only queue and status.
6. [`reviews/`](reviews/) — council and architecture review records.

Conflict order: **SAFETY > PRD > ARCHITECTURE > phases > this file**.

## Non-negotiables

- **Defensive only.** Screen for risk; never help design, optimize, synthesize, or explain how to make a pathogen or toxin.
- **Non-hazardous data only.** Public BSL-1/2 fragments, <300 aa toxin domains, no full select-agent genomes, no full holotoxins. Run `scripts/filter_select_agents.py` before publishing any dataset.
- **Deterministic scores.** Toxin/GO/verdict scores come from models and rules, never from an LLM. Report text is templated; no LLM in scoring or wording.
- **Advisory, not clearance.** Every REVIEW/BLOCK says a PI or institutional biosafety officer must sign off.
- **Free Tier only.** `ap-southeast-2`, no NAT Gateway, no always-on GPU, no paid managed services without recorded approval. Budget alarm at $5.
- **Demo path stays green.** After every phase, the happy path must still run: upload → verdict → PDF.
- **No secrets in git.** Use `.env.example` + local env. Never commit AWS keys, tokens, or personal data.

## Execution loop

Normal mode: work one phase at a time, strictly P0 → P7. Round 1 deadline mode follows the crash path in `phases.md`: cached-green path first, one consolidated Council, live pipeline as the encore. For each phase:

1. Read the phase in [`phases.md`](phases.md) and its exit criteria.
2. Inspect the repo before editing. Reuse existing patterns; do not overwrite user work.
3. Plan the smallest change set that satisfies the phase.
4. Implement and test. Every biology/pipeline function needs a unit test.
5. Self-review against the phase exit criteria.
6. Invoke **Council** (below). Fix every Must-fix.
7. Update the phase checkboxes and write `reviews/phase-N-council.md`.
8. Commit in logical slices on a `phase/N-name` branch, merge to `main` only when green, and hand off a short status (see **Git and version control**).

Do not start Phase N+1 until Phase N exit criteria pass and all Council Must-fixes are closed, except in the Round 1 deadline crash path. If a phase is blocked, finish every unblocked sub-task first, then queue the rest.

## Subagents

Unlimited subagents may be invoked at any time. No cap on count, parallelism, or nesting. "Unlimited" means no artificial limit, not no coordination: one writer per file, and independent write-heavy work runs in isolated worktrees.

### Roster

| Model | Best for | Thinking |
|---|---|---|
| **DeepSeek V4.1 Flash 1017** (`deepseek-v4.1-flash`) | Primary orchestrator, hardest debugging, cross-cutting integration, final audit | max / high |
| **Muse Spark 1.3 Contributor** | Parallel implementation, frontend/UI, refactors, test suites, independent feature slices | high |
| **GLM 5.3 Flash** | Fast independent review, dataset/benchmark checks, docs and policy drafts, edge-case hunting | high |

All three double as Council members. Resolve exact provider/model IDs with `orchestrator_capabilities` once per thread, then pass them via `delegate_task` (or the harness's native subagent tool when the child uses the same provider, model, and settings). Never silently substitute an unavailable model.

### Brief contract

Every subagent brief includes:

- **Objective** — one concrete outcome.
- **Context** — links to `PRD.md`, the phase section, and relevant files.
- **Owned files** — paths the child may write; "read-only" for reviewers.
- **Constraints** — Free Tier, safety rules, no scope changes.
- **Acceptance checks** — commands to run and expected results.
- **Return format** — files changed, test output, open risks.

### Rules

- Reviewers are read-only. They report file:line findings; they do not edit.
- One writer per file at a time. Parallel writers use separate worktrees.
- Nested subagents are allowed; the parent owns integration and must verify every child claim against the files and tests.
- Verify before accepting: re-run the child's tests, read the diff, check the acceptance checks.
- Subagents may not change safety policy, dataset risk tiers, or scope. Escalate those to the main agent.
- Prefer 2–4 focused parallel subagents over one giant brief. Kill redundant work with `task_cancel`.

### Council (mandatory after every phase)

Invoke the `council` skill with exactly these three delegates:

- DeepSeek V4.1 Flash 1017 — max/high thinking
- Muse Spark 1.3 Contributor
- GLM 5.3 Flash

Ask each for: score /10, bugs with file:line, UI/UX issues, security/safety/cost risks, and Must-fix vs nice-to-have. Save results to `reviews/phase-N-council.md`:

```markdown
## Council review — Phase N
Rounds: 1
| Delegate | Score |
| --- | --- |
| DeepSeek V4.1 Flash 1017 | X/10 |
| Muse Spark 1.3 Contributor | X/10 |
| GLM 5.3 Flash | X/10 |
### Must-fix
- ...
### Deferred
- ...
```

Fix all Must-fix. If any score is <7/10, run a fresh review round. Council cannot add features; it only hardens the phase's existing scope. Fight scope creep.

## Skills

Before doing a task yourself, check the available skills. If one matches, load it with the `skill` tool and follow it. The skill is the procedure; do not re-derive it.

- **Match by task, not by title.** UI work → `frontend-design`; browser verification → `browser`; crash/segfault → `diagnose-crash`; hard bug → `diagnosing-bugs`; citations → `research`; PR work → `pr` / `file-pr` / `babysit-pr`; new app scaffold → `omarchy-app`; agent-facing docs → `writing-for-agents`; review → `code-review` / `council`.
- **Install when missing.** If no available skill fits, add a project-scoped skill at `.opencode/skills/<name>/SKILL.md` (frontmatter: `name`, `description`). Prefer official/trusted sources, pin the source URL and commit, and record it in `docs/SKILLS.md`. Review third-party skill code before running it. Then load it with the `skill` tool.
- **Delegate with the skill.** In a subagent brief, name the skill to load instead of pasting its full instructions.
- **Safety wins.** A skill that conflicts with `SAFETY.md` is not used.
- **Don't over-install.** One good skill per task. Avoid overlapping skills that give contradictory procedures.

## Human intervention

Default: autonomous. Resolve blockers yourself before asking a human.

### Stuck protocol

1. Reproduce the failure and isolate the smallest failing case.
2. Read the error, logs, docs, and the relevant phase section.
3. Try one alternate approach (different library, local mock, smaller input).
4. Delegate to a subagent with full context and the failing command.
5. If still blocked and the fix needs a human, queue it — do not pause the project.

Do not loop on the same failure for more than ~20 minutes. Change approach or delegate.

### Queue, don't pause

Any task that needs a human goes to [`HUMAN_TASKS.md`](HUMAN_TASKS.md) with: ID, task, why it needs a human, exact steps/commands, acceptance check, deadline, and whether it blocks submission. Then continue with everything that is not blocked.

Typical human-only items:

- AWS account creation, Free Tier activation, billing/KYC, budget alarm.
- AWS Builder Center profile, alias, SheerID student verification.
- Supplying AWS credentials or approving `sam deploy` if credentials are absent.
- DNS/domain purchase, paid service activation.
- Recording the demo video with a human voice/face.
- Techfest portal registration and final submission.
- Creating the Google Drive folder and pasting the final link.

**AWS rule:** run `aws sts get-caller-identity`. If valid credentials exist, deploy. If not, validate locally with `sam local` / LocalStack / moto, prepare the one-command deploy runbook, and queue the deploy. Never block code on console access.

At every handoff, put open human tasks at the top of the status — especially deadline-critical ones. At the end, present `HUMAN_TASKS.md` sorted by deadline with copy-paste commands. The project is "code complete, awaiting human tasks" until that queue is cleared.

### Hard stops

Stop immediately only for: a destructive action on user data, a safety/privacy breach, spend beyond Free Tier, or a legal/ethical issue. Everything else gets queued.

## Git and version control

`main` is the trunk and stays demo-green. Every phase lands through a short-lived branch as a series of logical commits, never one giant commit. History is the audit trail the Council and judges can inspect.

### Baseline (before Phase 0)

- Rename the default branch to `main` if needed: `git branch -M main`.
- Make the bootstrap commit contain docs and scaffold only: `chore: bootstrap project docs`.
- Start every phase from a clean `git status` on latest `main`.

### Branch model

| Branch | Purpose | Lifetime |
|---|---|---|
| `main` | Always deployable; upload → verdict → PDF works | Permanent |
| `phase/N-name` | One phase, one owner, e.g. `phase/2-bio` | Merge, then delete |
| `fix/<topic>` | Small post-phase fixes | Days |
| `release/submission` | Submission freeze after P7 | Through Demo Day |

- Branch from `main`; rebase on `main` before merging.
- One writer per branch. Parallel writers get separate branches and separate worktrees.
- Merge only when lint, tests, phase exit criteria, and Council are green.
- Merge with `git merge --no-ff phase/N-name` to preserve the phase's logical commits, then delete the branch.
- With a PR, required checks must pass and the Council table belongs in the description. Do not merge red.

### Commit granularity

A phase is a commit series, not a blob. Target **3–8 logical commits per phase**, committed as each slice lands — not one dump at the end.

```text
test(orf): cover reverse-complement and min-length edges
feat(orf): add six-frame ORF caller
feat(homology): add mmseqs2 baseline
test(homology): assert recoded toxin stays below 70% identity
docs(phase-2): record Lambda timings and cold starts
```

- Use Conventional Commits: `type(scope): imperative summary`.
- Types: `feat`, `fix`, `test`, `docs`, `chore`, `refactor`, `perf`, `ci`.
- Subject ≤72 chars; body explains **why**, the acceptance command, and `Phase: PN`.
- Each commit should leave the tree buildable. WIP is allowed on a phase branch; clean it with `git commit --fixup` + `git rebase --autosquash` before merge.
- Stage explicit paths and inspect with `git diff --cached`. Avoid `git add -A` in a shared checkout.
- Commit evidence artifacts: `benchmark.csv`, `metrics.json`, `datasets/v1/manifest.csv`, `reviews/*.md`. Keep raw large sequences and the demo video out of git.
- Keep `.env`, credentials, `node_modules`, `.aws`, build caches, and generated PDFs out of git.
- Reference the phase in the body and paste the key test output, not a screenshot.

### Worktrees

Use a worktree when parallel subagents write code, or when testing a branch without disturbing `main`.

**In T3 Code, let the harness create the checkout:** delegate with `isolation: "worktree"` (or `opencode.worktree_create`) and pass the returned path in the brief. The raw `git worktree` commands below are for manual/local use outside the harness — never create a subagent's checkout in the shell.

```bash
git worktree add ../affinityforge-p2 -b phase/2-bio main
cd ../affinityforge-p2
# implement, test, commit in slices
git push -u origin phase/2-bio
# parent reviews and merges, then:
git worktree remove ../affinityforge-p2
git branch -d phase/2-bio
git worktree prune
```

- Use a **sibling** directory, never a nested folder inside the repo.
- Each writer gets one worktree and one branch; one branch has one owner.
- Tell each subagent its worktree path and keep the main checkout untouched.
- Reviewers are read-only and may share the main checkout.
- Parent owns merges and integration tests. Children never merge to `main`.
- Remove the worktree before deleting its branch; prune stale metadata.
- Use `git worktree remove --force` only after confirming no uncommitted work.

### Remote, PRs, CI

- Public GitHub remote `origin`; push `main` and every phase branch.
- Prefer one PR per phase: summary, test evidence, and the Council table. Merge after CI and review.
- Without a remote, do the same discipline with a local `--no-ff` merge.
- Required checks: lint, unit tests, production build. Red checks block merge.
- Authenticate with `gh auth` or SSH. Keep tokens out of remotes, files, and logs.
- Push before every handoff so work is recoverable.

### Conflicts and safety

- Resolve merge conflicts yourself: rebase the phase branch on latest `main`, rerun the phase acceptance checks, then merge.
- Revert bad commits on `main` with `git revert <sha>`; shared history is append-only.
- Use `--force-with-lease` only on your own unpushed phase branch. `main` rejects force pushes.
- Before merge: `git fetch origin`, `git rebase origin/main`, run tests, smoke-test the demo path.
- After merge: smoke-test upload → verdict → PDF, tag the phase, delete the branch.
- `git reset --hard` and `git clean -fd` are destructive in shared checkouts; use a fresh worktree instead.
- Scan before the first push (`gitleaks detect` or a targeted `git grep` for keys). If a secret lands, rotate it first, then rewrite history.

### Tags and releases

- Annotated tag after each phase: `git tag -a phase-0 -m "Phase 0 complete"`.
- Freeze submissions on `release/submission`, then tag `v1.0.0-techfest`.
- Keep tags on `main`; they are the rollback points for Demo Day.

### Phase handoff checklist

- [ ] Branch `phase/N-name` based on latest `main`
- [ ] 3–8 logical commits, Conventional Commits
- [ ] Tests and lint green; acceptance output recorded
- [ ] `reviews/phase-N-council.md` committed
- [ ] No secrets, credentials, or large raw data
- [ ] Merged `--no-ff` or PR approved; branch deleted
- [ ] `main` smoke-tested and tagged

## Working agreements

- Inspect before editing. Treat unfamiliar files as potential user work.
- Match existing structure, naming, and style. Small, reviewable diffs.
- Tests: `pytest` for pipelines, `vitest`/Playwright for frontend. Seed randomness; hash datasets and benchmark outputs.
- Every biological claim cites an accession and a score. No invented GO terms or metrics.
- Log product/architecture decisions in `docs/DECISIONS.md` (one line each).
- Keep `README.md` runnable: setup, env vars, `make` targets, deploy command.
- UI: mobile-first, accessible labels, clear PASS/REVIEW/BLOCK semantics, no color-only meaning.
- Performance: p95 upload→verdict <3 min for 2 kb; API Lambda 256 MB/10 s; pipeline Lambda 3 GB/300 s; no Step Functions in the MVP.
- Privacy: hash inputs; 30-day TTL on jobs and reports; do not log sequences at BLOCK tier.

## Definition of done

**Per phase:** exit criteria checked; tests and lint pass; Council Must-fixes closed and scores ≥7; `reviews/phase-N-council.md` written; 3–8 logical commits landed on a `phase/N-name` branch; branch merged `--no-ff` and tagged; demo path smoke-tested.

**Project:** live AWS URL (or deploy runbook ready), benchmark CSV + false-negative analysis, policy note PDF, public repo, <3 min demo video, Drive folder with all six deliverables, `HUMAN_TASKS.md` cleared or explicitly listed as the only remaining work.

<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience lets you sign into AWS using a social provider and requires the following additional context.

Where this guidance conflicts with the project's own instructions, the project's instructions take precedence.

## Context

### Terminology:

- Say "project" instead of "account" — a project contains an AWS account and settings for sharing with other collaborators
- Say "team member" instead of "IAM user" — users are invited by email, not created or federated in IAM
- Say "AWS Settings" when referring to management tasks at [settings.aws.com](https://settings.aws.com/) (project management, billing, team members, spend limits). Users view their actual AWS resources in the AWS Management Console.
- Say "selected Region" when referring to the user's Region — not "home Region"
- The user has a managed IAM experience. This includes a managed service control policies (SCP) and resource control policies (RCP) that govern the use of AWS. They will still need to use IAM to create policies to let services work with each other. If there are questions about the SCPs or RCPs, go to the documentation at https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

### Constraints:

- All projects share a single AWS Region determined by the user's contact address. Resources cannot be created in other Regions
- When developing:
  - MUST create all Regional resources in the project's assigned Region
  - You CAN create AWS WAF and Cloudwatch Logs resources in us-east-1 when there are global resources (like a global WAF instance) that require a connection to dependencies in us-east-1. You should not use these for any other reason, because resources in the selected Region will provide lower cost (due to no cross-Region traffic), increased availability (due to no cross-Region traffic), and easier manageability (due to not needing to look in another Region). When you need to do an inventory of resources, you need to look in both the selected Region and us-east-1 for Cloudwatch Logs or WAF resources.
  - MUST NOT attempt to create Lambda, API Gateway, or other Regional resources in any other Region
  - MUST direct users to confirm their Region in AWS Settings > View all projects > Overview > Additional Info > Region. If the user cannot confirm their Region, check in ~/.aws/config
  - MUST NOT use Lambda@Edge — excluded from both Lambda and CloudFront
  - MUST NOT use CloudFormation StackSets — no multi-account or multi-Region deployments
  - MUST NOT attempt cross-Region actions — no cross-Region replication for DynamoDB/S3/RDS, no multi-Region KMS keys
  - MUST NOT use Route 53 cross-Region routing — geolocation, latency-based, and failover routing policies are not available
  - CloudFront is a global service and its actions ARE allowed in `us-east-1`. A user can create a CloudFront distribution pointing to their project-region Lambda function URL or API Gateway. However, Lambda and API Gateway themselves MUST NOT be created in `us-east-1` — they must be in the project Region.
  - Reduced availability in `eu-north-1` specifically: Amazon Rekognition, Amazon Textract, Amazon Personalize, AWS App Runner are not available in that Region.
- IAM permissions for human access are managed by AWS. Don't assign roles to team members unless absolutely necessary
- The user may have a spend limit if they are on the paid plan. The limit that pauses their project if it's exceeded. If resources suddenly become inaccessible, ask if they have a spend limit configured. Only project owners can modify a spend limit.
- When developing:
  - MUST ask about spend limit status if the user reports sudden "Access Denied" errors on operations that previously worked
  - MUST direct users to check spend status in AWS Settings > Billing
  - MUST check if a user has upgraded their account to the paid plan
  - MUST ask the user if they want to clean up the successfully created resources or keep them to reduce cost
- The user sets up billing, creates spend limits, and retrieves and pays invoices in AWS Settings. The user creates budgets and optimizes their costs in the AWS Billing and Cost Management console
- Not all AWS services are available. If a service isn't working, do the following:
  1. Run the command `aws freetier get-account-plan-state`
  2. If accountPlanType": "FREE", check the [Free Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier) next,
  3. If accountPlanType": "PAID", check the [Paid Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-paid-plan).
  4. If neither list shows the service, check the [Not supported for this experience list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#unsupported-services). The user will need to activate advanced features to access this service.
- Users can activate advanced AWS services and capabilities for their account.
- For any AWS task or question — building, configuring, migrating, debugging, or operating a service, writing SDK code, authoring CDK/CloudFormation, or answering how a service works — first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Do this even when you believe you know the answer: skills carry current service behavior that your training may not. Prefer the skill's guidance over general knowledge. Skip it only for work that does not involve AWS.

### Help level

- **Selected help_level: HIGH** (saved during setup).
- help_level (required): LOW, MEDIUM, or HIGH. While a user is building, you MUST ask the user: "How much guidance would you like from me? Low (I only flag security risks), medium (I ask a couple of clarifying questions if something seems off), or high (I explain what I'm doing, suggest alternatives, and flag best practices)."

You CAN update this rule file to save a user's help_level.

Constraints for each level:

**LOW:**

- MUST follow all constraints in this context file
- MUST execute the user’s request without modification
- MUST NOT ask clarifying questions unless the action would create a security vulnerability
- MUST NOT suggest alternatives or improvements

**MEDIUM:**

- MUST execute the user's request
- MAY ask up to two clarifying questions per task if the request has an ambiguity or a potential issue
- MUST NOT repeat a question or suggestion the user has already dismissed
- MUST NOT explain trade-offs or alternatives unless the user asks

**HIGH:**

- MUST explain what each step does and why before executing it
- MUST suggest alternatives when a better approach exists
- MUST flag best practices and explain trade-offs
- MUST still execute the user's choice if they disagree with a suggestion
<!-- END AWS Agent Toolkit rules -->
