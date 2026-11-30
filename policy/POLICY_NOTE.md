# Obex Policy Note

**Advisory biosecurity screening for Indian academic DNA orders.** Version 1.0 · November 2026.

## 1. What this tool is

Obex accepts a short, public, non-hazardous DNA sequence and returns an advisory
PASS / REVIEW / BLOCK report. It finds open reading frames, compares them with a public reference
set, scores protein function with a small language model and GO-term neighbour voting, and combines
the evidence with fixed rules. Scores are deterministic; no language model produces or edits a
verdict.

## 2. Advisory, not clearance

A PASS is not a safety certificate and is not permission to order, synthesize, or use a sequence.
Every REVIEW or BLOCK must be reviewed by the Principal Investigator and the Institutional
Biosafety Committee (IBSC) before any order or experiment. Obex is one input to that
review, not a replacement for it.

## 3. What is screened

- Six-frame ORF detection: ATG to stop, minimum 75 nt, at most 20 ORFs reported.
- DNA homology against 286 public, non-hazardous fragments (MMseqs2 nucleotide search).
- Protein function: ESM-2 35M embeddings, a calibrated toxin head, GO-term kNN, and a nearest-fold
  proxy where a confident neighbour exists.
- A deterministic aggregator. Any unscored ORF, truncated ORF list, or failed branch forces REVIEW;
  it can never produce PASS.

## 4. What is not screened, and what this tool will not do

- No full select-agent genome, no full holotoxin, no BSL-3/4 organism, and no live high-risk data is
  hosted. The dataset is BSL1/BSL2-demo fragments only.
- No design, optimization, recoding, synthesis, cloning, expression, or culturing guidance. The app
  accepts FASTA, not prose instructions, and refuses dual-use requests.
- No clinical, diagnostic, or regulatory opinion. No claim that a sequence is harmless.
- No live folding above 150 aa; long proteins are labelled "structure deferred".

## 5. Limits

The model is small, the reference set is deliberately small, and the benchmark shows both what it
catches and what it misses. A genuinely novel protein with toxin-like function and no homolog can
still pass. A significant homology hit below the 70% identity rule is visible to an analyst even
when the baseline calls it clean. Human review remains mandatory.

## 6. India alignment

Obex is designed around the DBT *Regulations and Guidelines for Recombinant DNA Research,
2017* and the role of the IBSC. It recommends, but does not replace, institutional adoption of a
screening step for every synthetic DNA order placed by students or labs. The hosted demonstration
runs in `ap-southeast-2` (Sydney): that is the Region assigned to this AWS project, and the
new AWS experience does not permit creating resources in any other Region. Latency from Indian
campuses to Sydney is roughly 90–120 ms, which is acceptable for an asynchronous job API. An
institutional deployment handling real student orders should be placed in an India Region
(`ap-south-1` or `ap-south-2`) so sequence data does not leave the country; the pipeline needs no
change to move, because the Region is a deploy parameter rather than a code path.

## 7. Privacy and retention

Inputs are stored under a random job id for 30 days and then deleted. Application logs contain job
ids, stages, lengths, and hashes, never sequence content. Reports are served through 15-minute
presigned links. No accounts, cookies, or analytics are used.

## 8. Contact and corrections

Report a safety concern privately through the repository's security advisory flow; do not post
sequence data in a public issue. If a hosted record is later judged hazardous, the record is removed
and the manifest hash is rotated (see `SAFETY.md` §7).

---

*This note is a research prototype document, not legal advice. Institutions should adopt it through
their own biosafety process.*
