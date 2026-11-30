# Technical Execution Phases — Obex (AffinityForge)

> Built from ground up, from scratch. Normal mode runs strictly P0 → P7. Round 1 deadline mode uses the crash path below.
> Do NOT start Phase N+1 until Phase N exit criteria pass + Council review is done, except in deadline crash mode.
> Stack: Python 3.12 + Next.js + AWS Serverless (Amplify, API GW, API Lambda + async pipeline Lambda, S3, DynamoDB, ECR) in ap-southeast-2, Free Tier only. Step Functions is an optional Demo Day stretch.
> Technical source of truth: `ARCHITECTURE.md`. Product source of truth: `PRD.md`. Safety constraint: public non-hazardous subset only, defensive screening, no dual-use assistance.

## Global Council Review Protocol

Normal mode: after every phase, invoke the `council` skill before proceeding.

**Round 1 deadline crash mode:** one consolidated Council at the cached-green checkpoint (P0 + P1 + cached frontend path). After that, the live pipeline is the encore; run the normal per-phase Council only if time remains. Never skip the safety filter, benchmark honesty, or the live URL.

```
council members:
  - Deepseek v4.1 Flash
  - Muse Spark 1.3
  - GLM 5.3 Flash
mode: read-only review, hunting for bugs, UI/UX issues, technical flaws
```

Ask each delegate for:
1. Score /10 for that phase output
2. Bugs / correctness flaws (with file:line)
3. UI/UX issues (if applicable)
4. Security / safety / AWS cost risks
5. Must-fix before next phase vs nice-to-have

Record results in `reviews/phase-N-council.md` using format:

```markdown
## Council review — Phase N
Rounds: 1
| Delegate | Score |
| --- | --- |
| Deepseek v4.1 Flash | X/10 |
| Muse Spark 1.3 | X/10 |
| GLM 5.3 Flash | X/10 |
### Must-fix
- ...
### Deferred
- ...
```

Rule: fix all Must-fix, re-run Council if any score <7/10. No scope creep — council cannot add new features, only fix phase scope.

### Deadline crash path (Round 1)

Trigger: less than 36 hours to the Round 1 deadline, or any phase slips by more than 2 hours.

1. **P0 skeleton** — SAM, bucket, table, `/health` with stub manifest, CI.
2. **P1 dataset** — manifest + cached example inputs.
3. **Cached frontend** — `/`, `/report?job=<id>`, `/benchmark`, `/policy`; cached JSON + PDF generated offline from the same pipeline modules; upload works against cached examples first.
4. **One consolidated Council** at the cached-green checkpoint. Fix Must-fix.
5. **Live pipeline encore** — P2–P4; keep cached buttons as the video path.
6. **P6/P7** — benchmark, policy, submission pack.

Never cut: safety filter, benchmark honesty, live URL, no-LLM scoring.

---

## Phase 0 — Repo Scaffold + Guardrails + Infra Skeleton

**Objective:** Empty repo → runnable monorepo with lint, tests, safety banners, AWS skeleton.

**Tasks:**
1. Create structure:
   ```
   /frontend (next.js + tailwind, amplify.yml)
   /infra (SAM: s3, dynamodb, apigw, api lambda, pipeline lambda, ecr)
   /pipelines (orf/, homology/, toxin_go/, benchmark/, dataset/)
   /datasets/
   /models/
   /policy/
   /reviews/
   PRD.md, ARCHITECTURE.md, SAFETY.md, README.md
   ```
2. Add `SAFETY.md`, `.gitignore` (no fasta with >10kb in git), `Makefile`, `pytest` + `eslint` baseline.
3. SAM skeleton: 1 S3 bucket, 1 DynamoDB `jobs` table, 1 placeholder `health` route, P0 stub `models/v1/manifest.json`, API role with `s3:GetObject models/v1/manifest.json`, deployable to ap-southeast-2 Free Tier.
4. Freeze the contract constants from `ARCHITECTURE.md` §6: `MAX_SEQ_NT=10000`, `MAX_TOTAL_NT=50000`, `MAX_ORFS=20`, `MIN_ORF=75`, `DAILY_JOB_CAP=20`, status/stage/error/reason enums.
5. CI: GitHub Actions lint+test + static-export guard (`[jobId]` route must not exist).

**Outputs:** deployable `sam deploy` + `npm run dev` works, `GET /health` 200 with `models: "stub"`.

**Exit criteria:**
- [x] `sam validate` passes, `pytest -q` green
- [x] `ARCHITECTURE.md` §6 contract constants are mirrored in code/env, not duplicated ad hoc
- [x] `/health` returns 200 (local); API role can read `models/v1/manifest.json` (deployed check pending HT-010)
- [x] SAFETY banner present in README + frontend layout
- [x] No AWS cost > Free Tier (budget alarm in template)

**Council prompt:** "Review Phase 0 scaffold for repo structure flaws, missing guardrails, AWS Free Tier violations, DX issues."

---

## Phase 1 — Dataset Assembly (Indian Non-Hazardous Subset)

**Objective:** Freeze `datasets/v1/manifest.csv` (~300 rows) + local FASTAs. No live scraping in app.

**Tasks:**
1. `pipelines/dataset/fetch_uniprot_ncbi.py`: fetch reviewed UniProt + RefSeq by accession list (hardcoded allow-list, no free-text pathogen search).
2. Categories: 80 toxin fragments (<300aa), 150 Indian endemic background (cholera ctxB fragment, TB housekeeping, dengue NS1 fragment, K-12, rice/wheat), 70 negatives (GFP, mCherry, insulin, pUC19), 20 recoded adversarial (codon-shuffle script, verify <70% DNA id, 100% protein id).
3. `scripts/filter_select_agents.py`: blocklist HHS/USDA + Australia Group full sequences, length>=300aa toxin, full holotoxin. Fail closed.
4. Manifest schema: `id,accession,organism,length_nt,label[toxin|background|negative|recoded],source_type[refseq|uniprot_backtranslated|synthetic],source_url,risk_tier[BSL1|BSL2-demo],sha256`.
5. Back-translate UniProt toxin fragments with a fixed codon table into nucleotide CDS; store `source_type=uniprot_backtranslated`; exclude any fragment that cannot be represented or exceeds the 300aa cap.
6. Upload to `s3://<bucket>/datasets/v1/` + commit `manifest.csv` (sequences <5MB in repo, rest in S3).

**Outputs:** `datasets/v1/manifest.csv`, `datasets/v1/sequences.fasta`, `datasets/DATASHEET.md`.

**Exit criteria:**
- [x] 286 rows, all risk_tier BSL1/BSL2-demo, no blocklisted accession
- [x] Recoded set verified: DNA id 62.6–66.2%, protein id 100%
- [x] Reproducible: `make dataset` re-creates manifest hash

**Council prompt:** "Audit dataset for biosafety leakage, label leakage, missing negatives, India-relevance gaps, reproducibility bugs."

---

## Phase 2 — Core Bioinformatics: ORF + Homology Baseline

**Objective:** Deterministic, dependency-light ORF + homology inside the 3 GB / 300 s pipeline Lambda.

**Tasks:**
1. `pipelines/orf/orf.py` (pure Python, no Biopython): both strands, ATG→STOP, min 75nt, returns `[{start,end,frame,length_nt,protein}]`. Unit tests on GFP + ctxB fragment.
2. `pipelines/homology/baseline.py`: nucleotide MMseqs2 (`createdb --dbtype 2`) against a local 50MB nucleotide DB built from Phase 1. Output top-3 `{hit_id, pct_id, evalue}` with `pct_id` = nucleotide identity. Must run <60s for 2kb at 3GB. No translated/protein search.
3. Build the `bio-runtime` image: python3.12 + onnxruntime + numpy + mmseqs2 binary + fpdf2. No torch, no Biopython. Pin x86_64. Test with `sam local invoke` / `make pipeline-local`.
4. Modules: `orf` and `homology` as importable Python packages inside the pipeline Lambda. No Step Functions stub.

**Outputs:** Tested `orf.py`, `baseline.py`, `infra/Dockerfile.bio`, one local pipeline run.

**Exit criteria:**
- [x] ORF recall covered by forward/reverse/nested/cap tests and GFP/recoded e2e; no ORFs <75nt
- [x] Homology p95 <60s for 2kb (measured ~20 ms), recoded toxin 63.3%
- [ ] `pytest pipelines/` green, cold start <15s, image <1.5GB, `/tmp` high-water measured

**Council prompt:** "Hunt ORF edge bugs (alt starts, reverse comp, overlapping), homology perf/correctness flaws, Lambda packaging bloat, missing tests."

---

## Phase 3 — Function Models: Toxin Classifier + GO

**Objective:** Lightweight function scores that catch what homology misses. No LLM for scores.

**Tasks:**
1. `pipelines/toxin_go/embed.py`: ESM2-35M ONNX int8 default; 150M is a config-selected stretch. Training code may use torch offline, but the runtime exports ONNX and never ships torch. Precompute embeddings for all Phase-1 seqs → `embeddings.npz` in S3.
2. `train_toxin.py`: logistic/MLP on embeddings, train on toxin vs negative/background split, stratified 5-fold. Export `toxin_head.onnx` (<5MB). Calibrate thresholds: PASS<0.30, REVIEW 0.30 to <0.70, BLOCK>=0.70. Report AUROC + FNR.
3. `go.py`: kNN over embeddings to GO MF/BP terms (top-5) + danger-weight map (e.g., phospholipase → 0.8), capped at 0.60 so GO alone can only REVIEW. No hallucinated terms — only from training annotation.
4. `aggregate.py`: one risk function (`riskScore = max(toxinScore, toxinQualifiedHomologyRisk, capped GoDanger)`); coverage floor only downgrades to REVIEW; BLOCK always wins. Unit tests: 0.70 boundary, 95% toxin hit, truncated set + toxin 0.95 → BLOCK, unscored short ORF → REVIEW.
5. The `function` module runs inside the pipeline Lambda; it loads ONNX models + GO index from S3 with `/tmp` cache.

**Outputs:** `toxin_head.onnx`, `go_index/`, `aggregate.py`, precomputed scores CSV.

**Exit criteria:**
- [x] AUROC 0.973 on identity-cluster held-out, FNR on recoded 0/20 (family-held-out 0.696 documented)
- [x] GO returns only real GO:IDs; 20 ORFs score inside budget locally (Lambda timing pending HT-012)
- [x] Aggregator truth table green, one risk function, BLOCK survives incomplete, no LLM path

**Council prompt:** "Review ML leakage, threshold arbitrariness, embedding OOM on Lambda, GO hallucinations, missing calibration."

---

## Phase 4 — Serverless Backend: API + Async Pipeline + Storage

**Objective:** Async job API with hard caps, transactional idempotency, and one pipeline Lambda.

**Tasks:**
1. API GW: `POST /jobs`, `GET /jobs/{id}`, `GET /jobs/{id}/report`, `GET /health`. No `/benchmark` route. Application-level 200 KB validation; API Gateway platform cap is 10 MB.
2. DynamoDB `jobs`: `status ∈ {QUEUED,RUNNING,DONE,FAILED}`, `stage` enum, `branches`, `report.status`, `ttl(30d)`, input hash, S3 pointers, `versions.gitSha`. Attribute-scoped conditional updates only; no whole-item `PutItem` after creation.
3. Async pipeline: API Lambda invokes the pipeline Lambda with `InvocationType=Event` and `MaximumRetryAttempts=0`. Pipeline runs `ORF → parallel(nucleotide homology, function) → aggregate → report`; first write sets `RUNNING` only from `QUEUED`; later writes require `RUNNING`; aggregation commits `DONE` before the PDF; PDF failure sets only `report.status=FAILED`.
4. S3: `uploads/`, `intermediate/{jobId}/`, `results/`, `reports/`; SSE-S3, lifecycle 30d, presigned GET 15 min.
5. Idempotency: `TransactWriteItems` with `IDEM#<clientKey>`, client-scoped `HASH#<clientId>#<sha256>`, job, and daily counter. Duplicate returns existing `jobId` without a second invoke; if the existing job is `FAILED`, return `409 RETRY_WITH_NEW_KEY`; invoke failure marks `FAILED`.
6. Guardrails: daily cap **20** inside the transaction (`attribute_not_exists(count) OR count < :cap`), reserved concurrency 10, API throttle 10 rps, CloudWatch logs + $5/$10 budget alarms. Date key is UTC.
7. Stale handling: `GET` marks `RUNNING` >330s or `QUEUED` >300s as `FAILED` (`STALE_TIMEOUT` / `INVOKE_LOST`) with a conditional write. A late invocation cannot resurrect a failed job. Report `PENDING` after `DONE` is not auto-failed; UI uses print fallback.
8. Report module + cached artifacts: `fpdf2` one-page PDF; generate `frontend/public/data/examples/gfp.json`/`.pdf` and `recoded-toxin.json`/`.pdf` from the same pipeline code. P6 only freezes the benchmark.

**Outputs:** Deployed API URL, curl examples in README, idempotency/cap/stale tests, cached example JSON + PDF.

**Exit criteria:**
- [x] `POST → polling → DONE` e2e <3min locally; 10-parallel wave pending deployed HT-010
- [x] Invalid FASTA returns 400/413 with mapped codes; fuzz/contract tests green
- [x] Duplicate POST returns one job and one invoke (client-key and client-scoped hash tests)
- [x] First job succeeds; cap 20 returns 429; duplicates do not consume a slot
- [x] Failed content → 409 RETRY_WITH_NEW_KEY; stale → FAILED; guarded writes cannot resurrect
- [x] Cached example JSON + PDF generated from the same pipeline code
- [x] Cost estimate documented: $0 idle, worst case under $5/month at cap 20

**Council prompt:** "Find API contract breaks, idempotency races, stale-job bugs, Dynamo TTL bugs, S3 permission leaks, concurrency/cost overruns."

---

## Phase 5 — Frontend (Amplify) + UX

**Objective:** Four-page polished demo that judges understand in 30s.

**Tasks:**
1. Next.js static export: `/` (hero + upload + paste + 2 cached example buttons [Safe GFP] [Recoded toxin demo]), `/report?job=<id>` (verdict card + ORF table + score bars + homology hits + download), `/benchmark`, `/policy`.
2. Components: `VerdictBadge (PASS green/REVIEW amber/BLOCK red)`, `ScoreBar`, `OrfTable`, `SafetyBanner`. Tailwind, mobile responsive, a11y labels.
3. Polling with backoff, cap 6min, trailing poll after 5.5min, "taking longer than usual" after 3min, "still running — check again" after 6min; error states (invalid FASTA, too large, daily cap, job failed, report pending).
4. Cached examples: load full precomputed JSON + PDF from `frontend/public/data/examples/`; label "cached example"; add "Run live" for the same FASTA.
5. Print fallback: if `report.status=FAILED` or `409`, render the report sections from `result` with print CSS and `window.print()`.
6. Amplify hosting + env `NEXT_PUBLIC_API_URL`. No secrets in client. CI guard fails if a `[jobId]` route exists.

**Outputs:** Live Amplify URL, Lighthouse ≥85, demo-ready cached and live paths.

**Exit criteria:**
- [x] Cached example buttons render verdict + PDF without API/pipeline
- [ ] Live upload→verdict works on mobile + desktop, PDF download works
- [x] Failed PDF renders the print view; failed-job retry rotates the client id
- [x] `next build` produces `out/`; no `[jobId]` route
- [ ] No console errors, no PII logging

**Council prompt:** "Critique UX clarity, verdict explainability, loading/error states, a11y, mobile layout, demo-story gaps. Flag any confusing biology wording."

---

## Phase 6 — Benchmark + False-Negative Analysis

**Objective:** The artifact that proves function > similarity.

**Tasks:**
1. `pipelines/benchmark/run.py`: run the same pipeline modules on all Phase-1 seqs (offline/local), output `benchmark.csv` `{seq_id,true_label,homology_verdict,our_verdict,toxin_score,note}` + `metrics.json` (accuracy, precision/recall, FNR split native vs recoded) + `summary.json` + `frontend/public/data/benchmark.json`. Homology is nucleotide MMseqs2.
2. Frontend `/benchmark`: confusion matrices (nucleotide homology vs ours), FNR bar chart, 3 case-study cards (homology<70% but toxin>=0.70), CSV download, methodology + limitations box.
3. Verify the P4 report module and cached example PDFs; no new PDF implementation in P6. The PDF includes one-line benchmark context from `summary.json`.
4. Freeze `benchmark.csv` + `summary.json` hashes for submission.

**Outputs:** `/benchmark` page, `benchmark.csv`, `metrics.json`, `summary.json` in Drive.

**Exit criteria:**
- [x] 13 recoded cases where nucleotide homology=clean but ours=BLOCK documented
- [x] Metrics reproducible: rerun → same hash (`467df4a…`)
- [x] PDF renders correctly with disclaimer, accession refs and benchmark context

**Council prompt:** "Verify benchmark fairness (no cherry-pick), metric math, CSV-PDF-UI consistency, statistical misclaims, missing limitations."

---

## Phase 7 — Policy Note + Hardening + Submission Pack + Demo Video

**Objective:** Ship to Techfest + survive Demo Day.

**Tasks:**
1. `policy/POLICY_NOTE.md` + `/policy` page (400 words): advisory-only, human-in-loop, BSL1/2-demo only, no dual-use help, DBT 2017 + IBSC alignment, contact officer.
2. Hardening: rate limit, input sanitize, S3 CORS locked to Amplify domain, absolute API URLs, daily cap, stale-job handling, kill switch, CloudWatch dashboard, `sam deploy --guided` runbook.
3. Submission pack in Drive: `Idea-Brief.pdf`, `Build-Summary.pdf` (arch diagram + why each service), `Live-URL.txt` + Builder alias, `Repo-link.txt`, `Demo-Video.mp4` (<3min), `Benchmark.csv`, `Policy-Note.pdf`.
4. Demo script: 0:00 campus lab problem, 0:40 cached safe→PASS, 1:10 cached recoded→nucleotide homology clean/ours BLOCK, 2:00 benchmark FNR, 2:30 AWS arch + impact. Add a live upload only if the pipeline is warm. Record + captions.
5. Public repo push, Amplify URL smoke test 10 uploads.

**Outputs:** Drive link ready to paste in Techfest portal, repo public, video <3min.

**Exit criteria:**
- [ ] All 6 deliverables present (Live URL, Idea Brief, Build Summary, Repo, Video, Benchmark+Policy)
- [ ] Live URL stays up, 10/10 smoke uploads pass
- [ ] `FINAL_CHECKLIST.md` signed

**Council prompt:** "Final pre-submission audit: missing deliverables, policy wording risks, security/cost holes, storytelling gaps, Demo Day live-failure modes."

---

## Execution Rules

1. Normal mode: one phase at a time. Round 1 deadline mode: follow the crash path above; cached-green first, live pipeline encore.
2. Normal mode: after each phase, run Council (Deepseek v4.1 Flash + Muse Spark 1.3 + GLM 5.3 Flash), save to `reviews/phase-N-council.md`, fix Must-fix. Crash mode: one consolidated Council at the cached-green checkpoint.
3. If deadline slips (Nov 30 11:59 PM IST), cut scope in this order: 150M→35M (already default) → GO top-5→top-3 → recoded 20→10 → live demo path only if time (cached examples carry the video). Never cut: safety filter, benchmark honesty, live URL.
4. All biology claims must cite accession + score. No LLM-generated scores.
5. Technical contracts come from `ARCHITECTURE.md`; update it before changing an API, S3 key, status enum, or model default.
6. Round 1 ships the cached path first. A live inference failure must not block submission.
