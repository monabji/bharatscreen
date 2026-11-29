<img src="assets/icon.svg" width="64" height="64" alt="">

# BharatScreen

**Function-level biosecurity screening for academic DNA synthesis.**
Paste a DNA order, get a PASS / REVIEW / BLOCK report in under three minutes — built for Indian
university labs.

> **Safety first.** BharatScreen is a defensive, advisory screening tool. It cannot design,
> optimize, or synthesize biological agents, and it never clears a sequence for use. Every
> REVIEW or BLOCK requires a PI and Institutional Biosafety Committee sign-off.
> Read [`SAFETY.md`](SAFETY.md) before contributing or deploying.

## Why

Any student can order synthetic DNA. The usual check is a BLAST hit against a US select-agent
list, which misses codon-recoded sequences, novel variants, and India-relevant hazards. BharatScreen
adds a **function** layer: ORFs are translated, embedded with a small protein language model, scored
for toxin-like function and GO terms, and combined with a homology baseline into one explainable
verdict.

## What works today

- Six-frame ORF detection (ATG→STOP, ≥75 nt, both strands) with per-ORF translation.
- DNA homology baseline (21-mer index + edit-distance identity) against a 300-sequence public,
  non-hazardous reference set. Reports the top hits and whether homology was blind to a recoded
  toxin.
- ESM-2 (35M) protein embeddings → calibrated toxin head + GO kNN with a curated danger map.
- Deterministic risk aggregator (PASS < 0.30 · REVIEW 0.30–0.70 · BLOCK > 0.70, ≥95 % toxin
  identity is an automatic BLOCK) with plain-language reasons.
- One-page PDF report, JSON report, benchmark page with false-negative analysis.
- Local API (`:8000`) and Next.js frontend (`:3000`) that run the **real** pipeline, plus a SAM
  template for the AWS Free Tier deployment.

## Quick start (no AWS account needed)

```bash
make install          # .venv + Python deps + frontend deps
make dataset          # optional: rebuild datasets/v1 from public accessions
make embeddings       # ESM-2 embeddings for the reference set
make train            # toxin head + GO index
make bench            # benchmark.csv + metrics.json
make api              # http://localhost:8000/docs
make web              # http://localhost:3000
```

The API falls back to a local file-backed store when `JOBS_TABLE` is unset, so the full
upload → verdict → PDF path works offline.

## Repository layout

```
frontend/            Next.js app (static export, Amplify-ready)
api/                 Local FastAPI server + Lambda handler (same routes)
pipelines/
  common/            limits, FASTA validation, hashing
  orf/               six-frame ORF caller
  homology/          k-mer + edit-distance baseline
  toxin_go/          ESM-2 embeddings, toxin head, GO kNN, aggregator
  dataset/           accession fetch, recoding, manifest build
  benchmark/         full-dataset evaluation + metrics
  report/            one-page PDF
datasets/v1/         manifest.csv, sequences.fasta, DATASHEET.md
models/              toxin head, GO index, embeddings (small, committed)
infra/               SAM template, Dockerfile, deploy runbook
policy/              India-aligned policy note
reviews/             council verdicts per phase
docs/                decisions, demo script, build summary
```

## Deployment (AWS Free Tier, ap-south-1)

`infra/deploy.sh` builds the pipeline container, pushes it to ECR, and deploys the SAM stack
(S3 + DynamoDB + HTTP API + Step Functions Express + Lambdas + $5 budget alarm). See
[`infra/README.md`](infra/README.md) and the human queue in [`HUMAN_TASKS.md`](HUMAN_TASKS.md).

## Documentation

- [`PRD.md`](PRD.md) — product truth
- [`phases.md`](phases.md) — execution phases and exit criteria
- [`SAFETY.md`](SAFETY.md) — guardrails (outranks everything else)
- [`datasets/DATASHEET.md`](datasets/DATASHEET.md) — dataset provenance and limits
- [`policy/POLICY_NOTE.md`](policy/POLICY_NOTE.md) — India policy mapping
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — architecture decisions

## Tests

```bash
make test     # pytest: ORF, homology, aggregator, API, report
make lint     # ruff + eslint
```

## Licence

Research and hackathon prototype. Not for clinical, regulatory, or commercial screening use.
