# ARCHITECTURE.md — Obex

**Status:** v2.2 concise · frozen
**Scope:** Round 1 MVP + Demo Day
**Companions:** [`PRD.md`](PRD.md) · [`phases.md`](phases.md) · [`SAFETY.md`](SAFETY.md) · [`AGENTS.md`](AGENTS.md)
**Review history:** [`reviews/architecture-review.md`](reviews/architecture-review.md)

> Technical source of truth for interfaces, limits, and state. Product scope stays in `PRD.md`; execution order stays in `phases.md`.

---

## 1. Constraints

| Goal | Target |
|---|---|
| Latency | p95 upload → verdict < 3 min for 2 kb |
| Cost | $0 at demo volume; hard cap < $5/month |
| Reliability | Live through 17 Dec; 10/10 demo uploads |
| Safety | Deterministic, fail-closed, advisory-only |
| Build | One-day MVP; two Lambdas, one image, one bucket, one table |
| Region | `ap-southeast-2` |

**Non-goals:** live ab-initio folding, foundry integration, accounts, billing, streaming.

---

## 2. Shape

```mermaid
flowchart LR
  U["Browser"] --> AMP["Amplify<br/>static Next.js"]
  AMP -->|"POST /jobs · GET /jobs/:id"| GW["API Gateway<br/>HTTP API"]
  GW --> API["API Lambda<br/>validate · idempotency · cap"]
  API --> DDB[("DynamoDB<br/>jobs · idem · daily")]
  API --> S3[("S3<br/>uploads · results · reports · models")]
  API -->|"async invoke, retries=0"| PIPE["Pipeline Lambda<br/>3 GB · 300 s"]
  PIPE --> ORF["ORF"]
  PIPE --> HOM["MMseqs2<br/>nucleotide"]
  PIPE --> FUN["ESM2 ONNX<br/>toxin + GO"]
  ORF --> S3
  HOM --> S3
  FUN --> S3
  PIPE --> AGG["Aggregate<br/>one risk function"]
  AGG --> S3
  AGG --> DDB
  PIPE --> REP["PDF<br/>fpdf2"]
  REP --> S3
```

One async pipeline Lambda runs ORF → homology ∥ function → aggregate → report. No Step Functions, VPC, NAT, EFS, SageMaker, or Bedrock in the MVP. Step Functions is an optional single-task stretch only.

---

## 3. Decisions

| Decision | Why |
|---|---|
| **Async pipeline Lambda, no SFN** | One cold start, no 5-min ceiling, one writer, local testability |
| **ESM2-35M ONNX int8** default; 150M config stretch | Fits 3 GB; no PyTorch runtime |
| **One bio container** | Shared deps; one image |
| **DDB summary + S3 result JSON** | Avoids 400 KB item limit; cheap polling |
| **Nucleotide MMseqs2** (`--dbtype 2`) | Recoded DNA keeps protein identity; protein search would defeat the benchmark |
| **One risk function** | Removes contradictory thresholds; GO alone can only REVIEW |
| **Transactional idempotency + daily cap** | No duplicate jobs, orphan pointers, or cap leakage |
| **Conditional writes + async retries 0** | A late invocation cannot resurrect a failed job |
| **Verdict commits before PDF** | PDF failure cannot erase a verdict |
| **Static benchmark + cached demo JSON/PDF** | Demo never depends on cold inference |
| **Query-param report route** | Required by `output: "export"` |
| **No LLM in scoring or report text** | Deterministic, reproducible, safer |
| **One bucket/table, no VPC/EFS/NAT** | Avoids the main Free Tier traps |

---

## 4. Runtime

| Component | Memory / timeout | Job |
|---|---|---|
| API Lambda | 256 MB / 10 s | Validate, transaction, invoke |
| Pipeline Lambda | 3,008 MB / 300 s | ORF, homology, function, aggregate, PDF |
| Pipeline settings | — | `EphemeralStorage=1024`, reserved concurrency 10, `MaximumRetryAttempts=0` |
| API Gateway | 10 MB platform cap | App-level body cap 200 KB |
| Amplify | static export | UI, cached examples |

Threads: `OMP_NUM_THREADS=1`, ONNX intra-op 1, MMseqs2 `--threads 1`. Homology and function run in two worker threads; measure parallel vs sequential in Phase 2.

---

## 5. Lifecycle

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant D as DynamoDB
  participant S as S3
  participant P as Pipeline
  B->>A: POST /jobs {fasta, clientId}
  A->>D: TransactWrite IDEM + HASH + JOB + DAILY
  A->>S: PutObject upload
  A->>P: Invoke Event (retries=0)
  A-->>B: 202 {jobId, absolute pollUrl}
  P->>D: RUNNING (only if QUEUED)
  P->>S: intermediates + result + PDF
  P->>D: DONE (only if RUNNING), then report.status
  loop poll 1.5–5 s, cap 6 min
    B->>A: GET /jobs/{id}
    A-->>B: summary; result only when DONE
  end
```

**Status:** `QUEUED`, `RUNNING`, `DONE`, `FAILED`.
**Stage:** `QUEUED`, `VALIDATING`, `ORF`, `SCREENING`, `AGGREGATING`, `REPORTING`.

**Stale/conditional rules**

- Pipeline first write: `RUNNING` only from `QUEUED`. Later writes require `RUNNING`; otherwise log `JOB_CLOSED` and stop.
- API marks `RUNNING` > 330 s or `QUEUED` > 300 s as `FAILED`, conditional on the `status` and `updatedAt` it read.
- Frontend poll cap 6 min; after 3 min show “taking longer”, after 6 min “still running — check again”.
- `DONE` + `report.status=PENDING` is not auto-failed; UI uses print fallback; report endpoint returns `409`.
- Async invoke retries = 0.

---

## 6. Contracts

### API

`POST /jobs`

```json
{ "filename": "order.fasta", "fasta": ">seq\nATGC…", "clientId": "uuid", "idempotencyKey": "uuid" }
```

Limits: 1–20 sequences, ≤10,000 nt each, ≤50,000 nt total, ≤200 KB app-level body, `ACGTN` + IUPAC.

`202`: `{ jobId, status: "QUEUED", pollUrl: "<absolute>" }`.

`GET /jobs/{id}`: while running returns `{jobId,status,stage,branches,report,createdAt,updatedAt}`. On `DONE` adds `{summary,result,versions}`. `result` fields:

- `verdict` (`PASS|REVIEW|BLOCK`), `riskScore`, `reasons[]`, `reasonCodes[]`, `incomplete`
- `orfs[]`: `id,start,end,frame,lengthNt,lengthAa,proteinSha256,proteinSnippet,scored`
- `proteinSnippet`: ≤24 aa, only for PASS/REVIEW; `null` for BLOCK
- `homology`: `status,maxPctId,topHits[{hitId,label,pctId,evalue}]`
- `function`: `status,toxinScore,goTerms[{id,name,score}],structure{mode,nearestPdbId,foldSimilarity}`
- `versions`: `pipeline,dataset,model,gitSha`

`GET /jobs/{id}/report`: `{url,expiresIn:900}`. `409 REPORT_NOT_READY` / `REPORT_FAILED`.

`GET /health`: 200 with `models:"stub"` in P0, `"ok"` after P3; 503 only if DDB/S3 fails or manifest is missing after P3.

**Errors**

| Code | HTTP |
|---|---|
| `INVALID_FASTA`, `TOO_MANY_SEQUENCES` | 400 |
| `SEQUENCE_TOO_LONG`, `TOTAL_TOO_LONG`, `BODY_TOO_LARGE` | 413 |
| `DAILY_CAP_REACHED`, `RATE_LIMITED` | 429 |
| `JOB_NOT_FOUND` | 404 |
| `RETRY_WITH_NEW_KEY`, `REPORT_NOT_READY`, `REPORT_FAILED` | 409 |
| `SCREENING_DISABLED` | 503 |
| `INTERNAL` | 500 |

Job-level `error.code` may also be `INVOKE_FAILED`, `INVOKE_LOST`, or `STALE_TIMEOUT`.

### DynamoDB

Table `obex-jobs`, on-demand, TTL enabled.

| Key | Value | TTL |
|---|---|---|
| `JOB#<id>` / `META` | Job summary, status, branches, report, S3 pointers, versions | 30 d |
| `IDEM#<clientKey>` / `META` | `jobId` | 10 min |
| `HASH#<clientId>#<sha256>` / `META` | `jobId` | 10 min |
| `DAILY#<YYYY-MM-DD UTC>` / `META` | `count` | 2 d |

- Job + IDEM + HASH + DAILY are one `TransactWriteItems`. Only the winner invokes.
- Daily counter: `ADD count 1` with `attribute_not_exists(count) OR count < :cap`; cap **20**.
- Duplicate pointer → return existing job; if existing is `FAILED` → `409 RETRY_WITH_NEW_KEY`.
- No whole-item `PutItem` after creation. All updates are attribute-scoped and conditional.
- Date key UTC.

### S3

One bucket, SSE-S3, Block Public Access, versioning.

```text
uploads/{jobId}.fasta                 30 d
intermediate/{jobId}/{orf,homology,function}.json  30 d
results/{jobId}.json                  30 d
reports/{jobId}.pdf                   30 d
models/v1/manifest.json               no expiry
models/v1/…                           no expiry
datasets/v1/…                         no expiry
benchmark/v1/{benchmark,metrics,summary}.json  no expiry
```

Only the pipeline writes intermediates/results/reports. Reports are presigned GET, 15 min.

### Enums

| Field | Values |
|---|---|
| `status` | `QUEUED`, `RUNNING`, `DONE`, `FAILED` |
| `stage` | `QUEUED`, `VALIDATING`, `ORF`, `SCREENING`, `AGGREGATING`, `REPORTING` |
| `homology.status` | `PENDING`, `OK`, `FAILED` |
| `function.status` | `PENDING`, `OK`, `PARTIAL`, `NO_ORF`, `FAILED` |
| `report.status` | `PENDING`, `READY`, `FAILED` |
| `structure.mode` | `nearest_fold`, `no_confident_fold`, `deferred` |
| `reasonCodes` | `ORF_TRUNCATED`, `UNSCORED_ORF`, `HOMOLOGY_UNAVAILABLE`, `FUNCTION_UNAVAILABLE`, `NO_ANALYZABLE_ORF` |

---

## 7. Pipeline

| Stage | Timeout | Retries |
|---|---:|---:|
| Validate + ORF | 20 s | 0 |
| Homology | 60 s | 1 |
| Function | 90 s | 1 |
| Aggregate | 10 s | 0 |
| Report | 30 s | 0 |
| Total | 300 s | — |

Worst case ~240 s + cold start. p95 target <3 min.

**ORF:** pure Python, six frames, `ATG`→`TAA/TAG/TGA`, min 75 nt, dedupe, longest per locus, cap 20. More than 20 → `ORF_TRUNCATED` + REVIEW. No ORF → `NO_ANALYZABLE_ORF` + REVIEW.

**Homology:** nucleotide DB (`mmseqs createdb --dbtype 2`) from Phase-1 nucleotide FASTAs; UniProt fragments back-translated. `pctId` = nucleotide identity. No translated/protein search. Top 3 hits. Fail → `HOMOLOGY_UNAVAILABLE`, REVIEW.

**Function:** ESM2-35M ONNX int8, toxin head, GO kNN, nearest-fold proxy. Score every ORF ≤400 aa up to 20. Any unscored ORF → `UNSCORED_ORF`, `PARTIAL`, REVIEW. Fail → `FUNCTION_UNAVAILABLE`, REVIEW.

**Aggregation:**

```text
homologyRisk =
  1.0  toxin hit >= 95% nt identity
  0.5  toxin hit >= 70%
  0.3  toxin hit >= 40%
  0.0  otherwise

goDangerCapped = min(max GO weight, 0.60)
riskScore = max(toxinScore, homologyRisk, goDangerCapped)

verdict = BLOCK  if riskScore >= 0.70
          REVIEW if riskScore >= 0.30
          PASS   otherwise

if incomplete and verdict != BLOCK: verdict = REVIEW
```

- GO alone can only REVIEW.
- Homology risk is toxin-qualified at every tier.
- BLOCK always wins over incomplete coverage.
- Boundaries: `>=0.70`, `>=0.30`, `>=95%`. Same in PRD/phases.

**Report:** `fpdf2`, one page, with a one-line benchmark context from `benchmark/v1/summary.json`. Verdict and result commit before PDF. PDF failure only sets `report.status=FAILED`; frontend print view is the fallback. 24-aa snippet only for PASS/REVIEW; BLOCK has none.

---

## 8. Frontend

- `/` upload/paste + cached GFP and recoded-toxin examples.
- `/report?job=<id>` verdict, ORFs, scores, homology, PDF.
- `/benchmark` static metrics/case studies.
- `/policy` safety note.
- Poll cap 6 min; cached examples load JSON + PDF from `frontend/public/data/examples/`; “Run live” uses the API.
- Failed PDF → print view from `result`.
- Failed job retry → fresh idempotency key.
- Random `clientId` in localStorage; no auth, cookies, analytics, or PII.
- Mobile-first, text + icon + color for verdict, `aria-valuenow` on score bars.

---

## 9. Security and safety

| Principal | Access |
|---|---|
| API | `PutObject uploads/*`; `GetObject results/*`, `reports/*`, `models/v1/manifest.json`; DDB item/transaction; invoke pipeline only |
| Pipeline | `GetObject uploads/*`, `intermediate/*`, `models/*`, `datasets/*`; `PutObject intermediate/*`, `results/*`, `reports/*`; DDB update/get |

- API throttle 10 rps, burst 20; app-level 200 KB body.
- Pipeline reserved concurrency 10; async retries 0.
- Daily cap 20 in the transaction; UTC.
- No sequence content in logs; no full hazardous sequence in API/PDF.
- CORS: Amplify origin; `localhost:3000` dev only.
- Kill switch `SCREENING_ENABLED=false`.
- Public BSL-1/2 fragments only; filter drops `>=300 aa` toxins and select-agent full sequences.
- Advisory only; REVIEW/BLOCK requires PI/IBSC sign-off.

---

## 10. Reliability and cost

| Failure | Behavior |
|---|---|
| S3 upload / invoke fails | Job `FAILED`, 503 |
| Pipeline crash/OOM | `GET` marks `FAILED` after 330 s |
| Late invocation after stale | Conditional write fails; `JOB_CLOSED` |
| Homology/function timeout | REVIEW + reason code |
| Unscored ORF | REVIEW + `UNSCORED_ORF` |
| PDF failure | DONE + `report.status=FAILED`; print view |
| Duplicate POST | Existing job; `409` if FAILED |
| Daily cap | 429; duplicates consume no slot |

Cost at cap 20: 600 jobs/month. Typical 108k GB-s; p95 324k; worst 432k (Free Tier 400k, ~$0.53 over). ECR ~$0.05–0.10. Under $5/month. Budget alarms $5/$10.

---

## 11. Phases and gates

| Phase | Surface |
|---|---|
| P0 | SAM, bucket, table, `/health` + stub manifest |
| P1 | Dataset + nucleotide DB + fold library |
| P2 | ORF + nucleotide homology; image/cold-start/`/tmp` |
| P3 | ESM2 + toxin head + GO + aggregation truth table |
| P4 | API, async pipeline, transaction, report module, cached JSON/PDF |
| P5 | Static frontend, polling, print fallback, cached buttons |
| P6 | Benchmark + summary + false-negative analysis |
| P7 | Hardening, alarms, preflight, submission |

Gates: image <1.5 GB / cold start <15 s; ESM2 AUROC ≥0.88; recoded <70% nt identity but ≥0.70 function; 10-job wave; duplicate/first-job/cap tests; BLOCK survives incomplete; static export; cached JSON+PDF; health stub/ok; p95 cost <$5; boundary tests; thread measurement.

---

## 12. Deploy

`sam build && sam deploy --guided` in `ap-southeast-2`; `make seed`; `make smoke`. Amplify builds `frontend/` from `main`.

Key env: `JOBS_TABLE`, `DATA_BUCKET`, `MODEL_VERSION`, `DATASET_VERSION`, `PIPELINE_VERSION`, `GIT_SHA`, `PIPELINE_FUNCTION_NAME`, `PUBLIC_API_BASE_URL`, `DAILY_JOB_CAP=20`, `SCREENING_ENABLED`, `MAX_ORFS=20`, `MAX_SEQ_NT=10000`, `MAX_TOTAL_NT=50000`, `ALLOWED_ORIGIN`.
Local pipeline overrides: `OBEX_VAR_DIR`, `OBEX_MODEL_DIR`, `OBEX_DATASET_DIR`, `OBEX_ESM_MODEL` — see `.env.example`.
