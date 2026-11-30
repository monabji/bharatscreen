# Demo script — 3 minutes

**Goal:** a judge understands the problem, sees a verdict, believes the benchmark, and knows it runs
on AWS — in three minutes. Cached examples carry the recording; a live run is the encore.

Pre-flight: `make preflight` and open these tabs:

1. `http://localhost:3000/` (or the Amplify URL)
2. `http://localhost:3000/report?example=gfp`
3. `http://localhost:3000/report?example=recoded-toxin`
4. `http://localhost:3000/benchmark`
5. `http://localhost:3000/policy`
6. `benchmark.csv` and the latest PDF open in a viewer

## 0:00–0:25 — The problem, with a student in it

> "A second-year biotech student can order a synthetic gene from a website the way you order a book.
> Her college has no software that checks what that DNA would build. What exists is a database
> lookup: does this DNA look like something dangerous we already know? Rewrite the DNA without
> changing the protein, and the lookup says clean."

Show the landing page. Point at **Same protein, recoded DNA → BLOCK**, not the upload box.

## 0:25–0:50 — Safe sequence: PASS

Click **Safe fluorescent protein**. The cached report opens instantly.

> "GFP. ORF found, 238 amino acids. No toxin homology, function score 0.05. PASS — and the PDF is
> one page for the PI."

Point at: verdict, toxin score, ORF table, the advisory line ("a PASS is not clearance").

## 0:50–1:25 — Recoded toxin: BLOCK

Back, click **Recoded toxin fragment**.

> "This is the same phospholipase protein, codon-shuffled. DNA identity to the known fragment is
> 63.3% — below the 70% rule, so a similarity screen passes it. BharatScreen translates the ORF,
> sees phospholipase A2 function at 0.99, and blocks it."

Point at the **In plain English** block first, then the 63.3% DNA row, the 0.99 toxin score and the
GO term. Then click **Download one-page PDF**; show the header, verdict, accession, disclaimer.

## 1:25–2:00 — Benchmark: the proof

Click **Benchmark**.

> "We ran all 286 public fragments through the same code. The 70% homology baseline missed 39% of
> toxin records and 13 of 20 recoded sequences. BharatScreen missed zero. BLOCK-only precision is
> 0.99, and the page publishes its limitations: small model, short fragments, a significant hit
> below 70% is still visible to an analyst."

Scroll to one case-study card and the confusion matrices. Do not skip the limitations box.

## 2:00–2:35 — AWS build

> "Amplify serves a static Next.js app. API Gateway calls an API Lambda that validates the FASTA,
> writes an idempotent job to DynamoDB, and invokes one pipeline Lambda asynchronously. That
> container runs MMseqs2 and an int8 ONNX ESM-2 model, commits the verdict before writing the PDF,
> and stores results in S3. Two Lambda sizes, one image, no NAT, no GPU. The daily cap is 20 jobs
> and the budget alarms are $5 and $10."

Show `infra/README.md` or the architecture block in `docs/BUILD_SUMMARY.md` for five seconds.

## 2:35–3:00 — Impact and ask

> "Hundreds of Indian university bio-labs order DNA, and few have a local, protein-level check.
> BharatScreen gives them a two-minute first pass mapped to DBT 2017 and the IBSC review. It is
> defensive, advisory, and it never helps design an agent. We want one campus pilot before
> Demo Day."

If time remains, click **Run live through the pipeline** on the recoded report and let it run while
thanking the judges. Never wait on it live.

## Contingency

- **API cold/unavailable:** use the cached example tabs and say "this is the precomputed path; the
  live path is running behind the same contract." The PDFs are static files.
- **Model missing:** the report still shows the verdict from the stored result; do not regenerate.
- **Question about wet-lab risk:** repeat the safety line: public BSL1/2 fragments only, no
  synthesis help, advisory only.
- **Question about the 64% recoded identity:** "A significant hit is still visible to an analyst;
  the 70% rule is the policy baseline. What it misses is the screening decision, and that is what we
  fix."
