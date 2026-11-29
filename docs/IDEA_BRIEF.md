# Idea Brief — BharatScreen

**Campus to Cloud Hackathon, sponsored by AWS · Techfest IIT Bombay · Round 1, November 2026**

## The problem

Any undergraduate can paste a gene into a synthesis vendor's order form. The screening that
sometimes happens is a BLAST lookup against US select-agent lists. That check fails in three ways
that matter to an Indian campus lab:

1. **Codon-recoded sequences.** The same protein, written with different codons, drops below the
   70% DNA-identity line. The order looks novel and passes.
2. **Novel variants.** A few mutations can change function without leaving a strong database hit.
3. **India-relevant hazards.** Organisms and toxin families that matter here are under-represented
   in US-curated lists, and Indian labs rarely have a local, explainable tool.

The result is a gap between "the sequence is legal to order" and "someone checked what it does".

## The user

- **Primary:** UG/PG/PhD students and iGEM teams at IITs, IISc, NITs and private biotech colleges
  who order oligos and genes.
- **Decision maker:** the PI and the Institutional Biosafety Committee (IBSC), who need a
  one-page, explainable record to sign.
- **Secondary:** campus synthesis facilities that want a first-pass check before accepting a job.

There are 500+ Indian university bio-labs and iGEM teams in scope. None of them has a free,
local, function-level screen today.

## The solution

BharatScreen takes a FASTA file (up to 20 records, 10 kb each) and returns an advisory report in
under three minutes:

1. **ORF detection** across six frames (ATG to stop, 75 nt minimum, 20 ORF cap).
2. **DNA homology** against 286 public, non-hazardous fragments with MMseqs2.
3. **Function scoring**: ESM-2 protein embeddings feed a calibrated toxin head and a GO-term
   neighbour index. The model asks what the protein is likely to do, not only what it looks like.
4. **A deterministic verdict**: PASS below 0.30, REVIEW 0.30–0.70, BLOCK above 0.70, with a hard
   BLOCK at 95% toxin identity. Any unscored ORF fails closed to REVIEW.
5. **A one-page PDF** with the input hash, ORFs, scores, top hits and the advisory disclaimer.

## The evidence

The benchmark runs the same production code on all 286 reference records:

| Metric | Homology baseline (70% rule) | BharatScreen |
|---|---:|---:|
| False-negative rate | 39.2% | **0.0%** |
| Recoded sequences missed | 13 of 20 | **0 of 20** |
| BLOCK-only precision | 1.00 | 0.99 |

The workload is deliberately honest: native toxin rows are scored leave-one-out, recoded rows are
absent from the homology database, and the limitations are published on the benchmark page.

## Why this wins the rubric

- **Bharat Impact (30%):** a campus-first safety tool mapped to DBT 2017 and the IBSC workflow,
  built for the labs that actually order DNA in India.
- **Working AWS build (25%):** a real serverless pipeline on Free Tier — Amplify + HTTP API +
  two Lambdas + S3 + DynamoDB + ECR, with a $5/$10 budget guard and a 50-job daily cap.
- **Innovation (25%):** function-level screening catches what a DNA identity rule structurally
  cannot; the benchmark quantifies the gap.
- **Demo and storytelling (20%):** a safe GFP order passes; a recoded toxin that homology calls
  clean is blocked on function; the PDF and benchmark are one click away.

## Safety position

BharatScreen is defensive and advisory. It hosts public BSL1/BSL2-demo fragments only, refuses
dual-use requests, uses no LLM in scoring, and tells every REVIEW/BLOCK user to obtain PI and IBSC
sign-off. A PASS is not a safety certificate.

## What is next (Demo Day, 17 Dec)

Hindi and Marathi explainer copy, an IBSC sign-off checklist PDF, more toxin families behind the
same interface, and a measured cold-start/latency dashboard. The goal is institutional adoption on
one campus, not a commercial foundry integration.
