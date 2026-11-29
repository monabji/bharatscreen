# Architecture decisions — BharatScreen

One line per decision. Newest last. Product scope lives in `PRD.md`; technical contracts in
`ARCHITECTURE.md`; safety rules in `SAFETY.md` (authoritative).

| Date | Decision | Why |
|---|---|---|
| 2026-11-29 | One async pipeline Lambda, no Step Functions in the MVP | One cold start, one writer, 300 s budget, testable locally |
| 2026-11-29 | ESM-2 35M, int8 ONNX at runtime; torch only for offline training/export | Fits 3 GB Lambda; no torch in the runtime image |
| 2026-11-29 | MMseqs2 DNA search with `--prefilter-mode 1` and `-s 9.5` | The default nucleotide prefilter misses 62–66% recoded sequences; ungapped prefilter finds the parent at ~63% |
| 2026-11-29 | Homology database contains native records only | A recoded query must not self-hit at 100%; recoded rows are evaluation queries |
| 2026-11-29 | Verdict commits before PDF | A PDF failure can never erase a valid verdict |
| 2026-11-29 | Fail closed: any unscored ORF, truncated ORF list or failed branch → REVIEW | Incomplete screening can never PASS |
| 2026-11-29 | 400 aa per-ORF scoring cap, 20 ORF cap | Bounds function latency; longer ORFs are explicitly marked unscored |
| 2026-11-29 | Report route is `/report?job=<id>` | Next.js static export cannot pre-render unknown dynamic ids |
| 2026-11-29 | Cached example JSON + PDFs are first-class demo artifacts | Demo survives a cold pipeline or a network failure |
| 2026-11-29 | No LLM in scoring or wording | Deterministic, reproducible, safer |
| 2026-11-29 | Models are baked into the pipeline image, and also seeded to S3 | Avoids a 34 MB cold-start download; S3 remains the provenance copy |
| 2026-11-29 | Local store mirrors DynamoDB idempotency, daily cap and TTL semantics | The same API service code runs locally and in Lambda |
| 2026-11-29 | Toxin slice is 54 records, not the PRD's ~80; no ctxB | Reviewed UniProt toxins rarely expose a retrievable RefSeq CDS (WP_ only); back-translating would fabricate DNA |
| 2026-11-29 | `ctxB` is labelled toxin when present, not background | It is a toxin B subunit, even though non-catalytic; more conservative than PRD §6 |
| 2026-11-29 | Structure is `deferred` above 150 aa; fold proxy is embedding similarity, never TM-score | Live folding is not Lambda-feasible; honest labels beat fake precision |
| 2026-11-29 | Tighten CORS to the Amplify origin after first deploy | The default `*` is only for the first smoke test |
| 2026-11-29 | Daily job cap is the hard spend stop; budgets are alerts | A budget alarm does not stop spend by itself |
| 2026-11-29 | Static benchmark JSON, no runtime benchmark compute | Zero runtime cost and a fail-safe demo page |
| 2026-11-29 | Report PDF uses fpdf2, not WeasyPrint | No system libraries in the Lambda image |
| 2026-11-29 | API Lambda is a zip (256 MB / 10 s), pipeline is a container (3 GB / 300 s) | Separate cold-start and memory budgets |
