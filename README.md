<img src="assets/icon.svg" width="64" height="64" alt="">

# Obex

**Function-level biosecurity screening for academic DNA synthesis.**
Paste a DNA order, get a PASS / REVIEW / BLOCK report in under three minutes — built for Indian
university labs.

*Obex* is Latin for the bolt that holds a door shut — the check between a sequence and a synthesis order.

> **Advisory only.** Obex is a defensive screening tool. It cannot design, optimize, or
> synthesize biological agents, and it never clears a sequence for use. Every REVIEW or BLOCK
> requires PI and Institutional Biosafety Committee sign-off. Read [`SAFETY.md`](SAFETY.md) first.

## Why

Any student can order synthetic DNA. The usual check is a BLAST hit against a US select-agent
list, which misses codon-recoded sequences, novel variants, and India-relevant hazards. Obex
adds a **function** layer: ORFs are translated, embedded with a small protein language model,
scored for toxin-like function and GO terms, and combined with a DNA homology baseline into one
explainable verdict.

## What works today

- Six-frame ORF detection (ATG→STOP, ≥75 nt, both strands), 20-ORF cap.
- MMseqs2 DNA homology against 266 native public fragments (the 286-record benchmark set).
  Each recoded sequence is 62.6–66.2 % identical to its parent; 13 of 20 fall below 70 % against
  any toxin reference, while 7 still hit a homolog above 70 % — the benchmark reports both.
- ESM-2 35M **int8 ONNX** embeddings → calibrated toxin head → GO kNN → nearest-fold proxy.
  Headline AUROC is 0.973 on identity-cluster-held-out data; a family-held-out estimate is 0.696,
  so a genuinely novel toxin family can be missed (documented in the limitations).
- Deterministic aggregation: PASS < 0.30 · REVIEW 0.30–<0.70 · BLOCK ≥ 0.70 · ≥95 % toxin identity
  is an automatic BLOCK. Incomplete screening fails closed to REVIEW.
- One-page fpdf2 PDF, a JSON report, a static benchmark with false-negative analysis, and a
  policy note mapped to DBT 2017.
- Local API + Next.js frontend run the **real** pipeline; a SAM stack deploys the same code to AWS.

### Benchmark (286 records, same production modules)

| | Homology baseline (70 %) | Obex |
|---|---:|---:|
| False-negative rate | 39.2 % | **0.0 %** |
| Recoded missed | 13 / 20 | **0 / 20** |
| BLOCK-only precision | 1.00 | **0.99** |
| Triage false-positive rate | 1.9 % | 53.8 % |

At triage level (REVIEW counts as flagged) the tool is deliberately over-cautious: long or 3′-truncated harmless ORFs fail closed to REVIEW, so about half of harmless fragments are flagged. BLOCK precision stays 0.99. Native toxin rows are in-sample; the recoded set tests DNA-level evasion, not novel-family discovery. See the limitations box on `/benchmark`.

Evidence: [`benchmark.csv`](benchmark.csv) · [`benchmark.metrics.json`](benchmark.metrics.json) ·
[`benchmark.homology_false_negatives.csv`](benchmark.homology_false_negatives.csv) ·
[`frontend/public/data/benchmark.json`](frontend/public/data/benchmark.json).

## Quick start (no AWS account)

```bash
make setup          # .venv, Python deps, frontend deps, MMseqs2 binary
make models         # dataset -> MMseqs DB -> embeddings -> head -> ONNX int8 (first run ~5 min)
make api            # http://localhost:3001/docs
make web            # http://localhost:3000
```

Demo pages:

- `/` — screening tool plus two sample sequences that load into it
- `/about` — why function screening matters, benchmark snapshot and pipeline
- `/report?example=gfp` — cached PASS report + PDF
- `/report?example=recoded-toxin` — cached BLOCK report + PDF
- `/benchmark`, `/policy`

The API falls back to a file-backed store when `JOBS_TABLE` is unset, so the full
upload → verdict → PDF path works offline.

### End-to-end check

```bash
make smoke          # health -> GFP PASS -> recoded BLOCK -> PDF
make preflight      # models, dataset, benchmark, frontend, API checks
make test           # 100+ tests
```

## API

```bash
curl -s -X POST http://localhost:3001/jobs \
  -H 'content-type: application/json' \
  -d '{"filename":"gfp.fasta","clientId":"local-demo","fasta":">gfp\nATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGACGGCGACGTAAACGGCCACAAGTTCAGCGTGTCCGGCGAGGGCGAGGGCGATGCCACCTACGGCAAGCTGACCCTGAAGTTCATCTGCACCACCGGCAAGCTGCCCGTGCCCTGGCCCACCCTCGTGACCACCCTGACCTACGGCGTGCAGTGCTTCAGCCGCTACCCCGACCACATGAAGCAGCACGACTTCTTCAAGTCCGCCATGCCCGAAGGCTACGTCCAGGAGCGCACCATCTTCTTCAAGGACGACGGCAACTACAAGACCCGCGCCGAGGTGAAGTTCGAGGGCGACACCCTGGTGAACCGCATCGAGCTGAAGGGCATCGACTTCAAGGAGGACGGCAACATCCTGGGGCACAAGCTGGAGTACAACTACAACAGCCACAACGTCTATATCATGGCCGACAAGCAGAAGAACGGCATCAAGGTGAACTTCAAGATCCGCCACAACATCGAGGACGGCAGCGTGCAGCTCGCCGACCACTACCAGCAGAACACCCCCATCGGCGACGGCCCCGTGCTGCTGCCCGACAACCACTACCTGAGCACCCAGTCCGCCCTGAGCAAAGACCCCAACGAGAAGCGCGATCACATGGTCCTGCTGGAGTTCGTGACCGCCGCCGGGATCACTCTCGGCATGGACGAGCTGTACAAGTAA\n"}'
# 202 {"jobId":"…","status":"QUEUED","pollUrl":"…/jobs/…"}

curl -s http://localhost:3001/jobs/<jobId>        # status, stage, summary; result when DONE
curl -s http://localhost:3001/jobs/<jobId>/report # {"url": "...", "expiresIn": 900}
```

Limits: 20 records, 10,000 nt each, 50,000 nt total, 200 KB body, 20 jobs/day.
Errors: `INVALID_FASTA`, `TOO_MANY_SEQUENCES`, `SEQUENCE_TOO_LONG`, `TOTAL_TOO_LONG`,
`BODY_TOO_LARGE`, `DAILY_CAP_REACHED`, `JOB_NOT_FOUND`, `INVOKE_FAILED`, `STALE_TIMEOUT`.

## Architecture

```text
Amplify (Next.js static export)
  → API Gateway HTTP API
  → API Lambda (zip, 256 MB / 10 s): validate, idempotency, daily cap
  → async invoke
  → Pipeline Lambda (container, 3 GB / 300 s): ORF → [MMseqs2 ∥ ONNX function] → aggregate → PDF
  → S3 (uploads, intermediates, results, reports, models, datasets)
  → DynamoDB (jobs, idempotency pointers, daily counter, TTL 30d)
  → CloudWatch alarms + $5/$10 budgets
```

One pipeline Lambda, one cold start, no Step Functions in the MVP, no VPC/NAT/EFS/GPU.
Full contracts: [`ARCHITECTURE.md`](ARCHITECTURE.md). Deploy runbook: [`infra/README.md`](infra/README.md).

## Live deployment

| What | URL |
|---|---|
| Site (Amplify Hosting) | https://main.d1ynaxq7mgl8mj.amplifyapp.com |
| API | https://tc5f5mopeb.execute-api.ap-southeast-2.amazonaws.com |
| Health | https://tc5f5mopeb.execute-api.ap-southeast-2.amazonaws.com/health |

Region `ap-southeast-2` (Sydney) — the Region assigned to this AWS project. Account concurrency is
10, so the pipeline Lambda reserves none; the 20/day job cap is the spend guard.

## Deploy (Free Tier, ap-southeast-2)

```bash
export AWS_PROFILE=obex AWS_REGION=ap-southeast-2
export ALERT_EMAIL=you@example.com          # optional: budget + alarm subscribers
export ALLOWED_ORIGIN=https://main.<app-id>.amplifyapp.com
cd infra && ./deploy.sh
```

`deploy.sh` builds and pushes the pipeline image, packages the API zip to S3, deploys the SAM stack
through CloudFormation, and seeds the bucket. It is idempotent — rerun it for any change. The site is
built separately because `NEXT_PUBLIC_API_URL` is baked in at build time:

```bash
cd frontend && NEXT_PUBLIC_API_URL=<ApiUrl output> npm run build
# then deploy frontend/out to Amplify (manual deploy) or connect the repo with amplify.yml
```

Verify the deployed stack with `python scripts/smoke.py <ApiUrl output>`.

## Repository layout

```text
frontend/            Next.js static export (5 pages, cached samples)
api/                 Shared API service + local FastAPI server + Lambda handler
pipelines/
  common/            limits, FASTA validation, hashing
  orf/               six-frame ORF caller
  homology/          MMseqs2 DNA baseline + native DB builder
  toxin_go/          ONNX embeddings, toxin head, GO kNN, aggregator
  dataset/           accession fetch, recoding, manifest build
  benchmark/         full-dataset evaluation + cached examples
  report/            one-page fpdf2 PDF
  pipeline.py        the only pipeline executor
  store.py           DynamoDB/S3 store + local file store
datasets/v1/         manifest, sequences, annotations, datasheet, stats
models/v1/           head, GO index, fold library, MMseqs DB, ONNX (gitignored)
infra/               SAM template, Dockerfile.bio, deploy runbook
policy/              India-aligned policy note
reviews/             architecture + council records
docs/                idea brief, build summary, demo script, decisions
```

## Tests and evidence

```bash
make test      # pytest: ORF, homology, aggregator, API, report, dataset, pipeline
make lint      # ruff + eslint
make bench     # regenerate benchmark + frontend data (deterministic hash)
make docs      # Idea Brief / Build Summary / Policy Note PDFs
```

## Safety, privacy, limits

- Public BSL1/BSL2-demo fragments only; `scripts/filter_select_agents.py` fails closed.
- No full select-agent genome, no full holotoxin, no BSL-3/4 data.
- No LLM in scoring or report wording.
- Sequences are stored under a random job id for 30 days; logs contain hashes and stages, not bases.
- Small model, short fragments, 400 aa scoring cap, structure deferred above 150 aa, human review
  mandatory. Family-held-out AUROC is 0.70; an entirely novel toxin family can be missed. A PASS is
  not a safety certificate.

Licence: research and hackathon prototype. Not for clinical, regulatory, or commercial screening.
