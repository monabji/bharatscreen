# Architecture decisions — Obex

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
| 2026-11-29 | Verdict is driven by `riskScore = max(toxin, homologyRisk, min(goDanger, 0.60))` | One frozen rule; GO alone can only REVIEW, never BLOCK |
| 2026-11-29 | Homology risk bands are 1.0 / 0.5 / 0.3 / 0 | Matches ARCHITECTURE §7; toxin-qualified at every tier |
| 2026-11-29 | Content hash is scoped `HASH#<clientId>#<sha256>` | Prevents two users with the same teaching sequence from sharing one job |
| 2026-11-29 | Stale windows are QUEUED 300 s / RUNNING 330 s, conditional writes | A late or duplicated invocation cannot resurrect a failed job |
| 2026-11-29 | Daily cap is 20, not 50 | Keeps worst-case compute inside Free Tier; 600 jobs/month at 180 GB-s |
| 2026-11-29 | `reasonCodes[]` + 24-aa `proteinSnippet` (null for BLOCK) are part of the result | Machine-readable fail-closed causes; no sequence leak on BLOCK |
| 2026-11-29 | Async pipeline invokes have retries=0 | A duplicate run is worse than a failed one; the UI can retry with a new key |
| 2026-11-29 | The cached recoded example publishes its FASTA | It is checked-in, public, non-hazardous demo data; SAFETY's "never published" rule applies to user uploads, not the published demo set |
| 2026-11-29 | MMseqs2 is pinned to release 20-ae60e | Reproducible image and DB format; no moving `latest` |
| 2026-11-29 | Truncated ORFs (no stop at the input boundary) are unscored and force REVIEW | A missing stop means the C-terminal domain may be absent; scoring it could under-call a toxin. The dataset's 1500-nt fragments make this fail-closed path common (triage FPR is published) |
| 2026-11-30 | Home is the screening tool plus two cached samples; the argument, benchmark snapshot and recoding explainer live at `/about` | Keeps upload and verdict interaction above the fold; the narrative keeps a stable, linkable URL |
| 2026-11-30 | Product and repository renamed `BharatScreen` → `Obex` | Latin *obex* is the bolt that holds a door shut, and the obex is the anatomical pinch-point where one channel becomes another — the gate before synthesis. Drops the generic "Screen" and the sarkari "Bharat" prefix. Every AWS resource moves to `obex-*`, so the next deploy is a **new stack**; see `infra/README.md` for the migration order |
| 2026-11-30 | The site is typeset as a technical paper, not a dashboard: one measured text column, hairline rules, margin notes for definitions, and hand-drawn SVG plates instead of a chart library | The product's claim is that one number carries more weight than the rest; a card grid makes every section look equally important. Distill-style figures also let a reader see the six reading frames and the blind corner instead of reading them as adjectives. Baseline design is tagged `design-baseline-pre-distill` |
