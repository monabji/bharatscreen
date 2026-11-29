# Architecture review — BharatScreen v1

**Reviewers:** Muse Spark 1.3 (xhigh), GLM 5.3 Flash (max)
**Mode:** read-only, independent
**Artifact reviewed:** `ARCHITECTURE.md` v1
**Resolution:** v2 rewrote the orchestration around one async pipeline Lambda and closed every blocker below.

> Section references below point to the v2.1 review draft. v2.2 is a condensed rewrite with the same contracts; use the headings in the current file.

## Scores

| Reviewer | Score |
|---|---:|
| Muse Spark 1.3 | 6.5 / 10 |
| GLM 5.3 Flash | 7.5 / 10 |

## Blockers and resolutions

| ID | Finding | Resolution in v2 |
|---|---|---|
| Muse B1 | Worst-case retries + stages exceeded the 5-minute Express cap; frontend poll cap was shorter than the workflow | Removed SFN from MVP; one pipeline Lambda with a 300 s budget; explicit stage timeouts in §7.1; poll cap 5.5 min in §8 |
| Muse B2 | ORF/homology/function all wrote `results/*` and updated the same DynamoDB item, causing last-writer-wins races | One pipeline writer; intermediates under `intermediate/{jobId}/`; only aggregation writes `results/{jobId}.json`; attribute-scoped updates in §6.2/§6.3 |
| Muse B3 | `phases.md` still required `/report/[jobId]`, which breaks `output: "export"` | Route changed to `/report?job=<id>` here and in `phases.md` P5; CI guard added |
| Muse B4 | `StartExecution` name reuse does not return an existing execution; idempotency keys conflated; status/stage mixed | No SFN; `TransactWriteItems` with separate `IDEM#<clientKey>` and client-scoped `HASH#<clientId>#<sha256>` pointers; status/stage enums frozen in §5.1/§6.4 |
| GLM B1 | A report failure could flip a finished job to `FAILED` via the SFN catch; `StartExecution` failure left orphan `QUEUED` rows | Verdict commits before PDF (§7.6); report failure only changes `report.status`; invoke failure marks `FAILED`; stale `RUNNING`/`QUEUED` handling in §5.2 |
| GLM B2 | Express does not enforce execution-name uniqueness; non-transactional idempotency could point at a missing job | No SFN; transactional idempotency + content hash in §6.2; only the transaction winner invokes |
| GLM B3 | Unscored short ORFs could still yield PASS | Any `scored=false`, `orf.truncated`, or incomplete branch forces `REVIEW` in §7.5 |

## Major findings and resolutions

| ID | Finding | Resolution |
|---|---|---|
| Muse M1 / GLM Major 2 | PRD image (`torch-cpu` + Biopython) would exceed the size/cold-start budget | Runtime image is ONNX Runtime + NumPy + MMseqs2 + fpdf2; no torch; target <1.5 GB measured in P2 |
| Muse M2 / GLM B3 | ORF count cap and length cap could silently skip short toxins | Score every ORF ≤400 aa up to 20; any unscored ORF forces `REVIEW` |
| Muse M3 | Building SFN and an inline orchestrator doubled Phase 4 | SFN removed from MVP; optional single-task Express stretch in §15 |
| Muse M4 | API read path, presign IAM wording, `GET /benchmark` backend route | Summary-only polling; S3 result only on `DONE`; `s3:GetObject` for presign; benchmark removed from API |
| GLM Major 1 | Budget alarm is not a spend cap | Daily job cap (DDB counter, 20/day) is the hard cap; alarms are notifications |
| GLM Major 3 | 10 parallel jobs could queue behind reserved concurrency 5 | Reserved concurrency 10 for demo week; one expected wave documented in §10 |
| GLM Minor 3 | Relative `pollUrl`/`downloadUrl` are unusable cross-origin | Absolute URLs via `PUBLIC_API_BASE_URL` |
| GLM Minor 5 | Dev ports collided at 3000 | API on 3001, web on 3000, CORS updated |
| GLM biggest risk | Live ESM2/MMseqs2 is unproven and was the only demo path | Cached demo results for both example buttons + static benchmark; live path is the encore |

## Minor findings resolved

- Expired TTL example replaced with `createdAt + 2592000`.
- `report.status`, all enums, and schema freeze added to §6.4.
- `SCREENING_INCOMPLETE` removed from the HTTP error table; it is `result.incomplete`.
- PRD drift table added in §3.1 and backported to `PRD.md`.
- PDF TTL standardized at 15 minutes.

## Agreed and kept

- No VPC/NAT/EFS; one bucket, one table, one image.
- DDB summary + S3 result JSON.
- Inline FASTA upload.
- Static benchmark.
- Query-param report route.
- Fail-closed screening.
- No LLM scoring; fpdf2 over WeasyPrint; pure-Python ORF; no sequences in logs.

## Outcome

The v2 architecture removes the two highest-risk moving parts (Step Functions and multi-writer parallel branches), adds a hard spend cap, makes the verdict independent of PDF rendering, and gives the demo a cached path. The remaining risk is empirical: ESM2/MMseqs2 latency, image size, and `/tmp` usage must be measured in Phase 2–3 before the frontend is wired.

---

# Final review cycle — v2.1

**Mode:** one pass per reviewer, read-only. No further review rounds after this cycle.

| Reviewer | Score | Verdict |
|---|---:|---|
| Muse Spark 1.3 (re-check) | 8.0 / 10 | All v1 blockers closed; five narrow contract issues |
| GLM 5.3 (final) | 8.0 / 10 | Ship-capable after four doc-level corrections |
| GLM 5.3 Flash (re-check) | 8.5 / 10 | All v1 blockers closed; three remaining contract gaps |
| Hy4 (final) | 7.0 / 10 | Build-ready 8/10; ship-ready 6/10 until scoring/homology contracts are fixed |

## Consolidated v2.1 corrections

| Finding | v2.1 resolution |
|---|---|
| Two incompatible verdict functions; 0.82-toxin example showed REVIEW | One risk function in §7.5; example is `BLOCK` / `riskScore 0.82`; PRD F5 and phases P3 use the same boundaries |
| BLOCK could be downgraded by incomplete coverage | Coverage floor only downgrades to REVIEW; BLOCK always wins; truth-table gate added |
| Homology mode was protein/translated, which would catch recoded DNA | Nucleotide MMseqs2 (`--dbtype 2`); nucleotide DB; `pctId` = nt identity; recoded gate added |
| Daily cap outside transaction; first job of day failed; duplicates burned slots | Counter moved into `TransactWriteItems`; `attribute_not_exists(count) OR count < cap`; cap lowered to 20; UTC key |
| Stale handler could resurrect a failed job | Every pipeline/API state write is conditional; async retries set to 0; `QUEUED` 300 s, `RUNNING` 330 s |
| `/health` required `models/*` IAM and a manifest that did not exist in P0 | API role gets manifest read; P0 ships stub manifest; `/health` 200 with `models:"stub"` |
| Report failure could flip a finished job to FAILED | Verdict commits before PDF; report failure only changes `report.status`; frontend print fallback defined |
| Cached example PDFs were undefined | `frontend/public/data/examples/*.json` + `*.pdf`; generated in P4; P5 consumes them |
| Cost model used 60 s/job while p95 was 180 s | Recalculated: typical 108k, p95 324k, worst 432k GB-s/month at cap 20; worst case ≈$0.53 over Free Tier |
| P4/P5 depended on P6 report/cached artifacts | Report module + cached JSON/PDF moved to P4; P6 only benchmarks and freezes hashes |
| F3 snippet / F6 benchmark context missing from contract | 24-aa snippet for PASS/REVIEW only; one-line benchmark context in PDF |
| `gitSha` required but absent from examples | Added to result, DDB item, versions, and benchmark rows |
| Report endpoint had no error contract | `REPORT_NOT_READY` / `REPORT_FAILED` added; error body defined |
| Thread oversubscription risk | Pin `OMP_NUM_THREADS=1`, ONNX intra-op 1, MMseqs2 `--threads 1`; measure parallel vs sequential |
| Example IDs were not accessions | Example uses `UniProt:P01556` / `PDB:1XTC`; note that production returns real accessions |
| 95% / 0.70 boundaries differed across docs | `>=0.70`, `>=0.30`, `>=95%` in ARCH, PRD, phases |
| 300 aa vs 500 aa toxin filter | Filter is `<300 aa` everywhere |
| F1 ORF-count preview had no contract | Replaced with sequence-count + total-length preview |
| `blast_verdict` named a tool that never runs | Renamed to `homology_verdict`; methodology says “BLAST-class (MMseqs2 nucleotide)” |
| Failed content locked out for 10 minutes | `409 RETRY_WITH_NEW_KEY`; frontend retry generates a fresh key |
| AGENTS allowed LLM report wording | AGENTS now says templated text only; no LLM in scoring or wording |
| Strict P0→P7 + per-phase Council cannot fit Round 1 | Crash path added: cached-green first, one consolidated Council, live pipeline encore |

## Remaining risk

Empirical, not architectural: image size, cold start, `/tmp` high-water mark, nucleotide MMseqs2 latency, ESM2 batch latency, and the first live 10-job wave. These are Phase 2–4 gates (§17) and do not block the cached demo path.

**Final status:** architecture frozen; no further review rounds.
