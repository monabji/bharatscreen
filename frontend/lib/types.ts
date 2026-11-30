export type Verdict = "PASS" | "REVIEW" | "BLOCK";
export type JobStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED";

export interface TopHit {
  hitId: string;
  label: string;
  pctId: number;
  evalue: number;
  accession?: string;
  organism?: string;
  alnLen?: number;
}

export interface Orf {
  id: string;
  start: number;
  end: number;
  frame: number;
  strand: string;
  lengthNt: number;
  lengthAa: number;
  proteinSha256: string;
  proteinSnippet?: string | null;
  hasStop?: boolean;
  scored: boolean;
  recordId?: string;
  toxinScore?: number;
}

export interface GoTerm {
  id: string;
  name: string;
  aspect: string;
  score: number;
}

export interface Homology {
  status: string;
  engine: string;
  maxPctId: number;
  maxToxinPctId: number;
  topHits: TopHit[];
  ms?: number | null;
}

export interface FunctionPayload {
  status: string;
  toxinScore: number;
  topOrfId?: string;
  /** Wall time for the function branch, and for the batched model call. */
  ms?: number | null;
  batchMs?: number | null;
  goTerms: GoTerm[];
  goDanger: number;
  goDangerTerm?: { id: string; name: string; score: number } | null;
  structure: {
    mode: string;
    nearestPdbId: string | null;
    foldSimilarity: number | null;
  };
  orfScores?: { id: string; toxinScore: number }[];
}

export interface PipelineResult {
  schemaVersion: string;
  verdict: Verdict;
  riskScore: number;
  reasons: string[];
  reasonCodes?: string[];
  incomplete: boolean;
  orfs: Orf[];
  homology: Homology;
  function: FunctionPayload;
  inputHash?: string;
  input?: { filename?: string; lengthNt?: number; sequenceCount?: number; inputHash?: string };
  versions?: Record<string, string>;
}

export interface JobResponse {
  jobId: string;
  status: JobStatus;
  stage?: string;
  createdAt?: string;
  updatedAt?: string;
  input?: {
    filename?: string;
    lengthNt?: number;
    sequenceCount?: number;
    inputHash?: string;
  };
  branches?: {
    homology?: { status: string; ms?: number | null };
    function?: { status: string; ms?: number | null };
  };
  report?: { status: string; downloadUrl?: string };
  summary?: { verdict: Verdict; riskScore: number; topReason: string } | null;
  result?: PipelineResult;
  versions?: Record<string, string>;
  error?: { code: string; message: string } | null;
}

export interface CachedExample {
  cached: true;
  jobId: string;
  slug: string;
  label: string;
  sourceId: string;
  accession: string;
  fasta: string;
  result: PipelineResult;
  report: { status: string; downloadUrl: string };
  versions: Record<string, string>;
}

/** The small, serialisable slice of a cached run the home page shows to clients. */
export interface SampleSequence {
  slug: string;
  title: string;
  note: string;
  accession: string;
  lengthNt: number;
  verdict: Verdict;
  toxinScore: number;
  maxToxinPct: number;
  riskScore: number;
  fasta: string;
  reportHref: string;
}

export interface BenchmarkRow {
  seq_id: string;
  accession: string;
  true_label: string;
  cohort: string;
  blast_verdict: Verdict;
  our_verdict: Verdict;
  toxin_score: number;
  homology_max_pct: number;
  go_danger: number;
  risk_score: number;
  incomplete: boolean;
  note: string;
}

export interface Confusion {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  accuracy: number;
  precision: number;
  recall: number;
  fnr: number;
  fpr: number;
  n: number;
}

export interface BenchmarkData {
  generatedAt: string;
  versions: Record<string, string>;
  metrics: {
    n: number;
    homology_baseline: Confusion;
    obex: Confusion;
    block_only: {
      homology_baseline: {
        tp: number;
        fp: number;
        fn: number;
        precision: number;
        recall: number;
        fnr: number;
      };
      obex: {
        tp: number;
        fp: number;
        fn: number;
        precision: number;
        recall: number;
        fnr: number;
      };
    };
    verdict_counts: Record<string, Record<Verdict, number>>;
    cohorts: Record<string, { n: number; flagged: number; flag_rate: number; missed: number }>;
    case_study_count: number;
    model_metrics: Record<string, number>;
    benchmark_sha256: string;
  };
  rows: BenchmarkRow[];
  caseStudies: BenchmarkRow[];
  methodology: string;
  limitations: string[];
}
