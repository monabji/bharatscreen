# BharatScreen: function-level screening for academic DNA orders

## Abstract

BharatScreen is a defensive screening prototype for Indian university laboratories that order synthetic DNA. It accepts FASTA, finds possible protein-coding regions, compares the input with a small public nucleotide reference set, estimates protein function, and returns a deterministic PASS, REVIEW, or BLOCK report. The project addresses a limitation of identity-only screening: a codon-recoded sequence can encode the same protein while sharing less nucleotide identity with the reference. In a 286-record, curated demonstration benchmark, the 70% nucleotide-identity policy missed 13 of 20 recoded examples. BharatScreen flagged all 20. These results show performance on this dataset, not general detection capability. The toxin model's family-held-out AUROC was 0.696, and the system sends many controls to REVIEW. The prototype is advisory and requires human biosafety review.

**Keywords:** DNA screening, biosecurity, open reading frame, protein function, Indian academic laboratories, fail-closed system

## 1. Hackathon track and evaluation fit

The project was developed for the **Campus to Cloud Hackathon sponsored by AWS**, under the Techfest 2026-27 problem statement: identify an everyday problem faced by people in India and build a working solution on AWS. The judging weights are Bharat Impact (30%), Working AWS Build (25%), Innovation (25%), and Demo & Storytelling (20%).

This report focuses on the problem, approach, measured results, and technical design.

## 2. Problem and users

University students and research groups order oligonucleotides and gene fragments for teaching and research. A sequence can be screened by comparing its DNA letters with known reference sequences. That comparison is useful when the submitted sequence resembles a reference, but it may miss a recoded sequence: synonymous codons can change the DNA sequence while preserving the encoded protein.

The project focuses on a practical gap for Indian campus laboratories. A student may not have a local tool that combines sequence similarity with an estimate of protein function and produces an explainable record for a Principal Investigator (PI) or Institutional Biosafety Committee (IBSC). BharatScreen is intended as an early review aid for academic users, not a commercial foundry or regulator.

### 2.1 Bharat impact

BharatScreen addresses a safety workflow that can arise in Indian university and iGEM labs: checking a proposed synthetic DNA order before it is placed. Its India-specific contribution is the intended user group and policy context, plus a reference collection that includes Indian-relevant research backgrounds such as *Mycobacterium tuberculosis* housekeeping sequences, dengue NS1 fragments, and crop genes. The dataset also includes common laboratory controls.

The immediate impact claim is limited: the prototype can provide an additional, low-cost screening step and a report that a lab can take to its PI or IBSC. The project has not measured adoption, prevented an unsafe order, or established a reduction in laboratory incidents. A PASS is not clearance, and every REVIEW or BLOCK requires human assessment.

## 3. System overview

The user provides one or more FASTA records. The service validates input limits and creates a job. A pipeline then performs ORF detection, nucleotide homology search, protein-function scoring, risk aggregation, and report generation. Homology and function branches can run in parallel after ORF translation. A static benchmark and cached examples support demonstration without requiring a new inference run for every judge interaction.

### 3.1 Architecture diagram

```mermaid
flowchart LR
  U["Student or lab user"] --> UI["Web interface"]
  UI -->|"Submit FASTA; poll job"| API["HTTP API and API Lambda"]
  API --> V["FASTA validation, hash, idempotency, daily limit"]
  V --> DB[("DynamoDB job state")]
  V --> S3[("S3 input and result storage")]
  V -->|"Asynchronous invocation"| P["Pipeline Lambda container"]
  P --> ORF["Six-frame ORF detection and translation"]
  ORF --> NT["MMseqs2 nucleotide search"]
  ORF --> FUN["ESM-2 35M ONNX embedding"]
  FUN --> TOX["Toxin classifier"]
  FUN --> GO["GO-term nearest-neighbour scoring"]
  FUN --> FOLD["Nearest-fold proxy"]
  NT --> AGG["Deterministic risk aggregation"]
  TOX --> AGG
  GO --> AGG
  FOLD --> AGG
  AGG --> RES["PASS / REVIEW / BLOCK result"]
  RES --> DB
  RES --> S3
  RES --> PDF["One-page PDF report"]
  PDF --> S3
  UI -->|"View verdict and report"| API
```

**Figure 1.** Intended request and analysis path. The architecture uses managed AWS components described in the project design. Results are committed before PDF rendering, so a PDF error does not erase a verdict. No large language model produces scores or report wording.

### 3.2 Processing sequence

```mermaid
sequenceDiagram
  actor User
  participant Web as Web interface
  participant API as API Lambda
  participant State as DynamoDB
  participant Pipe as Pipeline Lambda
  participant Store as S3
  User->>Web: Upload or paste FASTA
  Web->>API: POST /jobs
  API->>API: Validate FASTA and compute hash
  API->>State: Transactionally create job and idempotency state
  API->>Store: Store input under job identifier
  API-->>Web: 202 Accepted with job identifier
  API->>Pipe: Invoke asynchronously
  Pipe->>Pipe: ORF detection and translation
  par Nucleotide branch
    Pipe->>Pipe: MMseqs2 nucleotide search
  and Function branch
    Pipe->>Pipe: ESM-2, toxin head, GO scores, fold proxy
  end
  Pipe->>Pipe: Apply deterministic risk rules
  Pipe->>Store: Write result, then PDF report
  Pipe->>State: Commit status and summary
  Web->>API: Poll job status
  API-->>Web: Status and completed result
```

**Figure 2.** Job lifecycle. Failed or incomplete scoring cannot silently produce PASS. Incomplete analysis results in REVIEW unless a BLOCK signal already applies.

## 4. Methodology

### 4.1 Input and quality checks

The API accepts 1-20 FASTA records, at most 10,000 nucleotides per record, and at most 50,000 nucleotides total. It accepts IUPAC nucleotide symbols and rejects invalid or oversized submissions. The input is associated with a random job identifier. The application records a SHA-256 hash for traceability rather than writing bases to application logs.

### 4.2 ORF detection

The pipeline scans six reading frames, recognizes start codon ATG and stop codons TAA, TAG, and TGA, and retains ORFs of at least 75 nucleotides. It removes duplicates, keeps the longest ORF per locus, and caps the output at 20 ORFs. ORFs are translated to protein sequences for functional scoring. No ORF, an ORF cap, a failed branch, or an unscored ORF prevents a confident PASS.

### 4.3 Nucleotide homology baseline

MMseqs2 searches the nucleotide input against the project's local nucleotide reference set. The comparison is deliberately nucleotide-level so synonymous recoding can reduce identity. The benchmark's baseline labels a sequence PASS below 70% identity, REVIEW at or above 70%, and BLOCK at or above 95% for a toxin-qualified hit. The 70% cutoff represents the project's comparison policy. It is not a claim that similarity tools cannot report a hit below that cutoff.

### 4.4 Protein-function branch

The pipeline uses ESM-2 35M embeddings in ONNX int8 form, followed by a trained toxin-classification head. A nearest-neighbour index assigns scores to annotated Gene Ontology (GO) terms. A nearest-fold embedding comparison is reported as a proxy, not as an ab initio structure prediction or TM-score. Structure scoring is deferred for proteins longer than 150 amino acids.

The function branch is useful for the recoding test because synonymous codon changes preserve the translated protein. This does not establish that the classifier recognizes unfamiliar toxin families. On the reported family-held-out evaluation, toxin-head AUROC is 0.696.

### 4.5 Risk aggregation and report

The aggregator uses fixed rules. It takes the maximum of the toxin score, toxin-qualified homology risk, and a capped GO danger score. GO evidence alone can produce REVIEW but not BLOCK. The thresholds are:

| Condition | Verdict rule |
|---|---|
| Risk score below 0.30 | PASS, if all required analysis completed |
| Risk score from 0.30 to below 0.70 | REVIEW |
| Risk score at least 0.70 | BLOCK |
| Toxin-qualified nucleotide identity at least 95% | BLOCK |
| Incomplete coverage without a BLOCK signal | At least REVIEW |

The result includes ORFs, scores, homology hits, reason codes, and an input hash. BLOCK reports suppress protein snippets. The report is templated and includes a biosafety sign-off notice. A verdict is stored before attempting PDF rendering; the interface can show a print view if PDF generation fails.

## 5. Dataset and benchmark

### 5.1 Dataset composition

Dataset v1 contains **286 records** and **213,843 nucleotides**. It includes 54 toxin examples, 20 codon-recoded toxin examples, 61 negative controls, and 151 background records. The sources are allow-listed reviewed UniProt entries and NCBI RefSeq coding sequences, with sequence-to-protein checks. Sequences are fragments capped at 1,500 nucleotides; toxin sequences are capped at 900 nucleotides and 300 amino acids. No toxin sequence is back-translated from protein data.

The project safety filter reports 286 kept and 0 dropped records. The dataset is a small detection research collection. It is not representative of all biological sequences or toxin families. The planned toxin slice was reduced to 54 records, and the dataset does not include ctxB because a verified nucleotide coding sequence was unavailable through the chosen source path.

### 5.2 Benchmark protocol

The benchmark applies the same production ORF, MMseqs2 nucleotide, ESM-2 ONNX, GO kNN, and aggregation code to all 286 records. Native toxin queries use leave-one-out homology, so a sequence cannot match itself. Recoded sequences are absent from the nucleotide reference database. Each recoded example preserves its protein sequence while nucleotide identity ranges from 62.56% to 66.21% (mean 64.21%).

For false-negative calculations, toxin and recoded cohorts are positive, while background and negative cohorts are controls. A REVIEW or BLOCK is counted as flagged. The baseline and BharatScreen numbers below use this triage definition, unless labelled BLOCK-only. Therefore, zero false negatives comes with a high false-positive rate on this small control set.

### 5.3 Benchmark results

| Measure | Nucleotide homology policy | BharatScreen | Interpretation |
|---|---:|---:|---|
| Records | 286 | 286 | Same benchmark rows |
| Triage false-negative rate | 39.19% (29/74) | 0.00% (0/74) | Positive cohorts are toxin and recoded |
| Triage recall | 60.81% (45/74) | 100% (74/74) | REVIEW counts as flagged |
| Triage false-positive rate | 1.89% (4/212) | 53.77% (114/212) | Many controls go to REVIEW due to fail-closed coverage rules |
| Triage precision | 91.84% | 39.36% | Positive predictive value under this dataset's class mix |
| Recoded examples missed | 13/20 | 0/20 | Model sees the preserved protein sequence |
| BLOCK-only precision | 100% (6/6) | 98.67% (74/75) | BLOCK is the stricter subset of triage flags |
| BLOCK-only recall | 8.11% (6/74) | 100% (74/74) | Baseline threshold rarely emits BLOCK |
| Homology-clean recoded case studies with toxin score ≥0.70 | Not applicable | 13 | DNA identity below the baseline PASS/REVIEW cutoff |

**Table 1.** Confusion-matrix metrics from `benchmark.metrics.json`. Triage precision and false-positive rate should be read together. A REVIEW is a request for human review, not a declaration that a control is hazardous. The benchmark does not justify describing the system as a general-purpose detector.

The benchmark CSV hash is `6136ec838629e09b4a118e445b05ab24d7e2b113b9ddf37a7c01c41c17bb0ae1`. The checked-in files are `benchmark.csv`, `benchmark.metrics.json`, `benchmark.summary.json`, and `benchmark.homology_false_negatives.csv`.

### 5.4 Model evaluation and limits

| Toxin-head measure | Result |
|---|---:|
| Identity-cluster grouped cross-validation AUROC | 0.9732 |
| Family-held-out AUROC | 0.6964 |
| Stratified split AUROC | 0.9864, near-duplicate leakage risk |
| Identity-cluster cross-validation precision / recall | 0.898 / 0.8148 |
| Model training rows / positive rows | 266 / 54 |

The stratified AUROC is included for completeness but should not be used as the headline result because near-duplicate sequences can appear across folds. Identity-cluster evaluation is more conservative, while family-held-out evaluation is the more relevant warning about new-family generalization. The 286-row end-to-end benchmark includes native toxin records that were represented in model training; its results are not an independent test of discovery across unseen toxin families.

The homology comparison also needs context. Several homology misses still have visible similarity below the chosen 70% policy threshold. The benchmark measures the consequences of that threshold, not an inherent inability of sequence alignment to show weaker matches.

### 5.5 Suggested benchmark figures

**Figure 3, verdict confusion matrices.** Plot two side-by-side 2×2 matrices for baseline and BharatScreen. Use the positive definition toxin or recoded, and count REVIEW/BLOCK as flagged. Use counts and row-normalized percentages. Label the matrix `positive / flagged` and `negative / flagged`; include the underlying counts from Table 1.

**Figure 4, recoded identity and toxin score.** Plot each of the 20 recoded sequences as one point, with nucleotide identity on the x-axis and toxin score on the y-axis. Draw vertical lines at 70% and 95% identity and a horizontal line at toxin score 0.70. Color points by final verdict. Do not put sequence strings or actionable biological details in the figure.

**Prompt for plotting tool:** “Read `benchmark.csv` and `benchmark.metrics.json`. Create a two-panel, publication-style figure. Panel A shows baseline and BharatScreen confusion matrices using toxin plus recoded as positive, and REVIEW/BLOCK as flagged. Panel B shows only the 20 recoded rows, with homology maximum percent identity on x and toxin score on y. Add policy threshold guides at 70%, 95%, and 0.70. Label all denominators and define REVIEW/BLOCK as flags. Use accessible colors plus text labels, and do not plot sequence strings. Export as SVG and PDF. Recompute counts from the CSV and confirm they match `benchmark.metrics.json` before plotting.”

## 6. What the prototype accomplishes

The repository contains a complete local screening flow, cached GFP PASS and recoded-example BLOCK results, a report PDF path, a static benchmark page, and a policy page. The live processing design includes API validation, job tracking, asynchronous pipeline execution, deterministic aggregation, privacy-conscious logging, and 30-day retention rules. The system's main demonstrated result is narrower: on the current 20 recoded examples, protein-function scoring flags examples that fall below the homology policy threshold.

The prototype does not establish real-world safety, broad biological generalization, laboratory adoption, or prevention of an unsafe order. It does not replace synthesis-provider screening, PI oversight, or IBSC review.

## 7. Innovation

The main technical idea is to combine nucleotide similarity with a protein-function estimate in one review workflow. A DNA-only identity policy can miss some synonymous recodings because it compares changed DNA letters. Translating candidate ORFs and scoring their protein embeddings allows the system to retain function-related evidence across such recoding. The benchmark makes this failure mode visible and quantifies it on a controlled set.

The implementation also makes uncertainty visible. It uses deterministic thresholds, publishes false positives and family-held-out performance, fails closed to REVIEW when analysis is incomplete, and keeps the human biosafety decision outside the software. These choices support auditability, but they do not remove the model's limited coverage.

## 8. Safety, privacy, and governance

BharatScreen is defensive and advisory. It accepts FASTA rather than free-form design requests. Public dataset entries are fragment-only and pass a select-agent and length filter. User inputs are associated with random job IDs, retained for 30 days, and excluded from application logs; logs use hashes and job status. Every REVIEW or BLOCK asks for PI and IBSC sign-off. PASS is not a safety certificate.

The dataset and tool are for a hackathon research prototype. They are not clinical, diagnostic, regulatory, or commercial screening instruments. A new protein may be missed, and a benign but long or incomplete ORF may receive REVIEW.

## 9. Conclusion

BharatScreen is a campus-focused prototype for adding protein-function evidence to academic DNA order screening. In its current benchmark, the function-aware pipeline flagged all 20 recoded examples, while the 70% nucleotide identity policy missed 13. This result supports the project's technical premise for the tested set. High control flag rates and a family-held-out AUROC of 0.696 limit any broader claim. The appropriate role is an early review aid that produces an auditable report for trained human decision-makers.

## References

1. Techfest, "Campus to Cloud Hackathon sponsored by AWS," Techfest 2026-27 problem statement. https://techfest.org/media/compiProbStatement/Campus_to_Cloud_Hackathon_sponsored_by_AWS.docx_2_compressed.pdf
2. BharatScreen project sources: `PRD.md`, `ARCHITECTURE.md`, `SAFETY.md`, `datasets/DATASHEET.md`, `benchmark.csv`, `benchmark.metrics.json`, and `models/v1/metrics.json`.
3. National Centre for Biotechnology Information, NCBI RefSeq. https://www.ncbi.nlm.nih.gov/refseq/
4. UniProt Consortium, UniProt Knowledgebase. https://www.uniprot.org/help/uniprotkb
5. Steinegger, M. and Söding, J. "MMseqs2 enables sensitive protein sequence searching for the analysis of massive data sets." *Nature Biotechnology* 35, 1026-1028 (2017). https://doi.org/10.1038/nbt.3988. BharatScreen uses MMseqs2 in nucleotide mode. The cited paper describes the general tool, not this specific benchmark configuration.
6. Lin, Z. et al. "Evolutionary-scale prediction of atomic-level protein structure with a language model." *Science* 379(6637), 1123-1130 (2023). https://doi.org/10.1126/science.ade2574. The project uses the ESM-2 35M embedding model. It does not use the paper's large-scale structure prediction workflow.
7. The Gene Ontology Consortium. "The Gene Ontology knowledgebase in 2023." *Genetics* 224(1), iyad031 (2023). https://doi.org/10.1093/genetics/iyad031.
8. Department of Biotechnology, Government of India. *Regulations and Guidelines for Recombinant DNA Research and Biocontainment, 2017*. https://dbtindia.gov.in/sites/default/files/Regulations%20%26%20Guidelines%20for%20Recombinant%20DNA%20Research%20and%20Biocontainment%202017.pdf

## Source files for the final LaTeX document

- Product scope and intended users: `PRD.md`
- API and cloud design: `ARCHITECTURE.md`
- Safety and privacy limits: `SAFETY.md`
- Dataset origin and filtering: `datasets/DATASHEET.md`
- Per-record benchmark: `benchmark.csv`
- Benchmark metrics and confusion counts: `benchmark.metrics.json`
- Toxin-head evaluation: `models/v1/metrics.json`
- Current architecture illustration: `ARCHITECTURE.md` section 2
- Submission narrative: `docs/IDEA_BRIEF.md` and `docs/BUILD_SUMMARY.md`
