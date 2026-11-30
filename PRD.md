# PRD: Obex — Function-Level Biosecurity Screening for Academic DNA Synthesis

**Hackathon:** Techfest IIT Bombay Campus to Cloud sponsored by AWS
**Submission deadline:** Nov 30, 2026, 11:59 PM IST | **Demo Day:** Dec 17, 2026
**Decisions locked:** User = University / academic labs | Data = Public non-hazardous subset | Arch = Serverless (Amplify + API GW + Lambda + S3 + DynamoDB) | MVP = Working demo + benchmark
**Technical design:** [`ARCHITECTURE.md`](ARCHITECTURE.md) — architecture wins on implementation details; this PRD wins on product scope.

## 1. One-line pitch

> Upload a DNA order, get a function-level biosecurity report in under three minutes — built for Indian university labs.

Function, not just sequence similarity. If a sequence *looks* new but *behaves* like a toxin, we flag it.

Related work: SafeFold (UK AI Agent Hackathon 2026, 1st place) established the shape of a
function-level biosecurity screen — ORF → similarity → GO + toxin classifier → report. This project
is our own implementation of that shape for the Indian context: an Indian pathogen/toxin reference
set, a published benchmark, an India-specific safety policy, and a Free-Tier deployment.

## 2. Why this wins this hack

| Criterion (weight) | How we hit it |
|---|---|
| **Bharat Impact 30%** | Positioned for 500+ Indian university bio/iGEM labs that order oligos/genes with zero screening today. Story: "IIT lab student pastes a gene, stops a risky order before it is synthesized." Aligns to DBT guidelines + Campus to Cloud theme. |
| **Working AWS Build 25%** | Live serverless app on Free Tier, stays up till Demo Day. Amplify + API Gateway + two Lambdas (API + async pipeline) + S3 + DynamoDB + ECR. Real pipeline, not slides. |
| **Innovation 25%** | Nucleotide homology (BLAST-class) misses recoded threats. We add structure-aware nearest-fold similarity + GO + toxin ML. Benchmark shows false-negatives homology misses, we catch. |
| **Demo & Storytelling 20%** | 3-min flow: safe sequence → PASS, recoded toxin fragment → nucleotide homology says "clean", Obex says "BLOCK — toxin-like function and structure". Plus downloadable policy-facing PDF. |

## 3. Problem & user

**Problem:** Any student can order synthetic DNA online. Current screening (if any) is nucleotide homology (BLAST-class) against US select-agent lists. It fails on: codon-recoded sequences, novel variants, India-endemic toxins/pathogens not in US lists. Indian academic labs have no cheap, local, explainable tool.

**Primary user:** UG/PG / PhD student + lab PI / institutional biosafety officer at IITs, IISc, NITs, private biotech colleges.

Secondary: iGEM teams, campus synthesis facilities.

**Explicit non-user for MVP:** Commercial DNA foundries, regulators. Note them in policy note, don't build for them now.

User stories:
1. As a student, I paste FASTA / upload `.fasta/.txt` (<10kb) and get PASS / REVIEW / BLOCK in <3 min so I can attach it to my order form.
2. As a PI, I download a 1-page PDF report with ORFs, top GO terms, toxin score, homology result, and reason, so I can sign off.
3. As a judge, I open `/benchmark` and see homology vs Obex false-negative table on Indian subset, so I believe function > similarity.

## 4. Goals / Non-goals / Success

**Goals for Round 1 (Nov 30):**
1. Live URL on AWS serving: upload → async job → report page + PDF export.
2. Benchmark page with n=200-400 public sequences, homology baseline vs our pipeline, false-negative analysis.
3. Policy note (1 page) mapped to India DBT 2017 + WHO guidance.
4. Public repo + 3-min demo video + Idea Brief + Build Summary in Drive folder.

**Non-goals:**
- No wetlab protocols, no synthesis instructions, no pathogen engineering help.
- No BSL-3/4, no select-agent full genomes, no live high-risk data in public demo.
- No on-device AlphaFold3, no real-time ESMFold-large on Lambda — use lightweight + precompute.
- No automated ordering/blocking integration with vendors in MVP.

**Success metrics:**
- p95 end-to-end for 2kb input <3 min on serverless.
- Benchmark: show >=3 cases where nucleotide homology = clean but function classifier = flag, with 0 critical false-negatives on control toxins.
- Demo Day: 10 live uploads without crash, report downloads work.

## 5. Scope: MVP pipeline

```
Input FASTA (.fasta/.fa/.txt, <=20 sequences, <=10kb each)
  → 1. Validate + QC (API Lambda, before job creation)
  → 2. ORF detection (pure Python, six frames, ATG…STOP, min 75nt)
  → 3. Translate → protein FASTA
  → 4a. Nucleotide homology baseline (MMseqs2 `--dbtype 2` vs local Indian nucleotide subset; UniProt fragments back-translated) → nt %id, e-value
  → 4b. Function branch:
       - Toxin classifier: ESM2-35M ONNX int8 embeddings + MLP/logistic head, score 0-1
         (150M is a config-selected stretch, not the MVP default)
       - GO prediction: embedding kNN to GO terms (top 5 MF/BP), only annotated terms
       - Structure: nearest known fold from a precomputed ESMFold library; report
         `foldSimilarity`, never claim an ab-initio fold or TM-score
  → 5. Risk aggregator: one function — max(toxin_score, toxin-qualified homology risk, capped GO danger)
       → PASS (<0.30) / REVIEW (0.30 to <0.70) / BLOCK (>=0.70 or toxin homology >=95%)
  → 6. Verdict commits, then report generator (fpdf2 PDF via Lambda + S3 presigned URL)
```

Risk rule must be deterministic and explainable. No LLM in scoring or report text. Incomplete coverage (unscored ORF, failed branch, truncated ORF set, no ORF) floors the verdict at REVIEW — but a BLOCK signal always wins.

## 6. Data: Indian non-hazardous subset

Principle: **Defensive, public, non-hazardous only.** No full select-agent genomes.

MVP set ~300 sequences:
- **Positive-toxin slice (~80):** Short toxin domains/fragments from UniProt (e.g., phospholipase, aerolysin-like, cholera toxin B-subunit non-catalytic fragments) — only fragments <300aa, no full holotoxins, all BSL-1/2 teaching examples.
- **Indian endemic background (~150):** Cholera (*Vibrio cholerae* ctxB fragment), TB (*M. tuberculosis* housekeeping genes, not virulence operons), Dengue NS1 fragments (non-infectious), *E. coli* lab K-12, rice/wheat genes as negative controls.
- **Negatives (~70):** GFP, mCherry, Cas9-dead fragments, human insulin, lab vectors (pUC19 MCS).
- **Adversarial recoded (~20):** Codon-shuffled versions of toxin fragments (same protein, <70% DNA identity) to prove nucleotide homology fails but function catches. Generate offline with script, check in.

Sources: NCBI RefSeq, UniProt (reviewed only), DB posting with accession + version. UniProt toxin fragments are back-translated with a fixed codon table and marked `source_type=uniprot_backtranslated`. Store as `s3://.../datasets/v1/manifest.csv` with columns: id, accession, organism, length, label, source_type, source_url, risk_tier.

Safety gate: build script `scripts/filter_select_agents.py` drops any HHS/USDA select agent full sequence, any Australia Group list entry full-length, any >=300aa toxin. Manual PI review before publish.

## 7. Functional requirements

**F1 Upload:** drag-drop + paste. Validate FASTA, reject >10kb, show sequence-count + total-length preview (no browser-side ORF logic).
**F2 Job orchestration:** API GW `POST /jobs` → API Lambda validates, then writes job + idempotency keys + daily counter in one DynamoDB transaction, then asynchronously invokes the pipeline Lambda with retries disabled. The pipeline runs `orf → [nucleotide homology ∥ function] → aggregate → report` and writes stage updates. Frontend polls `GET /jobs/{id}`. No Step Functions in the MVP.
**F3 ORF viewer:** table of ORF start-end-frame-length + 24-aa protein snippet for PASS/REVIEW; snippet is null for BLOCK.
**F4 Scores:** toxin score bar (0-1) + threshold line, top-5 GO terms with model scores (not p-values), homology top-3 hits (nt %id).
**F5 Verdict:** PASS green / REVIEW amber / BLOCK red + 2-line reason: e.g., "ORF2 87aa: toxin score 0.82 + GO: toxin activity, 62% DNA id (nucleotide homology missed) → BLOCK".
**F6 Report export:** 1-page PDF: header, input hash, ORFs, scores, one-line benchmark context, policy footer + disclaimer. Stored in S3, presigned URL 15 min. PDF failure never removes the verdict; the report page renders a print view from `result`.
**F7 Benchmark page (`/benchmark`):** static table + confusion matrix nucleotide homology vs ours, false-negative list, methodology note, download CSV.
**F8 Policy note (`/policy`):** 400-word note: what we screen, what we don't, human-in-loop required, DBT compliance, contact biosafety officer.

Non-functional: Free Tier only, ap-southeast-2, Amplify hosting, pipeline Lambda 3GB/300s, API Lambda 256MB/10s, no VPC, CloudWatch basic, budget alarm $5, daily job cap 20, async retries 0.

## 8. AWS architecture (Free Tier)

```
Amplify (Next.js static export)
  → API Gateway HTTP API
  → API Lambda (Python 3.12 zip): validate, transactional idempotency + daily cap
  → async Invoke (Event, retries=0)
  → Pipeline Lambda (one ECR image: onnxruntime + numpy + mmseqs2 + fpdf2):
       ORF → [nucleotide homology ∥ function] → aggregate → report
  → S3: uploads/, intermediate/{jobId}/, results/, reports/, models/, datasets/, benchmark/
  → DynamoDB: jobs (summary + status), idempotency keys, daily counter
  → CloudWatch + Budgets
```

Why one pipeline Lambda: one cold start per job instead of five, one writer to S3/DynamoDB, no Step Functions 5-minute ceiling or ASL integration risk, and the whole pipeline is testable locally. Step Functions Express is an optional Demo Day stretch, not the MVP.

No VPC, NAT, EFS, SageMaker, HealthOmics, or Bedrock in the critical path. The runtime image uses ONNX Runtime, not PyTorch; training happens offline. Structure is a nearest-fold proxy, clearly labeled — not live ab-initio folding.

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the full contracts, IAM, timeouts, and cost model.

Repo structure: `/frontend`, `/infra (SAM)`, `/pipelines (orf, homology, toxin_go, benchmark, dataset)`, `/datasets/v1`, `/models/v1`, `/policy`, `/reviews`.

## 9. Benchmark + false-negative analysis (artifact)

Run offline, write `benchmark.json` + `benchmark.csv` + `metrics.json` + `summary.json` into the frontend static assets for the UI.

Metrics: accuracy, precision/recall for toxin class, **false-negative rate (FNR)** split by: native vs recoded, nucleotide homology vs function. Expected nucleotide-homology FNR ~25-30% on the recoded set; measure it in Phase 6.

Report section must show:
- Table: `seq_id | true_label | homology_verdict | our_verdict | toxin_score | note`
- 3+ case studies where nucleotide homology <70% id but toxin_score >=0.70.
- Limitations: small model, structure is a nearest-fold proxy (not folding), GO kNN limited to annotated terms, not clinical-grade, needs human review.

## 10. Safety policy (1-pager in app + repo)

1. Screening is advisory, not clearance. All REVIEW/BLOCK needs PI/biosafety officer sign-off.
2. No high-risk pathogen data hosted. Fragments only, for detection research.
3. No dual-use assistance: app refuses to optimize, redesign, or explain toxin mechanisms (block prompt + static disclaimer).
4. Logging: hash inputs, no long-term storage of BLOCK sequences beyond 30d, no sharing.
5. India alignment: cite DBT *Regulations & Guidelines for Recombinant DNA Research 2017*, IBSC role. Recommend institutional adoption.

Add `SAFETY.md` + in-UI banner.

## 11. UX pages (3 primary + policy)

1. `/` — hero: "Screen a DNA order.", eyebrow "Biosecurity screening for Indian university labs"; upload box + two labelled samples + verdict cards. The argument, benchmark snapshot and recoding explainer live at `/about`.
2. `/report?job=<id>` — ORFs, scores, verdict, download PDF. Query param because the app is a static export.
3. `/benchmark` + `/policy` — tables, false-negative analysis, note.

The two example buttons load precomputed full results + PDFs from `frontend/public/data/examples/` and are labeled "cached example". A "Run live" button submits the same FASTA through the real pipeline. If a live PDF fails, the report page renders a print-friendly view from `result`.

## 12. Build plan to hit Nov 30 (tomorrow) — crash path

The deadline is ~24h away, so Round 1 uses the cached-green crash path, not the full eight-phase sequence. The full sequence resumes for Demo Day.

**Round 1 fast path:**
1. Freeze `manifest.csv` (300 ids) + generate cached example JSON/PDF offline.
2. Deploy P0 skeleton + P1 dataset + cached-example frontend first. Upload → cached verdict → PDF must work without the live pipeline.
3. Run one consolidated Council at the cached-green checkpoint; fix Must-fix. No per-phase Council rounds before the deadline.
4. Wire the live async pipeline as the encore; keep the cached buttons as the video path.
5. Push public GitHub, fill Idea Brief + Build Summary, Drive folder with URL + repo + video.

**Demo script (<3min):** 0:00 campus lab problem, 0:40 cached safe→PASS, 1:10 cached recoded→nucleotide homology clean/ours BLOCK, 2:00 benchmark FNR, 2:30 AWS arch + impact. Add a live upload only if the pipeline is warm.

Post-hackathon (not Round 1): evaluate true ESMFold-small on Batch, Hindi/Marathi explainer, IBSC checklist PDF.

## 13. Risks

- ESM2/MMseqs2 live latency or image size misses budget → measure in Phase 2–3; cached demo results keep the video and Demo Day safe; live path is the encore.
- Biosecurity perception → mitigate with Safety + non-hazardous only + defensive framing in video first 15 sec.
- Bharat Impact questioning ("not everyday train/water problem") → reframe: "everyday for 1L+ biotech students; prevents next lab accident; Campus to Cloud = campus lab to cloud screening."
- PDF rendering fails → verdict already committed; HTML print fallback.
- Traffic spike → daily cap 20, reserved concurrency 10, budget alarms.

## 14. Deliverables checklist for submission folder

- `Idea-Brief.pdf` (problem, users, solution, impact)
- `Build-Summary.pdf` (arch diagram, services + why, Free Tier cost)
- `Live-URL.txt` + Builder Center alias
- `Repo-link.txt` (public)
- `Demo-Video.mp4` (<3min)
- `Benchmark.csv + Policy-Note.pdf`
