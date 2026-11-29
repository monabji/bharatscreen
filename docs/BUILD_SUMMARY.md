# Build Summary — BharatScreen

**Live app:** see `submission/Live-URL.txt` (filled after deploy)
**Repository:** https://github.com/monabji/bharatscreen
**Region:** `ap-south-1` (Mumbai) · **Mode:** AWS Free Tier, no NAT/VPC/GPU

## What was built

A working function-level biosecurity screen for academic DNA orders. Upload a FASTA file, get a
deterministic PASS / REVIEW / BLOCK verdict, an explainable reason list, and a one-page PDF.

## Architecture

```text
Browser (Amplify Hosting, Next.js static export)
   │  POST /jobs  ·  GET /jobs/{id}  ·  GET /jobs/{id}/report
   ▼
API Gateway HTTP API  ($default stage, 10 rps / 20 burst)
   ▼
API Lambda (zip, 256 MB / 10 s)
   │  validate FASTA · content hash · idempotency transaction · daily cap
   ├──▶ DynamoDB  bharatscreen-jobs   (jobs, IDEM#, HASH#, DAILY#, TTL 30d)
   ├──▶ S3        uploads/{jobId}.fasta
   └──▶ async invoke
          ▼
     Pipeline Lambda (container, 3 GB / 300 s, reserved concurrency 10)
        ORF (pure Python)
        ├── Homology: MMseqs2 DNA search vs 266 native fragments (~20 ms)
        └── Function: ESM-2 35M int8 ONNX → toxin head → GO kNN → fold proxy
        Aggregate (deterministic rules)
        ├──▶ S3 intermediate/{jobId}/*.json, results/{jobId}.json
        ├──▶ DynamoDB status DONE + summary (verdict committed before PDF)
        └──▶ S3 reports/{jobId}.pdf  (fpdf2, presigned 15 min)
```

**One pipeline Lambda, not five.** A single cold start, one writer to S3/DynamoDB, and the whole
pipeline is testable with `make api` on a laptop. Step Functions is a documented Demo Day stretch,
not the MVP.

## AWS services and why

| Service | Role | Why this service |
|---|---|---|
| Amplify Hosting | Static Next.js UI + CDN | Git deploys, zero server ops, Free Tier |
| API Gateway HTTP API | Public API, CORS, throttling | Cheapest API with native Lambda integration |
| Lambda `api` | Validation, idempotency, job creation | Scale to zero; 10 s / 256 MB is enough |
| Lambda `pipeline` | ORF, homology, function, aggregate, PDF | One cold start; 3 GB fits ONNX + MMseqs2 |
| S3 | Uploads, intermediates, results, PDFs, models, datasets | Durable, versioned, lifecycle-expired |
| DynamoDB | Job state, idempotency pointers, daily cap | Millisecond polling, TTL cleanup |
| ECR | One `bio-runtime` image | MMseqs2 + ONNX fit comfortably |
| CloudWatch | 14-day logs, error alarms | Native observability |
| AWS Budgets + SNS | $5 warning, $10 hard-stop, alarm email | Spend visibility plus a human alert |
| IAM | Least-privilege API and pipeline roles | Blast-radius control |

**Considered and rejected:** Step Functions Express (5-min cap, duplicate cold starts), EC2 (idle
cost), SageMaker/HealthOmics (no Free Tier), ESMFold live (too large/slow), VPC/EFS/NAT (cost),
runtime benchmark compute (latency/cost), an LLM in scoring or wording (non-deterministic).

## Contracts

- `POST /jobs` → 202 `{jobId, status, pollUrl}`; limits 20 records, 10,000 nt each, 50,000 nt total,
  200 KB body; daily cap 20.
- `GET /jobs/{id}` → summary while running, full result when `DONE`; stale `QUEUED` (>300 s) and
  `RUNNING` (>330 s) are marked `FAILED`.
- `GET /jobs/{id}/report` → 15-minute presigned URL; 409 while pending/failed.
- Errors: `INVALID_FASTA`, `TOO_MANY_SEQUENCES`, `SEQUENCE_TOO_LONG`, `TOTAL_TOO_LONG`,
  `BODY_TOO_LARGE`, `DAILY_CAP_REACHED`, `JOB_NOT_FOUND`, `INVOKE_FAILED`, `STALE_TIMEOUT`.
- Verdict: PASS < 0.30 · REVIEW 0.30–0.70 · BLOCK > 0.70 · ≥95% toxin identity is an automatic
  BLOCK. Any incomplete branch forces REVIEW, never PASS.

## Measured evidence

| Metric | Value |
|---|---|
| Toxin head AUROC (identity-cluster held-out) | **0.973** |
| Toxin head AUROC (family-held-out) | 0.696 |
| Toxin head AUROC (stratified, near-duplicate leakage) | 0.986 |
| Toxin head precision / recall (identity-cluster CV) | 0.898 / 0.815 |
| Recoded false-negative rate (model) | **0.0** (0/20) |
| Benchmark (286 records) | homology FNR **39.2%** · BharatScreen FNR **0.0%** |
| Recoded missed by homology | **13/20** |
| Case studies (homology clean, function ≥0.70) | **13** |
| BLOCK-only precision / recall | **0.99 / 1.00** |
| Triage precision / false-positive rate | 0.39 / 53.8% (long or truncated ORFs fail closed) |
| Local GFP job | `PASS 0.05`, ~4 s cold, PDF rendered |
| Local recoded job | `BLOCK 0.99`, homology **63.3%**, ~0.3 s warm |
| Model artifacts | ESM-2 35M int8 ONNX **34 MB**, head **<5 MB**, GO/fold indexes small |

## Safety and privacy

- Public BSL1/BSL2-demo fragments only; `scripts/filter_select_agents.py` fails closed.
- No full select-agent genome, no full holotoxin, no BSL-3/4 sequence.
- No LLM in scoring or report wording; templated text only.
- Raw sequences live under a random job id for 30 days; logs contain hashes and stages, not bases.
- Every REVIEW/BLOCK requires PI and IBSC sign-off.

## Cost

At the 20-job/day cap: 3 GB × ~60 s × 600 jobs ≈ 108,000 GB-s typical (p95 ~324,000, worst
~432,000), close to the 400,000 GB-s free allowance. API Gateway, DynamoDB, S3 and CloudWatch are inside their free tiers. Expected bill:
**$0.00** typical, worst case ~$0.53 over Free Tier; ECR storage above 500 MB may add a few cents. The daily cap is the hard spend stop.

## Deploy

```bash
make models
cd infra && ./deploy.sh --guided
```

Full runbook: [`infra/README.md`](../infra/README.md). If credentials are absent, the deploy is
queued in [`HUMAN_TASKS.md`](../HUMAN_TASKS.md) and the local demo path is already green.

## Known deviations from the PRD

- Toxin slice is 54 records (not ~80) and `ctxB` is absent: reviewed UniProt toxins rarely expose a
  retrievable RefSeq CDS, and we refuse to back-translate protein into fabricated DNA.
- Models are baked into the container as well as seeded to S3, to avoid a 34 MB cold-start download.
- Homepage example buttons load cached JSON/PDF by design; "Run live" exercises the full pipeline.
- Structure above 150 aa is labelled `deferred`; the fold proxy is embedding similarity, not TM-score.
