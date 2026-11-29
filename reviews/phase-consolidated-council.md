# Consolidated Council review — Round 1

**Date:** 29–30 Nov 2026 · **Mode:** read-only, independent · **Checkpoint:** cached-green + live pipeline
**Delegates:** DeepSeek V4.1 Flash 1017 (max), Muse Spark 1.3 Contributor (xhigh), GLM 5.3 Flash (max)
**Artifact:** `release/round1` merged as `72df00a`, plus the `fix/contract-alignment` follow-up.

## Round 1 scores

| Delegate | Score |
|---|---:|
| DeepSeek V4.1 Flash 1017 | 6.0 / 10 |
| Muse Spark 1.3 Contributor | 5.0 / 10 |
| GLM 5.3 Flash | 6.5 / 10 |

All three independently found the same class of issue: the code was built against an earlier
`ARCHITECTURE.md` snapshot and drifted from the frozen contract while the document was updated
mid-build. The verdict/risk math, fail-closed gaps, and evidence claims were the recurring themes.

## Must-fix and resolution

| # | Finding (file) | Resolution |
|---|---|---|
| 1 | Verdict ignored `riskScore`; 40–69 % homology and GO 0.30–0.49 could PASS (`aggregate.py`) | Verdict is now `riskScore`-driven: homology 1.0/0.5/0.3, `goDanger` capped 0.60, BLOCK ≥0.70, REVIEW ≥0.30, incomplete never PASS |
| 2 | `maxToxinPctId` computed after top-3 truncation, so a 4th-ranked toxin hit was invisible (`baseline.py`) | Max identity is computed over **every** hit before truncation; regression test added |
| 3 | Missing manifest labelled every hit `unknown` and returned OK (`baseline.py`) | Raises `HOMOLOGY_UNAVAILABLE` → REVIEW; test added |
| 4 | Ambiguous (`X`) or 3′-truncated ORFs were scored and could PASS (`orf.py`, `pipeline.py`) | Any `X` or `has_stop=false` is `scored=false` → PARTIAL → REVIEW; tests added |
| 5 | No conditional writes; stale FAILED could be resurrected to DONE (`store.py`, `pipeline.py`, `service.py`) | Pipeline starts RUNNING only from QUEUED, stops on `JOB_CLOSED`, later writes guarded; 300 s/330 s stale with `updatedAt` optimistic lock; tests added |
| 6 | Async invoke default retries could double-run (`template.yaml`) | `AWS::Lambda::EventInvokeConfig` with `MaximumRetryAttempts: 0` |
| 7 | `/health` used `head_bucket`, but the API role has no `ListBucket` → permanent 503 (`store.py`, IAM) | Uses `head_object` on `models/v1/model_manifest.json`; `s3:GetObject models/*` added to the API role |
| 8 | Hash pointer was global, not client-scoped; TTL was not checked (`store.py`) | `HASH#<clientId>#<sha256>`, local equivalent, TTL-aware lookups, frontend sends a persistent `clientId` |
| 9 | Failed duplicate returned 202 with a dead job; UI could not retry (`service.py`, `api.ts`) | 409 `RETRY_WITH_NEW_KEY`; the client rotates its `clientId` once and retries |
| 10 | Contract fields `reasonCodes[]` and `proteinSnippet` missing (`pipeline.py`, `types.ts`) | Added; snippet is 24 aa for PASS/REVIEW and `null` for BLOCK; ORF table renders it |
| 11 | Daily cap 50 breached the §6/§10 cap-20 cost model | Default and template are 20; README, Build Summary, checklist and cost model updated |
| 12 | `REPORT_PENDING` instead of `REPORT_NOT_READY`; no print fallback; 5.5-min poll | Correct codes, print view, 6-minute cap with a “still running — check again” state |
| 13 | Benchmark evidence was frozen with the old aggregator; `examples.py` missing `client_id` | Benchmark, cached examples, metrics, summary and frontend JSON re-frozen; `benchmark.summary.json` added |
| 14 | README mixed triage precision with BLOCK precision and overstated recoded identity | Corrected to BLOCK 1.00 vs 0.97, Triage FPR 1.9 % vs 28.7 %, and “13 of 20 below 70 %; 7 still hit a homolog” |
| 15 | AUROC 0.986 was stratified with near-duplicates in train and test | Headline is now identity-cluster-grouped **0.973**; family-held-out **0.696** is published as a limitation |
| 16 | S3 upload after the DynamoDB transaction could strand a QUEUED job | Upload happens before the transaction; lifecycle cleans an orphan |
| 17 | Client errors exposed boto3 strings; DynamoDB `Decimal` serialized as strings | Fixed messages; Decimal-aware JSON encoder |
| 18 | No benchmark context in the PDF; no `benchmark/v1/summary.json` | Summary artifact generated, seeded to S3, and rendered as a one-line PDF context |
| 19 | `function.status` blacklist and `scored` defaulted true (`aggregate.py`) | Whitelist `status == OK`; missing status → `FUNCTION_UNAVAILABLE`; `scored` defaults false |
| 20 | Thread-pool exit joined hung workers; waits exceeded stage budgets | `shutdown(wait=False)`; 120 s/180 s future waits (60 s/90 s × 1 retry) |
| 21 | MMseqs2 `latest` made the image non-reproducible | Pinned release `20-ae60e` in the Dockerfile and helper; DB rebuilt |
| 22 | Failed job with `report=PENDING` returned `REPORT_NOT_READY` forever | Returns `REPORT_FAILED` |

## Deferred (nice-to-have, not blockers)

- DynamoDB transaction and conditional-write tests against real AWS (no credentials); LocalStore
  parity tests cover the logic.
- Live image size/cold-start/`/tmp` measurements (Docker requires sudo on this machine); queued as
  HT-012.
- A family-held-out model improvement. 0.696 is honestly reported; a larger or contrastively
  trained model is Demo Day work.
- `--threads 1` / ONNX intra-op 1: the frozen §4 wording is a recommendation; current settings
  (2/2) measured well locally. Revisit with the cold-start numbers.
- A separate `/benchmark` CSV download route; the static file works.
- Hindi/Marathi explainer and the IBSC checklist PDF (Demo Day scope).

## Positives verified by the Council

- Dataset is BSL1/BSL2-demo only, the filter fails closed, no ctxB/holotoxin, recoded set is
  clearly labelled and never synthesized.
- No sequence content in logs; BLOCK results carry no snippet; the advisory/IBSC copy is present in
  the UI and PDF.
- Benchmark methodology is honest: leave-one-out native scoring, recoded rows absent from the DB,
  in-sample and family-held-out limitations published.
- IAM is least-privilege and Free Tier hygiene (no VPC/NAT/EFS, on-demand DDB, budgets, reserved
  concurrency) is otherwise compliant.

## Outcome

All Round 1 Must-fix items are closed on `fix/contract-alignment`. A short verification round with
the same three delegates follows; the final scores and any new Must-fix are appended below.

## Verification round

| Delegate | Score |
|---|---:|
| DeepSeek V4.1 Flash 1017 | 8.0 / 10 |
| Muse Spark 1.3 Contributor | 9.0 / 10 |
| GLM 5.3 Flash | 8.5 / 10 |

### Verification must-fix (closed)

- **Expired IDEM/HASH pointers** — an expired but not-yet-TTL-deleted pointer cancelled the
  transaction and surfaced as a 500. The `Put` conditions now accept `ttl < now`, and the local
  store has a parity test.
- **Eventually consistent read-back** — `update_job` now uses `ReturnValues=ALL_NEW`; `get_job`
  uses `ConsistentRead=True`, so a successful guarded write is never misread as `JOB_CLOSED`.
- **Build Summary drift** — the stale-window lines now say 300 s / 330 s; the PDFs and submission
  pack were regenerated.
- **Truncated-ORF scoring** — an intermediate change scored 3′-truncated ORFs with a note. The
  verification round flagged this as a re-opened fail-open; it was reverted. Truncated ORFs are
  unscored → `PARTIAL` → `REVIEW`. The resulting 53.8 % triage FPR is published with its cause
  (1500-nt fragments often lack a stop), while BLOCK precision stays 0.99.
- **Stale boundary wording** — the reverted behavior left a reason claiming the function score
  “covers the available fragment” for an unscored ORF. The reason now names the best *scored* ORF,
  or says no ORF could be scored; a regression test asserts the wording.

### Verification notes

- DeepSeek independently recomputed all 286 benchmark rows from `benchmark.csv` (286/286 match),
  reproduced identity-cluster 0.9732 and family-held-out 0.6964 from `embeddings.npz`, and ran the
  clean-archive test suite (114 passed).
- Muse ran the aggregate/homology/API/store tests and the GFP + ambiguous + unterminated pipeline
  cases; no remaining Must-fix.
- Both note the AWS paths (Dynamo transactions, IAM, cold start) are statically reviewed only; no
  credentials. This is queued as HT-010/HT-012.
- GLM independently verified the TTL/`ALL_NEW` fixes, the 29-row homology false-negative slice,
  CSV↔metrics consistency, model artifact hashes and the pinned MMseqs2 search type. It also
  flagged the mid-review drift: a contract test was briefly rewritten to encode a reverted
  behavior. The end state is compliant; the process lesson is recorded here: a test must never be
  changed to bless an undeclared behavior change.
