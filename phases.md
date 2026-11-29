# Technical Execution Phases — BharatScreen (AffinityForge)

> Built from ground up, from scratch. Phases run strictly in order: P0 → P7.
> Do NOT start Phase N+1 until Phase N exit criteria pass + Council review is done.
> Stack: Python 3.12 + Next.js + AWS Serverless (Amplify, API GW, Lambda, Step Functions, S3, DynamoDB) in ap-south-1, Free Tier only.
> Source of truth: `PRD.md`. Safety constraint: public non-hazardous subset only, defensive screening, no dual-use assistance.

## Global Council Review Protocol (after EVERY phase)

After each phase completes, invoke the `council` skill in opencode before proceeding:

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

---

## Phase 0 — Repo Scaffold + Guardrails + Infra Skeleton

**Objective:** Empty repo → runnable monorepo with lint, tests, safety banners, AWS skeleton.

**Tasks:**
1. Create structure:
   ```
   /frontend (next.js + tailwind, amplify.yml)
   /infra (SAM/CDK: s3, dynamodb, apigw, lambdas, stepfunctions)
   /pipelines (orf/, homology/, toxin_go/, benchmark/)
   /datasets/
   /policy/
   /reviews/
   PRD.md, SAFETY.md, README.md
   ```
2. Add `SAFETY.md`, `.gitignore` (no fasta with >10kb in git), `Makefile`, `pytest` + `eslint` baseline.
3. SAM skeleton: 1 S3 bucket, 1 DynamoDB `jobs` table, 1 placeholder Lambda `health`, deployable to ap-south-1 Free Tier.
4. Add input validation constants: MAX_SEQ=10kb, MAX_N=20, MIN_ORF=75nt.
5. CI: GitHub Actions lint+test.

**Outputs:** deployable `sam deploy` + `npm run dev` works, `GET /health` 200.

**Exit criteria:**
- [ ] `sam validate` passes, `pytest -q` green
- [ ] SAFETY banner present in README + frontend layout
- [ ] No AWS cost > Free Tier (budget alarm in template)

**Council prompt:** "Review Phase 0 scaffold for repo structure flaws, missing guardrails, AWS Free Tier violations, DX issues."

---

## Phase 1 — Dataset Assembly (Indian Non-Hazardous Subset)

**Objective:** Freeze `datasets/v1/manifest.csv` (~300 rows) + local FASTAs. No live scraping in app.

**Tasks:**
1. `pipelines/dataset/fetch_uniprot_ncbi.py`: fetch reviewed UniProt + RefSeq by accession list (hardcoded allow-list, no free-text pathogen search).
2. Categories: 80 toxin fragments (<300aa), 150 Indian endemic background (cholera ctxB fragment, TB housekeeping, dengue NS1 fragment, K-12, rice/wheat), 70 negatives (GFP, mCherry, insulin, pUC19), 20 recoded adversarial (codon-shuffle script, verify <70% DNA id, 100% protein id).
3. `scripts/filter_select_agents.py`: blocklist HHS/USDA + Australia Group full sequences, length>500aa toxin, full holotoxin. Fail closed.
4. Manifest schema: `id,accession,organism,length_nt,label[toxin|background|negative|recoded],source_url,risk_tier[BSL1|BSL2-demo],sha256`.
5. Upload to `s3://<bucket>/datasets/v1/` + commit `manifest.csv` (sequences <5MB in repo, rest in S3).

**Outputs:** `datasets/v1/manifest.csv`, `datasets/v1/sequences.fasta`, `datasets/DATASHEET.md`.

**Exit criteria:**
- [ ] 280-320 rows, all risk_tier BSL1/BSL2-demo, no blocklisted accession
- [ ] Recoded set verified: DNA id <70%, protein id 100%
- [ ] Reproducible: `make dataset` re-creates manifest hash

**Council prompt:** "Audit dataset for biosafety leakage, label leakage, missing negatives, India-relevance gaps, reproducibility bugs."

---

## Phase 2 — Core Bioinformatics: ORF + Homology Baseline

**Objective:** Deterministic, dependency-light ORF + homology that runs in Lambda (≤1024MB, ≤5min).

**Tasks:**
1. `pipelines/orf/orf.py` (Biopython-free fallback to pure python to keep Lambda small): both strands, ATG→STOP, min 75nt, returns `[{start,end,frame,length_nt,protein}]`. Unit tests on GFP + ctxB fragment.
2. `pipelines/homology/baseline.py`: MMseqs2 or `blastn` against local 50MB DB built from Phase 1. Output top-3 `{hit_id, pct_id, evalue}`. Must run <30s for 2kb on 1024MB Lambda.
3. Build Lambda ECR image `bio-base`: python3.12 + biopython + mmseqs2 binary. Test image locally with `sam local invoke`.
4. Lambdas: `orf-lambda`, `homology-lambda` + Step Functions stub `orf → homology`.

**Outputs:** Tested `orf.py`, `baseline.py`, ECR Dockerfile, 2 working Lambdas.

**Exit criteria:**
- [ ] ORF recall 100% on 20 hand-checked seqs, no false ORFs <75nt
- [ ] Homology p95 <30s for 2kb, returns sane %id (recoded toxin <70%)
- [ ] `pytest pipelines/` green, Lambda cold start <8s

**Council prompt:** "Hunt ORF edge bugs (alt starts, reverse comp, overlapping), homology perf/correctness flaws, Lambda packaging bloat, missing tests."

---

## Phase 3 — Function Models: Toxin Classifier + GO

**Objective:** Lightweight function scores that catch what homology misses. No LLM for scores.

**Tasks:**
1. `pipelines/toxin_go/embed.py`: ESM2-150M (or 35M if Lambda OOM) mean-pool embeddings, torch-cpu, batched, quantized. Precompute for all Phase-1 seqs → `embeddings.npz` in S3.
2. `train_toxin.py`: logistic/MLP on embeddings, train on toxin vs negative/background split, stratified 5-fold. Save `toxin_head.pt` (<5MB). Calibrate threshold: PASS<0.3, REVIEW 0.3-0.7, BLOCK>0.7. Report AUROC + FNR.
3. `go.py`: kNN over embeddings to GO MF/BP terms (top-5) + danger-weight map (e.g., phospholipase → 0.8). No hallucinated terms — only from training annotation.
4. `aggregate.py`: deterministic rule `verdict = max(toxin_score, go_weight, homology_flag)`. Unit tests for 6 edge cases.
5. Lambda `toxin-go-lambda` loads head + ann index from S3 (lazy load, /tmp cache).

**Outputs:** `toxin_head.pt`, `go_index/`, `aggregate.py`, precomputed scores CSV.

**Exit criteria:**
- [ ] AUROC ≥0.88 on held-out, FNR on recoded <10%
- [ ] GO returns only real GO:IDs, latency <20s for 2kb
- [ ] Aggregator tests green, no score from LLM path

**Council prompt:** "Review ML leakage, threshold arbitrariness, embedding OOM on Lambda, GO hallucinations, missing calibration."

---

## Phase 4 — Serverless Backend: API + Orchestration + Storage

**Objective:** Async job API that frontend can poll, Free Tier safe.

**Tasks:**
1. API GW: `POST /jobs {fasta}`, `GET /jobs/{id}`, `GET /benchmark`, `GET /health`. Request validation (size, FASTA charset).
2. DynamoDB `jobs`: `pk=jobId, status[QUEUED|RUNNING|DONE|FAILED], input_hash, orfs, homology, toxin_score, go_terms, verdict, s3ReportUrl, ttl(30d)`.
3. Step Functions Express: `validate → orf → [homology || toxin-go] parallel → aggregate → report-placeholder`. Orchestrator Lambda writes status transitions.
4. S3: `uploads/{jobId}.fasta`, `reports/{jobId}.json`. Presigned URLs, SSE-S3, lifecycle 30d delete.
5. CloudWatch logs + $5 budget alarm + throttling (10 req/min/IP).

**Outputs:** Deployed API URL, Postman/curl examples in README.

**Exit criteria:**
- [ ] `POST → polling → DONE` e2e <3min for 2kb, 10 parallel jobs succeed
- [ ] Invalid FASTA returns 400 with clear message, no 5xx on fuzz test
- [ ] Cost estimate documented: $0 idle

**Council prompt:** "Find API contract breaks, race conditions, missing idempotency, Dynamo TTL bugs, S3 permission leaks, cost overruns."

---

## Phase 5 — Frontend (Amplify) + UX

**Objective:** 3-page polished demo that judges understand in 30s.

**Tasks:**
1. Next.js static export: `/` (hero + upload + paste + 2 example buttons [Safe GFP] [Recoded toxin demo]), `/report/[jobId]` (verdict card + ORF table + score bars + homology hits + download), `/benchmark`, `/policy`.
2. Components: `VerdictBadge (PASS green/REVIEW amber/BLOCK red)`, `ScoreBar`, `OrfTable`, `SafetyBanner`. Tailwind, mobile responsive, a11y labels.
3. Polling with backoff, timeout 3min, error states (invalid FASTA, too large, Lambda timeout → retry).
4. Amplify hosting + env `NEXT_PUBLIC_API_URL`. No secrets in client.

**Outputs:** Live Amplify URL, Lighthouse ≥85, demo-ready.

**Exit criteria:**
- [ ] Upload→verdict works on mobile + desktop, PDF download works
- [ ] Example buttons reproduce PRD story: GFP→PASS, recoded→REVIEW/BLOCK with "homology missed" note
- [ ] No console errors, no PII logging

**Council prompt:** "Critique UX clarity, verdict explainability, loading/error states, a11y, mobile layout, demo-story gaps. Flag any confusing biology wording."

---

## Phase 6 — Benchmark + False-Negative Analysis + PDF Report

**Objective:** The artifact that proves function > similarity.

**Tasks:**
1. `pipelines/benchmark/run.py`: run full pipeline on all Phase-1 seqs (offline Batch or local), output `benchmark.csv` `{seq_id,true_label,blast_verdict,our_verdict,toxin_score,note}` + `metrics.json` (accuracy, precision/recall, FNR split native vs recoded).
2. Frontend `/benchmark`: confusion matrices (homology vs ours), FNR bar chart, 3 case-study cards (BLAST<70% but toxin>0.7), CSV download, methodology + limitations box.
3. `report-lambda` (weasyprint/fpdf2): 1-page PDF with hash, ORFs, scores, verdict reason, benchmark context, policy footer + disclaimer. S3 presigned 1h.
4. Freeze `benchmark.csv` hash for submission.

**Outputs:** `/benchmark` page, `reports/*.pdf` working, `benchmark.csv` in Drive.

**Exit criteria:**
- [ ] ≥3 recoded cases where BLAST=clean but ours=FLAG documented
- [ ] Metrics reproducible: rerun → same hash
- [ ] PDF renders correctly, contains disclaimer + accession refs

**Council prompt:** "Verify benchmark fairness (no cherry-pick), metric math, CSV-PDF-UI consistency, statistical misclaims, missing limitations."

---

## Phase 7 — Policy Note + Hardening + Submission Pack + Demo Video

**Objective:** Ship to Techfest + survive Demo Day.

**Tasks:**
1. `policy/POLICY_NOTE.md` + `/policy` page (400 words): advisory-only, human-in-loop, BSL1/2-demo only, no dual-use help, DBT 2017 + IBSC alignment, contact officer.
2. Hardening: rate limit, input sanitize, S3 CORS locked to Amplify domain, CloudWatch dashboard, `sam deploy --guided` runbook.
3. Submission pack in Drive: `Idea-Brief.pdf`, `Build-Summary.pdf` (arch diagram + why each service), `Live-URL.txt` + Builder alias, `Repo-link.txt`, `Demo-Video.mp4` (<3min), `Benchmark.csv`, `Policy-Note.pdf`.
4. Demo script: 0:00 campus lab problem, 0:40 safe→PASS, 1:10 recoded→homology clean/ours FLAG, 2:00 benchmark FNR, 2:30 AWS arch + impact. Record + captions.
5. Public repo push, Amplify URL smoke test 10 uploads.

**Outputs:** Drive link ready to paste in Techfest portal, repo public, video <3min.

**Exit criteria:**
- [ ] All 6 deliverables present (Live URL, Idea Brief, Build Summary, Repo, Video, Benchmark+Policy)
- [ ] Live URL stays up, 10/10 smoke uploads pass
- [ ] `FINAL_CHECKLIST.md` signed

**Council prompt:** "Final pre-submission audit: missing deliverables, policy wording risks, security/cost holes, storytelling gaps, Demo Day live-failure modes."

---

## Execution Rules

1. One phase at a time. Update this file's checkboxes as you go.
2. After each phase: run Council (Deepseek v4.1 Flash + Muse Spark 1.3 + GLM 5.3 Flash), save to `reviews/phase-N-council.md`, fix Must-fix.
3. If deadline slips (Nov 30 11:59 PM IST), cut scope in this order: structure on-demand → GO top-5→top-3 → recoded 20→10. Never cut: safety filter, benchmark honesty, live URL.
4. All biology claims must cite accession + score. No LLM-generated scores.
