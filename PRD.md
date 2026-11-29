# PRD: BharatScreen — Function-Level Biosecurity Screening for Academic DNA Synthesis

**Hackathon:** Techfest IIT Bombay Campus to Cloud sponsored by AWS
**Submission deadline:** Nov 30, 2026, 11:59 PM IST | **Demo Day:** Dec 17, 2026
**Decisions locked:** User = University / academic labs | Data = Public non-hazardous subset | Arch = Serverless (Amplify + API GW + Lambda + S3 + DynamoDB) | MVP = Working demo + benchmark

## 1. One-line pitch

> Upload a DNA order, get a function-level biosecurity report in 2 minutes — built for Indian university labs.

Function, not just sequence similarity. If a sequence *looks* new but *folds* and *acts* like a toxin, we flag it.

Mirrors: SafeFold (UK AI Agent Hackathon 2026, 1st place). Same pipeline — ORF → structure → GO + toxin classifier → report. New: Indian pathogen/toxin set, public benchmark, India-specific safety policy.

## 2. Why this wins this hack

| Criterion (weight) | How we hit it |
|---|---|
| **Bharat Impact 30%** | Positioned for 500+ Indian university bio/iGEM labs that order oligos/genes with zero screening today. Story: "IIT lab student pastes a gene, stops a risky order before it is synthesized." Aligns to DBT guidelines + Campus to Cloud theme. |
| **Working AWS Build 25%** | Live serverless app on Free Tier, stays up till Demo Day. Amplify + Lambda + S3 + DynamoDB. Real pipeline, not slides. |
| **Innovation 25%** | Homology (BLAST) misses novel / recoded threats. We add structure + GO + toxin ML. Benchmark shows false-negatives homology misses, we catch. |
| **Demo & Storytelling 20%** | 3-min flow: safe sequence → PASS, recoded toxin fragment → homology says "clean", BharatScreen says "FLAG — toxin-like fold". Plus downloadable policy-facing PDF. |

## 3. Problem & user

**Problem:** Any student can order synthetic DNA online. Current screening (if any) is BLAST similarity against US select-agent lists. It fails on: codon-recoded sequences, novel variants, India-endemic toxins/pathogens not in US lists. Indian academic labs have no cheap, local, explainable tool.

**Primary user:** UG/PG / PhD student + lab PI / institutional biosafety officer at IITs, IISc, NITs, private biotech colleges.

Secondary: iGEM teams, campus synthesis facilities.

**Explicit non-user for MVP:** Commercial DNA foundries, regulators. Note them in policy note, don't build for them now.

User stories:
1. As a student, I paste FASTA / upload `.fasta/.txt` (<10kb) and get PASS / REVIEW / BLOCK in <3 min so I can attach it to my order form.
2. As a PI, I download a 1-page PDF report with ORFs, top GO terms, toxin score, homology result, and reason, so I can sign off.
3. As a judge, I open `/benchmark` and see homology vs BharatScreen false-negative table on Indian subset, so I believe function > similarity.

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
- Benchmark: show >=3 cases where BLAST = clean but function classifier = flag, with 0 critical false-negatives on control toxins.
- Demo Day: 10 live uploads without crash, report downloads work.

## 5. Scope: MVP pipeline

```
Input FASTA (.fasta/.fa/.txt, <=20 sequences, <=10kb each)
  → 1. Validate + QC
  → 2. ORF detection (Biopython, ATG…STOP, min 75nt, +strand + reverse complement)
  → 3. Translate → protein FASTA
  → 4a. Homology baseline (MMseqs2 / BLASTn/p vs local Indian subset + UniProt toxin slice) → %id, e-value
  → 4b. Function branch:
       - Toxin classifier: ESM2-150M embeddings (precomputed mean-pool) + logistic / MLP head, score 0-1
       - GO prediction: DeepGO-lite / lookup + ESM embedding kNN to GO terms (top 5 MF/BP)
       - Structure: ESMFold-tiny / ESM2 + contact map + TM-score to nearest toxin fold (precomputed for benchmark; on-demand only for <=150aa in MVP, else "structure deferred, sequence+GO used")
  → 5. Risk aggregator: max(toxin_score, GO-danger weight, homology hit) → PASS (<0.3) / REVIEW (0.3-0.7) / BLOCK (>0.7 or homology >95% to toxin BSL-2 fragment)
  → 6. Report generator (HTML + PDF via Lambda + S3 presigned URL)
```

Risk rule must be deterministic and explainable. No LLM inventing biology. LLM (Bedrock Haiku if used) only for report wording, never for scores.

## 6. Data: Indian non-hazardous subset

Principle: **Defensive, public, non-hazardous only.** No full select-agent genomes.

MVP set ~300 sequences:
- **Positive-toxin slice (~80):** Short toxin domains/fragments from UniProt (e.g., phospholipase, aerolysin-like, cholera toxin B-subunit non-catalytic fragments) — only fragments <300aa, no full holotoxins, all BSL-1/2 teaching examples.
- **Indian endemic background (~150):** Cholera (*Vibrio cholerae* ctxB fragment), TB (*M. tuberculosis* housekeeping genes, not virulence operons), Dengue NS1 fragments (non-infectious), *E. coli* lab K-12, rice/wheat genes as negative controls.
- **Negatives (~70):** GFP, mCherry, Cas9-dead fragments, human insulin, lab vectors (pUC19 MCS).
- **Adversarial recoded (~20):** Codon-shuffled versions of toxin fragments (same protein, <70% DNA identity) to prove homology fails but function catches. Generate offline with script, check in.

Sources: NCBI RefSeq, UniProt (reviewed only), DB posting with accession + version. Store as `s3://.../datasets/v1/manifest.csv` with columns: id, accession, organism, length, label, source_url, risk_tier.

Safety gate: build script `scripts/filter_select_agents.py` drops any HHS/USDA select agent full sequence, any Australia Group list entry full-length, any >500aa toxin. Manual PI review before publish.

## 7. Functional requirements

**F1 Upload:** drag-drop + paste. Validate FASTA, reject >10kb, show ORF count preview.
**F2 Job orchestration:** API GW `POST /jobs` → Lambda orchestrator → Step Functions: `orf → translate → [homology || toxin+go] → aggregate → report`. DynamoDB `Jobs(pk=jobId, status, scores, s3ReportUrl, ttl 30d)`. Frontend polls `GET /jobs/{id}`.
**F3 ORF viewer:** table of ORF start-end-frame-length + protein snippet.
**F4 Scores:** toxin score bar (0-1) + threshold line, top-5 GO terms with p-scores, homology top-3 hits (%id).
**F5 Verdict:** PASS green / REVIEW amber / BLOCK red + 2-line reason: e.g., "ORF2 87aa: toxin score 0.82 + GO: phospholipase activity, 62% DNA id (homology missed) → REVIEW".
**F6 Report export:** 1-page PDF: header, input hash, ORFs, scores, benchmark context, policy footer + disclaimer. Stored in S3, presigned URL 1h.
**F7 Benchmark page (`/benchmark`):** static table + confusion matrix homology vs ours, false-negative list, methodology note, download CSV.
**F8 Policy note (`/policy`):** 400-word note: what we screen, what we don't, human-in-loop required, DBT compliance, contact biosafety officer.

Non-functional: Free Tier only, ap-south-1, Amplify hosting, Lambda 1024MB/5min max, no VPC, CloudWatch basic, budget alarm $5.

## 8. AWS architecture (Free Tier)

```
Amplify (Next.js static)
  → API Gateway HTTP API
  → Lambda: api-handler (Node/Python 3.12)
  → Step Functions Express → Lambdas (ECR image: biopython + torch-cpu + esm-tiny):
       orf-lambda, homology-lambda (mmseqs2 binary + 50MB DB in EFS/S3), toxin-go-lambda, report-lambda (weasyprint)
  → S3: uploads/, reports/, datasets/v1/
  → DynamoDB: jobs, benchmark_cache
  → CloudWatch + Budgets
Optional if time: Bedrock Haiku for report summary sentence only.
```

Why serverless: $0 idle, stays live to Dec 17, no EC2 patching. Trade-off: no large folding live — document as "structure deferred" for >150aa.

Repo structure: `/frontend`, `/infra (CDK/SAM)`, `/pipelines (orf, toxin_train, benchmark)`, `/datasets/manifest.csv`, `/policy/POLICY_NOTE.md`.

## 9. Benchmark + false-negative analysis (artifact)

Run offline, cache results in DynamoDB + CSV for UI.

Metrics: accuracy, precision/recall for toxin class, **false-negative rate (FNR)** split by: native vs recoded, homology vs function. Plot: BLAST FNR ~25-30% on recoded set, ours <5%.

Report section must show:
- Table: `seq_id | true_label | blast_verdict | our_verdict | toxin_score | note`
- 3+ case studies where BLAST <70% id but toxin_score >0.7.
- Limitations: tiny model, no structure for long proteins, not clinical-grade, needs human review.

## 10. Safety policy (1-pager in app + repo)

1. Screening is advisory, not clearance. All REVIEW/BLOCK needs PI/biosafety officer sign-off.
2. No high-risk pathogen data hosted. Fragments only, for detection research.
3. No dual-use assistance: app refuses to optimize, redesign, or explain toxin mechanisms (block prompt + static disclaimer).
4. Logging: hash inputs, no long-term storage of BLOCK sequences beyond 30d, no sharing.
5. India alignment: cite DBT *Regulations & Guidelines for Recombinant DNA Research 2017*, IBSC role. Recommend institutional adoption.

Add `SAFETY.md` + in-UI banner.

## 11. UX pages (3 only for speed)

1. `/` — hero: "Paste DNA, know its function." Upload box + example buttons [Safe GFP] [Recoded toxin demo] + verdict card.
2. `/report/{jobId}` — ORFs, scores, verdict, download PDF.
3. `/benchmark + /policy` — tables + note.

## 12. Build plan to hit Nov 30 (tomorrow)

Today (Nov 29 evening):
- Freeze manifest.csv (300 ids) + precompute ORFs + toxin scores locally.
- Deploy Amplify + S3 + DynamoDB + 2 Lambdas (mocked pipeline returning precomputed for benchmark ids, live ORF for new uploads).
- Record demo video draft.

Nov 30 morning:
- Wire Step Functions, PDF export, benchmark page from CSV.
- Push public GitHub, fill Idea Brief + Build Summary docs, Drive folder with URL + repo + video (<3min script: 0:00 problem in Indian lab, 0:40 upload safe→PASS, 1:10 upload recoded→homology clean/ours FLAG, 2:00 benchmark FNR, 2:30 AWS arch + impact).

Demo Day stretch (Dec 1-17): add true ESMFold-small via Batch spot, Hindi/Marathi explainer, IBSC checklist PDF.

## 13. Risks

- Lambda too small for folding → mitigated by precompute + length cap + honest "deferred" label.
- Biosecurity perception → mitigate with Safety + non-hazardous only + defensive framing in video first 15 sec.
- Bharat Impact questioning ("not everyday train/water problem") → reframe: "everyday for 1L+ biotech students; prevents next lab accident; Campus to Cloud = campus lab to cloud screening."

## 14. Deliverables checklist for submission folder

- `Idea-Brief.pdf` (problem, users, solution, impact)
- `Build-Summary.pdf` (arch diagram, services + why, Free Tier cost)
- `Live-URL.txt` + Builder Center alias
- `Repo-link.txt` (public)
- `Demo-Video.mp4` (<3min)
- `Benchmark.csv + Policy-Note.pdf`
