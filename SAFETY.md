# SAFETY.md — BharatScreen Safety and Ethics Guardrails

> This file outranks `PRD.md`, `phases.md`, and every task brief. If a request conflicts with
> this document, the request is refused and the conflict is escalated to the maintainer.

## 1. Purpose

BharatScreen is a **defensive** biosecurity screening tool for academic DNA orders. It accepts a
short, public, non-hazardous DNA sequence and returns an advisory PASS / REVIEW / BLOCK report.
It exists so that a student can stop and ask a biosafety officer **before** an order is placed.

## 2. Hard rules (non-negotiable)

1. **No dual-use assistance.** The product never designs, optimizes, recodes, synthesizes, or
   explains how to build a pathogen, toxin, or other harmful biological agent. The app has no
   generative biology feature. Free-text input is not accepted; only FASTA.
2. **Detection, not enablement.** The dataset contains short, public, already-published fragments
   used as detection references. No full select-agent genome, no full holotoxin, no BSL-3/4
   organism sequence is hosted, committed, or served.
3. **Advisory, not clearance.** Every REVIEW or BLOCK explicitly states that a PI and the
   Institutional Biosafety Committee (IBSC) must sign off. A PASS is not an approval to order.
4. **Deterministic scoring.** Toxin, GO, homology, and verdict scores come from fixed models and
   rules. A language model may only reword a report; it never produces or alters a score.
5. **No silent failure.** If a component cannot score a sequence, the report says so and the
   verdict degrades toward REVIEW. Scoring never fails open to PASS.
6. **Privacy.** Raw input sequences are not written to application logs. Inputs are stored under a
   random job id with a 30-day TTL; only SHA-256 hashes are logged. BLOCK-tier **user uploads** get the
   same TTL and are never published. The checked-in recoded demo example is public, non-hazardous
   dataset data, not a user upload.
7. **No secrets in git.** Credentials live in the local environment or AWS secrets. `.env` is
   ignored; only `.env.example` is committed.

## 3. Dataset policy

- **Sources:** NCBI RefSeq and UniProt (reviewed entries only), accessed by a hard-coded
  accession allow-list. No free-text pathogen search, no live scraping at request time.
- **Composition:** short fragments and complete small proteins only.
  - Toxin records: reviewed UniProt entries from a fixed family allow-list, **< 300 aa**, never a
    full holotoxin or a multi-subunit toxin complex.
  - Background: common Indian-relevant teaching/research genes (e.g. cholera toxin B subunit
    fragment, *M. tuberculosis* housekeeping genes, dengue NS1 fragment, *E. coli* K-12, rice and
    wheat housekeeping genes).
  - Negatives: GFP, mCherry, dead Cas9 fragments, human insulin, pUC19 backbone fragments.
  - Adversarial: codon-shuffled variants of the toxin fragments (protein identical, DNA identity
    < 70%) generated offline, never ordered or synthesized by this project.
- **Blocklist (fail closed):** `scripts/filter_select_agents.py` drops any record matching a
  select-agent / Australia Group taxon or toxin family, any toxin record ≥ 300 aa, any sequence
  ≥ 500 aa, and any record whose risk tier is not `BSL1` or `BSL2-demo`. A record that cannot be
  classified is dropped, not kept.
- **Review:** the filtered manifest is manually reviewed before publication. The filter's report is
  committed as evidence in `datasets/DATASHEET.md`.

## 4. What the tool does not do

- It does not certify a sequence as safe. Absence of a hit is not evidence of harmlessness.
- It does not replace institutional review, DBT 2017 compliance, or an IBSC.
- It does not fold long proteins, run wet-lab validation, or predict pathogenicity in vivo.
- It does not provide synthesis, cloning, expression, or culturing guidance.
- It is not a clinical, diagnostic, or regulatory instrument.

## 5. Known limitations (published in every report and on `/policy`)

- Small protein language model (ESM-2 35M), trained on a few hundred public fragments. It
  recognizes toxin **families represented in its training data** and can miss genuinely novel
  folds.
- Homology is a DNA k-mer + edit-distance baseline, not a full BLAST search of nr/nt; distant
  homologs below ~40% identity can be missed.
- Structure prediction is deferred for proteins longer than 150 aa.
- Recoded sequences are caught because their **protein** is recognized, not their DNA. A novel
  protein with a toxin-like function and no homolog may still pass. Human review remains mandatory.

## 6. Logging and retention

| Data | Where | Retention |
|---|---|---|
| Input sequence | S3 `uploads/{jobId}.fasta`, SSE-S3 | 30 days (lifecycle delete) |
| Report JSON + PDF | S3 `reports/{jobId}.*` | 30 days |
| Job record | DynamoDB `jobs`, TTL attribute | 30 days |
| Logs | CloudWatch | 14 days, hash + status only, no sequence |

## 7. Incident response

If a hosted record is later judged hazardous, or a report is found to fail open:

1. Disable the record/job path (`deny` on the S3 prefix, feature flag off).
2. Remove the record from `datasets/v1/` and rotate the manifest hash.
3. Publish a correction in `reviews/` and `docs/DECISIONS.md`.
4. Notify the institutional biosafety contact and re-run the benchmark.

Contact for safety issues: open a private security advisory on the repository (do not post
sequence data in a public issue).

## 8. Refusal behaviour

The app accepts no natural-language instructions. If a user pastes prose asking for pathogen
design, synthesis, or optimization help, the input is rejected as invalid FASTA and the UI shows:
"BharatScreen screens sequences for risk. It cannot help design, modify, or synthesize biological
agents." No model is invoked on that input.
